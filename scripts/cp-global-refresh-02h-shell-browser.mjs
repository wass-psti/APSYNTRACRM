/** Mounted shared-shell fixture with signed-contract avatar and role context.
 * No production endpoint, test account or records are touched. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('frontend');
const app=await readFile(resolve(root,'app.js'),'utf8');
function extract(start,end){
 const from=app.indexOf(start),to=app.indexOf(end,from);
 assert.ok(from>=0&&to>from,`Missing source boundary ${start}`);
 return app.slice(from,to);
}
const indicator=extract('function updatePlatformSyncIndicator(status){','/** Protect active forms');
const tabs=extract('function syncApplicationRoleTabs(shellElement){','// The React scene is optional:');
const placement=extract('const APPLICATION_ROLE_TABS_TOPBAR_QUERY=','// Only the active, signed application page');
const layout=extract('function syncSidebarLayout(){','/** Canonical navigation selection');
const selection=extract('function syncContentSelection(scope=root){','function manageWorkspaceItems(){');
const fixture=`
import {updateExistingApplicationShell} from '/application-shell-dom.js';
import {mountAvatarImages} from '/profile-avatar.js';
import {createSidebarResize} from '/sidebar-resize.js';
import {captureBoardGroupScroll,restoreBoardGroupScroll} from '/board/scroll-state.js';
import {syncTimeTrackerSidebar} from '/time-tracker-ui.js';
const root=document.getElementById('app');
const TOOL_TRACEABILITY_SECTION='tool-traceability';
const state={context:{user_id:'fixture-owner',workspace_id:'fixture-workspace'},applicationRoleTab:'application',ttStandalone:false,view:TOOL_TRACEABILITY_SECTION};
// Tool Traceability retains its signed in-app role permissions tabs. Other
// app role assignments moved to workspace Teams (CP-WS-APP-ROLES-05).
let moduleId=TOOL_TRACEABILITY_SECTION,nativeRolePage=null,sidebarManualCollapsed=false,sidebarMobileOpen=false,selectedNavigation=TOOL_TRACEABILITY_SECTION;
const currentNativeRoleTabModule=()=>moduleId,nativeRoleApplicationLabel=id=>id;
const syncNativeRoleConfigurationPage=()=>{};
const currentSidebarNavigation=()=>selectedNavigation,foldersForCurrent=()=>[],currentContentTree=()=>({tree:[]}),contentCurrentKey=x=>x;
const sidebarResize=createSidebarResize(root);
${indicator}\n${placement}\n${tabs}\n${layout}\n${selection}
const avatarMarkup='<span data-avatar-initials aria-hidden="true">QA</span><img data-avatar-current alt="" hidden />';
const sidebar=()=>'<aside class="aps-sidebar" style="width:260px"><button class="sidebar-layout-toggle">Toggle</button><div class="sidebar-nav-scroll" id="sidebar-navigation-content" style="height:100px;overflow:auto"><div style="height:900px"><a class="nav-link active" aria-current="page" href="#/tool-traceability" data-sidebar-focus="tool-traceability">Tool Traceability</a><a class="nav-link" href="#/settings" data-sidebar-focus="settings">Settings</a><a data-manage-workspace href="#/workspace">Workspace</a></div></div></aside>';
const body='<section><textarea aria-label="Draft">unsaved</textarea><div class="board-group-scroll" style="width:150px;overflow:auto"><table data-group-id="g" style="width:900px"><tr><td>Existing record</td></tr></table></div><div class="tt-application"><div class="tt-navigation" hidden><button role="tab" aria-selected="true">Clock</button></div></div></section>';
root.innerHTML='<div class="shell" style="width:100%;display:flex">'+sidebar()+'<main class="main"><header class="topbar"><div class="breadcrumb"><strong>Tool Traceability</strong></div><button class="aps-sync"><span class="aps-sync-caption"></span></button><a class="top-avatar" href="#/settings">'+avatarMarkup+'</a></header><div class="main-content">'+body+'</div></main></div>';
const shell=root.querySelector('.shell');
let signature='same',crumb='Tool Traceability',initials='QA',path='first';
let signedUrls=0;
const client={signedUrl:async(p,id)=>{if(id!=='fixture-owner')throw Error('wrong scope');signedUrls++;return '/avatar.svg?'+p;}};
const status={phase:'synchronized',transport:'realtime',lastSyncAt:Date.UTC(2026,11,28,7),detail:'verified'};
async function update({nextSignature=signature,preserve=true}={}){
 const positions=captureBoardGroupScroll(shell.querySelector('.main-content'));
 updateExistingApplicationShell({existing:shell,renderedSidebarSignature:signature,sidebarSignature:nextSignature,renderSidebar:sidebar,selectedNavigation,breadcrumb:crumb,avatarMarkup,avatarInitials:initials,body,preserveContent:preserve});
 signature=nextSignature;
 restoreBoardGroupScroll(shell.querySelector('.main-content'),positions);
 syncContentSelection(shell);syncApplicationRoleTabs(shell);syncSidebarLayout();updatePlatformSyncIndicator(status);
 await mountAvatarImages(root,client,path,'fixture-owner');
}
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r));
await update();await nextFrame();
const draft=root.querySelector('textarea');draft.focus();draft.setSelectionRange(2,5);
const scroller=shell.querySelector('.sidebar-nav-scroll'),group=shell.querySelector('.board-group-scroll');scroller.scrollTop=90;group.scrollLeft=110;
const img=shell.querySelector('img[data-avatar-current]'),tabsBefore=[...shell.querySelectorAll('button[data-application-role-tab]')];
if(tabsBefore.length!==2)throw Error('Expected both Tool Traceability navigation tabs');
const writes={vertical:0,horizontal:0};
for(const [node,key,counter] of [[scroller,'scrollTop','vertical'],[group,'scrollLeft','horizontal']]){
 const descriptor=Object.getOwnPropertyDescriptor(Element.prototype,key);
 Object.defineProperty(node,key,{get(){return descriptor.get.call(this)},set(v){writes[counter]++;descriptor.set.call(this,v)}});
}
const record=[];const observer=new MutationObserver(records=>record.push(...records));observer.observe(shell,{subtree:true,childList:true,attributes:true,characterData:true});
let samples=[];draft.addEventListener('input',()=>{const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>samples.push(performance.now()-start)));});
window.harness={initialTabs(){return tabsBefore.map(node=>({module:node.dataset.moduleId,tab:node.dataset.applicationRoleTab,selected:node.getAttribute('aria-selected')}));},async tick(){await update();await nextFrame();},result(){return {mutations:record.length,details:record.slice(0,12).map(x=>[x.type,x.target.nodeName,x.attributeName]),writes,signedUrls,photo:img===shell.querySelector('img[data-avatar-current]')&&!img.hidden,tabIdentity:tabsBefore.length===2&&shell.querySelectorAll('button[data-application-role-tab]').length===2&&tabsBefore.every((node,i)=>node===shell.querySelectorAll('button[data-application-role-tab]')[i]),draftIdentity:draft===shell.querySelector('textarea'),focus:document.activeElement===draft,scroll:scroller.scrollTop,groupScroll:group.scrollLeft,draft:draft.value,samples};},async changed(){observer.disconnect(); selectedNavigation='settings';crumb='Settings';initials='LX';path='second';state.applicationRoleTab='roles';await update();const roles=shell.querySelector('button[data-application-role-tab="roles"]');if(!roles)throw Error('Missing Tool Traceability role permissions tab');roles.focus();await update();const r={active:shell.querySelector('a.nav-link[aria-current="page"]')?.getAttribute('href'),crumb:shell.querySelector('.breadcrumb strong').textContent,initials:shell.querySelector('[data-avatar-initials]').textContent,photo:img===shell.querySelector('img[data-avatar-current]')&&img.src.endsWith('?second'),signedUrls,role:roles.getAttribute('aria-selected'),roleFocused:document.activeElement===roles,roleIdentity:tabsBefore[1]===roles};path=null;await update();const oldSrc=img.getAttribute('src');const afterRemoval=[];const clearObserver=new MutationObserver(records=>afterRemoval.push(...records));clearObserver.observe(shell,{subtree:true,childList:true,attributes:true,characterData:true});await update();await nextFrame();clearObserver.disconnect();return {...r,afterRemovalMutations:afterRemoval.length,removed:img.hidden&&oldSrc===null&&img.getAttribute('src')===null&&!shell.querySelector('[data-avatar-initials]').hidden,afterRemovalSignedUrls:signedUrls};},async retiredTradeLink(){moduleId='tradelink';state.view='tradelink';await update();await nextFrame();return {tabs:shell.querySelectorAll('[data-application-role-tabs]').length,rolePanel:shell.querySelectorAll('[data-application-role-panel="roles"]').length,contentVisible:!shell.querySelector('.main-content').hidden,roleTab:state.applicationRoleTab,draftIdentity:draft===shell.querySelector('textarea')};}};
`;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script type="module" src="/fixture.js"></script>');return;}
 if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(fixture);return;}
 if(path==='/avatar.svg'){res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="blue"/></svg>');return;}
 try{const file=resolve(root,'.'+path);if(!file.startsWith(root+sep)||!path.endsWith('.js'))throw Error('not found');res.setHeader('Content-Type','text/javascript');res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800},colorScheme:theme,isMobile:width===390,hasTouch:width===390});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.harness);
  assert.deepEqual(await page.evaluate(()=>window.harness.initialTabs()),[{module:'tool-traceability',tab:'application',selected:'true'},{module:'tool-traceability',tab:'roles',selected:'false'}]);
  const requestsBefore=requests.length;
  for(let i=0;i<20;i++){await page.keyboard.type('x');await page.evaluate(()=>window.harness.tick());}
  await page.waitForFunction(()=>window.harness.result().samples.length===20);
  const r=await page.evaluate(()=>window.harness.result());
  assert.equal(r.mutations,0,JSON.stringify(r.details));assert.deepEqual(r.writes,{vertical:0,horizontal:0});
  assert.equal(requests.length-requestsBefore,0);assert.equal(r.signedUrls,1);assert.ok(r.photo&&r.tabIdentity&&r.draftIdentity&&r.focus);assert.equal(r.scroll,90);assert.equal(r.groupScroll,110);
  assert.equal(r.draft,'un'+'x'.repeat(20)+'ed');
  const sorted=r.samples.sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1];assert.ok(p95<50,`p95 ${p95}ms`);
  const changed=await page.evaluate(()=>window.harness.changed());
  assert.deepEqual(changed,{active:'#/settings',crumb:'Settings',initials:'LX',photo:true,signedUrls:2,role:'true',roleFocused:true,roleIdentity:true,afterRemovalMutations:0,removed:true,afterRemovalSignedUrls:2});
  const retiredTradeLink=await page.evaluate(()=>window.harness.retiredTradeLink());
  assert.deepEqual(retiredTradeLink,{tabs:0,rolePanel:0,contentVisible:true,roleTab:'application',draftIdentity:true});
  assert.deepEqual(errors,[]);console.log('GLOBAL_REFRESH_02H_SHELL_PASS '+JSON.stringify({width,theme,cycles:20,mutations:r.mutations,scrollAssignments:r.writes,newRequests:0,p95Ms:p95,changed,retiredTradeLink}));await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
