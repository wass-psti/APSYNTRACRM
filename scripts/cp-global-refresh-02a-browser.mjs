/** Exercise actual cross-tab transport and refresh scheduling without production data. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('frontend');
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'){
   res.setHeader('content-type','text/html');
   res.end('<!doctype html><title>Refresh acceptance</title><textarea aria-label="Draft"></textarea><button>Leave editor</button>');
   return;
  }
  const file=resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+sep)||!file.endsWith('.js'))throw Error('Not found');
  res.setHeader('content-type','text/javascript');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:800},isMobile:width===390,hasTouch:width===390});
  await context.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
  const a=await context.newPage(),b=await context.newPage(),errors=[];
  for(const page of [a,b])page.on('pageerror',error=>errors.push(error.message));
  await Promise.all([a.goto(origin),b.goto(origin)]);
  for(const page of [a,b])await page.evaluate(async()=>{
   const {PlatformSync}=await import('/platform-sync.js');
   const {BoardCacheChannel}=await import('/board/cache-channel.js');
   const userId='20000000-0000-4000-8000-000000000001';
   const workspaceId='10000000-0000-4000-8000-000000000001';
   const boardId='30000000-0000-4000-8000-000000000001';
   const auth={isSignedIn:true,userId};
   const calls=[];
   const ctl=new PlatformSync({
    auth,api:{},WebSocketImpl:null,visible:()=>true,online:()=>true,
    onInvalidate:async event=>{
     calls.push({reason:event.reason,ids:[...event.boardIds]});
     return document.activeElement?.tagName!=='TEXTAREA';
    }
   });
   ctl.start({userId,workspaceId,boardIds:[boardId]});
   const channel=new BoardCacheChannel({auth,onInvalidate:hint=>ctl.requestHint(hint.boardId)});
   channel.start({userId,workspaceId});
   window.refreshFixture={ctl,channel,calls,boardId};
  });
  await b.getByRole('textbox',{name:'Draft'}).fill('Preserve this unsaved draft');
  await a.evaluate(()=>{const {channel,boardId}=window.refreshFixture;
   for(let i=0;i<100;i++)channel.publish(boardId);
  });
  await b.waitForFunction(()=>window.refreshFixture.calls.length===1&&
   window.refreshFixture.ctl.lastStatus?.detail==='Pending authoritative reconciliation');
  assert.equal(await b.getByRole('textbox',{name:'Draft'}).inputValue(),'Preserve this unsaved draft');
  assert.deepEqual(await b.evaluate(()=>window.refreshFixture.calls[0].ids),
   ['30000000-0000-4000-8000-000000000001']);
  await b.getByRole('button',{name:'Leave editor'}).click();
  await b.evaluate(()=>window.refreshFixture.ctl.syncNow('focus',[]));
  assert.equal(await b.evaluate(()=>window.refreshFixture.calls.length),2);
  assert.equal(await b.evaluate(()=>window.refreshFixture.ctl.lastStatus.phase),'synchronized');
  // No echo back to the sender and no writes; the source protocol carries IDs only.
  assert.equal(await a.evaluate(()=>window.refreshFixture.calls.length),0);
  await Promise.all([a,b].map(page=>page.evaluate(()=>{const {ctl,channel}=window.refreshFixture;channel.stop();ctl.stop();})));
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('GLOBAL_REFRESH_BROWSER_PASS '+JSON.stringify({width,hints:100,coalescedReads:1,catchupReads:1,draftPreserved:true}));
 }
}finally{
 await browser?.close();await new Promise(resolveClose=>server.close(resolveClose));
}
