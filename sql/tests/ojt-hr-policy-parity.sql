-- Disposable acceptance only; no production users or attendance.
DO $t$
DECLARE board uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
 admin uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 shared uuid:='d613280d-907b-418f-b872-c0f6dd53e580';
 hr uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff';
 intern uuid; peer uuid; rec uuid:=gen_random_uuid(); later uuid:=gen_random_uuid();
 a private.tt_ojt_attendance; before_row private.tt_ojt_attendance; m jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 intern:=(public.timetracker_ojt_intern_set(board,shared,NULL,'HR Parity Intern',true)->>'internId')::uuid;
 peer:=(public.timetracker_ojt_intern_set(board,shared,NULL,'HR Parity Peer',true)->>'internId')::uuid;
 PERFORM public.timetracker_ojt_manual_attendance(board,intern,rec,'2025-10-21 07:45+08','2025-10-21 18:00+08',
  'Offsite (Home)','Original plan','Verified manual entry');
 SELECT * INTO STRICT before_row FROM private.tt_ojt_attendance WHERE id=rec;
 m:=private.tt_ojt_attendance_metadata(before_row);
 ASSERT m->'manualEntry'->>'reason'='Verified manual entry';
 ASSERT m->'manualEntry'->>'addedByRole'='System Admin';
 ASSERT NOT (m->'manualEntry' ? 'actor_id');
 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(public.timetracker_ojt_late_rules(board)->'interns') j
  WHERE j->>'id'=intern::text AND j->>'rule'='standard');
 PERFORM public.timetracker_ojt_late_rule_set(board,intern,'standard','flexible','Approved individual exemption');
 ASSERT (SELECT late_rule='flexible' FROM private.tt_ojt_interns WHERE id=intern);
 ASSERT (SELECT late_rule='standard' FROM private.tt_ojt_interns WHERE id=peer);
 ASSERT (SELECT effective_late_rule='standard' AND policy_snapshot=before_row.policy_snapshot
  FROM private.tt_ojt_attendance WHERE id=rec);
 BEGIN
  PERFORM public.timetracker_ojt_late_rule_set(board,intern,'standard','extended','Stale edit');
  RAISE EXCEPTION 'Stale rule accepted';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL; END;
 PERFORM public.timetracker_ojt_note_correct(board,rec,before_row.revision,'Corrected plan','HR verified correction');
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=rec;
 ASSERT a.work_note='Corrected plan' AND a.revision=before_row.revision+1;
 ASSERT a.clock_in_at=before_row.clock_in_at AND a.clock_out_at=before_row.clock_out_at
  AND a.credited_total_ms=before_row.credited_total_ms AND a.policy_snapshot=before_row.policy_snapshot;
 m:=private.tt_ojt_attendance_metadata(a);
 ASSERT jsonb_array_length(m->'noteHistory')=1;
 ASSERT m->'noteHistory'->0->>'previous'='Original plan' AND m->'noteHistory'->0->>'note'='Corrected plan';
 ASSERT m->'noteHistory'->0->>'changedByRole'='HR';
 BEGIN
  PERFORM public.timetracker_ojt_note_correct(board,rec,before_row.revision,'Stale note','Stale revision');
  RAISE EXCEPTION 'Stale note accepted';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',shared::text,true);
 BEGIN
  PERFORM public.timetracker_ojt_note_correct(board,rec,a.revision,'Unauthorized note','Unauthorized change');
  RAISE EXCEPTION 'Unauthorized note accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.timetracker_ojt_late_rule_set(board,intern,'flexible','standard','Unauthorized change');
  RAISE EXCEPTION 'Unauthorized rule accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM public.timetracker_ojt_manual_attendance(board,intern,later,'2025-10-22 09:30+08',NULL,'Office-Base Duty',NULL,'New effective rule');
 ASSERT (SELECT effective_late_rule='flexible' AND clock_out_at='2025-10-22 19:30+08'::timestamptz
  AND credited_total_ms=32400000 FROM private.tt_ojt_attendance WHERE id=later);
 RAISE NOTICE 'OJT HR policy, manual attribution, note history and authorization acceptance passed';
END;
$t$;
