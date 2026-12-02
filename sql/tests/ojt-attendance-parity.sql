-- Run only on the disposable fixture built by scripts/test-ojt-attendance-parity.mjs.
DO $test$
DECLARE
 board uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'; admin uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 shared uuid:='d613280d-907b-418f-b872-c0f6dd53e580'; employee uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff';
 alice uuid; bob uuid; first_id uuid:=gen_random_uuid(); second_id uuid:=gen_random_uuid(); request uuid; stamp timestamptz;
 manual_id uuid; receipt jsonb; geo jsonb;
 start_at timestamptz:='2025-08-01 08:00+08'; expected timestamptz:='2025-08-01 18:00+08'; rev bigint; live uuid:=gen_random_uuid();
BEGIN
 ASSERT private.tt_auto_clockout_threshold(start_at)=expected;
 ASSERT private.tt_auto_clockout_threshold('2025-08-01 13:00+08')='2025-08-01 22:00+08'::timestamptz;
 ASSERT private.tt_auto_clockout_threshold('2025-08-01 12:30+08')='2025-08-01 22:00+08'::timestamptz;
 ASSERT private.tt_attendance_credited_ms(start_at,expected-interval '1 millisecond')=32399999;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM public.timetracker_ojt_group_set(board,shared,true);
 alice:=(public.timetracker_ojt_intern_set(board,shared,NULL,'Parity Alice',true)->>'internId')::uuid;
 bob:=(public.timetracker_ojt_intern_set(board,shared,NULL,'Parity Bob',true)->>'internId')::uuid;
 receipt:=public.timetracker_ojt_manual_attendance(board,alice,first_id,start_at,NULL,'Office-Base Duty',NULL,'Verified historical shift');
 ASSERT receipt->>'clockOutMethod'='administrator';
 ASSERT (SELECT clock_out_at=expected AND closure_method='administrator' AND clock_out_actor=admin FROM private.tt_ojt_attendance WHERE id=first_id);
 PERFORM public.timetracker_ojt_manual_attendance(board,bob,second_id,start_at,NULL,'Office-Base Duty',NULL,'Historical shift');
 UPDATE cron.job SET active=false WHERE jobname='tt-ojt-auto-clockout-9h';
 BEGIN
  PERFORM public.timetracker_ojt_manual_attendance(board,alice,gen_random_uuid(),now(),NULL,'Office-Base Duty',NULL,'Scheduler disabled test');
  RAISE EXCEPTION 'OJT active manual attendance bypassed scheduler readiness' USING ERRCODE='P0002';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
 UPDATE cron.job SET active=true WHERE jobname='tt-ojt-auto-clockout-9h';
 BEGIN
  PERFORM public.timetracker_ojt_manual_attendance(board,alice,gen_random_uuid(),now(),NULL,'Invalid Location',NULL,'Invalid location test');
  RAISE EXCEPTION 'OJT manual attendance accepted an invalid location' USING ERRCODE='P0002';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
 -- Model two old live records waiting for the scheduled worker.
 UPDATE private.tt_ojt_attendance SET clock_out_at=NULL,clock_out_actor=NULL,closure_method=NULL WHERE id IN (first_id,second_id);
 PERFORM set_config('request.jwt.claim.sub',shared::text,true);
 BEGIN PERFORM public.timetracker_ojt_file_ot(board,alice,second_id,60,'Independent intern test'); RAISE EXCEPTION 'Cross-intern filing succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 request:=public.timetracker_ojt_file_ot(board,bob,second_id,30,'Pending sibling request');
 BEGIN PERFORM public.timetracker_ojt_withdraw_ot(board,alice,request); RAISE EXCEPTION 'Sibling withdrew OT';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.timetracker_ojt_withdraw_ot(board,bob,request);
 request:=public.timetracker_ojt_file_ot(board,alice,first_id,60,'Project completion');
 BEGIN PERFORM public.timetracker_ojt_decide_ot(board,request,'Submitted',NULL,'Approved'); RAISE EXCEPTION 'Intern reviewed OT';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',employee::text,true);
 BEGIN PERFORM public.timetracker_ojt_admin_mutate(board,first_id,'correct-time','{}','test',1); RAISE EXCEPTION 'Employee corrected attendance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 ASSERT (private.tt_process_ojt_auto_clockouts()->>'processed')::int=2;
 ASSERT (private.tt_process_ojt_auto_clockouts()->>'processed')::int=0;
 ASSERT (SELECT count(*)=2 FROM private.tt_ojt_audit WHERE action='server-auto-clock-out');
 UPDATE public.test_module_roles SET module_role='HR' WHERE user_id=employee;
 PERFORM public.timetracker_ojt_decide_ot(board,request,'Submitted',NULL,'Approved');
 ASSERT (SELECT clock_out_at=expected+interval '1 hour' AND closure_method='approved_overtime' FROM private.tt_ojt_attendance WHERE id=first_id);
 ASSERT (SELECT clock_out_at=expected AND closure_method='nine_credited_hours' FROM private.tt_ojt_attendance WHERE id=second_id);
 SELECT decided_at INTO stamp FROM private.tt_ojt_duration_requests WHERE id=request;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM public.timetracker_ojt_decide_ot(board,request,'Approved',stamp,'Rejected');
 ASSERT (SELECT clock_out_at=expected FROM private.tt_ojt_attendance WHERE id=first_id);
 ASSERT (public.timetracker_ot_snapshot(board)->'ojtOvertime'->0->>'attendanceRecordId')='ojt:'||first_id::text;
 ASSERT (public.timetracker_shared_read_snapshot(board,NULL)->>'ojtParity')::boolean;
 ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(public.timetracker_ojt_admin_attendance(board)->'records') a
 WHERE a->>'id'=first_id::text AND a->>'closureMethod'='nine_credited_hours');
 SELECT revision INTO rev FROM private.tt_ojt_attendance WHERE id=first_id;
 BEGIN PERFORM public.timetracker_ojt_admin_mutate(board,first_id,'correct-time',jsonb_build_object('clockInAt',start_at-interval '10 minutes'),'',rev);
 RAISE EXCEPTION 'Blank correction reason accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM public.timetracker_ojt_admin_mutate(board,first_id,'correct-time',jsonb_build_object('clockInAt',start_at-interval '10 minutes'),'Verified earlier arrival',rev);
 ASSERT EXISTS(SELECT 1 FROM private.tt_ojt_audit WHERE action='admin-correct-time' AND record_id=first_id AND actor_id=admin AND before_row<>after_row AND reason='Verified earlier arrival');
 ASSERT (SELECT clock_out_at=private.tt_auto_clockout_threshold(start_at-interval '10 minutes') AND closure_method='nine_credited_hours' AND clock_out_actor IS NULL FROM private.tt_ojt_attendance WHERE id=first_id);
 ASSERT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests WHERE id=request AND record_id=first_id);
 SELECT revision INTO rev FROM private.tt_ojt_attendance WHERE id=first_id;
 PERFORM public.timetracker_ojt_admin_mutate(board,first_id,'edit',jsonb_build_object('clockOutAt',expected+interval '5 minutes'),'Administrator corrected actual finish',rev);
 ASSERT (SELECT closure_method='administrator' AND clock_out_actor=admin FROM private.tt_ojt_attendance WHERE id=first_id);
 PERFORM public.timetracker_ojt_manual_attendance(board,alice,live,now(),NULL,'Office-Base Duty',NULL,'Current day entry');
 SELECT revision INTO rev FROM private.tt_ojt_attendance WHERE id=live;
 PERFORM public.timetracker_ojt_admin_mutate(board,live,'edit',jsonb_build_object('clockOutAt',now()),'Verified actual finish',rev);
 ASSERT (SELECT closure_method='administrator' AND clock_out_actor=admin FROM private.tt_ojt_attendance WHERE id=live);
 PERFORM set_config('request.jwt.claim.sub',shared::text,true);
 stamp:=clock_timestamp();
 geo:=jsonb_build_object('status','captured','latitude',0,'longitude',0,'accuracy',5,'capturedAt',stamp);
 manual_id:=(public.timetracker_ojt_commit(board,alice,'clock-in',NULL,'Office-Base Duty',geo,NULL)->>'recordId')::uuid;
 PERFORM public.timetracker_ojt_commit(board,alice,'clock-out',manual_id,'Office-Base Duty',geo,NULL);
 ASSERT (SELECT closure_method='intern' AND clock_out_actor=shared FROM private.tt_ojt_attendance WHERE id=manual_id);
 -- An automatic closure less than one approved OT duration ago is still eligible to reopen.
 UPDATE private.tt_ojt_attendance SET clock_in_at=now()-interval '10 hours 2 minutes',
 clock_out_at=private.tt_auto_clockout_threshold(now()-interval '10 hours 2 minutes'),closure_method='nine_credited_hours'
 WHERE id=second_id;
 PERFORM set_config('request.jwt.claim.sub',shared::text,true);
 request:=public.timetracker_ojt_file_ot(board,bob,second_id,180,'Retroactive extension');
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM public.timetracker_ojt_decide_ot(board,request,'Submitted',NULL,'Approved');
 ASSERT (SELECT clock_out_at IS NULL AND closure_method IS NULL FROM private.tt_ojt_attendance WHERE id=second_id);
 ASSERT NOT has_function_privilege('authenticated','private.tt_process_ojt_auto_clockouts()','EXECUTE');
 ASSERT NOT has_table_privilege('authenticated','private.tt_ojt_duration_requests','UPDATE');
END $test$;
