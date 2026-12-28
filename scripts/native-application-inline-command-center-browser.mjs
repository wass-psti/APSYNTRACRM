/** Exercise the real application tab and inline controller with deterministic signed-contract fixtures. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {MODULE_ROLE_OPTIONS} from '../frontend/user-role-management.js';

const source=readFileSync('frontend/app.js','utf8');
const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const shell=extract("const APPLICATION_ROLE_TABS_TOPBAR_QUERY=", "// The React scene is optional:");
const listener=extract("root.addEventListener('click',event=>{\n const tab=event.target.closest?.('[data-application-role-tab]');", "window.matchMedia?.(APPLICATION_ROLE_TABS_TOPBAR_QUERY)");
const ws='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',actor='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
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
 await page.addStyleTag({content:readFileSync('frontend/apsyntra-styles.bundle.css','utf8')});
 await page.addScriptTag({content:`
 const root=document.querySelector('#app'),TOOL_TRACEABILITY_SECTION='tool-traceability';
 let moduleId='time-tracker', shared=true, data=${JSON.stringify(snapshot)}, writes=[], hold=null, fail=false, reads=0;
 const state={adminVerified:true,context:{user_id:${JSON.stringify(actor)},workspace_id:${JSON.stringify(ws)}},applicationRoleTab:'application',userRoleBusy:false,view:'board'};
 const auth={getVerifiedUser:async()=>{if(hold)await hold.promise;return{id:state.context.user_id};}};
 const db={context:async()=>({user_id:state.context.user_id,workspace_id:state.context.workspace_id})};
 const roleConfig={adminVerified:async()=>state.adminVerified};
 class ApiError extends Error{constructor(message,status){super(message);this.status=status;}}
 const errorMessage=e=>e.message;
 const currentNativeRoleTabModule=()=>moduleId;
 const currentNativeLocalRoleModule=()=>shared?moduleId:null;
 const hasSeparatedNativeAccess=()=>true;
 const nativeRoleApplicationLabel=id=>id==='time-tracker'?'TimeTracker Attendance':id;
 const roleWrite=async x=>{if(fail){throw new ApiError('Fixture validation error',400);}writes.push(x);const row=data.moduleAssignments.find(r=>r.userId===x.userId&&r.moduleId===x.moduleId);Object.assign(row,{role:x.role,enabled:x.enabled,updatedAt:'fixture-v2'});};
 const userRoleManager={snapshot:async()=>{reads++;return structuredClone(data);},mutate:roleWrite,setScopedSixRole:roleWrite,setToolTraceabilityWorkspaceRole:roleWrite,
 setAuxiliaryAccess:async x=>{writes.push(x);const row=data.moduleAssignments.find(r=>r.userId===x.userId&&r.moduleId===x.moduleId);Object.assign(row,{enabled:x.enabled,source:'explicit'});}};
 const render=()=>syncApplicationRoleTabs(root.querySelector('.shell'));
 ${shell}
 ${listener}
 window.fixture={
  reset(id='time-tracker',hasRoles=true,domain=false){
   moduleId=id;shared=hasRoles;state.view=id;state.toolTraceabilityRoleAvailable=domain;state.applicationRoleTabModule=null;state.applicationRoleTab='application';state.userRoleBusy=false;writes=[];reads=0;fail=false;hold=null;
   data=structuredClone(${JSON.stringify(snapshot)});
   if(!hasRoles){data.moduleAssignments=data.users.slice(0,36).map(u=>({userId:u.id,moduleId:id,role:id==='tool-traceability'?'USER':'access-only',enabled:true,source:'explicit',accessOnly:id!=='tool-traceability',updatedAt:'fixture-v1'}));}
   root.innerHTML='<div class="shell"><aside class="sidebar" aria-label="Application navigation"></aside><main class="main"><header class="topbar"><div class="breadcrumb"><strong>Application test</strong></div></header><div class="main-content"><div data-fixture-app>Application content</div></div></main></div>';
   if(domain){const t=document.createElement('div');t.id='tool-traceability-native-host';t.innerHTML='<div class="tool-traceability" data-role-configuration-available="true"></div>';root.querySelector('.main-content').append(t);
    t.firstElementChild.addEventListener('ttr-role-configuration-inline',e=>{if(e.detail.isCurrent()){e.detail.target.textContent='Domain editor mounted';}});}
   render();
  },
  hold(){let resolve;const promise=new Promise(r=>{resolve=r});hold={promise,resolve};},
  release(){hold?.resolve();hold=null;},
  setFail(value){fail=value;},
  result(){return{writes,reads};},
  resync(){render();}
 };
 `});
 for(const width of [1440,1024,820,768,390,320])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:width<=390?780:900});
  await page.evaluate(theme=>{document.documentElement.dataset.apsMondayTheme=theme;fixture.reset();},theme);
  assert.equal(await page.evaluate(()=>fixture.result().reads),0,'no role reads at application launch');
  await page.getByRole('tab',{name:'Role Configuration',exact:true}).click();
  await page.locator('.rc-command-metric').first().waitFor();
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
 // Verify non-shared apps retain a usable access page; tool domain remains distinct.
 for(const [id,domain] of [['chatroom',false],['inventory',false],['intracom',false],['paseo-de-lomboy',false],['daily-department-activity',false],['tool-traceability',true]]){
  await page.evaluate(([id,domain])=>fixture.reset(id,false,domain),[id,domain]);
  await page.getByRole('tab',{name:'Role Configuration',exact:true}).click();
  await page.locator('[data-role-access-tab="access"]').waitFor();
  if(domain)await page.getByText('Domain editor mounted').waitFor();
  await page.locator('[data-role-access-tab="access"]').click();
  await page.locator('[data-role-access-form="access"] button[type="submit"]').waitFor();
 }
 // Test capture before a deliberately delayed signed scope check.
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>fixture.reset());
 await page.getByRole('tab',{name:'Role Configuration',exact:true}).click();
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
 assert.equal(result.writes[0].enabled,true);assert.equal(result.writes[1].enabled,false);
 assert.equal(result.writes[0].role,result.writes[1].role,'access revocation preserves role');
 assert.deepEqual(errors,[]);
 console.log('INLINE_COMMAND_CENTER_PASS: 24 layouts, 6 auxiliary/domain routes, delayed scope and independent saves, zero modal, one initial snapshot, draft retained');
}finally{await browser.close();}
