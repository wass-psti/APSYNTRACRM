import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {writeFile} from 'node:fs/promises';
import {profileRoutes,readStartupProfile} from './crm-startup-timing.mjs';
import {assetIdentity,collectModuleRequests,createStaticImportReader,summarizeModuleChain,aggregateChainSamples} from './crm-startup-request-chain.mjs';

async function waitUsable(page,{target,text,hash,requireHash=false,drawerClosed=false}){
  const result=await page.waitForFunction(({target,text,hash,requireHash,drawerClosed})=>{
    if(requireHash&&location.hash!==hash)return 0;
    if(drawerClosed&&document.querySelector('.mrh-detail-drawer,.native-search-detail-drawer'))return 0;
    const control=document.querySelector(target);
    if(!control||!control.getClientRects().length||control.matches(':disabled,[aria-disabled="true"]')||
      control.closest('[aria-busy="true"],[hidden],[inert]')||getComputedStyle(control).visibility!=='visible'||
      (text&&control.textContent.trim()!==text))return 0;
    return performance.now();
  },{target,text:text??null,hash,requireHash,drawerClosed},{timeout:25000});
  return result.jsonValue();
}
const getMetrics=async cdp=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));

// Both modes load precisely the same app and disposable backend. Both use
// identical CDP API interception; the second stops intercepting the hundreds
// of same-origin asset requests. Browser-wide loopback-only proxy/DNS guards
// are set by the disposable launcher in both modes.
async function measureEntry({browser,storageState,origin,basePath,api,route,warmRoute,mode,pilotHeader,readImports}){
  const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:true,storageState,viewport:{width:1440,height:900}});
  let closed=false,originContinuations=0,apiContinuations=0;
  const errors=[];
  try{
    await context.addInitScript(()=>{
      performance.setResourceTimingBufferSize(3000);
      globalThis.mrhLegacyEntryCalls=[];globalThis.__crmLongTasks=[];
      if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
        const observer=new PerformanceObserver(list=>{for(const item of list.getEntries())globalThis.__crmLongTasks.push({start:item.startTime,duration:item.duration});});
        observer.observe({type:'longtask',buffered:true});
      }
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.name));
    const cdp=await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:25*1024*1024/8,uploadThroughput:10*1024*1024/8,connectionType:'wifi'});
    let externalSuccess=0;
    cdp.on('Network.responseReceived',event=>{
      const url=new URL(event.response.url);
      if(/^https?:$/.test(url.protocol)&&![origin,api].includes(url.origin)&&event.response.status>=200&&event.response.status<400)externalSuccess++;
    });
    const patterns=[{urlPattern:api+'/*',requestStage:'Request'}];
    if(mode==='intercept-all')patterns.push({urlPattern:origin+'/*',requestStage:'Request'});
    await cdp.send('Fetch.enable',{patterns});
    cdp.on('Fetch.requestPaused',async event=>{
      const host=new URL(event.request.url).origin;
      if(host===api){apiContinuations++;await delay(80);}
      else if(host===origin&&mode==='intercept-all')originContinuations++;
      else {errors.push('UnexpectedFetchScope');await cdp.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'Aborted'}).catch(()=>{});return;}
      if(!closed)await cdp.send('Fetch.continueRequest',{requestId:event.requestId}).catch(()=>{if(!closed)errors.push('FetchContinueError');});
    });
    const chainTrace=collectModuleRequests(cdp,{origin,basePath});
    const before=await getMetrics(cdp);
    await page.goto(origin+basePath+'/'+route.hash,{waitUntil:'commit'});
    const readyMs=await waitUsable(page,route);
    await page.waitForFunction(()=>!!globalThis.__crmSignedStartupTimings,null,{timeout:10000});
    const metrics=await getMetrics(cdp);
    const snapshot=await page.evaluate(({readyMs,origin})=>{
      const {responseStart,responseEnd,nextHopProtocol}=performance.getEntriesByType('navigation')[0];
      const scripts=performance.getEntriesByType('resource').filter(r=>new URL(r.name).origin===origin&&/[.]m?js$/.test(new URL(r.name).pathname))
        .map(({name,responseEnd,transferSize,encodedBodySize,decodedBodySize,nextHopProtocol})=>({name,responseEnd,transferSize,encodedBodySize,decodedBodySize,nextHopProtocol}));
      return {readyMs,navigation:{responseStart,responseEnd,nextHopProtocol},scripts,startup:globalThis.__crmSignedStartupTimings,
        longTasks:globalThis.__crmLongTasks,legacyCalls:globalThis.mrhLegacyEntryCalls.length};
    },{readyMs,origin});
    assert.equal(snapshot.legacyCalls,0,'No legacy loader during signed native entry');
    assert.equal(snapshot.navigation.nextHopProtocol,'h2');
    assert.ok(snapshot.scripts.some(s=>s.nextHopProtocol==='h2'&&s.encodedBodySize>0&&s.encodedBodySize<s.decodedBodySize),'Compressed HTTP/2 asset evidence required');
    const profile=readStartupProfile(snapshot,(metrics.ScriptDuration-before.ScriptDuration)*1000);
    const entryMs=profile.timings.bootEntry;
    const rows=chainTrace.finish(metrics.NavigationStart);
    const chain=summarizeModuleChain(rows,{entryMs,readImports});
    const beforeBoot=snapshot.scripts.filter(s=>s.responseEnd<=entryMs&&assetIdentity(s.name,origin,basePath));
    const seen=new Set(chain.rows.map(r=>r.key));
    const matched=beforeBoot.filter(s=>seen.has(assetIdentity(s.name,origin,basePath).key)).length;
    assert.ok(matched>=beforeBoot.length*.9,'At least 90% of preboot Resource Timing modules need matching CDP evidence');
    const prebootLongTaskMs=snapshot.longTasks.reduce((sum,task)=>sum+Math.max(0,Math.min(entryMs,task.start+task.duration)-task.start),0);
    assert.ok(apiContinuations>0,'Real signed API delay path required');
    const originAtReady=originContinuations,apiAtReady=apiContinuations;
    let transitionStart;
    if(warmRoute.closeSaved){transitionStart=await page.evaluate(()=>performance.now());await page.getByRole('button',{name:'Close record details',exact:true}).click();}
    else transitionStart=await page.evaluate(hash=>{const started=performance.now();location.hash=hash;return started;},warmRoute.hash);
    const warmEnd=await waitUsable(page,{...warmRoute,requireHash:!warmRoute.closeSaved,drawerClosed:true});
    assert.equal(await page.evaluate(()=>globalThis.mrhLegacyEntryCalls.length),0);
    assert.deepEqual(errors,[],'Unexpected browser or interception error');
    assert.equal(externalSuccess,0,'No successfully loaded external network resource');
    if(mode==='direct-origin')assert.equal(originAtReady,0,'Direct assets must not use the same-origin interception callback');
    else assert.ok(originAtReady>=chain.requestCount,'Intercepted asset path must have continued each preboot module');
    return {mode,readyMs,entryMs,lastScriptMs:profile.timings.documentDownload+profile.timings.documentFirstByte+profile.timings.documentEndToLastScriptResponse,
      scriptCpuMs:profile.timings.scriptCPUAtObservation,prebootLongTaskMs,prebootTransferredBytes:profile.scriptTransferredBytes,
      warmMs:warmEnd-transitionStart,originAtReady,apiAtReady,matched,resourceCount:beforeBoot.length,profile,chain};
  }finally{closed=true;await context.close();}
}

export async function profileSignedStartupChains({browser,origin,basePath,api,pilotHeader,actors,savedLink,savedTitle}){
  const readImports=createStaticImportReader(process.cwd(),origin,basePath),samples=[];
  const saved={hash:savedLink,target:'.native-search-detail-drawer #native-search-detail-title',text:savedTitle};
  for(const [role,signed] of actors){
    const storageState=await signed.context.storageState();
    const routes=[['Overview',profileRoutes.Overview,profileRoutes['Material Sourcing']],
      ['Material Sourcing',profileRoutes['Material Sourcing'],profileRoutes.Overview],
      ...(role==='Requestor'?[['Saved material request',saved,{...profileRoutes['Material Sourcing'],closeSaved:true}]]:[])];
    for(const [name,route,warmRoute] of routes)for(let i=0;i<6;i++){
      const order=i%2?['direct-origin','intercept-all']:['intercept-all','direct-origin'];
      for(const mode of order){
        const sample=await measureEntry({browser,storageState,origin,basePath,api,pilotHeader,route,warmRoute,mode,readImports});
        samples.push({role,route:name,round:i+1,...sample});
        console.log('CRM_CHAIN_SAMPLE '+JSON.stringify({role,route:name,round:i+1,mode,readyMs:sample.readyMs,entryMs:sample.entryMs,lastScriptMs:sample.lastScriptMs,modules:sample.chain.requestCount,matched:sample.matched,observedParents:sample.chain.observedParentCount,staticParents:sample.chain.staticParentCount}));
      }
      if(i===5)await writeFile(process.env.CRM_CHAIN_REPORT_PATH,JSON.stringify({revision:process.env.GITHUB_SHA,partial:true,samples},null,2));
    }
  }
  assert.equal(samples.length,60,'Six pairs across all five signed baseline groups required');
  const summary=aggregateChainSamples(samples);
  const report={revision:process.env.GITHUB_SHA,browser:browser.version(),scope:'Identical deployed source, signed disposable replay; compares CDP asset interception with identical API delays, not a product candidate. Observed initiator chains and explicitly labelled inferred static edges; overlapping intervals are not summed.',...summary};
  await writeFile(process.env.CRM_CHAIN_REPORT_PATH,JSON.stringify({report,samples},null,2));
  console.log('CRM_CHAIN_SUMMARY '+JSON.stringify(report));
}
