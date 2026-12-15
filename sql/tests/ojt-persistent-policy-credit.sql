-- Disposable-only acceptance for the actual #1538 and persistent-credit migrations.
-- The older fixture suite runs first, so its legacy closed rows must stay unversioned.
DO $acceptance$
DECLARE
 board uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
 admin uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 shared uuid:='d613280d-907b-418f-b872-c0f6dd53e580';
 hr uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff';
 intern uuid; other uuid; rec uuid:=gen_random_uuid(); late_rec uuid:=gen_random_uuid();
 req uuid; result jsonb; a private.tt_ojt_attendance; legacy private.tt_ojt_attendance;
 start_at timestamptz:='2025-12-11 07:46:33+08'; finish timestamptz:='2025-12-11 20:00+08';
 ws uuid;
BEGIN
 ASSERT EXISTS(SELECT 1 FROM private.tt_ojt_attendance WHERE clock_out_at IS NOT NULL AND policy_version IS NULL),
  'legacy completed fixture remains unversioned';
 SELECT * INTO legacy FROM private.tt_ojt_attendance WHERE clock_out_at IS NOT NULL AND policy_version IS NULL LIMIT 1;
 ASSERT private.tt_ojt_signed_policy(legacy) IS NULL;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 intern:=(public.timetracker_ojt_intern_set(board,shared,NULL,'Persistent Credit Alice',true)->>'internId')::uuid;
 other:=(public.timetracker_ojt_intern_set(board,shared,NULL,'Persistent Credit Bob',true)->>'internId')::uuid;
 PERFORM public.timetracker_ojt_manual_attendance(board,intern,rec,start_at,finish,'Office-Base Duty',NULL,'Explicit manual closure fixture');
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ws:=a.workspace_id;
 ASSERT a.policy_version='CP-TT-UNIFIED-OJT-POLICY-01' AND a.effective_late_rule='standard';
 ASSERT a.clock_out_at=finish AND a.credited_regular_ms=32400000 AND a.credited_ot_ms=0 AND a.credited_total_ms=32400000;
 -- Per-intern policy is independent of shared login, and existing policy remains frozen.
 UPDATE private.tt_ojt_interns SET late_rule='flexible' WHERE id=intern;
 ASSERT private.tt_ojt_policy_preview(a)->>'rule'='standard';
 ASSERT (SELECT late_rule='standard' FROM private.tt_ojt_interns WHERE id=other);
 -- Late OT approval on a manual closure changes actual eligible credit, not the timestamp.
 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 result:=public.timetracker_ojt_file_ot_admin(board,intern,'2025-12-11',300,'Manual actual OT acceptance');
 req:=substr(result->>'id',5)::uuid;
 PERFORM public.timetracker_ojt_decide_ot(board,req,'Submitted',NULL,'Approved');
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ASSERT a.clock_out_at=finish AND a.credited_regular_ms=32400000 AND a.credited_ot_ms=7200000 AND a.credited_total_ms=39600000;
 ASSERT private.tt_ojt_signed_policy(a)->>'creditedTotalMs'='39600000';
 PERFORM public.timetracker_ojt_edit_ot(board,req,'Approved',60,'Reduce approved actual overtime');
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ASSERT a.clock_out_at=finish AND a.credited_ot_ms=3600000 AND a.credited_total_ms=36000000;
 PERFORM public.timetracker_ojt_delete_ot(board,req,'Approved');
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ASSERT a.clock_out_at=finish AND a.credited_ot_ms=0 AND a.credited_total_ms=32400000;
 -- No public write or execution privilege added.
 ASSERT NOT has_table_privilege('authenticated','private.tt_ojt_attendance','UPDATE');
 ASSERT NOT has_function_privilege('authenticated','private.tt_ojt_capture_policy_credit()','EXECUTE');
 -- Late automatic session: worker is authoritative and credits 8h45m.
 INSERT INTO private.tt_ojt_attendance(id,workspace_id,board_id,intern_id,shared_user_id,intern_name,
  clock_in_at,clock_in_actor,clock_in_geo,location)
 VALUES(late_rec,ws,board,other,shared,'Persistent Credit Bob','2025-12-11 08:15+08',admin,
  '{"status":"not_captured"}','Office-Base Duty');
 PERFORM private.tt_process_ojt_auto_clockouts();
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=late_rec;
 ASSERT a.clock_out_at='2025-12-11 18:00+08'::timestamptz AND a.credited_total_ms=31500000;
 ASSERT a.credited_regular_ms+a.credited_ot_ms=a.credited_total_ms;
 ASSERT (SELECT clock_in_at=legacy.clock_in_at AND clock_out_at=legacy.clock_out_at AND policy_version IS NULL
  FROM private.tt_ojt_attendance WHERE id=legacy.id);
 RAISE NOTICE 'OJT persistent policy, actual credit, legacy protection and OT lifecycle acceptance passed';
END;
$acceptance$;
