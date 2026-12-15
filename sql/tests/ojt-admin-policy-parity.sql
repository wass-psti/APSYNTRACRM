-- Disposable-only tests for the administrative parity migration.
DO $test$
DECLARE
 board uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
 admin uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 shared uuid:='d613280d-907b-418f-b872-c0f6dd53e580';
 hr uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff';
 intern uuid; rec uuid:=gen_random_uuid(); automatic uuid:=gen_random_uuid();
 legacy private.tt_ojt_attendance; a private.tt_ojt_attendance;
 ws uuid; req uuid; receipt jsonb; rev bigint;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 intern:=(public.timetracker_ojt_intern_set(board,shared,NULL,'Administrative Parity Intern',true)->>'internId')::uuid;
 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 receipt:=public.timetracker_ojt_file_ot_admin(board,intern,'2025-11-20',300,'Preapproved OT without attendance');
 req:=substr(receipt->>'id',5)::uuid;
 PERFORM public.timetracker_ojt_decide_ot(board,req,'Submitted',NULL,'Approved');
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM public.timetracker_ojt_manual_attendance(board,intern,rec,'2025-11-20 07:46:33+08',NULL,
  'Office-Base Duty',NULL,'Verified historical default');
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ws:=a.workspace_id;
 ASSERT a.clock_out_at='2025-11-20 22:30+08'::timestamptz AND a.credited_total_ms=48600000;
 ASSERT (SELECT record_id=rec FROM private.tt_ojt_duration_requests WHERE id=req);
 ASSERT EXISTS(SELECT 1 FROM private.tt_ojt_audit WHERE record_id=rec AND action='admin-create');
 rev:=a.revision;
 -- Retry the same signed manual entry even after the intern rule changes.
 UPDATE private.tt_ojt_interns SET late_rule='flexible' WHERE id=intern;
 PERFORM public.timetracker_ojt_manual_attendance(board,intern,rec,'2025-11-20 07:46:33+08',NULL,
  'Office-Base Duty',NULL,'Verified historical default');
 ASSERT (SELECT revision=rev FROM private.tt_ojt_attendance WHERE id=rec);
 -- Same-date explicit clock-out correction retains the frozen standard rule.
 PERFORM public.timetracker_ojt_admin_mutate(board,rec,'correct-time',
  jsonb_build_object('clockOutAt','2025-11-20T20:00:00+08:00'),'Verified early departure',rev);
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ASSERT a.clock_out_at='2025-11-20 20:00+08'::timestamptz AND a.credited_total_ms=39600000
  AND a.effective_late_rule='standard';
 BEGIN
  PERFORM public.timetracker_ojt_admin_mutate(board,rec,'correct-time',
   jsonb_build_object('clockInAt','2025-11-19T07:46:33+08:00'),'Incorrect OT work date',a.revision);
  RAISE EXCEPTION 'Cross-date linked OT correction accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 UPDATE private.tt_ojt_interns SET late_rule='standard' WHERE id=intern;
 INSERT INTO private.tt_ojt_attendance(id,workspace_id,board_id,intern_id,shared_user_id,intern_name,
  clock_in_at,clock_in_actor,clock_in_geo,location)
 VALUES(automatic,ws,board,intern,shared,'Administrative Parity Intern','2025-11-21 07:45+08',admin,
  '{"status":"not_captured"}','Office-Base Duty');
 PERFORM private.tt_process_ojt_auto_clockouts();
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=automatic;
 ASSERT a.clock_out_at='2025-11-21 18:00+08'::timestamptz;
 PERFORM public.timetracker_ojt_admin_mutate(board,automatic,'correct-time',
  jsonb_build_object('clockInAt','2025-11-21T06:30:00+08:00'),'Verified earlier clock-in',a.revision);
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=automatic;
 ASSERT a.clock_out_at='2025-11-21 17:00+08'::timestamptz AND a.credited_total_ms=32400000
  AND a.closure_method='nine_credited_hours';
 BEGIN
  PERFORM public.timetracker_ojt_admin_mutate(board,automatic,'correct-time',
   jsonb_build_object('clockInAt','2025-11-20T19:00:00+08:00'),'Overlapping correction',a.revision);
  RAISE EXCEPTION 'Overlapping correction accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 SELECT * INTO legacy FROM private.tt_ojt_attendance
  WHERE policy_version IS NULL AND closure_method='nine_credited_hours' AND clock_out_at IS NOT NULL
  LIMIT 1;
 IF FOUND THEN
  BEGIN
   PERFORM public.timetracker_ojt_admin_mutate(board,legacy.id,'correct-time',
    jsonb_build_object('clockInAt',legacy.clock_in_at+interval '1 minute'),'Unverified historical cutoff',legacy.revision);
   RAISE EXCEPTION 'Legacy automatic correction accepted without explicit clock-out';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
 END IF;
 ASSERT NOT has_function_privilege('authenticated','private.tt_ojt_manual_default_cutoff(uuid,uuid,uuid,uuid,timestamptz)','EXECUTE');
 RAISE NOTICE 'OJT administrative correction and historical manual default acceptance passed';
END;
$test$;
