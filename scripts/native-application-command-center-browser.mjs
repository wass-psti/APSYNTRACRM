/** CP-ROLE-COMMAND-01 — exercise both real dialog renderers without production data or writes. */
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { renderNativeLocalRoleEditor } from '../frontend/native-application-role-editor.js';
import { renderLocalApplicationAccess } from '../frontend/native-application-access-editor.js';
import { MODULE_ROLE_OPTIONS } from '../frontend/user-role-management.js';

const moduleId='time-tracker', actor='fixture-actor';
const options=MODULE_ROLE_OPTIONS[moduleId];
const users=Array.from({length:40},(_,i)=>({
 id:'fixture-'+i, name:i===0?'Alexandria Example with an Unusually Long Registered Name':'Example Team Member '+String(i+1).padStart(2,'0'),
 email:i===0?'a.very.long.example.address.for.layout.verification@example.invalid':'member'+i+'@example.invalid',
 activeWorkspaceCount:1
}));
users.push({id:actor,name:'Current Actor',activeWorkspaceCount:1},
 {id:'protected',name:'Protected Fixture',protected:true,activeWorkspaceCount:1},
 {id:'unverified',name:'Unverified Workspace Member',email:'unverified@example.invalid'});
const snapshot={
 workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',adminVerified:true,scopedSixAvailable:true,
 users,boards:[],boardAssignments:[],
 moduleAssignments:users.slice(0,36).map((u,i)=>({userId:u.id,moduleId,
 role:options[i%options.length],enabled:i<30,scopedSource:true}))
};
const dialogs=[
 {kind:'role',title:'TimeTracker Attendance — Role Configuration',markup:renderNativeLocalRoleEditor(snapshot,moduleId,actor),field:'role',action:'Save application role',expected:['Assigned members','36','Access granted','30','Access revoked','6','Role editable','36']},
 {kind:'access',title:'TimeTracker Attendance — Access Configuration',markup:renderLocalApplicationAccess(snapshot,moduleId,actor),field:'access',action:'Apply access change',expected:['Granted','30','Not granted','10','Review assignment','0','Unavailable','1']}
];
const shotDir=process.env.COMMAND_CENTER_SCREENSHOTS;
if(shotDir)mkdirSync(shotDir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.abort());
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"><main class="main aps-time-tracker-shell"><div class="main-content"></div></main></div>');
 await page.addStyleTag({content:readFileSync('frontend/apsyntra-styles.bundle.css','utf8')});
 for(const width of [1440,1024,820,768,390,320])for(const theme of ['light','dark'])for(const item of dialogs){
  await page.setViewportSize({width,height:width<=390?700:900});
  await page.evaluate(({item,theme})=>{
   document.documentElement.dataset.apsMondayTheme=theme;
   document.querySelector('.modal-backdrop')?.remove();
   const overlay=document.createElement('div');
   overlay.className='modal-backdrop';
   overlay.innerHTML='<section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><h2 id="modal-title">'+item.title+'</h2><button type="button" class="modal-close" aria-label="Close dialog">×</button></div><form id="modal-form">'+item.markup+'<div class="modal-actions"><button type="button" class="secondary">Cancel</button><button type="submit" class="primary">'+item.action+'</button></div></form></section>';
   document.body.append(overlay);
  },{item,theme});
  const metrics=await page.locator('.rc-command-metric :is(dt,dd)').allTextContents();
  assert.deepEqual(metrics,item.expected,item.kind+' metrics');
  const member=page.locator('select[name="member"]');
  const choice=page.locator('select[name="'+item.field+'"]');
  assert.equal(await page.locator('#modal-form select').count(),2);
  assert.ok(await member.evaluate(el=>el.required));
  assert.ok(await choice.evaluate(el=>el.required));
  assert.equal(await page.getByText('Protected Fixture',{exact:true}).count(),0);
  assert.equal(await page.getByText('Current Actor',{exact:true}).count(),0);
  await member.selectOption('fixture-0');
  await choice.selectOption(item.kind==='role'?options.at(-1):'revoke');
  const pairs=await page.locator('#modal-form').evaluate(el=>[...new FormData(el).entries()]);
  assert.deepEqual(pairs,[['member','fixture-0'],[item.field,item.kind==='role'?options.at(-1):'revoke']]);
  // Return to the top after selection scrolls the inputs into view.
  await page.locator('.aps-app-management-center').evaluate(el=>{el.scrollTop=0});
  const layout=await page.evaluate(()=>{
   const q=s=>document.querySelector(s);
   const rect=s=>{const r=q(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
   const modal=rect('.modal'), actions=rect('.rc-command-actions'), roster=rect('.rc-command-roster'),footer=rect('.modal-actions');
   const statuses=[...document.querySelectorAll('.rc-command-status')].map(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    return {text:el.textContent,lines:range.getClientRects().length,nowrap:getComputedStyle(el).whiteSpace};
   });
   return {modal,actions,roster,footer,statuses,doc:document.documentElement.scrollWidth,
    rosterScrollable:q('.rc-command-table-wrap').scrollHeight>q('.rc-command-table-wrap').clientHeight};
  });
  assert.ok(layout.doc<=width+1,item.kind+' document overflow '+width);
  assert.ok(layout.modal.x>=-1&&layout.modal.right<=width+1,item.kind+' dialog overflow');
  assert.ok(layout.footer.bottom<=layout.modal.bottom+1&&layout.footer.height>=44,item.kind+' footer visibility');
  if(width>760){
   assert.ok(layout.roster.x<layout.actions.x,item.kind+' desktop columns');
   assert.ok(layout.modal.width>=Math.min(width-52,1000),item.kind+' workspace width');
   assert.ok(layout.rosterScrollable,item.kind+' bounded directory');
  }else assert.ok(layout.actions.y<layout.roster.y,item.kind+' mobile action order');
  assert.ok(layout.statuses.every(x=>x.nowrap==='nowrap'&&x.lines===1),item.kind+' broken access label');
  if(shotDir&&[1440,390].includes(width))await page.screenshot({path:shotDir+'/'+item.kind+'-'+theme+'-'+width+'.png'});
  console.log('ROLE_COMMAND_CENTER_PASS',item.kind,width,theme);
 }
 assert.deepEqual(errors,[]);
 console.log('ROLE_COMMAND_CENTER_BROWSER_PASS 24 layouts, form values unchanged');
}finally{await browser.close()}
