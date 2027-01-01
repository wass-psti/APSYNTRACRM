#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
NAME="cp-frt-flow03g-lifecycle-$$"
cleanup(){ docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=disposable postgres:17 >/dev/null
ready=false
for _ in $(seq 1 60); do
 # The image starts a temporary Unix-socket-only server during initialization.
 # Wait for the final PostgreSQL listener, not the transient bootstrap server.
 if docker exec "$NAME" pg_isready -h 127.0.0.1 -p 5432 -U postgres >/dev/null 2>&1; then ready=true;break;fi
 sleep 1
done
if [[ "$ready" != true ]];then echo "Disposable PostgreSQL did not become ready." >&2;exit 1;fi
psql_in(){ docker exec -i "$NAME" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
psql_in -q <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.frt_memberships(
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id),
 role text NOT NULL,enabled boolean NOT NULL DEFAULT true,
 status text NOT NULL DEFAULT 'active',
 department text,
 display_name text,
 email text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,user_id)
);
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $fn$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$fn$;
CREATE OR REPLACE FUNCTION private.frt_current_role(p_workspace_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $fn$
 SELECT m.role FROM public.frt_memberships m
 WHERE m.workspace_id=p_workspace_id AND m.user_id=auth.uid()
  AND m.enabled=true AND m.status='active' LIMIT 1
$fn$;
INSERT INTO public.workspaces(id)
 VALUES('00000000-0000-4000-8000-000000000001');
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003'),
 ('00000000-0000-4000-8000-000000000004');
SQL
psql_in -q < sql/tests/cp-frt-sec10-ci03-native-finance.sql
psql_in -q < supabase/migrations/20261117010000_frt_wf05b_monthly_voucher_and_duplicate_guard.sql
# Install the already-registered filing baseline required by the signed registry projection.
psql_in -q < supabase/migrations/20261112091926_cp_frt_filing01_signed_default_and_atomic_update_20261112.sql
psql_in -q <<'SQL'
INSERT INTO public.frt_companies(workspace_id,code,name,display_order)
VALUES
 ('00000000-0000-4000-8000-000000000001','WASS','Watchdog Automation Sales & Services',1),
 ('00000000-0000-4000-8000-000000000001','WAO','Watchdog Automation OPC',2),
 ('00000000-0000-4000-8000-000000000001','PSTI','Process Solutions Technology Inc.',3);
SQL
psql_in -q < supabase/migrations/20261113085038_frt_wf02_signed_multi_receipt_liquidation.sql
psql_in -q < supabase/migrations/20261113091401_frt_wf03_authoritative_bank_execution.sql
psql_in -q < supabase/migrations/20261113092816_frt_wf04_signed_aging_summary.sql
psql_in -1 < sql/tests/cp-frt-wf02-disposable.sql
psql_in -1 < sql/tests/cp-frt-wf03-disposable.sql
psql_in -1 < sql/tests/cp-frt-wf04-disposable.sql
psql_in < sql/tests/cp-frt-flow03g-disposable-lifecycle.sql
echo "CP-FRT-FLOW-03G disposable PostgreSQL lifecycle acceptance passed."
# Add the signed detail, accounting and company-profile dependencies used by 01C.
psql_in -q < supabase/migrations/20261116172414_frt_restricted_voucher_projection.sql
psql_in -q < supabase/migrations/20261117051021_frt_company_profile_metadata.sql
psql_in -q < supabase/migrations/20261117051040_frt_flow03c_request_accounting_lines.sql
psql_in -q < supabase/migrations/20261117060000_frt_company_profile_tax_id.sql
# Company Management short-name contract, exercised only in disposable PostgreSQL.
psql_in -q < sql/tests/cp-frt-company-management-01a-fixture.sql
psql_in -q < supabase/migrations/20261216020000_cp_frt_company_management_short_name.sql
psql_in < sql/tests/cp-frt-company-management-01a-disposable.sql
echo "CP-FRT-COMPANY-MANAGEMENT-01A disposable acceptance passed."
# Qualify the additive liquidation detail and attachment contract before cumulative history.
psql_in -q < sql/tests/cp-frt-liquidation-01a2-fixture.sql
psql_in -q < supabase/migrations/20261215073808_cp_frt_liquidation_01a2_persistent_expense_details.sql
psql_in -q < sql/tests/cp-frt-liquidation-01a2-disposable.sql
echo "CP-FRT-LIQUIDATION-01A.2 disposable acceptance passed."
# CP-FRT-LIQUIDATION-01C — append-only partial submission history and cumulative balances.
psql_in -q < supabase/migrations/20261216103324_cp_frt_liquidation_01c_cumulative_partial_submissions.sql
psql_in < sql/tests/cp-frt-liquidation-01c-disposable.sql
echo "CP-FRT-LIQUIDATION-01C disposable PostgreSQL acceptance passed."

# Preserve the established safe-list execution grants in the disposable fixture.
psql_in -q <<'SQL'
REVOKE ALL ON FUNCTION public.frt_board_list_safe(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.frt_board_list_safe(uuid,text,text) TO authenticated;
SQL

# Approval candidate acceptance runs only after the registered baseline checks.
psql_in -q < supabase/migrations/20261216145215_cp_frt_approval_workflow_01a.sql
psql_in -q < supabase/migrations/20261216180001_cp_frt_approval_workflow_01a6_finance_manager_parity.sql
psql_in < sql/tests/cp-frt-approval-workflow-01a-disposable.sql
echo "CP-FRT-APPROVAL-WORKFLOW-01A disposable acceptance passed."

# Run the two-connection race cases before the disposable container is destroyed.
source scripts/cp-frt-approval-concurrency.sh

# Preserve historical evidence across the forward candidate, then qualify new policy.
legacy_before="$(scalar "SELECT md5(coalesce(string_agg(to_jsonb(b)::text,',' ORDER BY id),'')) FROM public.frt_bank_executions b")"
psql_in -q < supabase/migrations/20261216180002_cp_frt_approval_workflow_02a.sql
psql_in -q < supabase/migrations/20261217064138_cp_frt_transfer_confirmation_plain_text_01a.sql
# Existing collaboration reader baseline; VIS-02 extends its company-wide request association.
psql_in -q < supabase/migrations/20261211031820_cp_frt_reference_02g_collaboration_read.sql
legacy_after="$(scalar "SELECT md5(coalesce(string_agg((to_jsonb(b)-'confirmation_details')::text,',' ORDER BY id),'')) FROM public.frt_bank_executions b")"
[[ "$legacy_before" == "$legacy_after" ]]
psql_in < sql/tests/cp-frt-approval-workflow-02a-disposable.sql
echo "CP-FRT-APPROVAL-WORKFLOW-02A eight threshold and persistence cases passed."

# CP-FRT-VIS-02 stable cursor pagination and full company audit association.
psql_in -q < supabase/migrations/20261217170000_cp_frt_vis_02_stable_cursor_pagination.sql
psql_in < sql/tests/cp-frt-vis-02-disposable.sql
echo "CP-FRT-VIS-02 three-company cursor and collaboration acceptance passed."
psql_in < sql/tests/cp-frt-native-route-company-matrix.sql
echo "Fund Tracker native-route company workflow matrix passed."

# Reuse the proven two-session contention harness with Finance-only multiline evidence.
bank02a(){
 printf "public.frt_record_bank_execution('%s','%s',jsonb_build_object('executedAt','%s','confirmationDetails','%s'||chr(10)||'%s'))" "$ws" "$req" "$stamp" "$stamp" "$1"
}
for scenario in identical-bank conflicting-bank release-versus-reversal; do
 req="$(new_request)"
 signed "$finance" "$(action approve '{}')"
 stamp="$(scalar "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')")"
 case "$scenario" in
  identical-bank) race "$finance" "$(bank02a identical)" "$(bank02a identical)" success identical-bank ;;
  conflicting-bank) race "$finance" "$(bank02a winner)" "$(bank02a conflicting)" 'Bank execution already recorded' conflicting-bank ;;
  release-versus-reversal) race "$finance" "$(bank02a winner)" "$(action approve/revoke '{"reason":"QA reversal"}')" 'Recorded bank execution requires an audited correction' release-versus-reversal ;;
 esac
 count_event BANK_EXECUTION_RECORDED
 [[ "$(scalar "SELECT count(*) FROM public.frt_bank_executions WHERE workspace_id='$ws' AND fund_request_id='$req' AND confirmation_details IS NOT NULL AND recorded_by='$finance'")" == 1 ]]
 [[ "$(scalar "SELECT count(*) FROM public.frt_requests WHERE id='$req' AND status='DONE' AND finance_approved_at IS NOT NULL AND transfer_confirmed_at IS NULL")" == 1 ]]
 echo "02A new-format concurrency PASS: $scenario"
done

# CP-FRT-REQUEST-CONTROLS-02A — delete, archive, import, On Behalf Of, register and OPEX.
psql_in -q < sql/tests/cp-frt-request-controls-02a-fixture.sql
for migration in 20261209094615_cp_frt_request_optional_payee 20261211043850_cp_frt_reference_02l_atomic_edit \
 20261211115956_cp_frt_requestor_edit_01a_activation 20261215104946_cp_frt_oi_po_vat_01b_linkage; do
 psql_in -q < "supabase/migrations/$migration.sql"
done
# The edit migrations predate the approval stages; reinstate the current safe list.
awk '/FUNCTION public.frt_board_list_safe/{p=1} p{print} p&&/\$function\$;/{exit}' \
 supabase/migrations/20261216180002_cp_frt_approval_workflow_02a.sql | psql_in -q
# Applied twice: an interrupted hand-run must be safe to repeat.
for _ in 1 2; do psql_in -q < supabase/migrations/20261217200000_cp_frt_request_controls_02a.sql; done
psql_in -q < sql/tests/cp-frt-request-controls-02a-disposable.sql >/dev/null
echo "CP-FRT-REQUEST-CONTROLS-02A role, deletion, import and OPEX acceptance passed."

# Qualify the registered name projection after the existing persisted workflow tests.
# This deliberately partial lifecycle replay lacks frt_comments. Reuse its exact
# registered table definition and the existing production metadata snapshot's
# RLS/ACL statements; do not replay the old migration's unrelated workflows.
collaboration_source=supabase/migrations/20260929015312_frt_workspace_integration.sql
collaboration_snapshot=sql/tests/cp-frt-sec10-ci04-remaining-rls.sql
printf '%s  %s\n' \
  6cd5f27191e97b022c29ecfe3669930c6b4591dfdccb02b4a28ef3ccdc7878af "$collaboration_source" \
  ce769294104909c82223854cfef7ac97400a37a9f07330890b9f20d67d7716b6 "$collaboration_snapshot" | sha256sum --check --status
{
 awk '/^create table if not exists public[.]frt_comments [(]/{p=1} p{print} p&&/^\);$/{exit}' "$collaboration_source"
 grep -E '^(ALTER TABLE public[.]frt_comments ENABLE ROW LEVEL SECURITY;|REVOKE ALL ON TABLE public[.]frt_comments |CREATE POLICY frt_member_select ON public[.]frt_comments )' "$collaboration_snapshot"
} | psql_in -q
# Match the installed collaboration reader and confirm the exact replayed table
# exists before populating its synthetic comments.
[[ "$(scalar "SELECT md5(prosrc) FROM pg_proc WHERE oid='public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)'::regprocedure")" == c93b55e84084bcb70d7b746a76e0d60c ]]
[[ "$(scalar "SELECT count(*) FROM pg_attribute WHERE attrelid='public.frt_comments'::regclass AND attnum>0 AND NOT attisdropped")" == 6 ]]
[[ "$(scalar "SELECT count(*) FROM pg_constraint WHERE conrelid='public.frt_comments'::regclass AND contype IN ('c','f','p')")" == 5 ]]
[[ "$(scalar "SELECT relrowsecurity FROM pg_class WHERE oid='public.frt_comments'::regclass")" == t ]]
[[ "$(scalar "SELECT has_table_privilege('authenticated','public.frt_comments','SELECT,INSERT,UPDATE,DELETE')")" == f ]]
actor_name_migration=supabase/migrations/20261230121505_cp_frt_activity_actor_names_01.sql
cmp --silent supabase/migration-candidates/cp-frt-activity-actor-names-01.sql "$actor_name_migration"
printf '%s  %s\n' 7ce4f5f6387c276ad02b1dc25d5767827c14ea9ae80b1c263f2f8ea9a4f37063 "$actor_name_migration" | sha256sum --check --status
{
 cat sql/tests/cp-frt-activity-actor-names-01-fixture.sql
 cat "$actor_name_migration"
 cat sql/tests/cp-frt-activity-actor-names-01-disposable.sql
} | psql_in

# The existing actor-name fixture above created active Finance/Requestor and
# inactive/foreign synthetic identities. Reuse the exact later registered
# register/identity source before testing the additive outstanding projection.
for migration in 20261221090000_cp_frt_liquidation_followup_01a \
 20261221100000_cp_frt_requestor_identity_01a 20261221150000_cp_frt_requestor_avatar_01a; do
 psql_in -q < "supabase/migrations/$migration.sql"
done
outstanding_migration=supabase/migrations/20261230182127_cp_frt_liquidation_outstanding_01.sql
cmp --silent supabase/migration-candidates/cp-frt-liquidation-outstanding-01.sql "$outstanding_migration"
printf '%s  %s\n' 6b530a3273215335d23201d7636a81e636617781995841162a7262eea054e2bb "$outstanding_migration" | sha256sum --check --status
{
 cat sql/tests/cp-frt-liquidation-outstanding-01-fixture.sql
 cat "$outstanding_migration"
 cat sql/tests/cp-frt-liquidation-outstanding-01-disposable.sql
} | psql_in

# CP-FRT-PARITY-02B additive register facets in the existing disposable cluster.
facet_migration=supabase/migrations/20261231045912_cp_frt_register_facets_02b.sql
cmp --silent supabase/migration-candidates/cp-frt-register-facets-02b.sql "$facet_migration"
printf '%s  %s\n' 5c43c2d7f462d15945ba6e87e792bc785f6b8f236286ec312d797b09b914f340 "$facet_migration" | sha256sum --check --status
psql_in -q < "$facet_migration"
psql_in < sql/tests/cp-frt-register-facets-02b-disposable.sql

# Pre-registered actual PostgreSQL gate, same disposable cluster. No production
# workload or extra workflow. Each variant uses one connection and identical
# Finance/Requestor scopes and page sizes, with alternating order by pair.
psql_in -q < sql/tests/cp-frt-liquidation-outstanding-01-benchmark-fixture.sql
benchmark_output="$(mktemp)"
for round in {0..6}; do
 if (( round % 2 == 0 )); then variants=(baseline candidate); else variants=(candidate baseline); fi
 for variant in "${variants[@]}"; do
  if [[ "$variant" == baseline ]]; then
   source_file=supabase/migrations/20261221150000_cp_frt_requestor_avatar_01a.sql
  else
   source_file="$outstanding_migration"
  fi
  {
   cat "$source_file"
   cat sql/tests/cp-frt-liquidation-outstanding-01-benchmark-read.sql
  } | psql_in -qAt -v variant="$variant" -v round="$round" >> "$benchmark_output"
 done
done
# Preserve the prior mandatory gate and its exit status even when it fails;
# run the independent 02B capacity gate too so both sets of evidence survive.
old_benchmark_status=0
node scripts/frt-liquidation-outstanding-benchmark.mjs "$benchmark_output" || old_benchmark_status=$?
rm -f "$benchmark_output"
# CP-FRT-02B.1 additive optimization. The prior exact v1-body fixture above
# deliberately runs before applying the exact registered, qualified migration.
optimized_migration=supabase/migrations/20270101125315_cp_frt_register_shared_02b1.sql
cmp --silent supabase/migration-candidates/cp-frt-register-shared-02b1.sql "$optimized_migration"
# Preserve original source history and the unmodified official 10k gate.
printf '%s  %s\n' 452c8cce298aad21acd2878fd5deb12b404861d7e19fcc3684dbfbfb355f2b08 "$optimized_migration" | sha256sum --check --status
printf '%s  %s\n' c2621faf6a327fe2a5aec2dbacaa322fdcb2888d86a17c0fc86be5174079eb4b "sql/candidates/cp-frt-register-shared-02b1-rollback.sql" | sha256sum --check --status
printf '%s  %s\n' 9ae46b5cbb30751ec2c7998d9c3e76dd246715e2a3405268efdda01d1daf7439 "sql/tests/cp-frt-register-shared-02b1-baseline.sql" | sha256sum --check --status
printf '%s  %s\n' 88e13e00cd85a4764f5b3c26ee1e23d9b2c5a292261da1de5a4852ec21a08e02 "sql/tests/cp-frt-register-shared-02b1-equivalence.sql" | sha256sum --check --status
printf '%s  %s\n' 178d0227406c38780452944c6cb7058b01aa3eb8ea6a9bb1fb215aef27a8e836 "sql/tests/cp-frt-register-shared-02b1-paired-performance.sql" | sha256sum --check --status
printf '%s  %s\n' ae40688fee822933541fb594b3762aa77be7cdf1eb9491d4e0f74c0331924929 "sql/tests/cp-frt-register-shared-02b1-rollback-check.sql" | sha256sum --check --status
psql_in < sql/tests/cp-frt-register-shared-02b1-baseline.sql
psql_in < "$optimized_migration"
psql_in < sql/tests/cp-frt-register-shared-02b1-equivalence.sql
official_status=0
psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql || official_status=$?
paired_status=0
psql_in < sql/tests/cp-frt-register-shared-02b1-paired-performance.sql || paired_status=$?
psql_in < sql/candidates/cp-frt-register-shared-02b1-rollback.sql
psql_in < sql/tests/cp-frt-register-shared-02b1-rollback-check.sql
printf 'CP_FRT_02B1_GATE_RESULTS official=%s paired=%s prior_outstanding=%s\n' "$official_status" "$paired_status" "$old_benchmark_status"
if [[ "$official_status" != 0 || "$paired_status" != 0 ]]; then exit 1; fi
exit "$old_benchmark_status"
