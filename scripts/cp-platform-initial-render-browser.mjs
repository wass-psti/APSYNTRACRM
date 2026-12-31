/** The shipped shell, disclosure and CSS with deliberately delayed signed menu snapshots. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('.');
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">
<link rel="stylesheet" href="/frontend/apps/ProjectLeads/registry.css">
<link rel="stylesheet" href="/frontend/apps/Intracom/ui/portal.css">
<div id="app"></div><script type="module" src="/first-render-fixture.js"></script>`;
const fixture=`
import {applicationFirstRenderFrame,observeApplicationEntry,patchApplicationSections,revealApplicationEntry} from '/frontend/application-first-render.js';
import {renderSidebarPilotGroup,sidebarGroupForApplication} from '/frontend/app-sidebar-pilot.js';
import {mountSidebarTools} from '/frontend/shell-navigation.js';
import {sidebarIcon} from '/frontend/sidebar-visuals.js';
import {startPageMarks} from '/frontend/page-marks.js';
const root=document.getElementById('app');startPageMarks(root);
mountSidebarTools(root);
const owner=()=>root.querySelector('.aps-sidebar');
const frame=()=>root.querySelector('.aps-first-render-frame');
const visible=node=>Boolean(node?.getClientRects().length)&&getComputedStyle(node).visibility!=='hidden'&&!node.closest('[inert]');
const repaint=()=>root.dispatchEvent(new CustomEvent('aps:sidebar-layout'));
const renderGroup=(key,ready,badge)=>renderSidebarPilotGroup({
 key,label:key,active:true,escape:String,chevron:sidebarIcon('chevron'),
 parent:'<a class="nav-link active" aria-current="page" data-global-search-application href="#/'+key+'">'+key+'</a>',
 group:sidebarGroupForApplication(key,ready?{selected:'first',items:[{id:'first',label:'First section',href:'#/'+key+'/first',badge,badgeLabel:'Unread'}]}:null)
});
const initialBody=(key)=>{
 const name=key==='intracom'?'ic-portal__sidebar':'pl-original-sidebar';
 const shell=key==='intracom'?'ic-portal':'pl-original-shell';
 const anchor='<article><h2>Signed content</h2><button type="button">Existing action</button></article>';
 return '<section class="'+shell+'" data-ic-renderer="react-native"><aside class="'+name+'">Local menu</aside>'+anchor+'</section>';
};
let entry, resolveMount, key;
function entryRoot(pilot){
 let markup='<div id="'+key+'-native-host"></div>';
 return pilot?applicationFirstRenderFrame(markup,'test application'):markup;
}
function start(app,{theme,compact=false,folded=false}={}){
 key=app;
 const pilot=key==='project-leads'||key==='intracom';
 document.documentElement.dataset.apsMondayTheme=theme;
 root.innerHTML='<div class="shell'+(compact?' sidebar-user-collapsed':'')+'"><aside class="sidebar aps-sidebar" data-admin-rail data-app-order-scope="fixture">'+
  '<div class="sidebar-brand-wrap"></div><div id="sidebar-navigation-content" class="sidebar-nav-scroll"><nav class="nav-list" aria-label="Primary">'+
  '<div class="side-section" data-app-heading>Applications</div>'+renderGroup(key,!pilot)+'</nav></div></aside>'+
  '<main class="main"><div class="main-content">'+entryRoot(pilot)+'</div></main></div>';
 entry=root.querySelector('[id$="-native-host"]');
 observeApplicationEntry(entry,new Promise(r=>{resolveMount=r;}));
 repaint();
 if(folded&&!owner().hasAttribute('data-apps-folded'))owner().querySelector('[data-app-disclosure]').click();
 return entry;
}
function resolveMenu(badge) {
 patchApplicationSections(owner(),key,renderGroup(key,true,badge));
 repaint();
 revealApplicationEntry(entry);
}
function state(){
 const heading=entry.querySelector('h2');
 const parent=entry.closest('.aps-first-render-content');
 const main=root.querySelector('.main').getBoundingClientRect();
 return {
  pending:frame()?.dataset.appFirstRender==='pending',
  ready:frame()?.dataset.appFirstRender,
  main:main.x,
  width:main.width,
  anchor:heading?.getBoundingClientRect().x??null,
  content:visible(heading),
  side:visible(owner().querySelector('.aps-sidebar-app-sections')),
  local:visible(entry.querySelector('aside')),
  active:owner().querySelector('.aps-sidebar-app-sections [aria-current="page"]')?.getAttribute('href'),
  inaccessible:Boolean(parent?.inert&&parent.getAttribute('aria-hidden')==='true'),
  overflow:document.documentElement.scrollWidth>innerWidth
 };
}
window.harness={
 start, state, resolveMenu,
 mountBody:()=>entry.innerHTML=initialBody(key),
 fail:()=>{entry.textContent='Existing retry surface';resolveMount(false);},
 stale:()=>{const prior=entry;start('inventory',{theme:'dark'});return revealApplicationEntry(prior);},
 identity:()=>[owner(),owner().querySelector('[data-sidebar-app-toggle]'),entry],
 unfold:()=>owner().querySelector('[data-app-disclosure]').click()
};
`;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){
  res.setHeader('content-type','text/html');
  res.setHeader('content-security-policy',"default-src 'self'; style-src 'self'; style-src-attr 'none'");
  res.end(html);return;
 }
 if(path==='/first-render-fixture.js'){res.setHeader('content-type','text/javascript');res.end(fixture);return;}
 try{
  const target=resolve(root,'.'+path);
  if(!target.startsWith(root+sep))throw Error('Invalid fixture path.');
  res.setHeader('content-type',path.endsWith('.css')?'text/css':'text/javascript');
  res.end(await readFile(target));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 let cases=0;
 for(const width of [320,390,768,810,811,980,981,1024,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.waitForFunction(()=>window.harness);
  for(const theme of ['light','dark']){
   for(const app of ['project-leads','intracom']){
    const result=await page.evaluate(async({app,theme})=>{
     const h=window.harness;
     const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     h.start(app,{theme});
     const original=h.identity();
     h.mountBody();
     await paint();
     const before=h.state();
     h.resolveMenu();
     await paint();
     const first=h.state();
     h.resolveMenu('7');
     await paint();
     return {before,first,settled:h.state(),same:original.every((node,index)=>node===h.identity()[index])};
    },{app,theme});
    assert.equal(result.before.pending,true);
    assert.equal(result.before.inaccessible,true);
    assert.equal(result.before.content,false);
    assert.equal(result.before.side,false);
    assert.equal(result.first.content,true);
    assert.equal(result.first.side,width>=981);
    assert.equal(result.first.local,width<=980);
    assert.equal(result.first.active,'#/'+app+'/first');
    assert.equal(result.settled.anchor,result.first.anchor);
    assert.equal(result.settled.main,result.first.main);
    assert.equal(result.settled.width,result.first.width);
    assert.equal(result.before.main,result.first.main);
    assert.equal(result.settled.overflow,false);
    assert.equal(result.same,true);
    cases++;
   }
   for(const app of ['inventory','daily-department-activity']){
    const control=await page.evaluate(({app,theme})=>{
     window.harness.start(app,{theme});window.harness.mountBody();return window.harness.state();
    },{app,theme});
    assert.equal(control.ready,undefined);
    assert.equal(control.content,true);
    cases++;
   }
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>window.harness);
 const outcomes=await page.evaluate(async()=>{
  const h=window.harness;
  h.start('project-leads',{theme:'light',compact:true});h.mountBody();h.resolveMenu();
  const compact=h.state();
  h.start('intracom',{theme:'dark',folded:true});h.mountBody();h.resolveMenu();
  const folded=h.state();
  h.unfold();
  const unfolded=h.state();
  h.start('intracom',{theme:'light'});h.fail();
  await Promise.resolve();
  const error=h.state();
  h.start('project-leads',{theme:'light'});
  return {compact,folded,unfolded,error,rejectedDetached:h.stale()===false};
 });
 assert.equal(outcomes.compact.local,true);
 assert.equal(outcomes.folded.local,true);
 assert.equal(outcomes.unfolded.side,true);
 assert.equal(outcomes.error.ready,'unavailable');
 assert.equal(outcomes.rejectedDetached,true);
 console.log('PLATFORM_INITIAL_RENDER_PASS: '+cases+' route/width/theme cases; badge stability, compact/folded, failure, and detached entry.');
}finally{
 await browser?.close();
 server.close();
}
