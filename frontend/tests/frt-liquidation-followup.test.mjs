import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectFRTLiquidationFollowup,loadFRTLiquidationFollowup,sendFRTLiquidationReminders,frtReminderSummary} from '../frt-liquidation-followup.js';

const ws='22222222-2222-4222-8222-222222222222';
const r1='33333333-3333-4333-8333-333333333333',r2='44444444-4444-4444-8444-444444444444';
const executed='2026-12-16T00:00:00.000Z',deadline='2026-12-19T00:00:00.000Z';
const row=(over={})=>({requestId:r1,voucher:'V-1',title:'Site fuel',liquidationStatus:'SUBMITTED',
 executedAt:executed,deadlineAt:deadline,deadlineState:'OVERDUE',daysOverdue:2,releasedAmount:'1000.00',
 spentAmount:'400.00',balanceToReturn:'600.00',reimbursementDue:'0.00',submissionCount:1,lastReminderAt:null,...over});
const reply=rows=>({companyCode:'WASS',source:'STAFF_RECORDED_BANK_EVIDENCE',deadlineHours:72,generatedAt:'2026-12-21T00:00:00Z',rows});

test('projects a valid follow-up reply',()=>{
 const out=projectFRTLiquidationFollowup(reply([row(),row({requestId:r2,deadlineState:'ON_TRACK',daysOverdue:0,liquidationStatus:'RETURNED'})]),'WASS');
 assert.equal(out.rows.length,2);
 assert.equal(out.rows[0].daysOverdue,2);
 assert.equal(out.rows[1].liquidationStatus,'RETURNED');
});

test('rejects replies that break the deadline or money contract',()=>{
 for(const bad of [
  row({deadlineAt:'2026-12-20T00:00:00.000Z'}),
  row({deadlineState:'ON_TRACK',daysOverdue:2}),
  row({daysOverdue:-1}),
  row({releasedAmount:'1000'}),
  row({liquidationStatus:'DONE'}),
  row({requestId:'not-a-uuid'})
 ])assert.equal(projectFRTLiquidationFollowup(reply([bad]),'WASS'),null);
 assert.equal(projectFRTLiquidationFollowup(reply([row(),row()]),'WASS'),null,'duplicate rows');
 assert.equal(projectFRTLiquidationFollowup(reply([row()]),'PSTI'),null,'foreign company');
 assert.equal(projectFRTLiquidationFollowup({...reply([row()]),deadlineHours:96},'WASS'),null);
});

test('requestors never read the follow-up list',async()=>{
 let calls=0;
 const api={async rpc(){calls++;return reply([row()]);}};
 assert.deepEqual(await loadFRTLiquidationFollowup({api,workspaceId:ws,companyCode:'WASS',role:'REQUESTOR'}),{status:'NOT_REQUESTED',followup:null});
 assert.equal(calls,0);
 const ok=await loadFRTLiquidationFollowup({api,workspaceId:ws,companyCode:'WASS',role:'FINANCE_APPROVER'});
 assert.equal(ok.status,'PASS');
});

test('a missing RPC degrades to unavailable instead of breaking the page',async()=>{
 const api={async rpc(){const e=new Error('missing');e.code='PGRST202';throw e;}};
 assert.equal((await loadFRTLiquidationFollowup({api,workspaceId:ws,companyCode:'WASS',role:'GENERAL_MANAGER'})).status,'UNAVAILABLE');
});

test('reminders only go to listed requests and the reply is validated',async()=>{
 const auth={isSignedIn:true};let args;
 const api={async rpc(name,a){args={name,...a};return {ok:true,sentRequestIds:[r1],skipped:[{requestId:r2,reason:'REMINDED_WITHIN_12_HOURS'}]};}};
 const out=await sendFRTLiquidationReminders({auth,api,workspaceId:ws,companyCode:'WASS',role:'FINANCE_MANAGER',requestIds:[r1,r2,r1],allowedRequestIds:[r1,r2]});
 assert.equal(args.name,'frt_send_liquidation_reminders');
 assert.deepEqual(args.p_request_ids,[r1,r2]);
 assert.deepEqual(out,{sent:1,recentlyReminded:1,notPending:0});
 assert.equal(frtReminderSummary(out),'1 reminder sent · 1 skipped (reminded in the last 12 hours).');
 await assert.rejects(sendFRTLiquidationReminders({auth,api,workspaceId:ws,companyCode:'WASS',role:'FINANCE_MANAGER',requestIds:[r1],allowedRequestIds:[r2]}));
 await assert.rejects(sendFRTLiquidationReminders({auth,api,workspaceId:ws,companyCode:'WASS',role:'REQUESTOR',requestIds:[r1],allowedRequestIds:[r1]}));
 const lying={async rpc(){return {ok:true,sentRequestIds:[r2],skipped:[]};}};
 await assert.rejects(sendFRTLiquidationReminders({auth,api:lying,workspaceId:ws,companyCode:'WASS',role:'FINANCE_MANAGER',requestIds:[r1],allowedRequestIds:[r1]}));
});

test('migration keeps the 72-hour rule and stays Finance-only',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261221090000_cp_frt_liquidation_followup_01a.sql',import.meta.url),'utf8');
 assert.match(sql,/b\.executed_at\+interval '3 days' AS deadline_at/);
 assert.equal((sql.match(/frt_has_role\(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'\)/g)||[]).length,2);
 assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION public\.frt_request_action|frt_restricted_request_detail|frt_liquidation_aging_company\(p_workspace_id uuid, p_company text\)\n RETURNS/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.frt_send_liquidation_reminders\(uuid,text,uuid\[\]\) FROM PUBLIC,anon;/);
});
