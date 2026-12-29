-- Execute only against the disposable setup above.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',fixture_user(1)::text,true);
SELECT set_config('request.jwt.claim.session_id',fixture_user(500)::text,true);
SELECT set_config('app.workspace_id',fixture_user(100)::text,true);
DO $$
DECLARE r jsonb; w uuid:=fixture_user(100); b uuid:=fixture_user(200);
BEGIN
 r:=public.wm_board_invite_bulk_preview(w,b);
 IF jsonb_array_length(r->'rows')<>7 THEN RAISE EXCEPTION 'Active signed roster mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'rows') x WHERE x->>'userId' IN (fixture_user(8)::text,fixture_user(9)::text,fixture_user(10)::text)) THEN RAISE EXCEPTION 'Inactive or foreign target leaked'; END IF;
 BEGIN
  PERFORM public.wm_board_invite_bulk_commit(w,b,false,ARRAY['Finance'],ARRAY[fixture_user(2),fixture_user(10)]);
  RAISE EXCEPTION 'Forged target succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.wm_board_invite_bulk_commit(w,b,false,ARRAY['Finance'],ARRAY[fixture_user(2),fixture_user(2)]);
  RAISE EXCEPTION 'Duplicate target succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.wm_board_invite_bulk_commit(w,b,false,ARRAY['Finance','Finance'],ARRAY[fixture_user(2)]);
 IF (r->>'addedCount')::int<>1 OR (r->>'selectedCount')::int<>4 OR (r->>'existingCount')::int<>2 OR (r->>'protectedCount')::int<>1 THEN RAISE EXCEPTION 'Department receipt mismatch %',r; END IF;
 BEGIN
  PERFORM public.wm_board_invite_bulk_commit(w,b,false,ARRAY['Finance'],ARRAY[fixture_user(2)]);
  RAISE EXCEPTION 'Repeated stale review succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',fixture_user(2)::text,true);
 IF NOT public.work_board_access(b,'view') OR public.work_board_access(b,'edit') OR NOT EXISTS(SELECT 1 FROM public.wm_list_boards('active') x WHERE x.id=b AND x.member_role='viewer') THEN RAISE EXCEPTION 'Invited user cannot open/list as Viewer'; END IF;
 BEGIN
  PERFORM public.wm_board_invite_bulk_preview(w,b);
  RAISE EXCEPTION 'Non-admin preview succeeded';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',fixture_user(3)::text,true);
 IF public.work_board_access(b,'view') OR EXISTS(SELECT 1 FROM public.wm_list_boards('active') x WHERE x.id=b) THEN RAISE EXCEPTION 'Unselected user granted access'; END IF;
 PERFORM set_config('request.jwt.claim.sub',fixture_user(1)::text,true);
 BEGIN
  PERFORM public.wm_board_invite_bulk_preview(fixture_user(101),fixture_user(201));
  RAISE EXCEPTION 'Foreign workspace read succeeded';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 r:=public.wm_board_invite_bulk_commit(w,b,true,ARRAY[]::text[],ARRAY[fixture_user(3),fixture_user(4),fixture_user(7)]);
 IF (r->>'addedCount')::int<>3 OR (r->>'selectedCount')::int<>7 OR (r->>'existingCount')::int<>3 OR (r->>'protectedCount')::int<>1 THEN RAISE EXCEPTION 'All workspace receipt mismatch %',r; END IF;
 PERFORM set_config('request.jwt.claim.sub',fixture_user(4)::text,true);
 IF NOT public.work_board_access(b,'view') OR NOT EXISTS(SELECT 1 FROM public.wm_list_boards('active') x WHERE x.id=b AND x.member_role='viewer') THEN RAISE EXCEPTION 'Unassigned member omitted from workspace invite'; END IF;
 PERFORM set_config('request.jwt.claim.sub',fixture_user(1)::text,true);
 PERFORM set_config('request.jwt.claim.session_id','',true);
 BEGIN
  PERFORM public.wm_board_invite_bulk_preview(w,b);
  RAISE EXCEPTION 'Revoked session succeeded';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END;$$;
RESET ROLE;
DO $$
BEGIN
 IF (SELECT count(*) FROM public.work_board_members)<>6 OR
  (SELECT role FROM public.work_board_members WHERE user_id=fixture_user(6))<>'editor' OR
  (SELECT role FROM public.work_board_members WHERE user_id=fixture_user(1))<>'owner' OR
  (SELECT count(*) FROM public.apsyntra_role_change_requests)<>4 OR
  (SELECT count(*) FROM public.apsyntra_role_change_audit WHERE event='applied')<>4 OR
  (SELECT count(*) FROM public.apsyntra_role_change_audit WHERE event='proposed')<>4
 THEN RAISE EXCEPTION 'Existing roles or exact audit counts changed'; END IF;
 IF has_function_privilege('anon','public.wm_board_invite_bulk_preview(uuid,uuid)','execute') OR has_function_privilege('service_role','public.wm_board_invite_bulk_commit(uuid,uuid,boolean,text[],uuid[])','execute') THEN RAISE EXCEPTION 'Unexpected function grants'; END IF;
 RAISE NOTICE 'BOARD_BULK_INVITE_SIGNED_CLAIMS_PASS';
END;$$;
ROLLBACK;
