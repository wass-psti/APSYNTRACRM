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

// Both modes load precisely the same app and disposable backend. Reuse the
// proven Playwright route in the intercepted reference; CDP Fetch matches
// only API requests in the direct-origin mode. Compare preboot separately
// from later signed API overhead (the interception mechanisms differ). Browser-wide loopback-only proxy/DNS guards
// are set by the disposable launcher in both modes.
async function measureEntry({browser,storageState,origin,basePath,api,route,warmRoute,mode,pilotHeader,readImports}){
  const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:true,storageState,viewport:{width:1440,height:900}});
  let closed=false,originContinuations=0,apiContinuations=0;
  const errors=[];
  try{
    if(mode==='intercept-all')await context.route('**/*',async intercept=>{
      const request=intercept.request(),host=new URL(request.url()).origin;
      if(![origin,api].includes(host))return intercept.abort();
      if(host===api){apiContinuations++;await delay(80);return intercept.continue();}
      originContinuations++;return intercept.continue({headers:{...request.headers(),[pilotHeader]:'control'}});
    });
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
    if(mode==='direct-origin'){
      await cdp.send('Fetch.enable',{patterns:[{urlPattern:api+'/*',requestStage:'Request'}]});
      cdp.on('Fetch.requestPaused',async event=>{
        const host=new URL(event.request.url).origin;
        if(host!==api){errors.push('UnexpectedFetchScope');await cdp.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'Aborted'}).catch(()=>{});return;}
        apiContinuations++;await delay(80);
        if(!closed)await cdp.send('Fetch.continueRequest',{requestId:event.requestId}).catch(()=>{if(!closed)errors.push('FetchContinueError');});
      });
    }
    const chainTrace=collectModuleRequests(cdp,{origin,basePath});
    const before=await getMetrics(cdp);
    await page.goto(origin+basePath+'/'+route.hash,{waitUntil:'commit'});
    let readyMs;
    try {readyMs=await waitUsable(page,route);}
    catch(error){
      const state=await page.evaluate(({target,origin})=>({
        targetCount:document.querySelectorAll(target).length,
        targetVisible:!!document.querySelector(target)?.getClientRects().length,
        hashKind:location.hash.split('/').slice(0,2).join('/'),
        startup:!!globalThis.__crmSignedStartupTimings,
        loginForm:!!document.querySelector('form input[type=password]'),
        heading:[...document.querySelectorAll('main h1,main h2')].filter(h=>h.getClientRects().length).map(h=>h.textContent.trim()).slice(0,3),
        alerts:[...document.querySelectorAll('main [role="alert"]')].filter(h=>h.getClientRects().length).map(h=>h.textContent.trim()).slice(0,3),
        modules:performance.getEntriesByType('resource').filter(r=>new URL(r.name).origin===origin&&/[.]m?js$/.test(new URL(r.name).pathname)).length
      }),{target:route.target,origin}).catch(()=>null);
      console.log('CRM_CHAIN_READY_FAILURE '+JSON.stringify({mode,originContinuations,apiContinuations,state,errors}));
      throw error;
    }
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
      const order=['intercept-all'];
      for(const mode of order){
        const sample=await measureEntry({browser,storageState,origin,basePath,api,pilotHeader,route,warmRoute,mode,readImports});
        samples.push({role,route:name,round:i+1,...sample});
        console.log('CRM_CHAIN_SAMPLE '+JSON.stringify({role,route:name,round:i+1,mode,readyMs:sample.readyMs,entryMs:sample.entryMs,lastScriptMs:sample.lastScriptMs,modules:sample.chain.requestCount,matched:sample.matched,observedParents:sample.chain.observedParentCount,staticParents:sample.chain.staticParentCount}));
      }
      await writeFile(process.env.CRM_CHAIN_REPORT_PATH,JSON.stringify({revision:process.env.GITHUB_SHA,partial:true,samples},null,2));
    }
  }
  assert.equal(samples.length,30,'Six repeat launches across all five signed baseline groups required');
  const summary=aggregateChainSamples(samples,{referenceOnly:true});
  const report={revision:process.env.GITHUB_SHA,browser:browser.version(),scope:'Identical deployed source, signed disposable replay, six cold/warm launches in each of five groups with proven Playwright request interception. Direct-origin mode previously completed two traces then stalled with incomplete module requests before any API read, so these are reference-chain measurements, not a product speedup or direct-vs-intercept comparison. Observed initiator chains and explicitly labelled inferred static edges; overlapping intervals are not summed.',...summary};
  await writeFile(process.env.CRM_CHAIN_REPORT_PATH,JSON.stringify({report,samples},null,2));
  console.log('CRM_CHAIN_SUMMARY '+JSON.stringify(report));
}
