/** Additional signed fixture cases on the same isolated M45 replay. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {profileRoutes} from './crm-startup-timing.mjs';
import {WORK_MANAGEMENT_BOARD_IDS} from '../../frontend/workspace-application-ownership.js';

export async function seedRouteLoadingTargets({db,actor,workspaceId}) {
  const requestor=await actor('fund-requestor'),finance=await actor('fund-finance');
  const employee=await actor('clock-employee'),hr=await actor('clock-hr');
  for(const [user,role] of [[requestor,'REQUESTOR'],[finance,'FINANCE_MANAGER']]){
    await db.query(`insert into public.frt_memberships(workspace_id,user_id,role,enabled,status,display_name,email)
      values($1,$2,$3,true,'active',$4,$5) on conflict(workspace_id,user_id) do update
      set role=excluded.role,enabled=true,status='active'`,[workspaceId,user.id,role,'Disposable '+role,user.email]);
  }
  for(const [user,role] of [[employee,'Employee'],[hr,'HR']]){
    await db.query(`insert into public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled)
      values($1,$2,'time-tracker',$3,true) on conflict(workspace_id,user_id,module_id) do update set role=excluded.role,enabled=true`,[workspaceId,user.id,role]);
  }
  await db.query(`insert into public.frt_companies(workspace_id,code,name,display_order) values
    ($1,'WAO','Watchdog Automation OPC',1),($1,'WASS','Watchdog Automation Sales & Services',2),($1,'PSTI','Process Solutions Technology Inc.',3)
    on conflict(workspace_id,code) do nothing`,[workspaceId]);
  const requestId=randomUUID(),title='Disposable route-loading fund request';
  const fund=await db.query(`insert into public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
      select $1,workspace_id,id,$2,$3,$4,'IT','CASH ON HAND',current_date,'Disposable route-loading fixture',150
      from public.frt_companies where workspace_id=$5 and code='WAO' returning id`,[requestId,requestor.id,'DV-ROUTE-'+requestId.slice(0,8),title,workspaceId]);
  assert.equal(fund.rowCount,1,'Replay must contain the existing WAO profile');
  await db.query(`insert into public.frt_request_items(workspace_id,fund_request_id,category,amount,notes)
    values($1,$2,'Christmas Party Expenses',150,'Disposable fixture')`,[workspaceId,requestId]);
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const attendanceId=randomUUID(),otId=randomUUID();
  const attendance={version:1,selection:{location:'',department:''},records:[{
    id:attendanceId,ownerId:'cloud:'+employee.id,ownerName:'Disposable Clock Employee',
    clockIn:{timestamp:date+'T00:00:00.000Z',location:'Office-Base Duty',department:'Information Technology'},
    clockOut:{timestamp:date+'T08:00:00.000Z',location:'Office-Base Duty',status:'On time'}
  }]};
  await db.query(`insert into public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by)
    values($1,'time-tracker','timetracker.attendance.v1','shared','*',$2,1,$3) on conflict(workspace_id,module_id,state_key,scope,owner_key)
    do update set value=excluded.value,revision=module_state_entries.revision+1,updated_by=excluded.updated_by`,[workspaceId,JSON.stringify(attendance),employee.id]);
  await db.query(`insert into public.timetracker_ot_requests(id,workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,submitted_by,submission_source,status)
    values($1,$2,$3,$4,'18:00','19:00',60,'Disposable route-loading OT',$3,'employee','Submitted')`,[otId,workspaceId,employee.id,date]);
  return {workspaceId,requestor,finance,employee,hr,requestId,title,attendanceId,otId};
}

export async function verifyRouteLoadingTargets({fixture,signIn,rpc,openWithoutLegacy}) {
  const {workspaceId,requestor,finance,employee,hr,requestId,title,attendanceId,otId}=fixture;
  const record='#/fund-tracker/record/WAO/'+requestId;
  const fund={name:'Fund Tracker register',hash:'#/fund-tracker?company=WAO',target:'.frt-ref-request-open[data-action="frt-finance-detail"][data-request-id="'+requestId+'"]',text:title};
  const fundRecord={name:'Fund Tracker saved request',hash:record,target:'[data-frt-detail-root] .frt-reference-detail-subtitle',text:title};
  const clock={name:'Clock',hash:'#/time-tracker/view/clock',target:'[data-tt-view="clock"] #tt-clock-form'};
  const log={name:'Log',hash:'#/time-tracker/view/log',target:'[data-tt-view="log"] [data-record-id="'+attendanceId+'"]'};
  const ot={name:'Overtime',hash:'#/time-tracker/view/ot',target:'[data-tt-view="ot"] [data-request-id="'+otId+'"]'};
  const reports={name:'Reports',hash:'#/time-tracker/view/reports',target:'[data-tt-view="reports"] #tt-report-period'};
  const savedAttendance={hash:'#/time-tracker/attendance/'+attendanceId,target:'[data-tt-log-detail-dialog][data-record-id="'+attendanceId+'"]'};
  const savedOT={hash:'#/time-tracker/overtime/'+otId,target:'.tt-ot-request[data-request-id="'+otId+'"] .tt-ot-detail'};
  const targets={};
  for(const arm of ['control','candidate']){
    const sessions={};
    for(const [label,user,role] of [['requestor',requestor,'REQUESTOR'],['finance',finance,'FINANCE_MANAGER'],['employee',employee,'Employee'],['hr',hr,'HR']]){
      const signed=await signIn(user,arm);
      const errors=[];
      signed.page.on('pageerror',error=>errors.push(error.name));
      signed.routeErrors=errors;
      const auth=label==='requestor'||label==='finance'?await rpc(signed,'native_fund_tracker_context',{}):await rpc(signed,'native_application_board_context',{p_module_id:'time-tracker'});
      assert.equal(auth.role,role,'Unexpected signed application role');
      sessions[label]=signed;
    }
    const register=await rpc(sessions.requestor,'frt_register_page',{p_workspace_id:workspaceId,p_company:'WAO',p_search:title,p_limit:25});
    assert.ok(register.rows.some(row=>row.id===requestId&&row.title===title),'Signed Fund Tracker register fixture missing');
    const overtime=await rpc(sessions.employee,'timetracker_ot_snapshot',{p_board_id:WORK_MANAGEMENT_BOARD_IDS.timetracker});
    assert.ok(overtime.rows?.some(row=>row.id===otId),'Signed TimeTracker OT fixture missing');
    console.log('CRM_ROUTE_TARGET_STAGE '+arm+' signed fixture readback passed');
    let p=sessions.requestor.page;
    await openWithoutLegacy(sessions.requestor,fund.hash,p.locator(fund.target));
    await p.getByRole('button',{name:'New Fund Request',exact:true}).first().click();
    const wizard=p.locator('#modal-form');
    try {
      await wizard.locator('[data-frt-wizard-form-react]').waitFor();
    } catch(error) {
      const state=await p.evaluate(()=>({
        modalOpen:!!document.querySelector('#modal-form'),
        react:!!document.querySelector('[data-frt-wizard-form-react]'),
        solid:!!document.querySelector('[data-frt-wizard-form-solid]'),
        alerts:[...document.querySelectorAll('#modal-form [role="alert"]')].map(node=>node.textContent.trim()).slice(0,3),
        wizardResources:performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname).filter(path=>path.includes('fund-tracker-react-wizard'))
      }));
      console.log('CRM_ROUTE_WIZARD_DIAGNOSTIC '+JSON.stringify({arm,state,errors:sessions.requestor.routeErrors}));
      throw error;
    }
    const company=wizard.locator('[name=companyCode]');
    await company.selectOption('WAO');
    await wizard.locator('[name=dateNeeded]').fill(new Date(Date.now()+86400000).toISOString().slice(0,10));
    await wizard.locator('[name=fundSource]').selectOption('CASH ON HAND');
    await wizard.locator('[name=expenseCategory]').first().selectOption('Christmas Party Expenses');
    await wizard.locator('[name=expenseAmount]').first().fill('125.50');
    await wizard.locator('.frt-wizard-next').click();
    await wizard.locator('[data-frt-step="2"]').waitFor({state:'visible'});
    await wizard.getByRole('button',{name:'Back',exact:true}).click();
    await wizard.locator('[data-frt-step="1"]').waitFor({state:'visible'});
    await p.locator('.modal-close').first().click();
    await openWithoutLegacy(sessions.requestor,fund.hash,p.locator(fund.target));
    await p.getByRole('button',{name:'New Fund Request',exact:true}).first().click();
    await wizard.locator('[data-frt-wizard-form-react]').waitFor();
    assert.equal(await wizard.locator('[name=expenseAmount]').first().inputValue(),'125.50');
    await p.locator('.modal-close').first().click();
    console.log('CRM_ROUTE_TARGET_STAGE '+arm+' requestor wizard draft reload passed');
    p=sessions.finance.page;
    await openWithoutLegacy(sessions.finance,record,p.locator(fundRecord.target));
    const review=p.locator('[data-frt-approval-card] [data-frt-action="approve"]');
    await review.click();
    await p.locator('#modal-form .frt-action-review').waitFor();
    await p.locator('.modal-close').first().click();
    await p.locator('[data-frt-detail-root]').getByRole('button',{name:'Disbursement Voucher',exact:true}).click();
    await p.locator('[data-frt-voucher-document]').waitFor();
    assert.ok((await p.locator('[data-frt-voucher-document]').innerText()).includes(title));
    console.log('CRM_ROUTE_TARGET_STAGE '+arm+' finance review and voucher passed');
    for(const [label,route] of [['employee',clock],['employee',savedAttendance],['employee',savedOT],['hr',reports]]){
      const s=sessions[label];
      await openWithoutLegacy(s,route.hash,s.page.locator(route.target).first());
    }
    for(const s of Object.values(sessions))assert.deepEqual(s.routeErrors,[],'Unexpected browser errors in target route acceptance');
    console.log('CRM_ROUTE_TARGET_FUNCTIONAL_PASS '+arm+': real signed roles, FRT draft reload/review/voucher, TimeTracker Clock and saved records/Reports, zero legacy entry calls');
    if(arm==='control')for(const s of Object.values(sessions))await s.context.close();
    else Object.assign(targets,sessions);
  }
  const overview=profileRoutes.Overview;
  return [
    {role:'Fund Requestor',signed:targets.requestor,name:'Overview → Fund Tracker',route:overview,warmRoute:[fund,fundRecord],requireThirtyPercent:true},
    {role:'Fund Finance',signed:targets.finance,name:'Fund Tracker direct register → saved request',route:fund,warmRoute:fundRecord,requireThirtyPercent:false},
    {role:'Fund Finance',signed:targets.finance,name:'Fund Tracker saved request',route:fundRecord,warmRoute:{...fund,click:'[data-action="frt-finance-detail-close"]',closedSelector:'[data-frt-detail-root]'},requireThirtyPercent:false},
    {role:'TimeTracker employee',signed:targets.employee,name:'Overview → Clock → Log → OT',route:overview,warmRoute:[clock,log,ot],requireThirtyPercent:true},
    {role:'TimeTracker employee',signed:targets.employee,name:'Saved attendance → Log → Clock',route:savedAttendance,warmRoute:[{...log,click:'[data-action="tt-log-detail-close"]',closedSelector:'[data-tt-log-detail-dialog]'},clock],requireThirtyPercent:false},
    {role:'TimeTracker employee',signed:targets.employee,name:'Clock → Log',route:clock,warmRoute:log,requireThirtyPercent:false},
    {role:'TimeTracker HR',signed:targets.hr,name:'Clock → Reports',route:clock,warmRoute:reports,requireThirtyPercent:false},
    {role:'TimeTracker employee',signed:targets.employee,name:'Saved OT → Log',route:savedOT,warmRoute:log,requireThirtyPercent:false},
  ];
}
