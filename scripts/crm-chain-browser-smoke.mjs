/** Real Chromium / HTTP2 smoke for the CDP initiator collector and isolated routing. */
import assert from 'node:assert/strict';
import {createSecureServer} from 'node:http2';
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {collectModuleRequests,createStaticImportReader,summarizeModuleChain} from './lib/crm-startup-request-chain.mjs';
const root=mkdtempSync(join(tmpdir(),'crm-chain-browser-')),basePath='/APSYNTRACRM';
mkdirSync(join(root,'frontend'));
const apiServer=createServer((req,res)=>res.writeHead(200,{'access-control-allow-origin':'*','content-type':'text/plain'}).end('ok'));
await new Promise(resolve=>apiServer.listen(0,'127.0.0.1',resolve));
const api='http://127.0.0.1:'+apiServer.address().port;
const files={'app.js':`import './feature.js?v=a';import './feature.js?v=b';const response=await fetch('${api}/fixture');window.done=await response.text();`,
  'feature.js':`import './leaf.js';`, 'leaf.js':`export const marker=1;`};
for(const [file,source] of Object.entries(files))writeFileSync(join(root,'frontend',file),source);
const server=createSecureServer({key:readFileSync(process.env.CRM_CDN_PILOT_KEY),cert:readFileSync(process.env.CRM_CDN_PILOT_CERT),allowHTTP1:false},(req,res)=>{
  const url=new URL(req.url,'https://127.0.0.1');
  if(url.pathname===basePath+'/')return res.writeHead(200,{'content-type':'text/html'}).end('<script type="module" src="./frontend/app.js"></script>');
  const source=files[url.pathname.split('/').at(-1)];
  if(!source)return res.writeHead(404).end();
  res.writeHead(200,{'content-type':'text/javascript'}).end(source);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='https://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  for(const mode of ['intercept-all','direct-origin']){
    const context=await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block'});
    try{
      const page=await context.newPage(),cdp=await context.newCDPSession(page);
      await cdp.send('Performance.enable');await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
      await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:25*1024*1024/8,uploadThroughput:10*1024*1024/8,connectionType:'wifi'});
      const patterns=[{urlPattern:api+'/*',requestStage:'Request'}];
      if(mode==='intercept-all')patterns.push({urlPattern:origin+'/*',requestStage:'Request'});
      let assetPauses=0,modulePauses=0,apiPauses=0;
      await cdp.send('Fetch.enable',{patterns});
      cdp.on('Fetch.requestPaused',async event=>{if(new URL(event.request.url).origin===api)apiPauses++;else {assetPauses++;if(new URL(event.request.url).pathname.endsWith('.js'))modulePauses++;}await cdp.send('Fetch.continueRequest',{requestId:event.requestId});});
      const trace=collectModuleRequests(cdp,{origin,basePath});
      await page.goto(origin+basePath+'/',{waitUntil:'commit'});
      await page.waitForFunction(()=>window.done==='ok');
      const {metrics}=await cdp.send('Performance.getMetrics');
      const entryMs=await page.evaluate(()=>performance.now());
      const rows=trace.finish(metrics.find(m=>m.name==='NavigationStart').value);
      const graph=summarizeModuleChain(rows,{entryMs,readImports:createStaticImportReader(root,origin,basePath)});
      assert.equal(graph.requestCount,4);assert.ok(graph.rows.every(row=>row.protocol==='h2'));
      assert.equal(apiPauses,1);assert.equal(modulePauses,mode==='intercept-all'?4:0);if(mode==='direct-origin')assert.equal(assetPauses,0);
      assert.ok(graph.duplicatePaths.some(row=>row.path==='frontend/feature.js'&&row.identities===2));
      const leaf=graph.lastChains.find(chain=>chain.at(-1).path==='frontend/leaf.js');assert.ok(leaf&&leaf.length>=2);
      console.log('CRM_CHAIN_BROWSER_SMOKE '+JSON.stringify({mode,assetPauses,modulePauses,apiPauses,modules:graph.requestCount,parentCount:graph.observedParentCount,chain:leaf.map(r=>({path:r.path,basis:r.parent?.basis}))}));
    }finally{await context.close();}
  }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await new Promise(resolve=>apiServer.close(resolve));rmSync(root,{recursive:true,force:true});}
