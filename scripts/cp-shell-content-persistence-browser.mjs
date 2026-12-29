// Isolated signed-contract fixture: actual sidebar rendering, menu actions,
// folder toggles, refresh model and persistence. No production credentials.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const WS='11111111-1111-4111-8111-111111111111';
const F1='f0000000-0000-4000-8000-000000000001',F2='f0000000-0000-4000-8000-000000000002';
const B1='b0000000-0000-4000-8000-000000000001',B2='b0000000-0000-4000-8000-000000000002';
const initial=()=>[{k:'folder',id:F1,name:'Operations',color:null,children:[
 {k:'folder',id:F2,name:'Projects',color:null,children:[{k:'board',id:B2}]}]},{k:'board',id:B1}];
let tree=initial(),revision=1,invited=false,failRead=false,writes=0;
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/sidebar-content-tree.css"><link rel="stylesheet" href="/frontend/foreground-overlay.css"><style>
body{font:14px Arial;margin:0;background:#f9f9fa;color:#222}@media(prefers-color-scheme:dark){body{background:#181b27;color:#e2e7ff}}.aps-sidebar{width:min(320px,95vw);padding:8px}
.nav-link{display:block;padding:8px;color:inherit;text-decoration:none}
</style></head><body><div id="app"><div class="shell"><aside class="sidebar aps-sidebar"></aside></div></div>
<script type="module">
import * as content from '/frontend/sidebar-content-tree.js';
import {renderContentSection,mountContentTree} from '/frontend/sidebar-content-ui.js';
document.documentElement.dataset.apsMondayTheme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
const actor=new URLSearchParams(location.search).get('actor'),workspace='${WS}';
const signed={actor,workspace,token:'fixture-'+actor};
const aside=document.querySelector('.aps-sidebar'),app=document.getElementById('app');
let boardList=[],model=null,now=1000,patches=0,reads=0;
const available=()=>({apps:[],boards:boardList});
const read=async(path)=>{
 const res=await fetch(path+'?actor='+actor);
 if(!res.ok)throw Object.assign(Error('fixture failure'),{status:res.status});
 return res.json();
};
const render=()=>{
 patches++;
 aside.innerHTML=renderContentSection({view:content.buildContentView(model?.tree||[],available(),{showEmptyFolders:model?.canEdit===true}),
  canEdit:model?.canEdit===true,canCreateBoard:true,openFolders:content.readOpenFolders(actor+':'+workspace),
  renderApp:()=>'',renderBoard:(id,b)=>'<a class="nav-link" href="#/boards/'+id+'">'+b.name+'</a>'});
};
const reader=content.createContentTreeRefresh({scope:()=>signed,model:()=>model,apply:next=>{model=next;},
 fetchTree:async()=>{reads++;return read('/__qa/tree');},now:()=>now,
 canApply:()=>!document.querySelector('.aps-content-menu,.aps-content-rename,.is-dragging')});
const refresh=async()=>{
 const old=JSON.stringify(boardList);
 boardList=await read('/__qa/catalog');
 const changed=await reader.refresh(workspace,{force:false});
 if(changed||old!==JSON.stringify(boardList))render();
};
mountContentTree(app,{model:()=>({tree:content.materializeTree(model?.tree||[],available()),canEdit:model?.canEdit===true,
 canCreateBoard:true,scope:actor+':'+workspace}),labelOf:()=>'',commit:async(next)=>{
 const finish=reader.beginWrite();
 try{
  const res=await fetch('/__qa/tree?actor='+actor,{method:'POST',body:JSON.stringify({next,revision:model.revision})});
  if(!res.ok)throw Error('write failed');model=content.parseContentTree(await res.json(),workspace);render();return true;
 }finally{finish();}
},createBoard:()=>{},confirmDelete:()=>{},ops:content,newId:()=>crypto.randomUUID()});
await refresh();
window.qa={tick:async()=>{now+=60000;await refresh();return {patches,reads};},counts:()=>({patches,reads})};
</script></body></html>`;

const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),actor=url.searchParams.get('actor');
 const send=(status,value)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
 const receipt=()=>({contract:'apsyntra-content-tree-v1',workspaceId:WS,tree,revision,canEdit:actor==='owner'});
 if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html'});res.end(html);return;}
 if(url.pathname==='/__qa/tree'){
  if(req.method==='POST'){
   if(actor!=='owner'){send(403,{});return;}
   let body='';for await(const chunk of req)body+=chunk;const p=JSON.parse(body);
   if(p.revision!==revision){send(409,{});return;}
   tree=p.next;revision++;writes++;
  }else if(failRead){send(503,{});return;}
  send(200,receipt());return;
 }
 if(url.pathname==='/__qa/catalog'){
  send(200,[...(actor==='owner'||(actor==='viewer'&&invited)?[{id:B1,name:'Hiring'}]:[]),
   ...(actor==='owner'?[{id:B2,name:'Private Board'}]:[])]);return;
 }
 try{
  const path=resolve(root,'.'+url.pathname);
  if(!path.startsWith(root+'/'))throw Error('outside fixture');
  const mime=extname(path)==='.js'?'text/javascript':extname(path)==='.css'?'text/css':'application/octet-stream';
  const bytes=await readFile(path);
  res.writeHead(200,{'content-type':mime});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,
  args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const {width,height,colorScheme} of [{width:1440,height:900,colorScheme:'light'},{width:390,height:844,colorScheme:'dark'}]){
  tree=initial();revision=1;invited=false;failRead=false;writes=0;
  const contexts=await Promise.all(['owner','viewer','uninvited'].map(()=>browser.newContext({viewport:{width,height},colorScheme})));
  try{
   const [owner,viewer,other]=await Promise.all(contexts.map(context=>context.newPage()));
   const errors=[];
   for(const page of [owner,viewer,other])page.on('pageerror',error=>errors.push(String(error)));
   await Promise.all([owner,viewer,other].map((page,index)=>page.goto(origin+'/?actor='+['owner','viewer','uninvited'][index])));
   await Promise.all([owner,viewer,other].map(page=>page.waitForFunction(()=>Boolean(window.qa))));
   assert.equal(await viewer.locator('a[href^="#/boards/"]').count(),0);
   assert.equal(await viewer.locator('[data-folder-id]').count(),0);
   await owner.getByRole('button',{name:'Options for Hiring'}).click();
   await owner.getByRole('menuitem',{name:'Move to',exact:true}).press('ArrowRight');
   await owner.getByRole('menuitem',{name:'Projects',exact:true}).press('Enter');
   await owner.waitForFunction(([bid,fid])=>document.querySelector('[data-content-key="board:'+bid+'"]')?.dataset.contentParent===fid,[B1,F2]);
   assert.equal(writes,1);
   await owner.reload();await owner.waitForFunction(()=>window.qa);
   assert.equal(await owner.locator('[data-content-key="board:'+B1+'"]').getAttribute('data-content-parent'),F2);
   invited=true;
   await viewer.evaluate(()=>window.qa.tick());
   const hiring=viewer.locator('[data-content-key="board:'+B1+'"]');
   assert.equal(await hiring.getAttribute('data-content-parent'),F2);
   await viewer.locator('[data-folder-id="'+F1+'"] > .aps-content-row > button[data-content-action=toggle]').click();
   await viewer.locator('[data-folder-id="'+F2+'"] > .aps-content-row > button[data-content-action=toggle]').click();
   assert.equal(await viewer.getByRole('link',{name:'Hiring'}).isVisible(),true);
   assert.equal(await viewer.getByText('Private Board',{exact:true}).count(),0);
   assert.equal(await viewer.locator('[draggable=true]').count(),0);
   await viewer.evaluate(bid=>{window.__savedNode=document.querySelector('[data-content-key="board:'+bid+'"]');},B1);
   const before=await viewer.evaluate(()=>window.qa.counts());
   for(let i=0;i<20;i++)await viewer.evaluate(()=>window.qa.tick());
   const after=await viewer.evaluate(()=>window.qa.counts());
   assert.equal(after.patches,before.patches);assert.equal(after.reads-before.reads,20);
   failRead=true;await viewer.evaluate(()=>window.qa.tick());
   assert.equal(await viewer.evaluate(bid=>window.__savedNode===document.querySelector('[data-content-key="board:'+bid+'"]'),B1),true);
   assert.equal(await viewer.getByRole('link',{name:'Hiring'}).isVisible(),true);
   failRead=false;
   await viewer.reload();await viewer.waitForFunction(()=>window.qa);
   assert.equal(await viewer.getByRole('link',{name:'Hiring'}).isVisible(),true);
   await other.evaluate(()=>window.qa.tick());
   assert.equal(await other.locator('[data-folder-id]').count(),0);
   invited=false;await viewer.evaluate(()=>window.qa.tick());
   assert.equal(await viewer.getByRole('link',{name:'Hiring'}).count(),0);
   assert.equal(await viewer.locator('[data-folder-id]').count(),0);
   assert.equal(writes,1,'background reads and visibility never write');
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({result:'CP_SHELL_CONTENT_PERSIST_BROWSER_PASS',width,colorScheme,unchangedCycles:20,quietDomPatches:0,adminWrites:1}));
  }finally{await Promise.all(contexts.map(c=>c.close()));}
 }
}finally{if(browser)await browser.close();server.close();}
