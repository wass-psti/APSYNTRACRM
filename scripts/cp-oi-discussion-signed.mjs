/** Actual HTTP signed PostgREST acceptance; only the disposable loopback fixture. */
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
const port=Number(process.argv[2]),secret=process.env.OI_FIXTURE_JWT_SECRET;
assert.ok(port>1024&&port<=65535);assert.match(secret??'',/^[a-f0-9]{96}$/);
assert.match(process.env.OI_OVERVIEW_FIXTURE??'',/^oi-history-\d+$/);
const owner='10000000-0000-4000-8000-000000000001',peer='10000000-0000-4000-8000-000000000004',
 foreign='10000000-0000-4000-8000-000000000002',denied='10000000-0000-4000-8000-000000000003',
 po='20000000-0000-4000-8000-000000000001',other='20000000-0000-4000-8000-000000000002';
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
function token(sub){const base=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+300});return base+'.'+createHmac('sha256',secret).update(base).digest('base64url');}
async function rpc(name,args,actor=owner){
 const response=await fetch('http://127.0.0.1:'+port+'/rpc/order_intake_discussion_'+name,{method:'POST',headers:{'Content-Type':'application/json',...(actor?{Authorization:'Bearer '+token(actor)}:{})},body:JSON.stringify(args),signal:AbortSignal.timeout(5000)});
 return {status:response.status,data:await response.json()};
}
const args={p_order_id:po,p_kind:'legacy'},request={...args,p_id:randomUUID(),p_body:'Signed owner update'};
const empty=await rpc('read',args);assert.deepEqual(empty,{status:200,data:{rows:[],hasMore:false}});
const posted=await rpc('post',request);assert.equal(posted.status,200);assert.equal(posted.data.author_id,owner);assert.equal(posted.data.author_name,'Discussion Owner');
assert.deepEqual(await rpc('post',request),posted);
assert.equal((await rpc('post',{...request,p_body:'Changed replay'})).status,409);
const peerPost=await rpc('post',{...args,p_id:randomUUID(),p_body:'Peer update'},peer);
assert.equal(peerPost.status,200);assert.equal(peerPost.data.author_name,'Discussion Peer');
assert.equal((await rpc('read',args,peer)).data.rows.length,2);
assert.deepEqual((await rpc('read',{...args,p_order_id:other})).data.rows,[]);
for(const actor of [foreign,denied,null]){
 assert.ok((await rpc('read',args,actor)).status>=400);
 assert.ok((await rpc('post',{...request,p_id:randomUUID()},actor)).status>=400);
}
for(let i=0;i<49;i++)assert.equal((await rpc('post',{...args,p_id:randomUUID(),p_body:'Page fixture '+i},peer)).status,200);
const page=(await rpc('read',args)).data;assert.equal(page.rows.length,50);assert.equal(page.hasMore,true);
const last=page.rows.at(-1),next=(await rpc('read',{...args,p_before:last.created_at,p_before_id:last.id})).data;
assert.equal(next.rows.length,1);assert.equal(next.hasMore,false);assert.equal(new Set([...page.rows,...next.rows].map(r=>r.id)).size,51);
console.log('CP_OI_DISCUSSION_SIGNED_PASS: same-workspace ordinary peer, idempotency, scope denial and cursor history (51 exact comments).');

// Browser UI acceptance using the same signed PostgreSQL fixture; never a production endpoint.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browserPo=other;
const pageHtml=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><main id="app" class="oi-app"><section class="oi-discussion" id="discussion"></section></main>
<script type="module">
import {createOrderIntakeDiscussionController} from '/frontend/order-intake-discussion.js';
const actor=new URLSearchParams(location.search).get('actor');
const auth={isSignedIn:true,userId:actor,authorized:async(path,options)=>{
 const response=await fetch(path,{method:options.method,headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)});
 const result=await response.json();if(!response.ok)throw Error(result.message||'Request denied');return result;
}};
const controller=createOrderIntakeDiscussionController();
const mount=()=>controller.mount(document.querySelector('#discussion'),{row:{id:${JSON.stringify(browserPo)},record_kind:'legacy',workspace_id:'00000000-0000-4000-8000-000000000001'},auth,api:{},userId:actor,workspaceId:'00000000-0000-4000-8000-000000000001',isCurrent:()=>true});
window.remount=()=>{const old=document.querySelector('#discussion'),fresh=old.cloneNode(false);old.replaceWith(fresh);return mount();};
mount();
</script></body></html>`;
const knownActors=new Set([owner,peer,foreign,denied]);
const counters=new Map();
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/'){
   const actor=url.searchParams.get('actor');
   if(!knownActors.has(actor)){res.writeHead(403).end();return;}
   res.writeHead(200,{'Content-Type':'text/html','Set-Cookie':'oi_actor='+actor+'; SameSite=Strict; Path=/'}).end(pageHtml);return;
  }
  if(url.pathname.startsWith('/frontend/')&&!url.pathname.includes('..')){
   const content=await readFile(new URL('..'+url.pathname,import.meta.url));
   res.writeHead(200,{'Content-Type':url.pathname.endsWith('.css')?'text/css':'text/javascript'}).end(content);return;
  }
  if(url.pathname.startsWith('/rest/v1/rpc/order_intake_discussion_')){
   const actor=(req.headers.cookie||'').match(/(?:^|; )oi_actor=([^;]+)/)?.[1];
   if(!knownActors.has(actor)){res.writeHead(403).end();return;}
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const kind=url.pathname.endsWith('_post')?'post':'read';const key=actor+kind;counters.set(key,(counters.get(key)||0)+1);
   const result=await rpc(kind,JSON.parse(Buffer.concat(chunks).toString()),actor);
   res.writeHead(result.status,{'Content-Type':'application/json'}).end(JSON.stringify(result.data));return;
  }
  res.writeHead(404).end();
 }catch(error){res.writeHead(500).end(String(error));}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
try{
 const contexts=await Promise.all([browser.newContext({viewport:{width:1440,height:900}}),browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),browser.newContext()]);
 const [desktop,mobile,outsider]=await Promise.all(contexts.map(c=>c.newPage()));
 const uri='http://127.0.0.1:'+server.address().port+'/?actor=';
 await desktop.goto(uri+owner);
 await desktop.getByText('No comments yet.').waitFor();
 const draft=desktop.getByRole('textbox',{name:'Add a comment'});
 await draft.fill('<script>literal text</script>\nSigned desktop');
 await desktop.evaluate(()=>window.remount());
 assert.equal(await desktop.getByRole('textbox',{name:'Add a comment'}).inputValue(),'<script>literal text</script>\nSigned desktop');
 await desktop.getByRole('button',{name:'Post comment'}).click();
 await desktop.getByText('Signed desktop',{exact:false}).waitFor();
 assert.equal(counters.get(owner+'post'),1);
 assert.equal(await desktop.locator('.oi-discussion-history script').count(),0);
 await mobile.goto(uri+peer);
 await mobile.getByText('Signed desktop',{exact:false}).waitFor();
 await mobile.getByRole('textbox',{name:'Add a comment'}).fill('Signed mobile reply');
 await mobile.getByRole('button',{name:'Post comment'}).click();
 await mobile.getByText('Signed mobile reply').waitFor();
 assert.equal(counters.get(peer+'post'),1);
 await desktop.getByRole('button',{name:'Refresh'}).click();
 await desktop.getByText('Signed mobile reply').waitFor();
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await outsider.goto(uri+foreign);
 await outsider.getByRole('alert').waitFor();
 assert.equal(await outsider.getByRole('button',{name:'Post comment'}).isEnabled(),false);
 assert.equal((await rpc('read',{...args,p_order_id:browserPo})).data.rows.length,2);
 console.log('CP_OI_DISCUSSION_BROWSER_PASS: signed desktop/mobile exchange, draft persistence on remount, safe escaped rendering, one post each, foreign denial.');
}finally{await browser.close();server.close();}
