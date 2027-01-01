\set ON_ERROR_STOP on
-- Disposable DB. Model the existing signed scope/board access guards and
-- exercise the exact production projection with a count exceeding one page.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA private;
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid NOT NULL,name text,accessible boolean NOT NULL);
CREATE TABLE private.apsyntra_board_mention_preferences(workspace_id uuid,user_id uuid,mentions_enabled boolean,revision bigint,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE private.apsyntra_board_mention_mutes(workspace_id uuid,user_id uuid,board_id uuid,PRIMARY KEY(workspace_id,user_id,board_id));
CREATE FUNCTION private.wm_r142_ordinary_board_v1(p_board_id uuid,p_action text) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT p_action='view' AND EXISTS(SELECT 1 FROM public.work_boards WHERE id=p_board_id AND accessible) $$;
CREATE FUNCTION private.apsyntra_own_profile_details_actor_v1(w uuid) RETURNS uuid
LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF w::text IS DISTINCT FROM current_setting('fixture.workspace',true) THEN RAISE EXCEPTION 'Denied' USING ERRCODE='42501'; END IF;
 RETURN current_setting('fixture.actor',true)::uuid;
END $$;
\ir apply.sql
CREATE FUNCTION public.apsyntra_own_board_mention_preferences_v1(p_workspace_id uuid,p_board_id uuid DEFAULT NULL,p_after_board_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
BEGIN
 IF p_board_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id AND private.wm_r142_ordinary_board_v1(b.id,'view')) THEN RAISE EXCEPTION 'Denied' USING ERRCODE='42501'; END IF;
 RETURN private.apsyntra_board_mention_preferences_snapshot_v1(p_workspace_id,a,p_board_id,p_after_board_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_mention_preferences_v1(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_mention_preferences_v1(uuid,uuid,uuid) TO authenticated;
INSERT INTO public.work_boards
SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 CASE WHEN i=54 THEN '00000000-0000-4000-8000-000000000202'::uuid ELSE '00000000-0000-4000-8000-000000000201'::uuid END,
 'Fixture '||i,i<>53 FROM generate_series(1,54) i;
INSERT INTO private.apsyntra_board_mention_mutes SELECT '00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000301',id FROM public.work_boards;
INSERT INTO private.apsyntra_board_mention_mutes VALUES('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000001');
SET ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000201',false);
SELECT set_config('fixture.actor','00000000-0000-4000-8000-000000000301',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000201'; r jsonb; cursor_id uuid;
BEGIN
 r:=public.apsyntra_own_board_mention_preferences_v1(w);
 IF (r->>'mutedTotal')::int<>52 OR jsonb_array_length(r->'mutedBoards')<>50 OR NOT (r->>'hasMore')::boolean THEN RAISE EXCEPTION 'Bad scoped first page: %',r; END IF;
 cursor_id:=(r->'mutedBoards'->49->>'id')::uuid;
 r:=public.apsyntra_own_board_mention_preferences_v1(w,NULL,cursor_id);
 IF (r->>'mutedTotal')::int<>52 OR jsonb_array_length(r->'mutedBoards')<>2 OR (r->>'hasMore')::boolean THEN RAISE EXCEPTION 'Count/cursor mismatch: %',r; END IF;
 r:=public.apsyntra_own_board_mention_preferences_v1(w,'00000000-0000-4000-8000-000000000001');
 IF r->'mutedTotal'<>'null'::jsonb OR NOT (r->>'boardMuted')::boolean THEN RAISE EXCEPTION 'Board-specific contract changed'; END IF;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000302',false);
 r:=public.apsyntra_own_board_mention_preferences_v1(w);
 IF (r->>'mutedTotal')::int<>1 THEN RAISE EXCEPTION 'Cross-user count leak'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_mention_preferences_v1('00000000-0000-4000-8000-000000000202'); RAISE EXCEPTION 'Foreign workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DELETE FROM private.apsyntra_board_mention_mutes WHERE user_id='00000000-0000-4000-8000-000000000302';
SET ROLE authenticated;
DO $$
DECLARE r jsonb;
BEGIN
 r:=public.apsyntra_own_board_mention_preferences_v1('00000000-0000-4000-8000-000000000201');
 IF (r->>'mutedTotal')::int<>0 OR jsonb_array_length(r->'mutedBoards')<>0 THEN RAISE EXCEPTION 'Count not refreshed after unmute'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('authenticated','private.apsyntra_board_mention_preferences_snapshot_v1(uuid,uuid,uuid,uuid)','execute') OR has_function_privilege('anon','public.apsyntra_own_board_mention_preferences_v1(uuid,uuid,uuid)','execute') THEN RAISE EXCEPTION 'Projection exposed'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_21_FIXTURE_PASS' AS result;
