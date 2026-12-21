import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFRTControls} from '../frt-request-controls.js';
import {projectFRTDetailMetadata} from '../frt-finance-workflow.js';
import {projectFRTLiquidationFollowup} from '../frt-liquidation-followup.js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const id='10000000-0000-4000-8000-000000000001';
const workspaceId='10000000-0000-4000-8000-000000000002';
test('registry keeps the filer and beneficiary distinct, and marks missing names',()=>{
 const row={amount:'100.00',requestor_name:' Actual Filer ',on_behalf_of:'Beneficiary'};
 assert.equal(projectFRTControls(row).requestor,'Actual Filer');
 assert.equal(projectFRTControls(row).onBehalfOf,'Beneficiary');
 for(const requestor_name of [null,'','  '])
  assert.equal(projectFRTControls({...row,requestor_name}).requestor,'Unresolved requestor');
 assert.deepEqual(projectFRTControls({id}),{});
});
test('detail uses its own signed metadata, not the selected company register',()=>{
 const raw={voucher_no:'V1',title:'Travel',date_needed:'2026-12-21',on_behalf_of:'Beneficiary',
  voucher:{requestId:id,workspaceId,company:{code:'WASS'},voucherNumber:'V1',
   title:'Travel',dateNeeded:'2026-12-21',preparedBy:'Actual Filer'}};
 const scope={requestId:id,workspaceId,companyCode:'WASS'};
 assert.equal(projectFRTDetailMetadata(raw,scope).requestor,'Actual Filer');
 assert.equal(projectFRTDetailMetadata(raw,scope).onBehalfOf,'Beneficiary');
 assert.equal(projectFRTDetailMetadata({...raw,voucher:{...raw.voucher,preparedBy:null}},scope).requestor,'Unresolved requestor');
 assert.equal(projectFRTDetailMetadata(raw,{...scope,companyCode:'PSTI'}),null);
});
test('Finance follow-up accepts identity fields and retains the original reconciliation',()=>{
 const raw={companyCode:'WASS',source:'STAFF_RECORDED_BANK_EVIDENCE',deadlineHours:72,generatedAt:'2026-12-21T00:00:00Z',
  rows:[{requestId:id,voucher:'V1',title:'Travel',requestorName:'Actual Filer',onBehalfOf:'Beneficiary',
   liquidationStatus:'NOT_SUBMITTED',executedAt:'2026-12-17T00:00:00Z',deadlineAt:'2026-12-20T00:00:00Z',
   deadlineState:'OVERDUE',daysOverdue:1,releasedAmount:'100.00',spentAmount:'0.00',balanceToReturn:'100.00',
   reimbursementDue:'0.00',submissionCount:0,lastReminderAt:null}]};
 const row=projectFRTLiquidationFollowup(raw,'WASS').rows[0];
 assert.equal(row.requestor,'Actual Filer');assert.equal(row.onBehalfOf,'Beneficiary');assert.equal(row.balanceToReturn,'100.00');
 assert.equal(projectFRTLiquidationFollowup({...raw,rows:[{...raw.rows[0],requestorName:null}]},'WASS').rows[0].requestor,'Unresolved requestor');
 assert.equal(projectFRTLiquidationFollowup({...raw,rows:[{...raw.rows[0],requestorName:42}]},'WASS'),null);
});
test('new source is registered, private lookup is workspace scoped, no data writes or reminder changes',()=>{
 const file='20261221100000_cp_frt_requestor_identity_01a.sql';
 const sql=readFileSync(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8');
 const manifest=JSON.parse(readFileSync(new URL('../../supabase/migration-source-manifest.json',import.meta.url)));
 const entry=manifest.forward_migrations.find(x=>x.file===file);
 assert.equal(entry.bytes,Buffer.byteLength(sql));assert.equal(entry.sha256,createHash('sha256').update(sql).digest('hex'));
 assert.match(sql,/wm\.workspace_id=p_workspace_id AND wm\.user_id=p\.id/);
 assert.match(sql,/REVOKE ALL ON FUNCTION private\.frt_requestor_display_name\(uuid,uuid\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/private\.frt_requestor_display_name\(r\.workspace_id,r\.requestor_id\) ILIKE v_pattern/);
 assert.match(sql,/private\.frt_has_role\(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'\)/);
 assert.doesNotMatch(sql,/\b(?:INSERT INTO|UPDATE public\.|DELETE FROM|CREATE OR REPLACE FUNCTION public\.frt_send_liquidation_reminders)\b/i);
});
