/** Exercise Teams app-role editors and the remaining in-app permissions tab with deterministic signed-contract fixtures. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {MODULE_ROLE_OPTIONS} from '../frontend/user-role-management.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../frontend/workspace-identity.js';

const source=readFileSync('frontend/app.js','utf8');
const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const shell=extract("const APPLICATION_ROLE_TABS_TOPBAR_QUERY=", "// The React scene is optional:");
const listener=extract("root.addEventListener('click',event=>{\n const tab=event.target.closest?.('[data-application-role-tab]');", "window.matchMedia?.(APPLICATION_ROLE_TABS_TOPBAR_QUERY)");
const ws=WORK_MANAGEMENT_WORKSPACE_ID,actor='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const users=Array.from({length:40},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:i===0?'Alexandria Example with an Unusually Long Registered Name':'Example Member '+(i+1),email:'member'+i+'@example.invalid',activeWorkspaceCount:1}));
users.push({id:actor,name:'Current Actor',activeWorkspaceCount:1},{id:'protected',name:'Protected Fixture',protected:true,activeWorkspaceCount:1});
const moduleId='time-tracker';
const snapshot={workspaceId:ws,adminVerified:true,scopedSixAvailable:true,auxiliaryAccessAvailable:true,toolTraceabilityWorkspaceAvailable:true,users,boards:[],boardAssignments:[],
 moduleAssignments:users.slice(0,36).map((u,i)=>({userId:u.id,moduleId,role:'Employee',enabled:i<30,scopedSource:true,updatedAt:'fixture-v1'}))};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-dev-shm-usage','--no-sandbox']});
const shotDir=process.env.COMMAND_CENTER_SCREENSHOTS;
if(shotDir)mkdirSync(shotDir,{recursive:true});
try{
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://role.fixture')return route.abort();
  if(url.pathname==='/frontend/fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div>'});
  if(!url.pathname.startsWith('/frontend/')||url.pathname.includes('..'))return route.abort();
  try{return route.fulfill({contentType:'text/javascript',body:readFileSync(resolve('.'+url.pathname))});}
  catch{return route.abort();}
 });
 await page.goto('http://role.fixture/frontend/fixture');
 await page.evaluate(async()=>{
  window.fixtureTeamsModules=await import('/frontend/teams-app-roles.js');
  window.fixtureNativeAccess=await import('/frontend/native-access-policy.js');
  window.fixtureManageWorkspace=await import('/frontend/manage-workspace.js');
 });
 await page.addStyleTag({content:readFileSync('frontend/apsyntra-styles.bundle.css','utf8')});
 await page.addScriptTag({content:`
 const root=document.querySelector('#app'),TOOL_TRACEABILITY_SECTION='tool-traceability';
 const {teamsAppRoleModules,renderTeamsAppRolesOverview,renderTeamsAppRolePicker,renderTeamsAppRolesShell}=window.fixtureTeamsModules;
 const {hasSeparatedNativeAccess}=window.fixtureNativeAccess;
 const {renderManageWorkspace}=window.fixtureManageWorkspace;
 const workspacePage={tab:'teams',teamsPage:'app-roles',appRoleModule:''};
 let moduleId='time-tracker', shared=true, data=${JSON.stringify(snapshot)}, writes=[], hold=null, fail=false, reads=0;
 const state={adminVerified:true,context:{user_id:${JSON.stringify(actor)},workspace_id:${JSON.stringify(ws)}},applicationRoleTab:'application',userRoleBusy:false,view:'board'};
 const auth={isSignedIn:true,get userId(){return state.context.user_id;},getVerifiedUser:async()=>{if(hold)await hold.promise;return{id:state.context.user_id};}};
 const db={context:async()=>({user_id:state.context.user_id,workspace_id:state.context.workspace_id})};
 const roleConfig={adminVerified:async()=>state.adminVerified};
 class ApiError extends Error{constructor(message,status){super(message);this.status=status;}}
 const errorMessage=e=>e.message;
 const currentNativeRoleTabModule=()=>state.view==='workspace'?null:moduleId;
 const currentNativeLocalRoleModule=()=>shared&&state.view!=='workspace'?moduleId:null;
 const nativeRoleApplicationLabel=id=>id==='time-tracker'?'TimeTracker Attendance':id;
 const roleWrite=async x=>{if(fail){throw new ApiError('Fixture validation error',400);}writes.push(x);const row=data.moduleAssignments.find(r=>r.userId===x.userId&&r.moduleId===x.moduleId);Object.assign(row,{role:x.role,enabled:x.enabled,updatedAt:'fixture-v2'});};
 const userRoleManager={snapshot:async()=>{reads++;return structuredClone(data);},mutate:roleWrite,setScopedSixRole:roleWrite,setToolTraceabilityWorkspaceRole:roleWrite,
 setAuxiliaryAccess:async x=>{writes.push(x);const row=data.moduleAssignments.find(r=>r.userId===x.userId&&r.moduleId===x.moduleId);Object.assign(row,{enabled:x.enabled,source:'explicit'});}};
 const render=()=>{syncApplicationRoleTabs(root.querySelector('.shell'));syncTeamsAppRoles(root);};
 ${shell}
 ${listener}
 window.fixture={
  reset(id='time-tracker',hasRoles=true,domain=false){
   nativeRolePage?.dispose?.();nativeRolePage=null;
   Object.assign(teamsAppRoles,{host:null,moduleId:null,snapshot:null,query:'',workspaceId:null,modules:[]});workspacePage.appRoleModule='';
   moduleId=id;shared=hasRoles;state.adminVerified=true;state.view=id;state.toolTraceabilityRoleAvailable=domain;state.applicationRoleTabModule=null;state.applicationRoleTab='application';state.userRoleBusy=false;writes=[];reads=0;fail=false;hold=null;
   data=structuredClone(${JSON.stringify(snapshot)});
   if(!hasRoles){data.moduleAssignments=data.users.slice(0,36).map(u=>({userId:u.id,moduleId:id,role:id==='tool-traceability'?'USER':'access-only',enabled:true,source:'explicit',accessOnly:id!=='tool-traceability',updatedAt:'fixture-v1'}));}
   root.innerHTML='<div class="shell apsm-shell apsm-destination-route aps-destination-route"><aside class="sidebar aps-sidebar" aria-label="Application navigation"></aside><main class="main"><header class="topbar"><div class="breadcrumb"><strong>Application test</strong></div></header><div class="main-content"><div data-fixture-app>Application content</div></div></main></div>';
   if(window.matchMedia('(max-width: 810px)').matches){
    const mobileHeader=document.createElement('header');mobileHeader.className='apsm-app-header';mobileHeader.innerHTML='<strong>Manage workspace</strong>';root.querySelector('.shell').prepend(mobileHeader);
   }
   if(domain){const t=document.createElement('div');t.id='tool-traceability-native-host';t.innerHTML='<div class="tool-traceability" data-role-configuration-available="true"></div>';root.querySelector('.main-content').append(t);
    t.firstElementChild.addEventListener('ttr-role-configuration-inline',e=>{if(e.detail.isCurrent()){e.detail.target.textContent='Domain editor mounted';}});}
   render();
  },
  // Use the actual Manage workspace Teams page and persistent role host,
  // rather than reviving the retired in-app tabs in the test.
  openTeams(admin=true){
   state.adminVerified=admin;state.view='workspace';workspacePage.tab='teams';
   const content=root.querySelector('.main-content');
   content.innerHTML=renderManageWorkspace({workspaceName:'Work Management',people:[],tab:'teams',teamsPage:'app-roles',canManageTeams:admin,canManageRoles:admin,actorId:state.context.user_id,actorRole:admin?'admin':'member',appRoles:admin,renderAvatar:()=>''});
   render();
  },
  hold(){let resolve;const promise=new Promise(r=>{resolve=r});hold={promise,resolve};},
  release(){hold?.resolve();hold=null;},
  setFail(value){fail=value;},
  result(){return{writes,reads,assignments:data.moduleAssignments};},
  addMember(){data.users.push({id:"ffffffff-ffff-4fff-8fff-ffffffffffff",name:"Newly Joined Member",email:"joined@example.invalid",activeWorkspaceCount:1});},
  refresh(now){return nativeRolePage?.dispose?.refreshIfDue("poll",now);},
  resync(){render();}
 };
 `});
 const openTeams=async(id='time-tracker')=>{
  await page.evaluate(()=>fixture.openTeams());
  const picker=page.locator('select[data-aps-ws-app-role-module]');
  await picker.waitFor();
  if(await picker.inputValue()!==id)await picker.selectOption(id);
  assert.equal(await picker.inputValue(),id,'selected Teams module is active');
 };
 for(const width of [1440,1024,820,768,390,320])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:width<=390?780:900});
  await page.evaluate(theme=>{document.documentElement.dataset.apsMondayTheme=theme;fixture.reset();},theme);
  assert.equal(await page.evaluate(()=>fixture.result().reads),0,'no role reads at application launch');
  assert.equal(await page.locator('[data-application-role-tabs]').count(),0,'retired local role tab absent');
  await openTeams();
  await page.locator('.rc-command-metric').first().waitFor();
  const teamsTab=page.getByRole('tab',{name:'Teams',exact:true});
  await teamsTab.evaluate(el=>el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'}));
  await teamsTab.focus();
  await page.waitForFunction(()=>{const el=document.querySelector('[data-aps-ws-tab="teams"]');const b=el?.getBoundingClientRect(),nav=el?.parentElement.getBoundingClientRect();return !!b&&document.activeElement===el&&b.left>=nav.left-1&&b.right<=nav.right+1;},{},{timeout:1500});
  assert.equal(await teamsTab.evaluate(el=>{const b=el.getBoundingClientRect(),nav=el.parentElement.getBoundingClientRect();return document.activeElement===el&&b.left>=nav.left-1&&b.right<=nav.right+1;}),true,'workspace Teams tab remains keyboard reachable within local scrolling strip');
  const current=page.getByRole('navigation',{name:'Teams pages'}).getByRole('link',{name:'App Role Configuration'});
  assert.equal(await current.getAttribute('aria-current'),'page','Teams page bar marks the open page');
  assert.equal(await page.locator('.aps-ws-team,.aps-ws-ojt,.aps-ws-roles-table').count(),0,'only one Teams page is shown at a time');
  await page.locator('.aps-ws-app-roles-compare summary').click();
  const search=page.locator('[data-aps-ws-app-roles-search]');
  await search.fill('Example Member 20');
  assert.equal(await page.locator('[data-aps-ws-app-roles-overview] tbody tr').count(),1,'actual central overview search projects matching person only');
  await search.clear();
  assert.equal(await page.locator('[data-aps-ws-app-roles-overview] tbody tr').count(),users.length,'clearing search restores every person');
  await page.locator('.aps-ws-app-roles-compare summary').click();
  assert.equal(await page.evaluate(()=>fixture.result().reads),1,'search never fetches another signed snapshot');
  for(const mode of ['roles','access']){
   if(mode==='access')await page.locator('[data-role-access-tab="access"]').click();
   const panel=page.locator('[data-role-access-panel="'+mode+'"]');
   assert.equal(await panel.isVisible(),true);
   assert.equal(await panel.locator('button[type="submit"]').count(),1);
   const metrics=await panel.locator('.rc-command-metric :is(dt,dd)').allTextContents();
   assert.deepEqual(metrics,mode==='roles'?['Assigned members','36','Access granted','30','Access revoked','6','Role editable','36']:['Granted','30','Not granted','10','Review assignment','0','Unavailable','0']);
   const layout=await panel.evaluate(el=>{
    const a=el.querySelector('.rc-command-actions').getBoundingClientRect(),r=el.querySelector('.rc-command-roster').getBoundingClientRect();
    const metrics=el.querySelector('.rc-command-metrics'),center=el.closest('.rc-inline-center'),s=el.querySelector('.rc-command-status');
    const color=getComputedStyle(el.querySelector('button[type="submit"]'));
    const luminance=value=>{
     const rgb=(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
     return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
    };
    const l=[luminance(color.color),luminance(color.backgroundColor)].sort((a,b)=>b-a);
    const contrast=(l[0]+.05)/(l[1]+.05);

    return {a:{top:a.top,left:a.left,right:a.right},r:{top:r.top,left:r.left,right:r.right},columns:getComputedStyle(metrics).gridTemplateColumns.split(' ').length,centerWidth:center.clientWidth,contrast,bodyOverflow:document.documentElement.scrollWidth>innerWidth+2,nowrap:getComputedStyle(s).whiteSpace,modal:document.querySelectorAll('.modal-backdrop, [aria-modal="true"]').length};
   });
   assert.equal(layout.modal,0);assert.equal(layout.bodyOverflow,false);assert.equal(layout.nowrap,'nowrap');assert.ok(layout.contrast>=4.5,'primary action contrast: '+layout.contrast);
   if(width===1440){assert.equal(layout.columns,4);assert.ok(layout.r.right<=layout.a.left+1);}
   if(width<=390){assert.equal(layout.columns,2);assert.ok(layout.a.top<layout.r.top);}
   if(shotDir&&[1440,390].includes(width))await page.screenshot({path:shotDir+'/inline-'+mode+'-'+theme+'-'+width+'.png',fullPage:false});
  }
  assert.equal(await page.evaluate(()=>fixture.result().reads),1,'one snapshot for both tabs');
 }
 // Exercise real touch gestures on the mobile destination shell, not just resized screenshots.
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 async function swipeFrom(locator,delta){
  const box=await locator.boundingBox();
  assert.ok(box,'visible swipe target');
  const x=Math.round(box.x+Math.min(box.width/2,100)),y=Math.round(box.y+box.height/2);
  assert.ok(y>65&&y<innerHeightForSwipe,'swipe starts within viewport');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=12;i++){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y+delta*i/12)}]});
   await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(300);
 }
 let innerHeightForSwipe=780;
 for(const width of [390,320])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:innerHeightForSwipe});
  await page.evaluate(theme=>{
   document.documentElement.dataset.apsMondayTheme=theme;
   fixture.reset();
   const shell=document.querySelector('.shell');
   shell.classList.add('apsm-shell','apsm-destination-route','aps-destination-route');
   shell.querySelector('.sidebar').classList.add('aps-sidebar');
   shell.querySelector('.main').classList.add('aps-board-shell');
   // Reset already mounts the destination header at the actual mobile breakpoint.
   window.scrollTo(0,0);
  },theme);
  assert.equal(await page.locator('[data-application-role-tabs]').count(),0,'retired local role tab absent');
  await openTeams();
  for(const mode of ['roles','access']){
   if(mode==='access')await page.locator('[data-role-access-tab="access"]').click();
   const panel=page.locator('[data-role-access-panel="'+mode+'"]');
   const name=panel.locator('.rc-command-person strong').nth(2);
   await name.waitFor();
   await name.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const position=()=>name.evaluate(el=>el.getBoundingClientRect().top);
   const before=await position();
   await swipeFrom(name,-180);
   const after=await position();
   console.log('TOUCH_SWIPE',width,theme,mode,before,after,await panel.locator('.rc-command-table-wrap').evaluate(el=>({scroll:el.scrollTop,client:el.clientHeight,height:el.scrollHeight,over:getComputedStyle(el).overscrollBehaviorY,overflow:getComputedStyle(el).overflowY})));
   const scrollStyle=await panel.locator('.rc-command-table-wrap').evaluate(el=>({overflow:getComputedStyle(el).overflowY,overscroll:getComputedStyle(el).overscrollBehaviorY,pan:getComputedStyle(el).touchAction,roster:getComputedStyle(el.closest('.rc-command-roster')).overflowY}));
   assert.deepEqual(scrollStyle,{overflow:'visible',overscroll:'auto',pan:'pan-y pinch-zoom',roster:'clip'},'mobile roster must not create a nested scroll trap');
   assert.ok(before-after>=80,'upward swipe over member name must advance page: '+(before-after));
   const nextName=panel.locator('.rc-command-person strong').nth(5);
   await nextName.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const beforeReverse=await nextName.evaluate(el=>el.getBoundingClientRect().top);
   await swipeFrom(nextName,180);
   const afterReverse=await nextName.evaluate(el=>el.getBoundingClientRect().top);
   assert.ok(afterReverse-beforeReverse>=80,'downward swipe over member name must move page back: '+(afterReverse-beforeReverse));
   const finalName=panel.locator('.rc-command-person strong').last();
   await finalName.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   assert.ok(await finalName.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=57&&r.bottom<=innerHeight;}),'last member remains reachable in viewport');
   assert.equal(await page.evaluate(()=>fixture.result().writes.length),0,'touch scrolling never writes');
  }
  assert.equal(await page.evaluate(()=>fixture.result().reads),1,'touch gestures never reload the roster');
 }
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await cdp.detach();
 // App access for these former local pages now lives in central Teams.
 for(const id of ['chatroom','inventory','intracom','paseo-de-lomboy','daily-department-activity','tool-traceability']){
  await page.evaluate(id=>fixture.reset(id,false,id==='tool-traceability'),id);
  if(id==='tool-traceability'){
   await page.getByRole('tab',{name:'Role permissions',exact:true}).click();
   await page.getByText('Domain editor mounted').waitFor();
   assert.equal(await page.locator('[data-role-access-tab="access"]').count(),0,'local Tool Traceability permissions must not expose central access');
   assert.equal(await page.evaluate(()=>fixture.result().reads),0,'domain-only permissions do not fetch central roles');
  }else{
   assert.equal(await page.locator('[data-application-role-tabs]').count(),0,'former local tab retired: '+id);
   assert.equal(await page.evaluate(()=>fixture.result().reads),0,'no local app role reads: '+id);
  }
  await openTeams(id);
  if(id!=='tool-traceability')assert.equal(await page.locator('[data-role-access-tab="roles"]').count(),0,'access-only module does not render role editing');
  await page.locator('[data-role-access-tab="access"]').waitFor();
  await page.locator('[data-role-access-tab="access"]').click();
  await page.locator('[data-role-access-form="access"] button[type="submit"]').waitFor();
  assert.equal(await page.evaluate(()=>fixture.result().writes.length),0,'read-only central navigation');
 }
 // Non-admins cannot mount the central administration host, even if a slot is injected.
 await page.evaluate(()=>{fixture.reset();fixture.openTeams(false);});
 assert.equal(await page.locator('.aps-ws-app-roles').count(),0);
 assert.equal(await page.evaluate(()=>fixture.result().reads),0);
 await page.evaluate(()=>{const slot=document.createElement('div');slot.dataset.apsWsAppRolesSlot='';document.querySelector('.main-content').append(slot);fixture.resync();});
 assert.equal(await page.locator('.aps-ws-app-roles').count(),0);
 assert.equal(await page.evaluate(()=>fixture.result().reads),0);
 // Tool Traceability has its own existing paginated role RPC, not the shared
 // role writer. Exercise its real controller with a scoped disposable fixture.
 await page.evaluate(async()=>{
  const {createManagement}=await import('/frontend/apps/ToolTraceability/management.js');
  const root=document.querySelector('#app');
  const host=document.createElement('section');
  host.innerHTML='<h2></h2><div data-slot="management-content"></div><p data-slot="management-error"></p><div data-slot="management-actions"></div>';
  root.append(host);
  const controller=new AbortController();
  let memberPage={items:[{user_id:'fixture-member',display_name:'Tool Member',role:'USER',enabled:true,status:'active'}],total:1,cursor:null,capability_matrix:{}};
  let calls=0;
  const management=createManagement({root,inlineTarget:host,inlineActive:()=>true,signal:controller.signal,
   repository:{rolePage:async()=>{calls++;return structuredClone(memberPage);}},isBusy:()=>false,policyAvailable:()=>false});
  await management.roles();
  window.toolRoleFixture={host,management,add(){memberPage.items.push({user_id:'fixture-joined',display_name:'Joined Tool Member',role:null,enabled:false,status:'unassigned'});memberPage.total++;},calls:()=>calls,
   close(){management.dispose();controller.abort();host.remove();}};
 });
 await page.evaluate(()=>{toolRoleFixture.add();const select=toolRoleFixture.host.querySelector('select');select.value='LOGISTICS';});
 assert.equal(await page.evaluate(()=>toolRoleFixture.management.refreshRolesIfIdle()),false,'domain draft retained');
 assert.equal(await page.evaluate(()=>toolRoleFixture.calls()),1);
 await page.evaluate(()=>{toolRoleFixture.host.querySelector('select').value='USER';});
 assert.equal(await page.evaluate(()=>toolRoleFixture.management.refreshRolesIfIdle()),true);
 await page.getByText('Joined Tool Member',{exact:true}).waitFor();
 assert.match(await page.getByText('Joined Tool Member',{exact:true}).locator('..').textContent(),/Unassigned/);
 assert.equal(await page.evaluate(()=>toolRoleFixture.calls()),2,'one scoped domain read, no duplicate refresh');
 await page.evaluate(()=>{toolRoleFixture.host.querySelector('[data-slot="management-content"]').firstElementChild.dataset.retained='yes';});
 assert.equal(await page.evaluate(()=>toolRoleFixture.management.refreshRolesIfIdle()),true);
 assert.equal(await page.evaluate(()=>toolRoleFixture.host.querySelector('[data-slot="management-content"]').firstElementChild.dataset.retained),'yes');
 await page.evaluate(()=>toolRoleFixture.close());
 console.log('TOOL_ROLE_REFRESH_PASS: newly joined member, unchanged DOM, draft preserved');
 // A membership accepted in another session is visible on the next bounded
 // platform reconciliation, without an automatic grant or a discarded draft.
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>fixture.reset());
 await openTeams();
 const joined='ffffffff-ffff-4fff-8fff-ffffffffffff';
 const joiningRole=page.locator('[data-role-access-panel="roles"]');
 const joiningAccess=page.locator('[data-role-access-panel="access"]');
 await joiningRole.locator('.rc-command-metric').first().waitFor();
 await page.evaluate(()=>fixture.addMember());
 assert.equal(await page.evaluate(()=>fixture.refresh(Date.now()+1000)),false,'no early background read');
 await joiningRole.locator('[name=roleMember]').selectOption(users[0].id);
 await joiningRole.locator('[name=roleMember]').blur();
 assert.equal(await page.evaluate(()=>fixture.refresh(Date.now()+120000)),false,'pending draft defers background refresh');
 assert.equal(await joiningRole.locator('[name=roleMember]').inputValue(),users[0].id);
 assert.equal(await page.evaluate(()=>fixture.result().reads),1);
 await joiningRole.locator('[name=roleMember]').selectOption('');
 await joiningRole.locator('[name=roleMember]').blur();
 assert.equal(await page.evaluate(()=>fixture.refresh(Date.now()+120000)),true,'one fresh signed snapshot on bounded reconciliation');
 await joiningRole.getByText('Newly Joined Member',{exact:true}).waitFor();
 const newRoleRow=joiningRole.locator('tr').filter({hasText:'Newly Joined Member'});
 assert.match(await newRoleRow.textContent(),/Unassigned.*Not granted/);
 assert.equal(await joiningRole.locator('[name=roleMember] option[value="'+joined+'"]').count(),0,'no invented role or access');
 await page.locator('[data-role-access-tab="access"]').click();
 await joiningAccess.getByText('Newly Joined Member',{exact:true}).waitFor();
 assert.match(await joiningAccess.locator('tr').filter({hasText:'Newly Joined Member'}).textContent(),/Not granted/);
 assert.equal(await joiningAccess.locator('[name=accessMember] option[value="'+joined+'"]').count(),1);
 assert.equal(await page.evaluate(()=>fixture.result().writes.length),0);
 assert.equal(await page.evaluate(()=>fixture.result().reads),2);
 const accessRoster=joiningAccess.locator('.rc-command-roster');
 await accessRoster.evaluate(el=>el.dataset.retained='yes');
 assert.equal(await page.evaluate(()=>fixture.refresh(Date.now()+240000)),true);
 assert.equal(await accessRoster.getAttribute('data-retained'),'yes','unchanged snapshots retain DOM');
 assert.equal(await page.evaluate(()=>fixture.result().reads),3);
 console.log('MEMBERSHIP_REFRESH_PASS: newly joined member visible without grant, draft retained, no unnecessary reads or DOM replacement');
 // Test capture before a deliberately delayed signed scope check.
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>fixture.reset());
 await openTeams();
 const role=page.locator('[data-role-access-form="roles"]');
 await role.locator('[name=roleMember]').selectOption(users[0].id);
 await role.locator('[name=roleValue]').selectOption(MODULE_ROLE_OPTIONS[moduleId].find(x=>x!=='Employee'));
 await page.evaluate(()=>fixture.hold());
 await role.locator('button[type="submit"]').click();
 await page.locator('[data-role-access-tab="access"]').evaluate(el=>el.click());
 assert.equal(await page.locator('[data-role-access-tab="access"]').isDisabled(),true);
 await page.evaluate(()=>fixture.release());
 await page.getByText('Application role verified; access unchanged.').waitFor();
 assert.equal((await page.evaluate(()=>fixture.result().writes)).length,1);
 await page.locator('[data-role-access-tab="access"]').click();
 const access=page.locator('[data-role-access-form="access"]');
 await access.locator('[name=accessMember]').selectOption(users[0].id);
 await access.locator('[name=accessValue]').selectOption('revoke');
 await page.evaluate(()=>fixture.setFail(true));
 await access.locator('button[type="submit"]').click();
 await page.getByText('Fixture validation error').waitFor();
 assert.equal(await access.locator('button[type="submit"]').textContent(),'Apply access change');
 assert.equal(await access.locator('[name=accessMember]').inputValue(),users[0].id);
 await page.evaluate(()=>fixture.setFail(false));
 await access.locator('button[type="submit"]').click();
 await page.getByText('Application access saved and verified.').waitFor();
 const result=await page.evaluate(()=>fixture.result());
 assert.equal(result.writes.length,2);
 assert.equal(result.writes[0].userId,users[0].id);
 assert.equal(result.writes[1].userId,users[0].id);
 assert.equal(result.assignments.find(row=>row.userId===users[0].id).role,result.writes[0].role);
 assert.equal(result.assignments.find(row=>row.userId===users[1].id).role,'Employee','another member unchanged');
 assert.equal(result.writes[0].enabled,true);assert.equal(result.writes[1].enabled,false);
 assert.equal(result.writes[0].role,result.writes[1].role,'access revocation preserves role');
 assert.deepEqual(errors,[]);
 console.log('INLINE_COMMAND_CENTER_PASS: central Teams 24 layouts, 16 touch swipes, membership refresh, 6 auxiliary/domain routes, non-admin denial, delayed scope and independent saves, zero modal, one initial snapshot, draft retained');
}finally{await browser.close();}
