-- Disposable acceptance: cross-midnight submission, original date, duration, approve/reject and manual filing.
BEGIN;
DO $test$
DECLARE
 v_board uuid:='10000000-0000-4000-8000-000000000020';
 v_employee uuid:='10000000-0000-4000-8000-000000000011';
 v_employee2 uuid:='10000000-0000-4000-8000-000000000012';
 v_hr uuid:='10000000-0000-4000-8000-000000000013';
 v_admin uuid:='10000000-0000-4000-8000-000000000014';
 v_workspace uuid:='10000000-0000-4000-8000-000000000020';
 v_day date:=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-1;
 v_receipt jsonb; v_snapshot jsonb; v_id uuid; v_start timestamptz; v_end timestamptz; v_status text;
 v_today date; v_now timestamptz; v_start_time time; v_end_time time;
BEGIN
 INSERT INTO public.profiles(id,email,status) VALUES
  (v_employee,'tt-ot-employee-1@example.invalid','active'),
  (v_employee2,'tt-ot-employee-2@example.invalid','active'),
  (v_hr,'tt-ot-hr@example.invalid','active'),
  (v_admin,'tt-ot-admin@example.invalid','active')
 ON CONFLICT(id) DO UPDATE SET status='active';
 INSERT INTO public.workspace_members(user_id,workspace_id,active)
 VALUES(v_employee,v_workspace,true),(v_employee2,v_workspace,true);
 PERFORM set_config('test.hr',v_hr::text,true);
 PERFORM set_config('test.admin',v_admin::text,true);
 PERFORM set_config('test.actor',v_employee::text,true);
 v_receipt:=public.timetracker_ot_submit_interval(v_board,v_day,'22:00','02:00','Overnight maintenance and service completion');
 v_id:=(v_receipt->>'id')::uuid;
 IF (v_receipt->>'durationMinutes')::integer<>240 THEN RAISE EXCEPTION 'Expected 240 minutes for 22:00–02:00'; END IF;
 SELECT interval_start_at,interval_end_at,ot_date INTO v_start,v_end,v_day
 FROM public.timetracker_ot_requests WHERE id=v_id;
 v_snapshot:=public.timetracker_ot_snapshot(v_board);
 SELECT row_value INTO v_snapshot
 FROM jsonb_array_elements(v_snapshot->'rows') row_value
 WHERE row_value->>'id'=v_id::text;
 IF v_snapshot IS NULL OR (v_snapshot->>'intervalStartAt')::timestamptz IS DISTINCT FROM v_start
  OR (v_snapshot->>'intervalEndAt')::timestamptz IS DISTINCT FROM v_end THEN
  RAISE EXCEPTION 'Signed OT snapshot did not expose the stored interval'; END IF;
 IF (v_start AT TIME ZONE 'Asia/Manila')::date<>v_day OR
    (v_end AT TIME ZONE 'Asia/Manila')::date<>v_day+1 OR
    extract(epoch FROM v_end-v_start)/60<>240 THEN
  RAISE EXCEPTION 'Original work date or next-day interval was not retained'; END IF;
 PERFORM set_config('test.actor',v_hr::text,true);
 PERFORM public.timetracker_ot_decide_duration(v_board,v_id,'Approved');
 SELECT status INTO v_status FROM public.timetracker_ot_requests WHERE id=v_id;
 IF v_status<>'Approved' THEN RAISE EXCEPTION 'Historical overnight approval failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests WHERE id=v_id AND attendance_record_id IS NOT NULL) THEN
  RAISE EXCEPTION 'Completed overnight request must not bind to a closed attendance session'; END IF;

 PERFORM set_config('test.actor',v_employee2::text,true);
 v_receipt:=public.timetracker_ot_submit_interval(v_board,v_day,'23:00','01:00','Overnight inventory count and reconciliation');
 v_id:=(v_receipt->>'id')::uuid;
 IF (v_receipt->>'durationMinutes')::integer<>120 THEN RAISE EXCEPTION 'Expected 120 minutes for 23:00–01:00'; END IF;
 PERFORM set_config('test.actor',v_hr::text,true);
 PERFORM public.timetracker_ot_decide_duration(v_board,v_id,'Rejected');
 SELECT status INTO v_status FROM public.timetracker_ot_requests WHERE id=v_id;
 IF v_status<>'Rejected' THEN RAISE EXCEPTION 'Historical overnight rejection failed'; END IF;

 PERFORM set_config('test.actor',v_admin::text,true);
 v_receipt:=public.timetracker_ot_submit_manual_interval(v_board,v_employee2,v_day,'22:00','02:00',
  'Administrative overnight entry for completed maintenance');
 IF (v_receipt->>'durationMinutes')::integer<>240 OR v_receipt->>'otPolicy'<>'manual-duration-v1' THEN
  RAISE EXCEPTION 'Manual overnight submission receipt mismatch'; END IF;
 IF (v_receipt->>'intervalEndAt')::timestamptz<=(v_receipt->>'intervalStartAt')::timestamptz THEN
  RAISE EXCEPTION 'Manual overnight interval did not cross midnight'; END IF;
 v_id:=(v_receipt->>'id')::uuid;

 -- Multiple non-overlapping intervals are allowed for the same employee/work date.
 -- The next administrative interval begins exactly when the existing interval ends.
 v_receipt:=public.timetracker_ot_submit_manual_interval(
  v_board,v_employee2,v_day,'02:00','04:00',
  'Second adjacent administrative interval for overnight acceptance');
 IF (v_receipt->>'durationMinutes')::integer<>120 THEN
  RAISE EXCEPTION 'Adjacent administrative interval was not accepted'; END IF;

 -- Touching endpoints are not overlaps; a later employee interval can follow.
 v_receipt:=public.timetracker_ot_submit_interval(
  v_board,v_day,'04:00','06:00',
  'Third adjacent employee interval for overnight acceptance');
 IF (v_receipt->>'durationMinutes')::integer<>120 THEN
  RAISE EXCEPTION 'Adjacent employee interval was not accepted'; END IF;

 -- A true overlap must be rejected even when the earlier request is approved.
 PERFORM set_config('test.actor',v_hr::text,true);
 PERFORM public.timetracker_ot_decide_manual_duration(v_board,v_id,'Approved');
 PERFORM set_config('test.actor',v_employee2::text,true);
 BEGIN
  PERFORM public.timetracker_ot_submit_interval(
   v_board,v_day,'03:30','05:30',
   'Overlapping employee interval must be rejected');
  RAISE EXCEPTION 'Overlapping employee interval was unexpectedly accepted';
 EXCEPTION WHEN SQLSTATE '23P01' THEN
  IF SQLERRM NOT LIKE 'Overtime interval overlaps%' THEN RAISE; END IF;
 END;

 -- Cross-midnight overlap is checked against the actual timestamp range,
 -- even when the overlapping request uses the next Philippine work date.
 IF NOT private.tt_ot_interval_conflicts(
  v_workspace,v_employee2,v_day+1,
  ((v_day+1+time '01:00') AT TIME ZONE 'Asia/Manila'),
  ((v_day+1+time '03:00') AT TIME ZONE 'Asia/Manila'),
  NULL) THEN
  RAISE EXCEPTION 'Adjacent work-date overlap was not detected';
 END IF;
 -- Current Philippine date is accepted only for a completed interval.
 v_now:=pg_catalog.clock_timestamp();
 v_today:=(v_now AT TIME ZONE 'Asia/Manila')::date;
 IF (v_now AT TIME ZONE 'Asia/Manila')::time>=time '01:00' THEN
  v_end_time:=date_trunc('hour',(v_now AT TIME ZONE 'Asia/Manila')-interval '30 minutes')::time
   + (floor(extract(minute FROM (v_now AT TIME ZONE 'Asia/Manila')-interval '30 minutes')/30)*interval '30 minutes');
  v_start_time:=v_end_time-interval '30 minutes';
  IF v_start_time>=time '00:00' AND v_end_time>v_start_time THEN
   v_receipt:=public.timetracker_ot_submit_manual_interval(v_board,v_employee,v_today,v_start_time,v_end_time,
    'Completed current-day administrative overtime acceptance');
   IF (v_receipt->>'durationMinutes')::integer<>30 OR v_receipt->>'otPolicy'<>'manual-duration-v1' THEN
    RAISE EXCEPTION 'Completed current-day administrative interval was not accepted as 30 minutes'; END IF;
   SELECT ot_date,interval_start_at,interval_end_at INTO v_day,v_start,v_end
    FROM public.timetracker_ot_requests WHERE id=(v_receipt->>'id')::uuid;
   IF v_day<>v_today OR (v_start AT TIME ZONE 'Asia/Manila')::date<>v_today OR
      (v_end AT TIME ZONE 'Asia/Manila')::date<>v_today OR v_end>v_now OR
      extract(epoch FROM v_end-v_start)/60<>30 THEN
    RAISE EXCEPTION 'Current-day administrative entry did not retain the elapsed Philippine work date'; END IF;
  END IF;
 ELSE
  RAISE NOTICE 'SKIP current-day completed-interval success case: disposable PostgreSQL clock is within the first hour of Philippine day';
 END IF;

 -- The same current-day RPC must reject an interval whose ending instant is still in the future.
 v_start_time:=((v_now AT TIME ZONE 'Asia/Manila')::time+interval '30 minutes')::time;
 v_end_time:=((v_now AT TIME ZONE 'Asia/Manila')::time+interval '90 minutes')::time;
 BEGIN
  PERFORM public.timetracker_ot_submit_manual_interval(v_board,v_employee2,v_today,v_start_time,v_end_time,
   'Future current-day administrative interval must be rejected');
  RAISE EXCEPTION 'Future current-day administrative interval was unexpectedly accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN
  IF SQLERRM NOT LIKE 'Manual overtime interval must have elapsed%' THEN RAISE; END IF;
 END;
 RAISE NOTICE 'PASS: employee overnight submit/approve/reject, manual overnight submit and current-day completion';
END
$test$;
ROLLBACK;
