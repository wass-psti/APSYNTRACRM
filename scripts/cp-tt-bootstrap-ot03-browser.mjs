/** Isolated signed browser acceptance for the real TimeTracker OT renderer and RPCs. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const repoRoot=resolve(import.meta.dirname,'..');
// CP-TT-OT-ROW-MENU-01: row actions sit in a "More actions" menu; open it before clicking.
async function openOtRowMenu(card) {
  const trigger = card.locator('.tt-ot-row-menu-trigger');
  if (await trigger.count()) {
    await trigger.click();
    await card.locator('.tt-ot-row-menu-panel').waitFor({ state: 'visible' });
  }
}

const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Isolated signed OT acceptance</title></head><body><main id="ot-root"></main><script type="module">
import {renderTimeTrackerOvertime,updateTimeTrackerOvertimePreview,updateTimeTrackerManualOtPreview,timeTrackerOtWeekOffsetForDate} from '/frontend/time-tracker-overtime.js';

window.renderSignedOt=(rows,access,status='Submitted',targetId)=>{const now=new Date();const target=rows.find(row=>row.id===targetId);if(targetId&&!target)throw Error('Signed snapshot missing target OT fixture');const weekOffset=target?timeTrackerOtWeekOffsetForDate(target.date,now):0;document.getElementById('ot-root').innerHTML=renderTimeTrackerOvertime({requests:rows,access,filters:{status,weekOffset},now});};
window.renderDurationForm=access=>{document.getElementById('ot-root').innerHTML=renderTimeTrackerOvertime({requests:[],access,modalOpen:true,now:new Date()});};
window.renderManualDurationForm=access=>{document.getElementById('ot-root').innerHTML=renderTimeTrackerOvertime({requests:[],access,modalOpen:'manual',now:new Date()});};
window.updateDurationPreview=form=>updateTimeTrackerOvertimePreview(form);\nwindow.updateManualDurationPreview=form=>updateTimeTrackerManualOtPreview(form);
window.__otBrowserReady=true;
</script></body></html>`;
const allowedModules=new Set([
 '/frontend/time-tracker-overtime.js',
 '/frontend/time-tracker-duration-format.js',
 '/frontend/time-tracker-time-format.js',
 '/frontend/member-avatars.js',
 '/frontend/profile-avatar.js',
 '/frontend/board/collaboration/people.js',
 '/frontend/data.js','/frontend/board/status-view-projection.js',
 '/frontend/session.js',
 '/frontend/native-application-access.js',
 '/frontend/config.js',
 '/frontend/vendor/supabase-auth.js',
 '/frontend/auth/failure-classification.js',
 '/frontend/auth/password-policy.js',
 '/frontend/workspace-identity.js',
 '/frontend/workspace-application-ownership.js',
 '/frontend/apps/ProjectLeads/registration.js',
 '/frontend/dda-release.js',
 '/frontend/employee-evaluation-route.js',
 '/frontend/chatroom-route.js',
 '/frontend/board/services/manifest.js'
]);

// The filed/decided timestamps under the names (CP-TT-OT-UI-02) are not OT clock ranges.
const rowTextWithoutTimestamps=card=>card.evaluate(row=>{
 const stamps=[...row.querySelectorAll('.tt-ot-filed,.tt-ot-decided')];
 stamps.forEach(node=>{node.dataset.ttPrevDisplay=node.style.display;node.style.display='none';});
 const text=row.innerText;
 stamps.forEach(node=>{node.style.display=node.dataset.ttPrevDisplay;delete node.dataset.ttPrevDisplay;});
 return text;});
export async function runSignedOtBrowserAcceptance({restUrl,bootstrap,worker,admin,hr,board,selfPending,workerPending,durationRequest,hrOwnRequest,bootstrapDurationRequest,bootstrapManualDurationRequest,bootstrapOtherManualDurationRequest,overnightEmployeeRequest,overnightManualRequest,overnightDate,overnightStart,overnightEnd,worker2}){
 let browser;
 const server=createServer(async(req,res)=>{
  try{
   const pathname=new URL(req.url,'http://127.0.0.1').pathname;
   if(pathname==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);return;
   }
   if(allowedModules.has(pathname)){
    const file=resolve(repoRoot,'.'+pathname);
    res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
    res.end(readFileSync(file));return;
   }
   if(['/rpc/timetracker_ot_snapshot','/rpc/timetracker_ot_decide','/rpc/timetracker_ot_decide_duration','/rpc/timetracker_ot_decide_manual_duration'].includes(pathname)&&req.method==='POST'){
    // Proxy only the exact disposable OT RPC endpoints, never an arbitrary URL.
    const chunks=[];
    for await(const chunk of req){chunks.push(chunk);if(Buffer.concat(chunks).length>4096)throw Error('Request too large');}
    const result=await fetch(restUrl+pathname,{
     method:'POST',headers:{'Content-Type':'application/json',
      Authorization:req.headers.authorization||''},body:Buffer.concat(chunks),
     signal:AbortSignal.timeout(8000)});
    res.writeHead(result.status,{'Content-Type':'application/json'});
    res.end(await result.text());return;
   }
   res.writeHead(404);res.end('Not found');
  }catch{res.writeHead(500);res.end('Isolated browser handler failed');}
 });
 try{
  await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done);});
  const base=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,executablePath:
   process.platform==='darwin'?'/Applications/Chromium.app/Contents/MacOS/Chromium':chromium.executablePath()});
  const ctxA=await browser.newContext(),ctxB=await browser.newContext(),ctxH=await browser.newContext();
  const adminPage=await ctxA.newPage(),workerPage=await ctxB.newPage(),hrPage=await ctxH.newPage();
  const errors=[];
  for(const page of [adminPage,workerPage,hrPage]){
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base,{waitUntil:'load'});
   await page.waitForFunction(()=>window.__otBrowserReady===true).catch(error=>{throw Error('Signed OT renderer did not load: '+errors.join('; '),{cause:error});});
  }
  async function load(page,actor,status='Submitted',moduleRole='Employee',targetId=null){
   return page.evaluate(async({token,board,userId,status,moduleRole,targetId})=>{
    const response=await fetch('/rpc/timetracker_ot_snapshot',{
     method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:JSON.stringify({p_board_id:board})});
    if(!response.ok)throw Error('Signed browser OT snapshot HTTP '+response.status);
    const snapshot=await response.json();
    if(snapshot.actorId!==userId)throw Error('Signed browser actor mismatch');
    window.renderSignedOt(snapshot.rows,{userId,
     bootstrapApprover:snapshot.bootstrapApprover,manualOtManager:snapshot.manualOtManager,
     otContractActive:true,durationOtContractActive:snapshot.durationOtContract==='tt-duration-ot-1',
     durationOtHrApprover:snapshot.durationOtHrApprover===true,
     durationOtApprover:snapshot.durationOtApprover===true,moduleRole},status,targetId);
    return snapshot;
   },{token:actor.token,board,userId:actor.id,status,moduleRole,targetId});
  }
  const employeeOvernightSnapshot=await load(workerPage,worker,'Approved','Employee',overnightEmployeeRequest.id);
  const employeeOvernightRow=employeeOvernightSnapshot.rows.find(row=>row.id===overnightEmployeeRequest.id);
  assert.ok(employeeOvernightRow,'Signed employee snapshot includes the overnight request');
  assert.equal(employeeOvernightRow.date,overnightDate,'Original employee overtime date is retained');
  assert.equal(employeeOvernightRow.durationMinutes,240,'Signed employee snapshot reports four hours');
  assert.equal(Date.parse(employeeOvernightRow.intervalStartAt),Date.parse(overnightStart));
  assert.equal(Date.parse(employeeOvernightRow.intervalEndAt),Date.parse(overnightEnd));
  const manualOvernightSnapshot=await load(adminPage,admin,'Submitted','System Admin',overnightManualRequest.id);
  const manualOvernightRow=manualOvernightSnapshot.rows.find(row=>row.id===overnightManualRequest.id);
  assert.ok(manualOvernightRow,'Signed administrator snapshot includes the manual overnight request');
  assert.equal(manualOvernightRow.date,overnightDate);
  assert.equal(manualOvernightRow.durationMinutes,240);
  assert.equal(Date.parse(manualOvernightRow.intervalStartAt),Date.parse(overnightStart));
  assert.equal(Date.parse(manualOvernightRow.intervalEndAt),Date.parse(overnightEnd));

  await workerPage.evaluate(userId=>window.renderDurationForm({
   userId,otContractActive:true,durationOtContractActive:true,moduleRole:'Employee'
  }),worker.id);
  const employeeWorkDate=await workerPage.locator('#tt-ot-date').getAttribute('min');
  await workerPage.locator('#tt-ot-date').fill(employeeWorkDate);
  await workerPage.locator('#tt-ot-duration-hours').fill('4');
  await workerPage.evaluate(()=>window.updateDurationPreview(document.querySelector('#tt-ot-form')));
  assert.equal(await workerPage.locator('#tt-ot-duration-hours').inputValue(),'4',
   'Employee Requested overtime (hours) displays four hours across midnight');

  await adminPage.evaluate(({adminId,workerId})=>window.renderManualDurationForm({
   userId:adminId,otContractActive:true,durationOtContractActive:true,
   manualOtManager:true,moduleRole:'System Admin',
   overviewDirectory:[{id:workerId,status:'active',display_name:'Worker'}]
  }),{adminId:admin.id,workerId:worker2.id});
  const manualWorkDate=await adminPage.locator('#tt-ot-manual-date').getAttribute('max');
  await adminPage.locator('#tt-ot-manual-date').fill(manualWorkDate);
  await adminPage.locator('#tt-ot-manual-duration-hours').fill('4');
  await adminPage.evaluate(()=>window.updateManualDurationPreview(document.querySelector('#tt-ot-manual-form')));
  assert.equal(await adminPage.locator('#tt-ot-manual-duration-hours').inputValue(),'4',
   'Administrative Requested overtime (hours) displays four hours across midnight');
  // CP-TT-OT-UI-02: no placement field; both forms show the paid (final) hours.
  assert.equal(await workerPage.locator('#tt-ot-placement,[data-tt-ot-placement-preview]').count(),0);
  assert.equal(await adminPage.locator('#tt-ot-manual-placement,[data-tt-ot-placement-preview]').count(),0);
  assert.match(await workerPage.locator('#tt-ot-form [data-tt-ot-paid]').innerText(),/3 hr 30 min/);
  assert.match(await adminPage.locator('#tt-ot-manual-form [data-tt-ot-paid]').innerText(),/3 hr 30 min/);
  console.log('REAL_CHROMIUM_SIGNED_OVERNIGHT_EMPLOYEE_AND_MANUAL_FORM_ACCEPTANCE_PASS');

  const original=await load(adminPage,bootstrap,'Submitted','System Admin',selfPending.id);
  assert.ok(original.rows.some(r=>r.id===selfPending.id));
  const selfCard=adminPage.locator(`[data-request-id="${selfPending.id}"]`);
  await selfCard.waitFor({state:'visible'});
  assert.equal(await selfCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await selfCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await selfCard.locator('[data-action="tt-ot-approve"]').count(),1);
  assert.equal(await selfCard.locator('[data-action="tt-ot-reject"]').count(),1);
  await adminPage.evaluate(({token,board,durationId,manualDurationId,otherManualDurationId})=>{
   document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-action="tt-ot-approve"], [data-action="tt-ot-reject"]');
    if(!button)return;
    const decision=button.dataset.action==='tt-ot-approve'?'Approved':'Rejected';
    const endpoint=button.dataset.id===durationId?'timetracker_ot_decide_duration':
     button.dataset.id===manualDurationId||button.dataset.id===otherManualDurationId?
      'timetracker_ot_decide_manual_duration':'timetracker_ot_decide';
    const response=await fetch('/rpc/'+endpoint,{
     method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:JSON.stringify({p_board_id:board,p_request_id:button.dataset.id,p_decision:decision})});
    window.__otLastDecision={status:response.status,result:await response.json()};
   });
  },{token:bootstrap.token,board,durationId:bootstrapDurationRequest.id,
   manualDurationId:bootstrapManualDurationRequest.id,
   otherManualDurationId:bootstrapOtherManualDurationRequest.id});
  await openOtRowMenu(selfCard);
  await selfCard.locator('[data-action="tt-ot-approve"]').click();
  await adminPage.waitForFunction(()=>window.__otLastDecision?.status===200);
  assert.equal((await adminPage.evaluate(()=>window.__otLastDecision.result)).status,'Approved');
  const refreshed=await load(adminPage,bootstrap,'Submitted','System Admin');
  assert.equal(refreshed.rows.find(r=>r.id===selfPending.id).status,'Approved');

  const ownDurationRow=original.rows.find(r=>r.id===bootstrapDurationRequest.id);
  assert.equal(ownDurationRow?.canReviewOt,true,'Bootstrap snapshot exposes own duration review capability');
  assert.equal(ownDurationRow?.canReviewDuration,true,'Bootstrap snapshot exposes own duration-specific capability');
  await load(adminPage,bootstrap,'Submitted','System Admin',bootstrapDurationRequest.id);
  const ownDurationCard=adminPage.locator(`[data-request-id="${bootstrapDurationRequest.id}"]`);
  await ownDurationCard.waitFor({state:'visible'});
  assert.equal(await ownDurationCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await ownDurationCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await ownDurationCard.locator('[data-action="tt-ot-approve"]').count(),1);
  assert.equal(await ownDurationCard.locator('[data-action="tt-ot-reject"]').count(),1);
  await openOtRowMenu(ownDurationCard);
  await ownDurationCard.locator('[data-action="tt-ot-approve"]').click();
  await adminPage.waitForFunction(id=>window.__otLastDecision?.result?.id===id,bootstrapDurationRequest.id);
  const ownDurationDecision=await adminPage.evaluate(()=>window.__otLastDecision.result);
  assert.equal(ownDurationDecision.status,'Approved');
  assert.equal(ownDurationDecision.decidedBy,bootstrap.id);
  const approvedSelfDuration=await load(adminPage,bootstrap,'Approved','System Admin');
  assert.equal(approvedSelfDuration.rows.find(r=>r.id===bootstrapDurationRequest.id).status,'Approved');
  assert.equal(approvedSelfDuration.rows.find(r=>r.id===bootstrapDurationRequest.id).decidedBy,bootstrap.id);

  await load(adminPage,bootstrap,'Submitted','System Admin',bootstrapManualDurationRequest.id);
  const ownManualRow=original.rows.find(r=>r.id===bootstrapManualDurationRequest.id);
  assert.equal(ownManualRow?.canReviewOt,true,'Bootstrap snapshot exposes own manual-duration review capability');
  assert.equal(ownManualRow?.canReviewDuration,true,'Bootstrap snapshot exposes own manual-duration capability');
  const ownManualCard=adminPage.locator(`[data-request-id="${bootstrapManualDurationRequest.id}"]`);
  await ownManualCard.waitFor({state:'visible'});
  assert.equal(await ownManualCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await ownManualCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await ownManualCard.locator('[data-action="tt-ot-approve"]').count(),1);
  assert.equal(await ownManualCard.locator('[data-action="tt-ot-reject"]').count(),1);
  await openOtRowMenu(ownManualCard);
  await ownManualCard.locator('[data-action="tt-ot-reject"]').click();
  await adminPage.waitForFunction(id=>window.__otLastDecision?.result?.id===id,bootstrapManualDurationRequest.id);
  const ownManualDecision=await adminPage.evaluate(()=>window.__otLastDecision.result);
  assert.equal(ownManualDecision.status,'Rejected');
  assert.equal(ownManualDecision.decidedBy,bootstrap.id);
  const rejectedSelfManual=await load(adminPage,bootstrap,'Rejected','System Admin');
  assert.equal(rejectedSelfManual.rows.find(r=>r.id===bootstrapManualDurationRequest.id).status,'Rejected');
  assert.equal(rejectedSelfManual.rows.find(r=>r.id===bootstrapManualDurationRequest.id).decidedBy,bootstrap.id);

  const pendingOtherManual=await load(adminPage,bootstrap,'Submitted','System Admin',bootstrapOtherManualDurationRequest.id);
  const otherManualRow=pendingOtherManual.rows.find(r=>r.id===bootstrapOtherManualDurationRequest.id);
  assert.ok(otherManualRow,'Bootstrap snapshot includes another employee manual-duration request');
  assert.equal(otherManualRow.ownerId,'cloud:'+worker.id);
  assert.equal(otherManualRow.canReviewOt,true);
  assert.equal(otherManualRow.canReviewDuration,true);
  const otherManualCard=adminPage.locator(`[data-request-id="${bootstrapOtherManualDurationRequest.id}"]`);
  await otherManualCard.waitFor({state:'visible'});
  assert.equal(await otherManualCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await otherManualCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await otherManualCard.locator('[data-action="tt-ot-approve"]').count(),1);
  await openOtRowMenu(otherManualCard);
  await otherManualCard.locator('[data-action="tt-ot-approve"]').click();
  await adminPage.waitForFunction(id=>window.__otLastDecision?.result?.id===id,bootstrapOtherManualDurationRequest.id);
  const otherManualDecision=await adminPage.evaluate(()=>window.__otLastDecision.result);
  assert.equal(otherManualDecision.status,'Approved');
  assert.equal(otherManualDecision.decidedBy,bootstrap.id);
  const approvedOtherManual=await load(adminPage,bootstrap,'Approved','System Admin');
  assert.equal(approvedOtherManual.rows.find(r=>r.id===bootstrapOtherManualDurationRequest.id).status,'Approved');
  assert.equal(approvedOtherManual.rows.find(r=>r.id===bootstrapOtherManualDurationRequest.id).decidedBy,bootstrap.id);

  await load(adminPage,bootstrap,'Submitted','System Admin',workerPending.id);
  const pendingCard=adminPage.locator(`[data-request-id="${workerPending.id}"]`);
  await pendingCard.waitFor({state:'visible'});
  assert.equal(await pendingCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await pendingCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.doesNotMatch(await rowTextWithoutTimestamps(pendingCard),/\b\d{1,2}:\d{2}\b/,
   'legacy OT review rows show hours, never clock-time ranges');
  assert.match(await pendingCard.locator('.tt-ot-filed').innerText(),/^Filed /);
  await openOtRowMenu(pendingCard);
  await pendingCard.locator('[data-action="tt-ot-reject"]').click();
  await adminPage.waitForFunction(id=>window.__otLastDecision?.result?.id===id,workerPending.id);
  assert.equal((await adminPage.evaluate(()=>window.__otLastDecision.result)).status,'Rejected');
  await load(workerPage,worker,'Rejected','Employee',workerPending.id);
  const ownCard=workerPage.locator(`[data-request-id="${workerPending.id}"]`);
  await ownCard.waitFor({state:'visible'});
  assert.equal(await ownCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await ownCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await ownCard.locator('.tt-ot-pill').innerText(),'Rejected');
  assert.equal(await workerPage.locator('[data-action="tt-ot-approve"]').count(),0);
  await adminPage.reload();
  await adminPage.waitForFunction(()=>window.__otBrowserReady===true);
  const afterReload=await load(adminPage,bootstrap,'Submitted','System Admin');
  assert.equal(afterReload.rows.find(r=>r.id===workerPending.id).status,'Rejected');
  // Exercise the interval-based employee and manual forms in real Chromium.
  await workerPage.evaluate(({userId})=>window.renderDurationForm({
   userId,moduleRole:'Employee',otContractActive:true,
   durationOtContractActive:true,durationOtHrApprover:false
  }),{userId:worker.id});
  const hours=workerPage.locator('#tt-ot-duration-hours');
  assert.equal(await hours.count(),1);
  assert.equal(await workerPage.locator('#tt-ot-start,#tt-ot-end').count(),0);
  await hours.fill('4');
  await workerPage.locator('#tt-ot-reason').fill('Additional engineering inspection work');
  await adminPage.evaluate(({workerId})=>window.renderManualDurationForm({
   userId:'platform-admin',moduleRole:'System Admin',manualOtManager:true,
   otContractActive:true,durationOtContractActive:true,
   overviewDirectory:[{id:workerId,status:'active',display_name:'Worker One'}]
  }),{workerId:worker.id});
  assert.equal(await adminPage.locator('#tt-ot-manual-duration-hours').count(),1);
  assert.equal(await adminPage.locator('#tt-ot-manual-start,#tt-ot-manual-end').count(),0);
  await adminPage.locator('#tt-ot-manual-duration-hours').fill('4');
  await workerPage.evaluate(()=>window.updateDurationPreview(document.querySelector('#tt-ot-form')));
  await adminPage.evaluate(()=>window.updateManualDurationPreview(document.querySelector('#tt-ot-manual-form')));
  assert.equal(await hours.inputValue(),'4');
  assert.equal(await workerPage.locator('[data-tt-ot-duration-value]').innerText(),'4 hr 00 min');
  assert.equal(await adminPage.locator('#tt-ot-manual-duration-hours').inputValue(),'4');
  assert.match(await adminPage.locator('[data-tt-ot-manual-duration]').innerText(),/4h/);

  // The real signed HR snapshot alone exposes duration approval controls.
  const hrSnapshot=await load(hrPage,hr,'Submitted','HR',durationRequest.id);
  assert.equal(hrSnapshot.durationOtHrApprover,true);
  assert.equal(hrSnapshot.scope,'AUTHORIZED_WORKSPACE_TEAM');
  const durationCard=hrPage.locator(`[data-request-id="${durationRequest.id}"]`);
  const ownHrCard=hrPage.locator(`[data-request-id="${hrOwnRequest.id}"]`);
  await durationCard.waitFor({state:'visible'});
  assert.equal(await durationCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await durationCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.doesNotMatch(await rowTextWithoutTimestamps(durationCard),/\b\d{1,2}:\d{2}\b/,
   'duration OT review rows do not expose start or end times');
  assert.equal(await durationCard.locator('[data-action="tt-ot-approve"]').count(),1);
  await load(hrPage,hr,'Submitted','HR',hrOwnRequest.id);
  await ownHrCard.waitFor({state:'visible'});
  assert.equal(await ownHrCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await ownHrCard.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await ownHrCard.locator('[data-action="tt-ot-approve"]').count(),0,
   'HR cannot approve its own request');
  await load(adminPage,bootstrap,'Submitted','System Admin',durationRequest.id);
  const bootstrapDuration=adminPage.locator(`[data-request-id="${durationRequest.id}"]`);
  await bootstrapDuration.waitFor({state:'visible'});
  assert.equal(await bootstrapDuration.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await bootstrapDuration.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await bootstrapDuration.locator('[data-action="tt-ot-approve"]').count(),1,
   'platform Admin receives the signed duration OT review control');

  await hrPage.evaluate(({token,board})=>{
   document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-action="tt-ot-approve"]');
    if(!button)return;
    const response=await fetch('/rpc/timetracker_ot_decide_duration',{
     method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:JSON.stringify({p_board_id:board,p_request_id:button.dataset.id,p_decision:'Approved'})});
    window.__otDurationDecision={status:response.status,result:await response.json()};
   });
  },{token:hr.token,board});
  await load(hrPage,hr,'Submitted','HR',durationRequest.id);
  await durationCard.waitFor({state:'visible'});
  assert.equal(await durationCard.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await durationCard.locator('.tt-ot-reference-hours').isVisible(),true);
  await openOtRowMenu(durationCard);
  await durationCard.locator('[data-action="tt-ot-approve"]').click();
  await hrPage.waitForFunction(()=>window.__otDurationDecision?.status===200);
  assert.equal((await hrPage.evaluate(()=>window.__otDurationDecision.result)).status,'Approved');
  const hrApproved=await load(hrPage,hr,'Approved','HR');
  assert.equal(hrApproved.rows.find(row=>row.id===durationRequest.id).status,'Approved');
  assert.equal(hrApproved.rows.find(row=>row.id===durationRequest.id).attendanceCredit,null);
  await load(workerPage,worker,'Approved','Employee',durationRequest.id);
  const employeeApproved=workerPage.locator(`[data-request-id="${durationRequest.id}"]`);
  await employeeApproved.waitFor({state:'visible'});
  assert.equal(await employeeApproved.locator('summary:not(.tt-ot-row-menu-trigger)').count(),0,'OT status is directly visible; only the More actions menu uses a disclosure');
  assert.equal(await employeeApproved.locator('.tt-ot-reference-hours').isVisible(),true);
  assert.equal(await employeeApproved.locator('[data-action="tt-ot-approve"]').count(),0);
  assert.equal(await employeeApproved.locator('.tt-ot-pill').innerText(),'Approved');
  assert.deepEqual(errors,[]);
  console.log('REAL_CHROMIUM_SIGNED_LEGACY_AND_DURATION_HR_OT_ACCEPTANCE_PASS');
 }finally{
  if(browser)await browser.close();
  await new Promise(done=>server.close(done));
 }
}
