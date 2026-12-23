import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {profileRoutes,readStartupProfile,summarizeStartupProfiles,evaluatePairedStartup,evaluateFollowOn} from './crm-startup-timing.mjs';

// All timing and storage state stay within the isolated signed GitHub runner.
async function measureEntry({browser,storageState,origin,basePath,api,route,delayMs,arm,pilotHeader,warmRoute}) {
  const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:true,storageState,viewport:{width:1440,height:900}});
  try {
    await context.route('**/*',async intercept=>{
      const request=intercept.request(),host=new URL(request.url()).origin;
      if(![origin,api].includes(host))return intercept.abort();
      if(host===api){
        if(delayMs)await delay(delayMs);
        return intercept.continue();
      }
      return intercept.continue({headers:{...request.headers(),[pilotHeader]:arm}});
    });
    await context.addInitScript(()=>{
      performance.setResourceTimingBufferSize(4000);
      globalThis.mrhLegacyEntryCalls=[];
      globalThis.__crmSignedTradeLinkShellEntries=[];
      globalThis.__crmGenericBoardSnapshotReads=[];
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.name));
    const cdp=await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    // Both arms see an identical modeled desktop connection; API delay stays
    // separately applied as in the previous signed pilot.
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{
      offline:false,latency:40,downloadThroughput:25*1024*1024/8,
      uploadThroughput:10*1024*1024/8,connectionType:'wifi',
    });
    const prior=await scriptDuration(cdp);
    await page.goto(origin+basePath+'/'+route.hash,{waitUntil:'commit'});
    let readyMs;
    try{readyMs=await waitUsable(page,route);}
    catch(error){
      const state=await page.evaluate(({target,text})=>({hash:location.hash,targetCount:document.querySelectorAll(target).length,
        savedDrawer:!!document.querySelector('.native-search-detail-drawer'),
        expectedHeadingVisible:[...document.querySelectorAll('h1,h2,h3,[role="heading"]')].some(h=>h.textContent.trim()===text&&h.getClientRects().length),
        startup:!!globalThis.__crmSignedStartupTimings}),{target:route.target,text:route.text??null});
      console.log('CRM_STARTUP_LOCATOR_FAILURE '+JSON.stringify({arm,route:route.hash,state,errors}));
      throw error;
    }
    await page.waitForFunction(()=>!!globalThis.__crmSignedStartupTimings,null,{timeout:10000});
    const cpuMs=(await scriptDuration(cdp)-prior)*1000;
    const snapshot=await page.evaluate(({readyMs,origin})=>{
      const {responseStart,responseEnd,nextHopProtocol}=performance.getEntriesByType('navigation')[0];
      const scripts=performance.getEntriesByType('resource').filter(entry=>{
        const url=new URL(entry.name);
        return url.origin===origin && /\.m?js$/.test(url.pathname);
      }).map(({responseEnd,transferSize,encodedBodySize,decodedBodySize,nextHopProtocol,name})=>({responseEnd,transferSize,encodedBodySize,decodedBodySize,nextHopProtocol,url:new URL(name).pathname+new URL(name).search}));
      return {readyMs,navigation:{responseStart,responseEnd,nextHopProtocol},scripts,
        startup:globalThis.__crmSignedStartupTimings,legacyCalls:globalThis.mrhLegacyEntryCalls.length,
        nativeTradeLinkEntries:globalThis.__crmSignedTradeLinkShellEntries.length,genericBoardSnapshots:globalThis.__crmGenericBoardSnapshotReads.length};
    },{readyMs,origin});
    assert.equal(snapshot.legacyCalls,0,'Standalone and saved routes must not invoke the generic Board loader');
    if(/^#\/tradelink(?:[/?]|$)/.test(route.hash)){
      assert.ok(snapshot.nativeTradeLinkEntries>0,'Direct TradeLink route must resolve native context');
      assert.equal(snapshot.genericBoardSnapshots,0,'Direct TradeLink route must not read generic Board snapshot');
    }
    assert.equal(snapshot.navigation.nextHopProtocol,'h2','Disposable CDN-shaped document must use HTTP/2');
    assert.ok(snapshot.scripts.some(s=>s.nextHopProtocol==='h2'&&s.encodedBodySize>0&&s.encodedBodySize<s.decodedBodySize),'Browser observed compressed HTTP/2 JavaScript');
    const result=readStartupProfile(snapshot,cpuMs,{catalogDeferred:/^#\/fund-tracker(?:[/?]|$)/.test(route.hash)});
    const transport={protocol:snapshot.navigation.nextHopProtocol,
      encodedScriptBytes:snapshot.scripts.reduce((n,s)=>n+s.encodedBodySize,0),
      decodedScriptBytes:snapshot.scripts.reduce((n,s)=>n+s.decodedBodySize,0),
      moduleUrls:[...new Set(snapshot.scripts.map(s=>s.url))].sort()};
    // Only endpoint names and relative times, never query strings, IDs or payloads.
    const coldApi=await page.evaluate(({api,readyMs})=>performance.getEntriesByType('resource')
      .filter(r=>new URL(r.name).origin===api&&r.startTime<=readyMs)
      .map(r=>({endpoint:new URL(r.name).pathname,startMs:Math.round(r.startTime),
        endMs:Math.round(r.responseEnd)})),{api,readyMs});
    const batchReads=coldApi.filter(r=>r.endpoint.endsWith('/crm_startup_batch_pilot_v1'));
    assert.equal(batchReads.length,arm==='candidate'?1:0,'Exact candidate must use its one signed startup batch');
    if(arm==='candidate'){
      assert.ok(batchReads[0].endMs<=readyMs,'Batch must finish before usable state');
      const authorizationEnd=result.timings.bootEntry+result.timings.sessionAndWorkspacePreference+result.timings.workspaceAuthorization;
      assert.equal(coldApi.filter(r=>/\/(wm_list_boards|apsyntra_role_is_bootstrap|apsyntra_role_is_admin)$/.test(r.endpoint)&&r.startMs<authorizationEnd-2).length,0,'Cold batch cannot be credited if the old startup waves also ran');
    }
    assert.ok(result.scriptCount>0&&result.scriptTransferredBytes>0,'Cold responses required');
    let warmMs=null,warmTrace=null;
    const followOn=[];
    for(const destination of warmRoute ? (Array.isArray(warmRoute)?warmRoute:[warmRoute]) : []){
      const cpuBefore=await scriptDuration(cdp);
      const priorNative=await page.evaluate(()=>globalThis.__crmSignedTradeLinkShellEntries.length);
      let transitionStart;
      if(destination.search){
        transitionStart=await page.evaluate(()=>performance.now());
        await page.locator('[data-global-search-open]').filter({visible:true}).first().click();
        await page.locator('.aps-global-search-input').fill(destination.search);
        await page.locator('.aps-global-search-option[data-result-type="native-record"]').filter({hasText:destination.resultTitle}).first().waitFor({state:'visible'});
      }else if(destination.searchResult){
        transitionStart=await page.evaluate(()=>performance.now());
        await page.locator('.aps-global-search-option[data-result-type="native-record"]').filter({hasText:destination.searchResult}).first().click();
      }else if(destination.closeSaved){
        transitionStart=await page.evaluate(()=>performance.now());
        await page.getByRole('button',{name:'Close record details',exact:true}).click();
      }else if(destination.click){
        transitionStart=await page.evaluate(()=>performance.now());
        await page.locator(destination.click).first().click();
      }else{
        transitionStart=await page.evaluate(hash=>{
          const started=performance.now();
          location.hash=hash;
          return started;
        },destination.hash);
      }
      const end=await waitUsable(page,{...destination,requireHash:!destination.closeSaved&&!destination.click&&!destination.search&&!destination.searchResult,drawerClosed:destination.drawerClosed??true});
      warmMs=end-transitionStart;
      if(destination.hash&&/^#\/tradelink(?:[/?]|$)/.test(destination.hash)){
        const proof=await page.evaluate(()=>({native:globalThis.__crmSignedTradeLinkShellEntries.length,generic:globalThis.__crmGenericBoardSnapshotReads.length}));
        assert.ok(proof.native>priorNative,'TradeLink navigation must resolve signed native context');
        assert.equal(proof.generic,0,'TradeLink navigation must not read generic Board snapshot');
      }
      assert.ok(Number.isFinite(warmMs)&&warmMs>=0,'Invalid warm navigation duration');
      const resources=await page.evaluate(({start,end,api,origin})=>{
        const rows=performance.getEntriesByType('resource')
          .filter(r=>r.startTime<=end&&r.responseEnd>=start)
          .map(r=>({url:new URL(r.name),start:r.startTime,end:r.responseEnd,ms:r.duration}));
        const apiReads=rows.filter(r=>r.url.origin===api);
        const scripts=rows.filter(r=>r.url.origin===origin&&/\.m?js$/.test(r.url.pathname));
        return {apiCount:apiReads.length,apiMaxMs:Math.max(0,...apiReads.map(r=>r.ms)),
          apiStartedBeforeClick:apiReads.filter(r=>r.start<start).length,
          endpoints:apiReads.map(r=>({endpoint:r.url.pathname,startMs:Math.round(r.start-start),endMs:Math.round(r.end-start)})),
          scriptCount:scripts.length,scriptsStartedBeforeClick:scripts.filter(r=>r.start<start).length,
          scriptNames:scripts.map(r=>r.url.pathname.split('/').at(-1))};
      },{start:transitionStart,end,api,origin});
      warmTrace={scriptCpuMs:(await scriptDuration(cdp)-cpuBefore)*1000,...resources};
      followOn.push({name:destination.name??destination.hash,ms:warmMs,trace:warmTrace});
    }
    assert.equal(await page.evaluate(()=>globalThis.mrhLegacyEntryCalls.length),0);
    assert.deepEqual(errors,[],'Unexpected browser errors during shared startup/navigation');
    return {...result,transport,coldApi,warmMs:followOn[0]?.ms??null,warmTrace:followOn[0]?.trace??null,followOn};
  }finally{await context.close();}
}

async function waitUsable(page,{target,text,hash,requireHash=false,drawerClosed=false,closedSelector=null}){
  const result=await page.waitForFunction(({target,text,hash,requireHash,drawerClosed,closedSelector})=>{
    if(requireHash&&location.hash!==hash)return 0;
    if(drawerClosed&&document.querySelector('.mrh-detail-drawer,.native-search-detail-drawer'))return 0;
    if(closedSelector&&document.querySelector(closedSelector)?.getClientRects().length)return 0;
    const control=document.querySelector(target);
    if(!control||!control.getClientRects().length||control.matches(':disabled,[aria-disabled="true"]')||
      control.closest('[aria-busy="true"],[hidden],[inert]')||
      getComputedStyle(control).visibility!=='visible'||
      (text&&control.textContent.trim()!==text))return 0;
    return performance.now();
  },{target,text:text??null,hash,requireHash,drawerClosed,closedSelector},{timeout:25000});
  return result.jsonValue();
}
async function scriptDuration(session){
  const {metrics}=await session.send('Performance.getMetrics');
  return metrics.find(metric=>metric.name==='ScriptDuration').value;
}

export async function profileSharedStartupPairs({browser,origin,basePath,api,pilotHeader,actors,savedLink,savedTitle,extraGroups=[]}){
  const groups=[];
  const saved={hash:savedLink,target:'.native-search-detail-drawer #native-search-detail-title',text:savedTitle};
  const standardGroups=actors.flatMap(([role,signed])=>{
    const routes=[
      ['Overview',profileRoutes.Overview,profileRoutes['Material Sourcing']],
      ['Material Sourcing',profileRoutes['Material Sourcing'],profileRoutes.Overview],
      ...(role==='Requestor'?[['Saved material request',saved,{...profileRoutes['Material Sourcing'],closeSaved:true}]]:[]),
    ];
    return routes.map(([name,route,warmRoute])=>({role,signed,name,route,warmRoute,requireThirtyPercent:name!=='Saved material request'}));
  });
  for(const {role,signed,name,route,warmRoute,requireThirtyPercent} of [...standardGroups,...extraGroups]){
    const storageState=await signed.context.storageState();
      const pairs=[];
      for(let i=0;i<6;i++){
        const order=i%2?['candidate','control']:['control','candidate'];
        const pair={};
        for(const arm of order){
          const result=await measureEntry({browser,storageState,origin,basePath,api,route,delayMs:80,arm,pilotHeader,warmRoute});
          pair[arm]=result;
          const {moduleUrls,...transport}=result.transport;
          console.log('CRM_STARTUP_PAIR_SAMPLE '+JSON.stringify({role,route:name,round:i+1,arm,...result,transport}));
          if(i===0)console.log('CRM_ROUTE_MODULE_URLS '+JSON.stringify({role,route:name,arm,urls:moduleUrls}));
        }
        pairs.push(pair);
      }
      const baseline=summarizeStartupProfiles(pairs.map(pair=>pair.control));
      const candidate=summarizeStartupProfiles(pairs.map(pair=>pair.candidate));
      const gate=evaluatePairedStartup(pairs,{requireThirtyPercent});
      const followOn=evaluateFollowOn(pairs);
      const group={role,route:name,...gate,pass:gate.pass&&followOn.every(step=>step.pass),followOn,baseline,candidate};
      groups.push(group);
      console.log('CRM_STARTUP_PAIR_GROUP '+JSON.stringify(group));
  }
  const passed=groups.every(group=>group.pass);
  console.log('CRM_STARTUP_PAIRED_SUMMARY '+JSON.stringify({candidate:process.env.GITHUB_SHA,browser:browser.version(),scope:'Six alternating signed disposable desktop pairs for each role/route with a loopback TLS HTTP/2 Brotli origin, 40 ms modeled browser latency, 25/10 Mbps throughput, and existing 80 ms API delay; no actual CDN or production timing claim.',pass:passed,groups}));
  assert.equal(passed,true,'Startup candidate must meet the 30% median launch gate and no saved-link or warm-navigation slowdown; remain isolated otherwise');
}
