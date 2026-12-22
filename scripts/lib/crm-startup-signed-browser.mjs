import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {profileRoutes} from './crm-startup-timing.mjs';
import {summarizeRouteCoverage,aggregateRouteCoverage} from './crm-route-coverage.mjs';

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
      performance.setResourceTimingBufferSize(2000);
      globalThis.mrhLegacyEntryCalls=[];
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.name));
    const cdp=await context.newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
    // Both arms see an identical modeled desktop connection; API delay stays
    // separately applied as in the previous signed pilot.
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{
      offline:false,latency:40,downloadThroughput:25*1024*1024/8,
      uploadThroughput:10*1024*1024/8,connectionType:'wifi',
    });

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

    const snapshot=await page.evaluate(({readyMs,origin})=>{
      const {responseStart,responseEnd,nextHopProtocol}=performance.getEntriesByType('navigation')[0];
      const scripts=performance.getEntriesByType('resource').filter(entry=>{
        const url=new URL(entry.name);
        return url.origin===origin && /\.m?js$/.test(url.pathname);
      }).map(({responseEnd,transferSize,encodedBodySize,decodedBodySize,nextHopProtocol})=>({responseEnd,transferSize,encodedBodySize,decodedBodySize,nextHopProtocol}));
      return {readyMs,navigation:{responseStart,responseEnd,nextHopProtocol},scripts,
        startup:globalThis.__crmSignedStartupTimings,legacyCalls:globalThis.mrhLegacyEntryCalls.length};
    },{readyMs,origin});
    assert.equal(snapshot.legacyCalls,0,'Standalone and saved routes must not invoke the Board loader');
    assert.equal(snapshot.navigation.nextHopProtocol,'h2','Disposable CDN-shaped document must use HTTP/2');
    assert.ok(snapshot.scripts.some(s=>s.nextHopProtocol==='h2'&&s.encodedBodySize>0&&s.encodedBodySize<s.decodedBodySize),'Browser observed compressed HTTP/2 JavaScript');
    const report=await cdp.send('Profiler.takePreciseCoverage');
    const resourceRows=await readScriptResources(page,origin);
    const cold=summarizeRouteCoverage(report.result,resourceRows,origin);
    assert.ok(cold.length>0,'Actual cold module execution coverage is required');
    let warm=[];

    if(warmRoute){
      let transitionStart;
      if(warmRoute.closeSaved){
        transitionStart=await page.evaluate(()=>performance.now());
        await page.getByRole('button',{name:'Close record details',exact:true}).click();
      }else{
        transitionStart=await page.evaluate(hash=>{
          const started=performance.now();
          location.hash=hash;
          return started;
        },warmRoute.hash);
      }
      await waitUsable(page,{...warmRoute,requireHash:!warmRoute.closeSaved,drawerClosed:true});
      const after=await cdp.send('Profiler.takePreciseCoverage');
      warm=summarizeRouteCoverage(after.result,await readScriptResources(page,origin,transitionStart),origin);

    }
    assert.equal(await page.evaluate(()=>globalThis.mrhLegacyEntryCalls.length),0);
    assert.deepEqual(errors,[],'Unexpected browser errors during shared startup/navigation');
    await cdp.send('Profiler.stopPreciseCoverage');
    return {cold,warm};
  }finally{await context.close();}
}

async function waitUsable(page,{target,text,hash,requireHash=false,drawerClosed=false}){
  const result=await page.waitForFunction(({target,text,hash,requireHash,drawerClosed})=>{
    if(requireHash&&location.hash!==hash)return 0;
    if(drawerClosed&&document.querySelector('.mrh-detail-drawer,.native-search-detail-drawer'))return 0;
    const control=document.querySelector(target);
    if(!control||!control.getClientRects().length||control.matches(':disabled,[aria-disabled="true"]')||
      control.closest('[aria-busy="true"],[hidden],[inert]')||
      getComputedStyle(control).visibility!=='visible'||
      (text&&control.textContent.trim()!==text))return 0;
    return performance.now();
  },{target,text:text??null,hash,requireHash,drawerClosed},{timeout:25000});
  return result.jsonValue();
}
function readScriptResources(page,origin,after=0){
  return page.evaluate(({origin,after})=>performance.getEntriesByType('resource')
    .filter(r=>new URL(r.name).origin===origin&&/\.m?js$/.test(new URL(r.name).pathname)&&r.startTime>=after)
    .map(r=>({url:r.name,encoded:r.encodedBodySize,decoded:r.decodedBodySize})),{origin,after});
}
export async function profileSignedRouteCoverage({browser,origin,basePath,api,pilotHeader,actors,savedLink,savedTitle}){
  const samples=[];
  const saved={hash:savedLink,target:'.native-search-detail-drawer #native-search-detail-title',text:savedTitle};
  for(const [role,signed] of actors){
    const storageState=await signed.context.storageState();
    const routes=[
      ['Overview',profileRoutes.Overview,profileRoutes['Material Sourcing']],
      ['Material Sourcing',profileRoutes['Material Sourcing'],profileRoutes.Overview],
      ...(role==='Requestor'?[['Saved material request',saved,{...profileRoutes['Material Sourcing'],closeSaved:true}]]:[]),
    ];
    for(const [name,route,warmRoute] of routes){
      for(let i=0;i<2;i++){
        const result=await measureEntry({browser,storageState,origin,basePath,api,route,delayMs:80,arm:'control',pilotHeader,warmRoute});
        samples.push({role,route:name,round:i+1,...result});
        console.log('CRM_ROUTE_COVERAGE_SAMPLE '+JSON.stringify({role,route:name,round:i+1,
          coldModules:result.cold.length,warmModules:result.warm.length,encodedColdBytes:result.cold.reduce((n,x)=>n+x.encoded,0)}));
      }
    }
  }
  const summary=aggregateRouteCoverage(samples);
  assert.equal(samples.length,10,'Two cold and warm observations for each of five signed route/role groups required');
  console.log('CRM_ROUTE_COVERAGE_SUMMARY '+JSON.stringify({revision:process.env.GITHUB_SHA,browser:browser.version(),
    scope:'Coverage-only on the deployed module graph; two fresh contexts per signed route and follow-on navigation. No candidate, no performance or production timing claim.',...summary}));
}
