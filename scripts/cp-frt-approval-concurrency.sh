# Concurrent tests use the disposable container and its synthetic identities only.
# Two psql connections contend on the same row; pg_blocking_pids proves overlap.
ws='00000000-0000-4000-8000-000000000001'
requester='00000000-0000-4000-8000-000000000002'
finance='00000000-0000-4000-8000-000000000003'
gm='00000000-0000-4000-8000-000000000004'
psql_in -q <<SQL
INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status)
VALUES('$ws','$finance','FINANCE_APPROVER',true,'active'),('$ws','$gm','GENERAL_MANAGER',true,'active')
ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role,enabled=true,status='active';
SQL
scalar(){ psql_in -Atq -c "$1"; }
new_request(){
 scalar "INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 SELECT '$ws',id,'$requester','DV-RACE-'||gen_random_uuid(),'Concurrency QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00
 FROM public.frt_companies WHERE workspace_id='$ws' AND code='WASS' RETURNING id"
}
action(){ printf "public.frt_request_action('%s','%s','%s','%s'::jsonb)" "$ws" "$req" "$1" "$2"; }
bank(){ printf "public.frt_record_bank_execution('%s','%s',jsonb_build_object('bankName','QA bank','transactionReference','%s','executedAt','%s'))" "$ws" "$req" "$1" "$stamp"; }
signed(){ psql_in -q -c "SET request.jwt.claim.sub='$1'; SELECT $2;" >/dev/null; }
race(){
 local actor="$1" first="$2" second="$3" expected="$4" tag="$5" p1 p2 s1=0 s2=0 blocked=false locked=false
 local logdir
 logdir="$(mktemp -d)"
 # Winner takes the row lock and keeps the transaction open during the contender's call.
 psql_in -q -c "SET application_name='frt-race-first'; SET statement_timeout='30s'; SET request.jwt.claim.sub='$actor'; BEGIN; SELECT $first; SELECT pg_sleep(8); COMMIT;" >"$logdir/first" 2>&1 &
 p1=$!
 for _ in $(seq 1 100); do
  if [[ "$(scalar "SELECT count(*) FROM pg_stat_activity WHERE application_name='frt-race-first' AND wait_event='PgSleep'")" == 1 ]]; then locked=true; break; fi
  sleep .05
 done
 if [[ "$locked" != true ]]; then wait "$p1" || true; cat "$logdir/first"; rm -rf "$logdir"; return 1; fi
 psql_in -q -c "SET application_name='frt-race-second'; SET statement_timeout='30s'; SET request.jwt.claim.sub='$actor'; SELECT $second;" >"$logdir/second" 2>&1 &
 p2=$!
 for _ in $(seq 1 100); do
  if [[ "$(scalar "SELECT count(*) FROM pg_stat_activity a JOIN pg_stat_activity b ON b.pid=ANY(pg_blocking_pids(a.pid)) WHERE a.application_name='frt-race-second' AND b.application_name='frt-race-first'")" == 1 ]]; then blocked=true; break; fi
  sleep .05
 done
 wait "$p1" || s1=$?
 wait "$p2" || s2=$?
 if [[ "$blocked" != true || "$s1" != 0 ]] || { [[ "$expected" == success ]] && [[ "$s2" != 0 ]]; } || { [[ "$expected" != success ]] && { [[ "$s2" == 0 ]] || ! grep -Fq "$expected" "$logdir/second"; }; }; then
  cat "$logdir/first" "$logdir/second"; rm -rf "$logdir"; echo "Concurrency failed: $tag" >&2; return 1
 fi
 if [[ "$tag" == identical-bank ]] && ! grep -Eq '"replayed"[[:space:]]*:[[:space:]]*true' "$logdir/second"; then cat "$logdir/second"; rm -rf "$logdir"; return 1; fi
 rm -rf "$logdir"
 echo "Verified overlapping database sessions: $tag"
}
count_event(){ [[ "$(scalar "SELECT count(*) FROM public.frt_audit_logs WHERE workspace_id='$ws' AND fund_request_id='$req' AND action='$1'")" == 1 ]]; }
req="$(new_request)"
race "$finance" "$(action approve '{"remarks":"Finance winner"}')" "$(action approve '{"remarks":"Finance contender"}')" 'Request is not eligible for approval' finance
count_event FINANCE_APPROVED
race "$gm" "$(action transfer '{"remarks":"GM winner"}')" "$(action transfer '{"remarks":"GM contender"}')" 'Request is not eligible for General Manager verification' gm
count_event GM_VERIFIED
stamp="$(scalar "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')")"
race "$gm" "$(bank identical)" "$(bank identical)" success identical-bank
count_event BANK_EXECUTION_RECORDED
[[ "$(scalar "SELECT count(*) FROM public.frt_bank_executions WHERE workspace_id='$ws' AND fund_request_id='$req'")" == 1 ]]
for scenario in conflicting-bank release-versus-reversal; do
 req="$(new_request)"
 signed "$finance" "$(action approve '{}')"
 signed "$gm" "$(action transfer '{}')"
 stamp="$(scalar "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')")"
 if [[ "$scenario" == conflicting-bank ]]; then
  race "$gm" "$(bank winner)" "$(bank conflicting)" 'Bank execution already recorded' "$scenario"
 else
  race "$gm" "$(bank winner)" "$(action transfer/revoke '{"reason":"QA reversal"}')" 'Recorded bank execution requires an audited correction' "$scenario"
 fi
 count_event BANK_EXECUTION_RECORDED
 [[ "$(scalar "SELECT count(*) FROM public.frt_bank_executions WHERE workspace_id='$ws' AND fund_request_id='$req'")" == 1 ]]
 [[ "$(scalar "SELECT count(*) FROM public.frt_requests WHERE id='$req' AND status='DONE' AND finance_approved_at IS NOT NULL AND transfer_confirmed_at IS NOT NULL")" == 1 ]]
done
echo "CP-FRT approval concurrent operations passed."
