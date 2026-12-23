-- Run only on the disposable fixture built by scripts/test-ojt-attendance-parity.mjs.
DO $t$
DECLARE board uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'; admin uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 shared uuid:='d613280d-907b-418f-b872-c0f6dd53e580'; hr uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff';
 intern uuid; rec uuid:=gen_random_uuid(); req uuid; r jsonb; start_at timestamptz; cut timestamptz; ws uuid; rows jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 intern:=(public.timetracker_ojt_intern_set(board,shared,NULL,'Edit Delete Carol',true)->>'internId')::uuid;
 start_at:=date_trunc('day',now()-interval '3 days')+interval '1 hour'; -- 09:00 PHT, three days ago
 PERFORM public.timetracker_ojt_manual_attendance(board,intern,rec,start_at,NULL,'Office-Base Duty',NULL,'Edit delete fixture');
 -- treat as automatically closed at 9h so OT reconciliation applies
 UPDATE private.tt_ojt_attendance SET clock_out_at=private.tt_auto_clockout_threshold(start_at),closure_method='nine_credited_hours',clock_out_actor=NULL WHERE id=rec;
 r:=public.timetracker_ojt_file_ot_admin(board,intern,(start_at AT TIME ZONE 'Asia/Manila')::date,60,'Edit delete OT fixture');
 req:=substr(r->>'id',5)::uuid;
 ASSERT (r->>'attendanceFound')::boolean;
 -- HR edits a pending request
 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 r:=public.timetracker_ojt_edit_ot(board,req,'Submitted',95,'Edited by HR reason');
 ASSERT (r->>'durationMinutes')::int=95 AND r->>'status'='Submitted';
 ASSERT (SELECT minutes=95 AND reason='Edited by HR reason' FROM private.tt_ojt_duration_requests WHERE id=req);
 -- stale expected status is refused
 BEGIN PERFORM public.timetracker_ojt_edit_ot(board,req,'Approved',30,'Wrong expected status'); RAISE EXCEPTION 'stale edit accepted';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL; END;
 -- validation
 BEGIN PERFORM public.timetracker_ojt_edit_ot(board,req,'Submitted',1201,'Too many minutes here'); RAISE EXCEPTION 'over 20h accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 -- employees/shared login cannot edit or delete
 PERFORM set_config('request.jwt.claim.sub',shared::text,true);
 BEGIN PERFORM public.timetracker_ojt_edit_ot(board,req,'Submitted',30,'Shared login edit try'); RAISE EXCEPTION 'shared edit accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.timetracker_ojt_delete_ot(board,req,'Submitted'); RAISE EXCEPTION 'shared delete accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- approve, then edit approved: session cutoff follows the new minutes
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM public.timetracker_ojt_decide_ot(board,req,'Submitted',NULL,'Approved');
 cut:=private.tt_auto_clockout_threshold(start_at);
 ASSERT (SELECT clock_out_at=private.tt_duration_ot_cutoff(start_at,cut,95) AND closure_method='approved_overtime' FROM private.tt_ojt_attendance WHERE id=rec),'approve applies 95';
 r:=public.timetracker_ojt_edit_ot(board,req,'Approved',30,'Shortened after approval');
 ASSERT (SELECT clock_out_at=private.tt_duration_ot_cutoff(start_at,cut,30) AND closure_method='approved_overtime' FROM private.tt_ojt_attendance WHERE id=rec),'edit applies 30';
 -- rows carry the flags for reviewers only
 ws:=(SELECT workspace_id FROM private.tt_ojt_duration_requests WHERE id=req);
 rows:=private.tt_ojt_ot_rows(ws,board,true);
 ASSERT (SELECT bool_and((x->>'canEditRequest')::boolean AND (x->>'canDeleteRequest')::boolean) FROM jsonb_array_elements(rows) x);
 rows:=private.tt_ojt_ot_rows(ws,board,false);
 ASSERT (SELECT bool_and(NOT (x->>'canEditRequest')::boolean AND NOT (x->>'canDeleteRequest')::boolean) FROM jsonb_array_elements(rows) x);
 -- delete approved: session returns to the 9-hour clock-out
 r:=public.timetracker_ojt_delete_ot(board,req,'Approved');
 ASSERT r->>'previousStatus'='Approved' AND r->>'status'='Withdrawn';
 ASSERT NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests WHERE id=req);
 ASSERT (SELECT clock_out_at=cut AND closure_method='nine_credited_hours' FROM private.tt_ojt_attendance WHERE id=rec),'delete restores 9h';
 ASSERT EXISTS(SELECT 1 FROM private.tt_ojt_audit WHERE action='ot-deleted' AND record_id=rec);
 ASSERT EXISTS(SELECT 1 FROM private.tt_ojt_audit WHERE action='ot-edited');
 -- unlinked (no log) request: HR can delete a pending one
 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 r:=public.timetracker_ojt_file_ot_admin(board,intern,(now() AT TIME ZONE 'Asia/Manila')::date+5,15,'No log yet for this day');
 ASSERT NOT (r->>'attendanceFound')::boolean;
 PERFORM public.timetracker_ojt_delete_ot(board,substr(r->>'id',5)::uuid,'Submitted');
 RAISE NOTICE 'OJT OT edit/delete acceptance passed';
END $t$;
