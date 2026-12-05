-- CP-TT-OT-OVERNIGHT-01D.4 — cumulative completed-record candidate.
-- Disposable only. Apply after exact-placement and cumulative-cutoff slices.
-- Keep existing atomic attendance backup, audit, projection and scheduler paths.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

-- Request markers share a verified pre-adjustment baseline and expected
-- current endpoint. Retain historical single-marker evidence; never assume
-- an unmarked, manually completed log contains removable approved credit.
CREATE FUNCTION private.tt_ot_reconcile_completed_record(
 p_record jsonb,p_request uuid,p_minutes integer,p_mode text,p_actor uuid,
 p_now timestamptz,p_prior jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_in timestamptz; v_out timestamptz; v_base timestamptz; v_new timestamptz;
 v_override jsonb; v_base_override jsonb; v_new_override jsonb; v_expected_override jsonb;
 v_ledger jsonb; v_entry record; v_meta jsonb; v_key text:=p_request::text;
 v_base_credit bigint; v_target bigint; v_minutes bigint:=0;
 v_after jsonb; v_normalized jsonb:='{}'::jsonb; v_action text:='none';
 v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
BEGIN
 IF p_record IS NULL OR p_request IS NULL OR p_actor IS NULL OR p_now IS NULL
  OR p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 480 OR p_mode IS NULL OR p_mode NOT IN ('grant','revoke')
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockIn,timestamp}','timestamptz'),false)
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockOut,timestamp}','timestamptz'),false) THEN
  RAISE EXCEPTION 'Invalid completed OT reconciliation inputs' USING ERRCODE='22023'; END IF;
 v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
 IF NOT pg_catalog.isfinite(v_in) OR NOT pg_catalog.isfinite(v_out) OR v_out<v_in THEN
  RAISE EXCEPTION 'Invalid completed attendance interval' USING ERRCODE='22023'; END IF;
 v_override:=CASE WHEN pg_catalog.jsonb_typeof(p_record->'creditedMsOverride')='number'
  THEN p_record->'creditedMsOverride' ELSE 'null'::jsonb END;
 v_ledger:=CASE WHEN pg_catalog.jsonb_typeof(p_record->'overtimeAdjustments')='object'
  THEN p_record->'overtimeAdjustments' ELSE '{}'::jsonb END;

 -- No identifiable contribution: preserve actual attendance on revocation.
 IF p_mode='revoke' AND NOT (v_ledger ? v_key) THEN
  RETURN pg_catalog.jsonb_build_object('record',p_record,'action','none','reason','no_proven_applied_credit');
 END IF;

 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) ORDER BY key LOOP
  v_meta:=v_entry.value;
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'previousClockOutAt','timestamptz'),false)
   OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'extendedClockOutAt','timestamptz'),false)
   OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'minutes','integer'),false) THEN
   RAISE EXCEPTION 'Existing overtime adjustment requires reconciliation' USING ERRCODE='PT409'; END IF;
  v_expected_override:=COALESCE(v_meta->'expectedCreditedMsOverride','null'::jsonb);
  IF (v_meta->>'extendedClockOutAt')::timestamptz IS DISTINCT FROM v_out
   OR v_expected_override IS DISTINCT FROM v_override
   OR (v_meta->>'minutes')::integer NOT BETWEEN 1 AND 480 THEN
   RAISE EXCEPTION 'Attendance changed after overtime adjustment; reconcile the existing log before changing credit' USING ERRCODE='PT409'; END IF;
  IF v_base IS NULL THEN
   v_base:=(v_meta->>'previousClockOutAt')::timestamptz;
   v_base_override:=COALESCE(v_meta->'previousCreditedMsOverride','null'::jsonb);
  ELSIF v_base IS DISTINCT FROM (v_meta->>'previousClockOutAt')::timestamptz
   OR v_base_override IS DISTINCT FROM COALESCE(v_meta->'previousCreditedMsOverride','null'::jsonb) THEN
   RAISE EXCEPTION 'Existing overtime adjustments do not share a verified baseline' USING ERRCODE='PT409';
  END IF;
 END LOOP;
 IF v_base IS NULL THEN v_base:=v_out; v_base_override:=v_override; END IF;
 IF v_base<v_in OR v_base>v_out OR NOT pg_catalog.isfinite(v_base)
  OR pg_catalog.jsonb_typeof(v_base_override) NOT IN ('number','null') THEN
  RAISE EXCEPTION 'Existing overtime baseline is invalid' USING ERRCODE='PT409'; END IF;

 IF p_mode='grant' THEN
  -- A bound, already-covered approval may predate the request ledger. Its
  -- actual baseline remains a floor; only approved, bound requests are supplied.
  FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(COALESCE(p_prior,'{}'::jsonb)) LOOP
   IF NOT (v_ledger ? v_entry.key) AND v_entry.key<>v_key THEN
    v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_entry.key,pg_catalog.jsonb_build_object(
     'requestId',v_entry.key,'minutes',v_entry.value,'appliedAt',p_now,'appliedBy',p_actor::text));
   END IF;
  END LOOP;
  IF v_ledger ? v_key THEN
   IF (v_ledger->v_key->>'minutes')::integer IS DISTINCT FROM p_minutes THEN
    RAISE EXCEPTION 'Existing overtime contribution changed; reverse it before editing' USING ERRCODE='PT409'; END IF;
  ELSE
   v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_key,pg_catalog.jsonb_build_object(
    'requestId',v_key,'minutes',p_minutes,'appliedAt',p_now,'appliedBy',p_actor::text));
  END IF;
 ELSE
  IF (v_ledger->v_key->>'minutes')::integer IS DISTINCT FROM p_minutes THEN
   RAISE EXCEPTION 'Applied overtime duration changed; reconcile before reversal' USING ERRCODE='PT409'; END IF;
  v_ledger:=v_ledger-v_key;
 END IF;

 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_entry.value->>'minutes','integer'),false)
   OR (v_entry.value->>'minutes')::integer NOT BETWEEN 1 AND 480 THEN
   RAISE EXCEPTION 'Invalid per-request overtime contribution' USING ERRCODE='22023'; END IF;
  v_minutes:=v_minutes+(v_entry.value->>'minutes')::integer;
 END LOOP;
 v_base_credit:=CASE WHEN pg_catalog.jsonb_typeof(v_base_override)='number'
  THEN (v_base_override#>>'{}')::bigint ELSE private.tt_attendance_credited_ms(v_in,v_base) END;
 v_target:=LEAST(v_base_credit,32400000::bigint)+v_minutes*60000;
 v_new:=v_base;
 v_new_override:=v_base_override;
 IF v_target>v_base_credit THEN
  v_new:=GREATEST(v_base,private.tt_attendance_instant_for_credit(v_in,v_target));
  -- Preserve an explicit manual credited-duration correction as an independent
  -- baseline, rather than replacing it with inferred physical elapsed time.
  v_new_override:=CASE WHEN pg_catalog.jsonb_typeof(v_base_override)='number'
   THEN pg_catalog.to_jsonb(v_target) ELSE 'null'::jsonb END;
 END IF;

 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
  v_normalized:=v_normalized||pg_catalog.jsonb_build_object(v_entry.key,v_entry.value||
   pg_catalog.jsonb_build_object('ledgerVersion',2,'mode','extended',
    'previousClockOutAt',pg_catalog.to_char(v_base AT TIME ZONE 'UTC',v_fmt),
    'previousCreditedMsOverride',v_base_override,
    'extendedClockOutAt',pg_catalog.to_char(v_new AT TIME ZONE 'UTC',v_fmt),
    'expectedCreditedMsOverride',v_new_override));
 END LOOP;
 v_after:=pg_catalog.jsonb_set(p_record,'{clockOut,timestamp}',
  pg_catalog.to_jsonb(pg_catalog.to_char(v_new AT TIME ZONE 'UTC',v_fmt)),true);
 IF v_new_override='null'::jsonb THEN v_after:=v_after-'creditedMsOverride';
 ELSE v_after:=v_after||pg_catalog.jsonb_build_object('creditedMsOverride',v_new_override); END IF;
 IF v_normalized='{}'::jsonb THEN v_after:=v_after-'overtimeAdjustments';
 ELSE v_after:=v_after||pg_catalog.jsonb_build_object('overtimeAdjustments',v_normalized); END IF;
 IF v_new IS DISTINCT FROM v_out OR v_new_override IS DISTINCT FROM v_override THEN
  v_action:=CASE WHEN p_mode='grant' THEN 'extended' WHEN v_normalized='{}'::jsonb THEN 'restored' ELSE 'deducted' END;
 END IF;
 RETURN pg_catalog.jsonb_build_object('record',v_after,'action',v_action,'reason','request_ledger_reconciled',
  'approvedMinutes',v_minutes,'targetClockOutAt',v_new);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_reconcile_completed_record(jsonb,uuid,integer,text,uuid,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Exact scheduler closure is independently attributable only when the actual
-- endpoint equals the credited-time cutoff of the bound approved request set.
-- This also permits conservative recovery of historical automatic closures.
CREATE FUNCTION private.tt_ot_auto_record_ledger(
 p_record jsonb,p_entitlements jsonb,p_actor uuid,p_now timestamptz
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_in timestamptz; v_out timestamptz; v_base timestamptz;
 v_minutes bigint; v_entry record; v_ledger jsonb:='{}'::jsonb;
 v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
BEGIN
 IF p_record#>>'{clockOut,automatic}' IS DISTINCT FROM 'true'
  OR p_record#>>'{clockOut,reason}' IS DISTINCT FROM 'approved_overtime_ended'
  OR pg_catalog.jsonb_typeof(p_record->'creditedMsOverride')='number'
  OR pg_catalog.jsonb_typeof(p_entitlements) IS DISTINCT FROM 'object'
  OR p_entitlements='{}'::jsonb THEN RETURN p_record; END IF;
 SELECT sum((value#>>'{}')::integer) INTO v_minutes FROM pg_catalog.jsonb_each(p_entitlements);
 IF v_minutes IS NULL OR v_minutes<1 OR v_minutes>2147483647 THEN RETURN p_record; END IF;
 v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
 v_base:=private.tt_auto_clockout_threshold(v_in);
 IF private.tt_duration_ot_cutoff(v_in,v_base,v_minutes::integer) IS DISTINCT FROM v_out THEN RETURN p_record; END IF;
 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(p_entitlements) LOOP
  v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_entry.key,pg_catalog.jsonb_build_object(
   'ledgerVersion',2,'requestId',v_entry.key,'minutes',v_entry.value,'mode','extended',
   'appliedAt',p_now,'appliedBy',p_actor::text,
   'previousClockOutAt',pg_catalog.to_char(v_base AT TIME ZONE 'UTC',v_fmt),
   'previousCreditedMsOverride','null'::jsonb,
   'extendedClockOutAt',pg_catalog.to_char(v_out AT TIME ZONE 'UTC',v_fmt),
   'expectedCreditedMsOverride','null'::jsonb));
 END LOOP;
 RETURN p_record||pg_catalog.jsonb_build_object('overtimeAdjustments',v_ledger);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_auto_record_ledger(jsonb,jsonb,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.tt_ot_bound_entitlements(p_ws uuid,p_owner uuid,p_record uuid,p_start timestamptz,p_exclude uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT COALESCE(pg_catalog.jsonb_object_agg(r.id::text,r.duration_minutes),'{}'::jsonb)
 FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_ws AND r.owner_id=p_owner AND r.attendance_record_id=p_record
  AND r.attendance_clock_in_at=p_start AND r.status='Approved'
  AND r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.id IS DISTINCT FROM p_exclude
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_bound_entitlements(uuid,uuid,uuid,timestamptz,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE d text; old text; replacement text; first_pos integer; last_pos integer;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)'::regprocedure),E'\r\n',E'\n');
 old:=' v_action text; v_reason text;';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment declaration drift'; END IF;
 d:=pg_catalog.replace(d,old,old||E'\n v_result jsonb; v_prior jsonb; v_record_uuid uuid;');
 old:=$old$ IF p_mode='revoke' THEN
  SELECT r INTO v_before FROM pg_catalog.jsonb_array_elements(v_state->'records') r$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment selection drift'; END IF;
 d:=pg_catalog.replace(d,old,$new$ IF p_mode IN ('grant','revoke') THEN
  SELECT r INTO v_before FROM pg_catalog.jsonb_array_elements(v_state->'records') r$new$);
 old:=' IF v_before IS NULL AND p_record_id IS NULL THEN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment fallback drift'; END IF;
 d:=pg_catalog.replace(d,old,' IF v_before IS NULL AND p_record_id IS NULL AND p_mode=''grant'' THEN');
 old:=$old$ v_adjustments:=CASE WHEN pg_catalog.jsonb_typeof(v_before->'overtimeAdjustments')='object'$old$;
 replacement:=$new$ v_record_uuid:=(v_before->>'id')::uuid;
 IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_before#>>'{clockIn,timestamp}','timestamptz'),false) THEN
  RETURN pg_catalog.jsonb_build_object('action','none','reason','invalid_attendance_times','recordId',v_before->>'id');
 END IF;
 v_in:=(v_before#>>'{clockIn,timestamp}')::timestamptz;
 IF p_mode='grant' THEN
  UPDATE public.timetracker_ot_requests SET attendance_record_id=v_record_uuid,attendance_clock_in_at=v_in
  WHERE id=p_request_id AND workspace_id=p_ws AND owner_id=p_owner AND status='Approved'
   AND ot_date=p_ot_date AND (v_in AT TIME ZONE 'Asia/Manila')::date=ot_date
   AND (attendance_record_id IS NULL OR attendance_record_id=v_record_uuid);
  IF NOT FOUND THEN RAISE EXCEPTION 'OT attendance association changed' USING ERRCODE='PT409'; END IF;
 END IF;
 v_prior:=private.tt_ot_bound_entitlements(p_ws,p_owner,v_record_uuid,v_in,p_request_id);
 -- Recover only exact, attributable automatic closures. If no marker can be
 -- proven, revocation will never deduct from unrelated actual working time.
 IF (v_before->'overtimeAdjustments' IS NULL OR v_before->'overtimeAdjustments'='{}'::jsonb)
  AND v_before#>>'{clockOut,reason}'='approved_overtime_ended' THEN
  v_before:=private.tt_ot_auto_record_ledger(v_before,
   CASE WHEN p_mode='revoke' AND p_record_id=v_record_uuid THEN
    v_prior||pg_catalog.jsonb_build_object(p_request_id::text,p_minutes) ELSE v_prior END,
   p_actor,v_now);
 END IF;
$new$||old;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment binding anchor drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);

 old:=$old$  IF v_meta IS NULL THEN
   RETURN pg_catalog.jsonb_build_object('action','monitor','recordId',v_before->>'id');
  END IF;$old$;
 replacement:=$new$  UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,updated_at=v_now
  WHERE workspace_id=p_ws AND board_id=p_board AND employee_id=p_owner AND record_id=v_record_uuid
   AND status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR');
  IF v_meta IS NULL THEN
   RETURN pg_catalog.jsonb_build_object('action','monitor','recordId',v_before->>'id');
  END IF;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Active adjustment anchor drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);

 old:=$old$  v_override:=CASE WHEN pg_catalog.jsonb_typeof(v_before->'creditedMsOverride')='number'$old$;
 first_pos:=pg_catalog.strpos(d,old);
 old:=$old$
 END IF;

 v_after:=v_after||pg_catalog.jsonb_build_object('updatedAt',$old$;
 last_pos:=pg_catalog.strpos(d,old);
 IF first_pos=0 OR last_pos<=first_pos OR pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Completed adjustment anchor drift'; END IF;
 replacement:=$new$  v_result:=private.tt_ot_reconcile_completed_record(v_before,p_request_id,p_minutes,p_mode,p_actor,v_now,v_prior);
  v_after:=v_result->'record';
  v_action:=v_result->>'action';
  IF v_after IS NOT DISTINCT FROM v_before THEN
   RETURN pg_catalog.jsonb_build_object('action','none','reason',v_result->>'reason','recordId',v_before->>'id');
  END IF;
  v_new_out:=(v_after#>>'{clockOut,timestamp}')::timestamptz;
  v_clock_out:=v_before->'clockOut';
  -- Preserve the current epoch/activation and nine-hour reopening semantics.
  IF p_mode='grant' AND p_allow_reopen AND v_new_out>v_now
   AND v_clock_out->'automatic'='true'::jsonb
   AND v_clock_out->>'reason'='nine_hour_threshold_grace_expired'
   AND private.tt_auto_clockout_mode() IS NOT DISTINCT FROM 'active'
   AND NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
    WHERE r->>'ownerId'='cloud:'||p_owner::text AND r->>'id'<>v_before->>'id'
     AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN
   SELECT c.activation_epoch,c.activated_at INTO v_epoch,v_activated
   FROM private.tt_auto_clockout_config c WHERE c.config_key='default';
   v_reopen:=v_epoch IS NOT NULL AND EXISTS(
    SELECT 1 FROM private.tt_auto_clockout_sessions s
    WHERE s.workspace_id=p_ws AND s.board_id=p_board AND s.employee_id=p_owner
     AND s.record_id=v_record_uuid AND s.status='COMPLETED'
     AND s.enrollment_epoch=v_epoch AND s.enrollment_clock_in_at>=v_activated);
  END IF;
  IF v_reopen THEN
   v_after:=(v_after-'creditedMsOverride')||pg_catalog.jsonb_build_object('clockOut','null'::jsonb);
   v_action:='reopened';
  END IF;
  v_reason:='Request-keyed overtime '||p_mode||' ('||p_minutes||' min) for '||v_key;
$new$;
 d:=pg_catalog.substr(d,1,first_pos-1)||replacement||pg_catalog.substr(d,last_pos);
 EXECUTE d;

 -- Store exact contribution evidence at both automatic closure paths.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure),E'\r\n',E'\n');
  old:=pg_catalog.substring(d from 'v_record:=v_record\|\|pg_catalog\.jsonb_build_object\([[:space:]]+''clockOut'',v_clock_out,''updatedAt'',v_stamp\);');
 IF old IS NULL THEN RAISE EXCEPTION 'Clock-out record assembly anchor missing'; END IF;
 replacement:=old||$new$
         v_record:=private.tt_ot_auto_record_ledger(v_record,
          private.tt_ot_bound_entitlements(v_session.workspace_id,v_session.employee_id,v_session.record_id,v_clock_in,NULL),
          v_session.employee_id,v_now);$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Worker closure ledger anchor drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_auto_clockout_complete(uuid,uuid,jsonb)'::regprocedure),E'\r\n',E'\n');
  old:=pg_catalog.substring(d from 'v_record:=v_record\|\|pg_catalog\.jsonb_build_object\([[:space:]]+''clockOut'',v_clock_out,''updatedAt'',v_stamp\);');
 IF old IS NULL THEN RAISE EXCEPTION 'Clock-out record assembly anchor missing'; END IF;
 replacement:=old||$new$
   v_record:=private.tt_ot_auto_record_ledger(v_record,
    private.tt_ot_bound_entitlements(v_workspace,v_actor,p_record_id,
     (v_record#>>'{clockIn,timestamp}')::timestamptz,NULL),v_actor,v_now);$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Foreground closure ledger anchor drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$patch$;
-- Project completed credited minutes once per bound request. The single
-- request behavior retains its original actual/payable distinction.
CREATE FUNCTION private.tt_ot_request_completed_credit(p_state jsonb,p_request public.timetracker_ot_requests)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_original jsonb; v_count integer; v_previous bigint; v_actual bigint; v_allocated bigint;
BEGIN
 IF p_request.attendance_record_id IS NULL OR p_request.attendance_clock_in_at IS NULL THEN RETURN NULL; END IF;
 v_original:=private.tt_duration_ot_completed_credit(p_state,p_request.owner_id,p_request.ot_date,
  p_request.attendance_record_id,p_request.attendance_clock_in_at,p_request.duration_minutes,p_request.decided_at);
 IF v_original IS NULL THEN RETURN NULL; END IF;
 SELECT count(*),COALESCE(sum(r.duration_minutes) FILTER(
  WHERE (COALESCE(r.interval_start_at,'-infinity'::timestamptz),r.id)<
   (COALESCE(p_request.interval_start_at,'-infinity'::timestamptz),p_request.id)),0)
 INTO v_count,v_previous
 FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_request.workspace_id AND r.owner_id=p_request.owner_id
  AND r.attendance_record_id=p_request.attendance_record_id
  AND r.attendance_clock_in_at=p_request.attendance_clock_in_at
  AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
 IF v_count<=1 THEN RETURN v_original; END IF;
 v_actual:=(v_original->>'actualMinutes')::bigint;
 v_allocated:=LEAST(p_request.duration_minutes::bigint,GREATEST(0,v_actual-v_previous));
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_allocated,'payableMinutes',v_allocated);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_request_completed_credit(jsonb,public.timetracker_ot_requests)
 FROM PUBLIC,anon,authenticated,service_role;

DO $snapshot$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure),E'\r\n',E'\n');
 old:=$old$'attendanceCredit',CASE WHEN r.ot_policy='duration-v1' AND r.status='Approved' THEN
   private.tt_duration_ot_completed_credit(v_attendance_state,r.owner_id,r.ot_date,r.attendance_record_id,
    r.attendance_clock_in_at,r.duration_minutes,r.decided_at) END$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'OT snapshot credit anchor drift'; END IF;
 d:=pg_catalog.replace(d,old,$new$'attendanceCredit',CASE WHEN r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.status='Approved' THEN
   private.tt_ot_request_completed_credit(v_attendance_state,r) END$new$);
 old:=$old$'durationOtContract','tt-duration-ot-1'$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'OT snapshot contract anchor drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,old||$new$,'exactPlacementOtContract','tt-ot-exact-placement-1'$new$);
END;
$snapshot$;

NOTIFY pgrst,'reload schema';
COMMIT;
