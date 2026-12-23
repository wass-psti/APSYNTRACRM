/** Extend the frozen M45 schema only inside the disposable route-loading pilot.
 * Keep the fingerprint replay unchanged. Both benchmark arms share this exact
 * source overlay; this is not a production migration or full current-ledger replay.
 */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export const fundTrackerRouteMigrations=Object.freeze([
  '20261209094615_cp_frt_request_optional_payee.sql',
  '20261211031820_cp_frt_reference_02g_collaboration_read.sql',
  '20261211043850_cp_frt_reference_02l_atomic_edit.sql',
  '20261211115956_cp_frt_requestor_edit_01a_activation.sql',
  '20261215073808_cp_frt_liquidation_01a2_persistent_expense_details.sql',
  '20261215104946_cp_frt_oi_po_vat_01b_linkage.sql',
  '20261216020000_cp_frt_company_management_short_name.sql',
  '20261216103324_cp_frt_liquidation_01c_cumulative_partial_submissions.sql',
  '20261216145215_cp_frt_approval_workflow_01a.sql',
  '20261216180001_cp_frt_approval_workflow_01a6_finance_manager_parity.sql',
  '20261216180002_cp_frt_approval_workflow_02a.sql',
  '20261216234255_cp_native_fund_tracker_context_01b.sql',
  '20261217064138_cp_frt_transfer_confirmation_plain_text_01a.sql',
  '20261217170000_cp_frt_vis_02_stable_cursor_pagination.sql',
  '20261217200000_cp_frt_request_controls_02a.sql',
  '20261221090000_cp_frt_liquidation_followup_01a.sql',
  '20261221100000_cp_frt_requestor_identity_01a.sql',
  '20261221150000_cp_frt_requestor_avatar_01a.sql',
]);

export async function replayRouteLoadingMigrations(db,dbUrl){
  assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable GitHub runner required');
  assert.ok(['127.0.0.1','localhost'].includes(new URL(dbUrl).hostname),'Loopback database required');
  const pre=await db.query("select to_regprocedure('public.native_fund_tracker_context()') is null as needs_overlay, to_regprocedure('public.native_application_board_context(text)') is not null as tt_context");
  assert.deepEqual(pre.rows,[{needs_overlay:true,tt_context:true}],'Expected the original frozen M45 replay before current application overlay');
  for(const file of fundTrackerRouteMigrations){
    const sql=await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8');
    try {await db.query(sql);}catch(error){throw new Error('Disposable route replay failed at '+file+' ('+error.code+'): '+error.message,{cause:error});}
    console.log('CRM_ROUTE_REPLAY_SOURCE '+file);
  }
  const after=await db.query("select to_regprocedure('public.native_fund_tracker_context()') is not null as fund_context, to_regprocedure('public.frt_register_page(uuid,text,text,integer)') is not null as fund_register, to_regprocedure('public.frt_restricted_request_detail(uuid,uuid)') is not null as fund_detail, to_regprocedure('public.native_application_board_context(text)') is not null as tt_context");
  assert.deepEqual(after.rows,[{fund_context:true,fund_register:true,fund_detail:true,tt_context:true}]);
  await db.query("select pg_notify('pgrst','reload schema')");
  console.log('CRM_ROUTE_REPLAY_OVERLAY_PASS '+JSON.stringify({fundTrackerSources:fundTrackerRouteMigrations.length,scope:'same source overlay for both signed disposable arms; no production changes'}));
}
