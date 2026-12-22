import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {profileRoutes, readStartupProfile, summarizeStartupProfiles} from './crm-startup-timing.mjs';

async function measureEntry({browser, storageState, origin, api, route, delayMs}) {
  const context = await browser.newContext({serviceWorkers:'block', storageState, viewport:{width:1440,height:900}});
  try {
    await context.route('**/*', async request => {
      const host = new URL(request.request().url()).origin;
      if (![origin, api].includes(host)) return request.abort();
      if (delayMs && host === api) await delay(delayMs);
      return request.continue();
    });
    await context.addInitScript(() => {
      performance.setResourceTimingBufferSize(2000);
      globalThis.mrhLegacyEntryCalls = [];
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.name));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    const previous = await scriptDuration(cdp);
    await page.goto(origin+'/'+route.hash, {waitUntil:'commit'});
    const observed = await page.waitForFunction(selector => {
      const control = document.querySelector(selector);
      if (!control || !control.getClientRects().length || control.matches(':disabled,[aria-disabled="true"]') ||
          control.closest('[aria-busy="true"],[hidden],[inert]') ||
          getComputedStyle(control).visibility !== 'visible') return 0;
      return performance.now();
    },route.target,{timeout:25000});
    const readyMs = await observed.jsonValue();
    await page.waitForFunction(()=>!!globalThis.__crmSignedStartupTimings, null, {timeout:10000});
    const cpuMs=(await scriptDuration(cdp)-previous)*1000;
    const snapshot=await page.evaluate(({readyMs,origin})=>{
      const {responseStart,responseEnd}=performance.getEntriesByType('navigation')[0];
      const scripts=performance.getEntriesByType('resource').filter(entry=>{
        const url=new URL(entry.name);
        return url.origin===origin && /\.m?js$/.test(url.pathname);
      }).map(({responseEnd,transferSize})=>({responseEnd,transferSize}));
      return {readyMs,navigation:{responseStart,responseEnd},scripts,
        startup:globalThis.__crmSignedStartupTimings,legacyCalls:globalThis.mrhLegacyEntryCalls.length};
    },{readyMs,origin});
    assert.equal(snapshot.legacyCalls,0,'Standalone routes should not use the legacy Board loader');
    assert.equal(errors.length,0,'Unexpected browser errors during shared startup');
    const result=readStartupProfile(snapshot,cpuMs);
    assert.ok(result.scriptCount>0 && result.scriptTransferredBytes>0,'Cold script response samples required');
    return result;
  } finally {
    await context.close();
  }
}

async function scriptDuration(session) {
  const {metrics}=await session.send('Performance.getMetrics');
  return metrics.find(metric=>metric.name==='ScriptDuration').value;
}

export async function profileSharedStartup({browser, origin, api, actors}) {
  const report=[];
  for (const [role,signed] of actors) {
    const storageState=await signed.context.storageState();
    for (const [delayMs,count] of [[80,6],[0,3]]) {
      const samples=Object.fromEntries(Object.keys(profileRoutes).map(name=>[name,[]]));
      for (let i=0;i<count;i++) {
        const entries=Object.entries(profileRoutes);
        if (i%2) entries.reverse();
        for (const [name,route] of entries) {
          const result=await measureEntry({browser,storageState,origin,api,route,delayMs});
          samples[name].push(result);
          console.log('CRM_STARTUP_SAMPLE '+JSON.stringify({role,route:name,delayMs,round:i+1,...result}));
        }
      }
      for (const [name,rows] of Object.entries(samples)) {
        assert.equal(rows.length,count);
        report.push({role,route:name,delayMs,...summarizeStartupProfiles(rows)});
      }
    }
  }
  assert.equal(report.reduce((sum,row)=>sum+row.sampleCount,0),36);
  console.log('CRM_STARTUP_SUMMARY '+JSON.stringify({base:process.env.GITHUB_SHA,browser:browser.version(),
    scope:'disposable signed desktop cold launches; 80ms per API request or unshaped loopback; no production timing claim',report}));
}
