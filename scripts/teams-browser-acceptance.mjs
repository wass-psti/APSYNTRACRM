import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {renderTeamsConsole} from '../frontend/teams/teams-ui.js';
import {validateOrganizationalTeamsSnapshot} from '../frontend/teams/teams-client.js';

// Synthetic visual fixture only: no real employee data or live permissions.
const ws='00000000-0000-4000-8000-000000000001';
const actor='00000000-0000-4000-8000-000000000002';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const departments=[
 ['Engineering',16],['Finance',3],['General administration',1],
 ['HR/Admin',3],['Information Technology (IT)',2],['Materials & logistics',5],
 ['Sales & marketing',3]
];
const teams=departments.map(([name,count],idx)=>({
 id:id(idx+10),name,memberCount:count,ownerCount:1,contentCount:idx===4?1:0,
 systemAdminCount:idx===2?1:0,isSystem:idx===2,
 canManage:true,avatarUrl:null,coverUrl:null
}));
const members=[];
const directory=[];
let next=30;
for(const team of teams){
 for(let i=0;i<team.memberCount;i++){
  const userId=id(next++);
  const display=team.name==='Information Technology (IT)'?
   ['Team Owner','IT Specialist'][i]:team.name+' member '+(i+1);
  const item={teamId:team.id,userId,name:display,
    email:('staff'+next+'@example.invalid'),title:i===0?'Team Lead':'Team Specialist',
    isOwner:i===0,systemAdminSource:team.isSystem?'inherited':'none',
    systemAdminExplicit:false,grantedByName:null,grantedAt:null};
  members.push(item);
  directory.push({userId,name:item.name,email:item.email});
 }
}
const snapshot={status:'VERIFIED_TEAMS',workspaceId:ws,actorId:actor,revision:1,
 canManageSystemAdmins:true,teams,members,directory,
 content:[{teamId:teams[4].id,contentType:'board',contentId:id(98),
  name:'Daily Activities',accessLevel:'viewer'}]};
const organizational=validateOrganizationalTeamsSnapshot({
 contract:'apsyntra-organizational-teams-v1',workspaceId:ws,actorId:actor,revision:1,
 teams:[{id:id(120),name:'Cross-functional project',memberCount:2}],
 members:directory.slice(0,2).map(person=>({...person,teamId:id(120)})),
 directory
},{workspaceId:ws,actorId:actor});
const emptyOrganizational=validateOrganizationalTeamsSnapshot({
 contract:'apsyntra-organizational-teams-v1',workspaceId:ws,actorId:actor,revision:1,
 teams:[],members:[],directory
},{workspaceId:ws,actorId:actor});
const browser=await chromium.launch({
 headless:true,executablePath:process.env.CHROME_BIN||undefined,
 args:['--no-sandbox','--disable-gpu']
});
const output=path.resolve('artifacts/teams-console');
fs.mkdirSync(output,{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1728,height:900},deviceScaleFactor:1});
 for(const theme of ['dark','light']){
  const doc='<!doctype html><html><head><meta charset="utf-8">'+
   '<style>body{margin:0;background:#252635;font-family:Inter,Arial,sans-serif}#app{height:100vh}</style>'+
   '</head><body><main id="app">'+renderTeamsConsole({
    snapshot,selectedTeamId:teams[4].id,theme
   })+'</main></body></html>';
  await page.setContent(doc);
  await page.addStyleTag({path:'frontend/teams/teams.css'});
  await page.evaluate(()=>document.fonts.ready);
  const dialog=await page.locator('.teams-dialog').boundingBox();
  const side=await page.locator('.teams-sidebar').boundingBox();
  const cover=await page.locator('.teams-cover').boundingBox();
  assert.ok(dialog&&side&&cover,'Teams modal, sidebar and cover must render');
  assert.ok(dialog.width>1500&&dialog.height>730,'Teams modal should cover nearly the whole desktop');
  assert.ok(side.width>=300&&side.width<=400,'Team navigator should follow reference proportion');
  assert.ok(cover.width>900&&cover.height>=110,'Wide team cover should be present');
  assert.equal(await page.locator('.teams-nav-row').count(),8);
  assert.equal(await page.locator('.teams-table tbody tr').count(),2);
  assert.ok(await page.locator('.teams-owner').count()>0,'Owner crown expected');
  assert.equal(await page.locator('.teams-heading h2').textContent(),'Information Technology (IT)');
  assert.equal(await page.locator('.teams-system-badge').count(),0);
  const dialogTheme=await page.locator('.teams-dialog').getAttribute('data-teams-theme');
  assert.equal(dialogTheme,theme);
  await page.screenshot({path:path.join(output,'teams-'+theme+'.png'),fullPage:true});
  console.log('TEAMS_BROWSER_'+theme.toUpperCase()+'_PASS: '+
    JSON.stringify({dialogWidth:dialog.width,dialogHeight:dialog.height,
     leftPaneWidth:side.width,members:2,teams:7}));
 }
 await page.setViewportSize({width:390,height:844});
 await page.setContent('<!doctype html><html><body style="margin:0">'+
  '<div id="app">'+renderTeamsConsole({snapshot,selectedTeamId:teams[4].id,theme:'dark'})+
  '</div></body></html>');
 await page.addStyleTag({path:'frontend/teams/teams.css'});
 const mobile=await page.locator('.teams-dialog').boundingBox();
 assert.ok(mobile&&mobile.width<=391,'Teams modal should fit mobile width');
 assert.equal(await page.locator('.teams-nav-row').count(),8);
 await page.screenshot({path:path.join(output,'teams-mobile.png'),fullPage:false});
 console.log('TEAMS_BROWSER_MOBILE_PASS');
 for(const width of [320,375,390,768,813,860,861,1024,1280,1728]){
  await page.setViewportSize({width,height:844});
  for(const theme of ['light','dark']){
   for(const fixture of [snapshot,organizational,emptyOrganizational,null]){
    const markup=renderTeamsConsole({snapshot:fixture,selectedTeamId:fixture===emptyOrganizational?null:fixture===organizational?id(120):teams[4].id,theme});
    await page.setContent('<!doctype html><html><body style="margin:0"><div id="app">'+markup+'</div></body></html>');
    await page.addStyleTag({path:'frontend/teams/teams.css'});
    assert.equal(await page.locator('.teams-department-directory').count(),0);
    assert.equal(await page.locator('.teams-table tbody tr').count(),fixture===emptyOrganizational?directory.length:fixture?2:0);
    assert.equal(await page.locator('[data-action="teams-retry"]').count(),fixture?0:1);
    if(fixture===emptyOrganizational){
     assert.equal(await page.locator('[data-action="teams-directory"][aria-current="true"]').count(),1);
     assert.equal(await page.locator('[data-action="teams-directory-add"]').count(),directory.length);
     assert.equal(await page.locator('[data-action="teams-directory-add"]:enabled').count(),0);
    }
    if(fixture===organizational){
     assert.equal(await page.locator('[data-action="teams-create"]').isEnabled(),true);
     assert.equal(await page.locator('[data-tab="content"],[data-action="teams-admin-grant"],[data-action="teams-owner-add"]').count(),0);
    }
    assert.ok(await page.evaluate(()=>{const dialog=document.querySelector('.teams-dialog');const side=dialog.querySelector('.teams-sidebar');const detail=dialog.querySelector('.teams-detail');const rect=dialog.getBoundingClientRect();const close=dialog.querySelector('.teams-close').getBoundingClientRect();return document.documentElement.scrollWidth<=innerWidth+1&&side.scrollWidth<=side.clientWidth+1&&detail.scrollWidth<=detail.clientWidth+1&&rect.top>=-1&&rect.bottom<=innerHeight+1&&close.right<=innerWidth+1;}),'Native Teams shell and sidebar must fit viewport; table scroll remains contained');
   }
  }
 }
 console.log('NATIVE_TEAMS_RESPONSIVE_PASS');
 // Serve only repository modules to the isolated browser, no network or account data.
 const origin='https://teams-fixture.invalid';
 await page.route(origin+'/**',async route=>{
  const name=new URL(route.request().url()).pathname;
  if(name==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div id="app"><div id="teams-route-host"></div></div></body></html>'});
  if(!/^\/frontend\/[\w./-]+\.(?:js|css)$/.test(name)||name.includes('..')||!fs.existsSync('.'+name))return route.abort();
  return route.fulfill({contentType:name.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync('.'+name,'utf8')});
 });
 await page.setViewportSize({width:1440,height:900});await page.goto(origin+'/');
 await page.addStyleTag({path:'frontend/apsyntra-styles.bundle.css'});
 const result=await page.evaluate(async ({ws,actor,directory,teamId})=>{
  const {TeamsController}=await import('/frontend/teams/teams-controller.js');
  const raw=()=>({contract:'apsyntra-organizational-teams-v1',workspaceId:ws,actorId:actor,
   revision,teams:created?[{id:teamId,name:'Fixture team',memberCount:added?1:0}]:[],
   members:added?[{...directory[0],teamId}]:[],directory});
  let revision=1,created=false,added=false,releaseRead=null,hold=false;
  const api={context:async()=>({user_id:actor,workspace_id:ws}),rpc:async(name,args)=>{
   if(name==='apsyntra_teams_snapshot')throw Object.assign(Error('Missing'),{status:404,code:'PGRST202'});
   if(name==='apsyntra_org_teams_snapshot'){
    if(hold)await new Promise(resolve=>{releaseRead=resolve;});
    return raw();
   }
   if(name==='apsyntra_org_teams_change'){
    if(args.p_action==='create')created=true;
    else if(args.p_action==='add_member')added=true;
    else throw Error('Unexpected mutation');
    revision++;hold=true;releaseRead=null;
    return {contract:'apsyntra-organizational-teams-change-v1',workspaceId:ws,actorId:actor,
     state:'committed',action:args.p_action,teamId,revision};
   }
   throw Error('Unexpected operation');
  }};
  let outerCloses=0;
  const c=new TeamsController({api,auth:{isSignedIn:true,userId:actor,getVerifiedUser:async()=>({id:actor})},
   getContext:()=>({user_id:actor,workspace_id:ws}),getBoards:()=>[],onClose:()=>{outerCloses++;}});
  const host=document.querySelector('#teams-route-host');
  c.mount(host);await c.load();
  window.fixtureTeamsController=c;
  const dialog=host.querySelector('.teams-dialog'),field=host.querySelector('#teams-user-search');
  field.focus();field.value='member';field.setSelectionRange(2,2);
  const table=host.querySelector('.teams-table-wrap');table.scrollTop=100;
  const scroll=table.scrollTop;
  let changes=0;const observer=new MutationObserver(records=>{changes+=records.length;});
  observer.observe(host,{childList:true,subtree:true});
  await c.load({background:true});c.mount(host);await Promise.resolve();
  const quiet=changes===0&&host.querySelector('.teams-dialog')===dialog&&document.activeElement===field&&field.selectionStart===2&&table.scrollTop===scroll;
  c.ask('New team','Enter team name','create',{},'<input name="name" value="Fixture team">');
  const input=host.querySelector('input[name="name"]');input.value='Unsaved draft';
  host.querySelector('[data-teams-backdrop]').click();
  if(outerCloses!==0||input.value!=='Unsaved draft'||!input.isConnected)
   throw Error('Teams backdrop dismissed an editor or lost its draft');

  const deferred=await c.load({background:true})===false&&host.querySelector('input[name="name"]')===input&&input.value==='Unsaved draft';
  c.closeDialog();
  const write=c.mutate('create',{name:'Fixture team'});
  for(let attempt=0;attempt<300&&!releaseRead;attempt++)await new Promise(resolve=>setTimeout(resolve,10));
  if(!releaseRead)throw Error('Fixture readback did not reach the controlled gate');
  const retained=host.querySelector('.teams-dialog')===dialog&&host.querySelectorAll('.teams-table tbody tr').length===directory.length&&
   dialog.getAttribute('aria-busy')==='true'&&!host.querySelector('[data-action="teams-retry"]');
  hold=false;releaseRead();await write;
  const committed=host.querySelector('.teams-dialog')===dialog&&host.querySelector('.teams-heading h2').textContent==='Fixture team'&&dialog.getAttribute('aria-busy')==='false';
  const before=changes;await c.load({background:true});await Promise.resolve();
  const noSecondRender=changes===before&&host.querySelector('.teams-dialog')===dialog;
  c.addUsersOpen=true;c.render();
  releaseRead=null;
  const memberWrite=c.mutate('add_member',{teamId,userId:directory[0].userId});
  for(let attempt=0;attempt<300&&!releaseRead;attempt++)await new Promise(resolve=>setTimeout(resolve,10));
  if(!releaseRead)throw Error('Fixture readback did not reach the controlled gate');
  const memberRetained=host.querySelector('.teams-dialog')===dialog&&host.querySelector('.teams-heading h2').textContent==='Fixture team'&&
   dialog.getAttribute('aria-busy')==='true'&&!host.querySelector('[data-action="teams-retry"]');
  hold=false;releaseRead();await memberWrite;
  const memberCommitted=host.querySelector('.teams-dialog')===dialog&&host.querySelectorAll('.teams-table tbody tr').length===1&&dialog.getAttribute('aria-busy')==='false';
  const memberBefore=changes;await c.load({background:true});await Promise.resolve();
  const memberNoSecondRender=changes===memberBefore&&host.querySelector('.teams-dialog')===dialog;
  const setFilter=(id,value)=>{
   const field=host.querySelector(id);
   field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));
  };
  host.querySelector('[data-action="teams-directory"]').click();
  setFilter('#teams-member-filter','unlinked');
  const unlinked=host.querySelectorAll('.teams-table tbody tr').length===directory.length-1;
  setFilter('#teams-sort','desc');
  const sorted=host.querySelector('.teams-name-copy strong').textContent===
   directory.slice(1).sort((a,b)=>b.name.localeCompare(a.name,undefined,{numeric:true}))[0].name;
  setFilter('#teams-member-filter','linked');
  const linked=host.querySelectorAll('.teams-table tbody tr').length===1;
  host.querySelector('[data-action="teams-view-profile"]').click();
  if(!host.querySelector('.teams-profile')?.textContent.includes('Fixture team'))throw Error('Missing profile memberships');
  c.closeDialog();
  host.querySelector('[data-action="teams-reset"]').click();
  if(!unlinked||!linked||!sorted||document.activeElement.id!=='teams-user-search')throw Error('People filter or sort failed');
  observer.disconnect();
  return {quiet,deferred,retained,committed,noSecondRender,memberRetained,memberCommitted,memberNoSecondRender};
 },{ws,actor,directory,teamId:id(120)});
 assert.deepEqual(result,{quiet:true,deferred:true,retained:true,committed:true,noSecondRender:true,
  memberRetained:true,memberCommitted:true,memberNoSecondRender:true});
 console.log('TEAMS_RENDER_STABILITY_PASS: '+JSON.stringify(result));
 // Signed CRM mounts this enhancer globally. Blurring an empty required field
 // must not insert validation feedback between pointerdown and pointerup.
 await page.evaluate(async()=>{
  const {startInputExperience}=await import('/frontend/input-experience.js');
  window.disposeTeamsFixtureInput=startInputExperience(document.body);
  window.teamsFixtureSubmits=0;
  document.addEventListener('submit',event=>{
   if(event.target.matches('[data-teams-confirm]')){event.preventDefault();window.teamsFixtureSubmits++;}
  },true);
 });
 await page.setViewportSize({width:320,height:900});
 const create=page.locator('[data-action="teams-create"]');
 const confirmation=page.locator('.teams-subdialog');
 const cancel=confirmation.locator('[data-teams-cancel]');
 const input=confirmation.locator('input[required]');
 await create.click();
 await input.locator('xpath=following-sibling::*[1][contains(@class,"aps-field-feedback")]').waitFor({state:'attached'});
 assert.equal(await input.evaluate(node=>document.activeElement===node),true);
 const point=await cancel.boundingBox();
 const x=point.x+point.width/2,y=point.y+point.height/2;
 await page.mouse.move(x,y);
 await page.mouse.down();
 const remaining=await page.evaluate(({x,y})=>({
  cancel:!!document.elementFromPoint(x,y)?.closest('[data-teams-cancel]'),
  feedback:!!document.querySelector('.teams-subdialog .aps-field-feedback:not([hidden])'),
 }),{x,y});
 console.log('TEAMS_CANCEL_POINTER_STABILITY: '+JSON.stringify(remaining));
 assert.deepEqual(remaining,{cancel:true,feedback:false});
 await page.mouse.up();
 await confirmation.waitFor({state:'detached'});
 await create.click();
 await confirmation.getByRole('button',{name:'Create',exact:true}).click();
 assert.equal(await confirmation.count(),1);
 assert.equal(await input.evaluate(node=>node.validity.valueMissing),true);
 await confirmation.getByText('This field is required.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.teamsFixtureSubmits),0);
 await input.focus();
 await page.keyboard.press('Tab');
 assert.equal(await cancel.evaluate(node=>document.activeElement===node),true);
 await page.keyboard.press('Enter');
 await confirmation.waitFor({state:'detached'});

 // Actual controller confirmation markup, with the same shared stylesheet used by CRM.
 // Exercise the create entry and the longest existing confirmation labels without submitting.
 let confirmations=0;
 for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(theme=>{const c=window.fixtureTeamsController;c.theme=theme;c.render();},theme);
  for(const [title,submit,danger] of [['New team','Create',false],['Assign department','Save department',false],['Remove team member','Remove member',true],['Delete team','Delete team',true]]){
   if(submit==='Create')await page.locator('[data-action="teams-create"]').click();
   else await page.evaluate(({title,submit,danger})=>window.fixtureTeamsController.ask(title,'Synthetic verification; do not submit.','none',{},'',submit,danger),{title,submit,danger});
   const row=page.locator('.teams-dialog-buttons');
   const controls=await row.evaluate(el=>({
    width:el.clientWidth,scroll:el.scrollWidth,
    buttons:[...el.querySelectorAll('button')].map(button=>{
     const rect=button.getBoundingClientRect(),style=getComputedStyle(button);
     return {label:button.textContent,top:rect.top,width:rect.width,height:rect.height,
      padding:style.paddingInline,fontSize:style.fontSize,fontWeight:style.fontWeight,
      clipped:button.scrollWidth>button.clientWidth+1};
    })
   }));
   assert.equal(controls.buttons.length,2);
   assert.equal(controls.buttons[1].label,submit);
   assert.ok(controls.scroll<=controls.width+1);
   for(const button of controls.buttons){
    assert.equal(button.height,width<=720?44:40);
    assert.equal(button.padding,'12px');
    assert.equal(button.fontSize,'13px');
    assert.equal(button.fontWeight,'650');
    assert.equal(button.clipped,false);
   }
   assert.equal(controls.buttons[0].top,controls.buttons[1].top);
   if(width<=720)assert.equal(controls.buttons[0].width,controls.buttons[1].width);
   await page.locator('[data-teams-cancel]').click();
   assert.equal(await row.count(),0);
   confirmations++;
  }
 }
 assert.equal(confirmations,32);
 await page.evaluate(()=>{window.fixtureTeamsController.unmount();delete window.fixtureTeamsController;});
 console.log('TEAMS_CONFIRMATION_GEOMETRY_PASS: '+confirmations+' cases');
}finally{await browser.close();}
