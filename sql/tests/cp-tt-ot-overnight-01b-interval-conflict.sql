-- CP-TT-OT-OVERNIGHT-01B: isolated PostgreSQL interval-conflict acceptance.
-- Run after the overnight 01, 01A and pending 01B migrations.
BEGIN;
DO $test$
DECLARE
 v_workspace uuid:='10000000-0000-4000-8000-000000000001';
 v_employee uuid:='21000000-0000-4000-8000-000000000011';
 v_employee2 uuid:='21000000-0000-4000-8000-000000000012';
 v_admin uuid:='21000000-0000-4000-8000-000000000013';
 v_day date:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-1;
 v_first uuid;v_second uuid;v_third uuid;v_duration uuid;
 v_start timestamptz;v_end timestamptz;v_count integer;
BEGIN
 INSERT INTO public.profiles(id,email,display_name,status) VALUES
  (v_employee,'ot-01b-employee@example.invalid','OT 01B Employee','active'),
  (v_employee2,'ot-01b-employee2@example.invalid','OT 01B Employee 2','active'),
  (v_admin,'ot-01b-admin@example.invalid','OT 01B Admin','active')
 ON CONFLICT(id) DO UPDATE SET status='active';

 v_start:=(v_day+time '22:00') AT TIME ZONE 'Asia/Manila';
 v_end:=(v_day+1+time '02:00') AT TIME ZONE 'Asia/Manila';
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,
   submission_source,ot_policy,interval_start_at,interval_end_at)
 VALUES(v_workspace,v_employee,v_day,240,'First overnight interval for overlap acceptance',
  'Submitted',v_admin,'manual_admin','manual-duration-v1',v_start,v_end)
 RETURNING id INTO v_first;

 -- Exact endpoint contact is permitted.
 IF private.tt_ot_interval_conflicts(v_workspace,v_employee,v_day,
   v_end,(v_day+1+time '04:00') AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Adjacent interval touching the existing end was incorrectly blocked';
 END IF;

 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,
   submission_source,ot_policy,interval_start_at,interval_end_at)
 VALUES(v_workspace,v_employee,v_day,120,'Second adjacent administrative interval',
  'Submitted',v_admin,'manual_admin','manual-duration-v1',v_end,
  (v_day+1+time '04:00') AT TIME ZONE 'Asia/Manila')
 RETURNING id INTO v_second;

 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,
   submission_source,ot_policy,interval_start_at,interval_end_at)
 VALUES(v_workspace,v_employee,v_day,120,'Third adjacent employee interval',
  'Submitted',v_employee,'employee','duration-v1',
  (v_day+1+time '04:00') AT TIME ZONE 'Asia/Manila',
  (v_day+1+time '06:00') AT TIME ZONE 'Asia/Manila')
 RETURNING id INTO v_third;

 SELECT count(*) INTO v_count FROM public.timetracker_ot_requests
 WHERE workspace_id=v_workspace AND owner_id=v_employee AND ot_date=v_day
  AND status IN ('Submitted','Approved');
 IF v_count<>3 THEN RAISE EXCEPTION 'Expected three active non-overlapping intervals on one work date, found %',v_count; END IF;

 -- A genuine overlap on the same work date must be detected.
 IF NOT private.tt_ot_interval_conflicts(v_workspace,v_employee,v_day,
   (v_day+time '01:30') AT TIME ZONE 'Asia/Manila',
   (v_day+time '03:30') AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Same-date overlapping interval was not detected';
 END IF;

 -- The same check must include the prior work date when its interval crosses midnight.
 IF NOT private.tt_ot_interval_conflicts(v_workspace,v_employee,v_day+1,
   ((v_day+1+time '01:00') AT TIME ZONE 'Asia/Manila'),
   ((v_day+1+time '03:00') AT TIME ZONE 'Asia/Manila'),NULL) THEN
  RAISE EXCEPTION 'Cross-work-date overnight overlap was not detected';
 END IF;

 -- Approved requests remain active for overlap purposes.
 UPDATE public.timetracker_ot_requests SET status='Approved',
  decided_by=v_admin,decided_at=pg_catalog.clock_timestamp()
 WHERE id=v_first;
 IF NOT private.tt_ot_interval_conflicts(v_workspace,v_employee,v_day,
   (v_day+time '01:30') AT TIME ZONE 'Asia/Manila',
   (v_day+time '03:30') AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Approved interval stopped blocking overlap';
 END IF;

 -- Rejected and withdrawn intervals no longer block refiling.
 UPDATE public.timetracker_ot_requests SET status='Rejected',
  decided_by=v_admin,decided_at=pg_catalog.clock_timestamp()
 WHERE id=v_first;
 IF private.tt_ot_interval_conflicts(v_workspace,v_employee,v_day,
   (v_day+time '22:00') AT TIME ZONE 'Asia/Manila',
   (v_day+time '23:00') AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Rejected interval incorrectly blocked a new request';
 END IF;
 UPDATE public.timetracker_ot_requests SET status='Withdrawn',
  decided_by=v_admin,decided_at=pg_catalog.clock_timestamp()
 WHERE id=v_second;
 IF private.tt_ot_interval_conflicts(v_workspace,v_employee,v_day,
   (v_day+time '02:00') AT TIME ZONE 'Asia/Manila',
   (v_day+time '03:00') AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Withdrawn interval incorrectly blocked a new request';
 END IF;

 -- A duration-only request has no verifiable interval and continues to block
 -- additional requests on its own work date.
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,status,
   submitted_by,submission_source,ot_policy,attendance_record_id,attendance_clock_in_at,
   interval_start_at,interval_end_at)
 VALUES(v_workspace,v_employee2,v_day,NULL,NULL,120,'Duration-only request retained for compatibility',
  'Submitted',v_employee2,'employee','duration-v1',NULL,NULL,NULL,NULL)
 RETURNING id INTO v_duration;
 IF NOT private.tt_ot_interval_conflicts(v_workspace,v_employee2,v_day,
   (v_day+time '18:00') AT TIME ZONE 'Asia/Manila',
   (v_day+time '20:00') AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Duration-only request did not block unverifiable same-day stacking';
 END IF;

 RAISE NOTICE 'PASS: multiple adjacent intervals, overlap rejection, approved blocking, adjacent-date overnight blocking, rejected/withdrawn release and duration-only compatibility';
END
$test$;
ROLLBACK;
