import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadFRTFinanceReadOnly} from '../frt-finance-readonly.js';
import {readFRTRegisterRows,projectFRTControls} from '../frt-request-controls.js';
import {needsDeadline,registryLiquidationLabel} from '../apps/FundTracker/registry-model.js';

const user='11111111-1111-4111-8111-111111111111';
const ws='22222222-2222-4222-8222-222222222222';
const deadline='2026-12-20T00:00:00.000Z';
const row=(n,extra={})=>({id:'33333333-3333-4333-8333-'+String(n).padStart(12,'0'),workspace_id:ws,company_code:'WASS',
 voucher_no:'DV-WASS-'+n,title:'Synthetic request '+n,date_needed:'2026-12-17',
 status:'DONE',liquidation_status:'APPROVED',filing_status:'NOT_FILED',approval_stage:'released',amount:'100.00',
 requestor_name:'QA Requestor',on_behalf_of:null,is_own:false,attachment_count:0,deadline_at:deadline,delete_block:'FUNDS_RELEASED',can_archive:true,...extra});
const totals={requested:'100.00',completed:'100.00',in_progress:'0.00',blocked:'0.00',pending_liquidation:'50.00',blocked_count:0,archived_count:0};
const overdue=(r,now=Date.parse('2026-12-21T00:00:00Z'))=>needsDeadline(r)&&Date.parse(r.deadlineAt||'')<now;
const project=r=>({status:r.status,approvalStage:r.approval_stage,liquidationStatus:r.liquidation_status,...projectFRTControls(r)});

test('signed financial outstanding changes overdue presentation only, not liquidation status',()=>{
 const scenarios=[
  [row(1,{liquidation_outstanding:true}),true,'Approved'],
  [row(2,{liquidation_outstanding:false}),false,'Approved'],
  [row(3,{liquidation_status:'NOT_SUBMITTED',liquidation_outstanding:true}),true,'Pending'],
  [row(4,{liquidation_status:'NOT_SUBMITTED',liquidation_outstanding:true,deadline_at:null}),false,'Pending'],
  [row(5,{liquidation_status:'NOT_SUBMITTED',liquidation_outstanding:true,deadline_at:'2026-12-22T00:00:00Z'}),false,'Pending'],
  [row(6,{status:'CLOSED',approval_stage:'closed',liquidation_outstanding:true}),true,'Approved'],
  [row(7,{status:'CLOSED',approval_stage:'closed',liquidation_outstanding:false}),false,'Approved'],
  [row(8,{status:'REJECTED',approval_stage:'rejected',liquidation_outstanding:false}),false,'Approved'],
  [row(9,{liquidation_status:'SUBMITTED',liquidation_outstanding:false}),false,'Submitted'],
  // Older backend preserves the existing behavior and contributes no inferred bit.
  [row(10),false,'Approved'],
  [row(11,{liquidation_status:'NOT_SUBMITTED'}),true,'Pending']
 ];
 for(const [raw,mark,label] of scenarios){
  const item=project(raw);
  assert.equal(overdue(item),mark,raw.title);
  assert.equal(registryLiquidationLabel(item),label,raw.title);
  if(!Object.hasOwn(raw,'liquidation_outstanding'))assert.ok(!Object.hasOwn(item,'liquidationOutstanding'));
 }
});

test('signed register read accepts strictly optional boolean and rejects malformed authority',async()=>{
 for(const value of [true,false,undefined,'true',null,1]){
  const source=row(1,value===undefined?{}:{liquidation_outstanding:value});
  const api={rpc:async()=>({company_code:'WASS',matching:1,rows:[source],totals})};
  const request={api,workspaceId:ws,companyCode:'WASS'};
  if(value===undefined||typeof value==='boolean')assert.deepEqual((await readFRTRegisterRows(request)).rows,[source]);
  else await assert.rejects(readFRTRegisterRows(request),/FRT register page contract invalid/);
 }
});

test('signed whole register uses the same single request as row count grows',async()=>{
 for(const size of [1,100,2000]){
  const rows=Array.from({length:size},(_,i)=>row(i+1,{liquidation_outstanding:i%2===0}));
  const calls=[],auth={userId:user,getVerifiedUser:async()=>({id:user})};
  const api={context:async()=>({user_id:user,workspace_id:ws,profile:{status:'active'}}),rpc:async(name,args)=>{
   calls.push([name,args]);
   if(name==='frt_bootstrap')return {membership:{user_id:user,workspace_id:ws,enabled:true,status:'active',role:'REQUESTOR'},companies:[{code:'WASS',name:'WASS'}]};
   if(name==='frt_register_page')return {company_code:'WASS',matching:size,rows,totals};
   if(name==='frt_board_dashboard_safe')return {total_requests:size,pending:0,in_progress:0,completed:size,pending_liquidation_count:Math.ceil(size/2)};
   if(name==='frt_liquidation_aging_company')throw Error('aging unavailable');
   throw Error('Unexpected RPC '+name);
  }};
  const result=await loadFRTFinanceReadOnly({auth,api,includeAllCompanies:true,registerLimit:size});
  assert.equal(result.status,'PASS');
  assert.equal(result.register.requests.length,size);
  assert.equal(result.register.requests.filter(needsDeadline).length,Math.ceil(size/2));
  assert.equal(calls.filter(([name])=>name==='frt_register_page').length,1);
  assert.equal(calls.filter(([name])=>name==='frt_bank_execution_snapshot').length,0);
 }
});

test('candidate adds only the existing register field and one bounded page-index batch',()=>{
 const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
 const baseline=read('../../supabase/migrations/20261221150000_cp_frt_requestor_avatar_01a.sql');
 const candidate=read('../../supabase/migration-candidates/cp-frt-liquidation-outstanding-01.sql');
 const tx=candidate.slice(candidate.indexOf('BEGIN;'));
 const pageStart=tx.indexOf(' WITH bounded_page AS MATERIALIZED (\n');
 const lookupStart=tx.indexOf(' ),\n outstanding_liquidation AS MATERIALIZED (',pageStart);
 const aggStart=tx.indexOf(' SELECT coalesce(jsonb_agg(jsonb_build_object(',lookupStart);
 const joinStart=tx.indexOf(' FROM bounded_page q',aggStart);
 const joinEnd=tx.indexOf(';',joinStart)+1;
 assert.ok(pageStart>=0&&lookupStart>pageStart&&aggStart>lookupStart&&joinStart>aggStart&&joinEnd>joinStart);
 const page=tx.slice(pageStart+' WITH bounded_page AS MATERIALIZED (\n'.length,lookupStart);
 const lookup=tx.slice(lookupStart,aggStart);
 assert.equal(lookup,' ),\n outstanding_liquidation AS MATERIALIZED (\n  SELECT l.fund_request_id,l.total_spent\n  FROM public.frt_liquidations l WHERE l.workspace_id=p_workspace_id\n    AND l.fund_request_id=ANY(ARRAY(SELECT id FROM bounded_page))\n )\n');
 const added="\n   'liquidation_outstanding',q.finance_approved_at IS NOT NULL AND q.status<>'REJECTED'\n    AND COALESCE(outstanding_liquidation.total_spent,0)<q.total_amount,";
 const aggregate=tx.slice(aggStart,joinStart);
 assert.ok(aggregate.includes(added));
 assert.equal(tx.slice(joinStart,joinEnd),' FROM bounded_page q\n LEFT JOIN outstanding_liquidation ON outstanding_liquidation.fund_request_id=q.id;');
 const reconstructed=tx.slice(0,pageStart)+aggregate.replace(added,'')+' FROM (\n'+page+' ) q;'+tx.slice(joinEnd);
 assert.equal(reconstructed,baseline.slice(baseline.indexOf('BEGIN;')));
 assert.equal((candidate.match(/CREATE OR REPLACE FUNCTION/g)||[]).length,1);
 assert.doesNotMatch(candidate,/\b(?:GRANT|REVOKE|ALTER TABLE)\b/i);
});
