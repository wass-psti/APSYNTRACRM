-- Rollback-only current-baseline certification. Never run on production.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'apsyntra_tt_manual_hybrid_disposable' THEN
  RAISE EXCEPTION 'Disposable hybrid database required'; END IF;
END;
$guard$;

-- Exercise the exact request ledger independently, including non-LIFO reversal.
DO $ledger$
DECLARE
 a constant uuid:='31000000-0000-4000-8000-000000000001';
 b constant uuid:='31000000-0000-4000-8000-000000000002';
 actor constant uuid:='20000000-0000-4000-8000-000000000001';
 started constant timestamptz:='2026-11-20T00:00:00Z';
 base timestamptz:=private.tt_auto_clockout_threshold(started);
 record jsonb; original jsonb; result jsonb; repeat_result jsonb;
BEGIN
 original:=jsonb_build_object('id','ledger-test','clockIn',jsonb_build_object('timestamp',started),
  'clockOut',jsonb_build_object('timestamp',base,'geo',jsonb_build_object('status','captured')));
 record:=original;
 result:=private.tt_ot_reconcile_completed_record(record,a,390,'grant',actor,base,'{}');
 record:=result->'record';
 result:=private.tt_ot_reconcile_completed_record(record,b,425,'grant',actor,base,'{}');
 record:=result->'record';
 IF private.tt_attendance_credited_ms(started,(record#>>'{clockOut,timestamp}')::timestamptz)<>1355::bigint*60000
  OR (result->>'approvedMinutes')::int<>815
  OR NOT ((record->'overtimeAdjustments') ? a::text AND (record->'overtimeAdjustments') ? b::text)
 THEN RAISE EXCEPTION 'Cumulative completed credit failed: %',result; END IF;
 repeat_result:=private.tt_ot_reconcile_completed_record(record,b,425,'grant',actor,base,'{}');
 IF repeat_result->'record' IS DISTINCT FROM record THEN RAISE EXCEPTION 'Repeated grant is not idempotent'; END IF;
 result:=private.tt_ot_reconcile_completed_record(record,a,390,'revoke',actor,base,'{}');
 record:=result->'record';
 IF private.tt_attendance_credited_ms(started,(record#>>'{clockOut,timestamp}')::timestamptz)<>965::bigint*60000
  OR (record->'overtimeAdjustments') ? a::text OR NOT ((record->'overtimeAdjustments') ? b::text)
 THEN RAISE EXCEPTION 'Non-LIFO reversal failed: %',result; END IF;
 result:=private.tt_ot_reconcile_completed_record(record,b,425,'revoke',actor,base,'{}');
 record:=result->'record';
 IF (record#>>'{clockOut,timestamp}')::timestamptz IS DISTINCT FROM base
  OR record ? 'overtimeAdjustments' OR record#>'{clockOut,geo}' IS DISTINCT FROM original#>'{clockOut,geo}'
 THEN RAISE EXCEPTION 'Final reversal did not restore baseline and GPS'; END IF;
 result:=private.tt_ot_reconcile_completed_record(original,a,390,'revoke',actor,base,'{}');
 IF result->'record' IS DISTINCT FROM original OR result->>'reason'<>'no_proven_applied_credit'
 THEN RAISE EXCEPTION 'Unmarked attendance was altered'; END IF;
 IF private.tt_attendance_credited_ms(started,private.tt_duration_ot_cutoff(started,base,815))<>1355::bigint*60000
  OR private.tt_duration_ot_cutoff(started,base,0) IS DISTINCT FROM base THEN
  RAISE EXCEPTION 'Cumulative credited cutoff failed'; END IF;
 record:=original||jsonb_build_object('creditedMsOverride',30000000);
 result:=private.tt_ot_reconcile_completed_record(record,a,1,'grant',actor,base,'{}');
 IF (result#>>'{record,creditedMsOverride}')::bigint<>30060000 THEN RAISE EXCEPTION 'Manual override baseline lost'; END IF;
 result:=private.tt_ot_reconcile_completed_record(result->'record',a,1,'revoke',actor,base,'{}');
 IF (result#>>'{record,creditedMsOverride}')::bigint<>30000000 THEN RAISE EXCEPTION 'Manual override not restored'; END IF;
 record:=private.tt_ot_reconcile_completed_record(original,a,390,'grant',actor,base,'{}')->'record';
 record:=jsonb_set(record,'{clockOut,timestamp}',to_jsonb(base::text),true);
 BEGIN
  PERFORM private.tt_ot_reconcile_completed_record(record,a,390,'revoke',actor,base,'{}');
  RAISE EXCEPTION 'Stale manual correction was silently overwritten';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 RAISE NOTICE 'PASS: cumulative 815 minutes, idempotency, non-LIFO reversal, no unmarked debit, manual override, stale correction and cutoff';
END;
$ledger$;

-- Use the actual existing scoped role/session fixtures and the real RPCs.
DO $rpc$
DECLARE
 ws constant uuid:='10000000-0000-4000-8000-000000000001';
 board constant uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
 admin constant uuid:='20000000-0000-4000-8000-000000000001';
 emp constant uuid:='21000000-0000-4000-8000-000000000001';
 admin_session constant uuid:='22000000-0000-4000-8000-000000000002';
 emp_session constant uuid:='22000000-0000-4000-8000-000000000001';
 today date:=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 d date:=today-10; rec uuid; a uuid; b uuid; c uuid;
 started timestamptz; base timestamptz; receipt jsonb; state jsonb; logrow jsonb;
 decision_at timestamptz; rev bigint; now_at timestamptz; snapshot jsonb; credit_sum bigint;
BEGIN
 IF has_function_privilege('anon','public.timetracker_ot_place_request(uuid,uuid,text,integer,time)','EXECUTE')
  OR NOT has_function_privilege('authenticated','public.timetracker_ot_place_request(uuid,uuid,text,integer,time)','EXECUTE')
 THEN RAISE EXCEPTION 'Historical placement RPC grants drift'; END IF;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM set_config('request.jwt.claim.session_id',admin_session::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin::text,'session_id',admin_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','System Admin',true);

 -- The actual attendance creation RPC constructs a canonical completed log.
 INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by)
 VALUES(ws,'time-tracker','timetracker.attendance.v1','shared','*','{"records":[]}',1,admin)
 ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO NOTHING;
 SELECT revision INTO rev FROM public.module_state_entries WHERE workspace_id=ws
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 started:=(d+time '00:00') AT TIME ZONE 'Asia/Manila';
 base:=private.tt_auto_clockout_threshold(started);
 receipt:=public.timetracker_attendance_admin_create_historical(board,emp,d,started,NULL,'standard',
  'Office-Base Duty',NULL,'Isolated cumulative overtime historical log',rev,gen_random_uuid());
 rec:=(receipt->>'recordId')::uuid;
 IF rec IS NULL THEN RAISE EXCEPTION 'Canonical historical log creation failed'; END IF;

 receipt:=public.timetracker_ot_submit_manual_duration(board,emp,d,390,'Isolated original historical work');
 a:=(receipt->>'id')::uuid;
 receipt:=public.timetracker_ot_decide_manual_duration(board,a,'Approved');
 IF receipt->>'status'<>'Approved' THEN RAISE EXCEPTION 'Original approval failed'; END IF;
 BEGIN
  PERFORM public.timetracker_ot_submit_manual_interval(board,emp,d,time '15:30',time '22:35','Unreconciled additional work');
  RAISE EXCEPTION 'Unknown historical placement was silently bypassed';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 receipt:=public.timetracker_ot_place_request(board,a,'Approved',390,time '09:00');
 IF receipt->>'status'<>'Approved' OR (receipt->>'durationMinutes')::integer<>390
  OR (receipt->>'intervalEndAt')::timestamptz IS DISTINCT FROM ((d+time '15:30') AT TIME ZONE 'Asia/Manila')
 THEN RAISE EXCEPTION 'Historical placement receipt mismatch: %',receipt; END IF;
 receipt:=public.timetracker_ot_place_request(board,a,'Approved',390,time '09:00');
 IF receipt->>'unchanged'<>'true' THEN RAISE EXCEPTION 'Placement retry not idempotent'; END IF;
 BEGIN
  PERFORM public.timetracker_ot_place_request(board,a,'Approved',390,time '09:01');
  RAISE EXCEPTION 'Existing placement was overwritten';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.timetracker_ot_submit_manual_interval(board,emp,d,time '15:29',time '15:31','Overlapping interval candidate');
  RAISE EXCEPTION 'Actual overlap accepted';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 receipt:=public.timetracker_ot_submit_manual_interval(board,emp,d,time '15:30',time '22:35','Isolated independent exact-minute work');
 b:=(receipt->>'id')::uuid;
 IF (receipt->>'durationMinutes')::int<>425 THEN RAISE EXCEPTION 'Exact 425-minute filing failed'; END IF;
 receipt:=public.timetracker_ot_decide_manual_duration(board,b,'Approved');
 IF receipt->>'status'<>'Approved' THEN RAISE EXCEPTION 'Additional approval failed'; END IF;
 IF (SELECT count(*) FROM public.timetracker_ot_requests WHERE id IN(a,b) AND attendance_record_id=rec AND status='Approved')<>2
 THEN RAISE EXCEPTION 'Both approvals did not bind canonical log'; END IF;
 SELECT value::jsonb INTO state FROM public.module_state_entries WHERE workspace_id=ws
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 SELECT r INTO logrow FROM jsonb_array_elements(state->'records') r WHERE r->>'id'=rec::text;
 IF private.tt_attendance_credited_ms(started,(logrow#>>'{clockOut,timestamp}')::timestamptz)<>1355::bigint*60000
 THEN RAISE EXCEPTION 'Actual signed-scope cumulative completed adjustment failed: %',logrow; END IF;

 -- Verify the signed projection and a completed-log duration correction.
 snapshot:=public.timetracker_ot_snapshot(board);
 SELECT sum((r#>>'{attendanceCredit,payableMinutes}')::bigint) INTO credit_sum
 FROM jsonb_array_elements(snapshot->'rows') r WHERE r->>'id' IN (a::text,b::text);
 IF credit_sum IS DISTINCT FROM 815::bigint THEN
  RAISE EXCEPTION 'Cumulative signed snapshot credit mismatch: %',credit_sum; END IF;
 receipt:=public.timetracker_ot_edit_request(board,b,'Approved',424,'One-minute historical duration correction');
 IF (receipt->>'durationMinutes')::integer IS DISTINCT FROM 424 OR NOT EXISTS(
  SELECT 1 FROM public.timetracker_ot_requests WHERE id=b AND interval_end_at-interval_start_at=interval '424 minutes')
 THEN RAISE EXCEPTION 'Approved duration correction lost interval'; END IF;
 SELECT value::jsonb INTO state FROM public.module_state_entries WHERE workspace_id=ws
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 SELECT r INTO logrow FROM jsonb_array_elements(state->'records') r WHERE r->>'id'=rec::text;
 IF private.tt_attendance_credited_ms(started,(logrow#>>'{clockOut,timestamp}')::timestamptz) IS DISTINCT FROM 1354::bigint*60000
  OR (logrow#>>ARRAY['overtimeAdjustments',a::text,'minutes'])::integer IS DISTINCT FROM 390
  OR (logrow#>>ARRAY['overtimeAdjustments',b::text,'minutes'])::integer IS DISTINCT FROM 424
 THEN RAISE EXCEPTION 'Approved edit changed another request contribution'; END IF;
 receipt:=public.timetracker_ot_edit_request(board,b,'Approved',425,'Restore original exact duration');
 SELECT value::jsonb INTO state FROM public.module_state_entries WHERE workspace_id=ws
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 SELECT r INTO logrow FROM jsonb_array_elements(state->'records') r WHERE r->>'id'=rec::text;
 IF private.tt_attendance_credited_ms(started,(logrow#>>'{clockOut,timestamp}')::timestamptz) IS DISTINCT FROM 1355::bigint*60000
 THEN RAISE EXCEPTION 'Approved edit did not restore cumulative credit'; END IF;
 RAISE NOTICE 'PASS: signed cumulative credit projection and approved exact-minute correction';
 SELECT decided_at INTO decision_at FROM public.timetracker_ot_requests WHERE id=a;
 receipt:=public.timetracker_ot_edit_decision(board,a,'Approved',decision_at,'Rejected');
 IF receipt->>'status'<>'Rejected' THEN RAISE EXCEPTION 'Reversal decision failed'; END IF;
 SELECT value::jsonb INTO state FROM public.module_state_entries WHERE workspace_id=ws
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 SELECT r INTO logrow FROM jsonb_array_elements(state->'records') r WHERE r->>'id'=rec::text;
 IF private.tt_attendance_credited_ms(started,(logrow#>>'{clockOut,timestamp}')::timestamptz)<>965::bigint*60000
 THEN RAISE EXCEPTION 'Non-LIFO rejection removed unrelated credit'; END IF;
 receipt:=public.timetracker_ot_delete_request(board,b,'Approved');
 IF receipt->>'status'<>'Withdrawn' THEN RAISE EXCEPTION 'Deletion failed'; END IF;
 SELECT value::jsonb INTO state FROM public.module_state_entries WHERE workspace_id=ws
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 SELECT r INTO logrow FROM jsonb_array_elements(state->'records') r WHERE r->>'id'=rec::text;
 IF (logrow#>>'{clockOut,timestamp}')::timestamptz IS DISTINCT FROM base OR logrow ? 'overtimeAdjustments'
 THEN RAISE EXCEPTION 'Final deletion failed to restore baseline'; END IF;

 -- Employee interval path: 1 minute, 480 minutes and overnight exact placement.
 PERFORM set_config('request.jwt.claim.sub',emp::text,true);
 PERFORM set_config('request.jwt.claim.session_id',emp_session::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',emp::text,'session_id',emp_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','Employee',true);
 receipt:=public.timetracker_ot_submit_interval(board,today,time '00:00',time '00:01','One minute exact employee request');
 IF (receipt->>'durationMinutes')::int<>1 THEN RAISE EXCEPTION 'One-minute employee interval failed'; END IF;
 c:=(receipt->>'id')::uuid;
 receipt:=public.timetracker_ot_submit_interval(board,today,time '16:00',time '00:00','Eight hours exact overnight request');
 IF (receipt->>'durationMinutes')::int<>480 OR
  (receipt->>'intervalEndAt')::timestamptz IS DISTINCT FROM ((today+1)::timestamp AT TIME ZONE 'Asia/Manila')
 THEN RAISE EXCEPTION 'Eight-hour overnight interval failed'; END IF;
 BEGIN
  PERFORM public.timetracker_ot_submit_interval(board,today,time '00:01',time '20:02','Oversized employee interval request');
  RAISE EXCEPTION '1201-minute request accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.timetracker_ot_submit_interval(board,today,time '00:01',time '00:02:30','Fractional minute employee request');
  RAISE EXCEPTION 'Fractional minute request accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 receipt:=public.timetracker_ot_edit_request(board,c,'Submitted',2,'Edited exact employee interval');
 IF NOT EXISTS(SELECT 1 FROM public.timetracker_ot_requests WHERE id=c AND duration_minutes=2
  AND interval_end_at-interval_start_at=interval '2 minutes') THEN RAISE EXCEPTION 'Edit removed placement'; END IF;
 -- Use the real snapshot and verify that request credit is not double counted.
 -- The prior requests have been withdrawn/rejected; the current pending
 -- exact-minute requests will be applied to a real open attendance record.
 RAISE NOTICE 'PASS: signed-scope exact placement, historical reconciliation, overlap, cumulative approval, non-LIFO rejection, deletion, individual bounds, overnight and edit';
END;
$rpc$;

DO $worker$
DECLARE
 ws constant uuid:='10000000-0000-4000-8000-000000000001';
 board constant uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
 admin constant uuid:='20000000-0000-4000-8000-000000000001';
 emp constant uuid:='21000000-0000-4000-8000-000000000001';
 admin_session constant uuid:='22000000-0000-4000-8000-000000000002';
 today date:=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 started timestamptz; base timestamptz; cutoff timestamptz;
 rec uuid; rev bigint; result jsonb; req record; queue jsonb; snapshot jsonb;
 worker_def text; worker_anchor constant text:='v_now timestamptz:=clock_timestamp();';
 state jsonb; logrow jsonb; credit_sum bigint;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM set_config('request.jwt.claim.session_id',admin_session::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin::text,'session_id',admin_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','System Admin',true);
 PERFORM private.tt_activate_isolated_auto_clockout(today,0);
 started:=date_trunc('milliseconds',GREATEST(today::timestamp AT TIME ZONE 'Asia/Manila',clock_timestamp()-interval '20 minutes'));
 base:=private.tt_auto_clockout_threshold(started);
 cutoff:=private.tt_duration_ot_cutoff(started,base,482);
 SELECT revision INTO rev FROM public.module_state_entries WHERE workspace_id=ws AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 result:=public.timetracker_attendance_admin_create(board,emp,started,'Office-Base Duty',NULL,'Cumulative OT active log acceptance',rev);
 rec:=(result->>'recordId')::uuid;
 IF rec IS NULL THEN RAISE EXCEPTION 'Active log creation failed: %',result; END IF;
 FOR req IN SELECT id FROM public.timetracker_ot_requests
  WHERE workspace_id=ws AND owner_id=emp AND ot_date=today AND status='Submitted'
   AND ot_policy='duration-v1' ORDER BY interval_start_at
 LOOP
  result:=public.timetracker_ot_decide_duration(board,req.id,'Approved');
  IF result->>'status'<>'Approved' THEN RAISE EXCEPTION 'Active OT approval failed'; END IF;
 END LOOP;
 IF (SELECT sum(duration_minutes) FROM public.timetracker_ot_requests
  WHERE workspace_id=ws AND owner_id=emp AND attendance_record_id=rec AND status='Approved') IS DISTINCT FROM 482::bigint
 THEN RAISE EXCEPTION 'Multiple active approvals did not bind'; END IF;
 PERFORM private.tt_reconcile_auto_clockout_sessions();
 result:=private.tt_process_auto_clockouts();
 IF result->>'failed' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Real scheduler failed: %',result; END IF;
 SELECT to_jsonb(s) INTO queue FROM private.tt_auto_clockout_sessions s WHERE s.board_id=board AND s.record_id=rec;
 IF (queue->>'overtime_cutoff_at')::timestamptz IS DISTINCT FROM cutoff
  OR queue->>'status' IS DISTINCT FROM 'MONITORING'
 THEN RAISE EXCEPTION 'Real cumulative worker did not schedule exact cutoff: %',queue; END IF;
 snapshot:=public.timetracker_ot_snapshot(board);
 IF snapshot->>'exactPlacementOtContract' IS DISTINCT FROM 'tt-ot-exact-placement-1'
 THEN RAISE EXCEPTION 'Exact placement contract not advertised'; END IF;
 RAISE NOTICE 'PASS: actual scheduler uses cumulative 482-minute approval on one active attendance record';

 -- Deterministically advance only the existing worker evaluation clock in
 -- this rollback-only fixture, as in cp-tt-auto-clockout-02-disposable-acceptance.
 -- No production clock, source file, or persisted function is changed.
 worker_def:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
 IF cardinality(string_to_array(worker_def,worker_anchor))<>2 THEN
  RAISE EXCEPTION 'Disposable worker clock anchor drift'; END IF;
 PERFORM set_config('apsyntra.test_auto_clockout_now',(cutoff+interval '1 minute')::text,true);
 EXECUTE replace(worker_def,worker_anchor,
  'v_now timestamptz:=current_setting(''apsyntra.test_auto_clockout_now'')::timestamptz;');
 result:=private.tt_process_auto_clockouts();
 IF result->>'failed' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Cumulative closure worker failed: %',result; END IF;
 SELECT to_jsonb(s) INTO queue FROM private.tt_auto_clockout_sessions s WHERE s.board_id=board AND s.record_id=rec;
 SELECT value::jsonb INTO state FROM public.module_state_entries WHERE workspace_id=ws AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 SELECT r INTO logrow FROM jsonb_array_elements(state->'records') r WHERE r->>'id'=rec::text;
 IF queue->>'status' IS DISTINCT FROM 'COMPLETED'
  OR (logrow#>>'{clockOut,timestamp}')::timestamptz IS DISTINCT FROM cutoff
  OR logrow#>>'{clockOut,reason}' IS DISTINCT FROM 'approved_overtime_ended'
  OR (SELECT count(*) FROM jsonb_each(logrow->'overtimeAdjustments'))<>2
  OR private.tt_attendance_credited_ms(started,cutoff) IS DISTINCT FROM 1022::bigint*60000
 THEN RAISE EXCEPTION 'Actual cumulative closure or adjustment ledger mismatch: %',queue; END IF;
 snapshot:=public.timetracker_ot_snapshot(board);
 SELECT sum((r#>>'{attendanceCredit,payableMinutes}')::bigint) INTO credit_sum
 FROM jsonb_array_elements(snapshot->'rows') r
 WHERE r->>'attendanceRecordId'=rec::text AND r->>'status'='Approved';
 IF credit_sum IS DISTINCT FROM 482::bigint THEN RAISE EXCEPTION 'Closed cumulative payable credit mismatch: %',credit_sum; END IF;
 RAISE NOTICE 'PASS: actual worker closure, two attributable adjustments, and signed payable credit under deterministic disposable evaluation clock';
END;
$worker$;
ROLLBACK;
