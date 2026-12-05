\set ON_ERROR_STOP on
-- Synthetic data only. Seven production function bodies captured via pg_get_functiondef.
-- Claims simulate the database gateway, not cryptographic GoTrue login.
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,is_anonymous boolean);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users,not_after timestamptz);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,email text,status text,platform_role text);
CREATE TABLE public.workspace_members(workspace_id uuid REFERENCES public.workspaces,user_id uuid REFERENCES public.profiles,active boolean,created_at timestamptz DEFAULT now(),PRIMARY KEY(workspace_id,user_id));
CREATE TABLE private.ws01_lifecycle_flags(id boolean PRIMARY KEY,selection_enabled boolean);
CREATE TABLE private.ws01_session_choices(session_id uuid PRIMARY KEY,actor_id uuid,workspace_id uuid);
CREATE TABLE private.ws02_personal_workspaces(workspace_id uuid,user_id uuid);
CREATE TABLE private.ws01_member_roles(workspace_id uuid,user_id uuid,relation text);
CREATE TABLE public.apsyntra_crm_platform_roles(user_id uuid,workspace_id uuid,role text,PRIMARY KEY(user_id,workspace_id));
CREATE OR REPLACE FUNCTION auth.uid()
 RETURNS uuid
 LANGUAGE sql
 STABLE
AS $function$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$function$;

CREATE OR REPLACE FUNCTION auth.jwt()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select 
    coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
$function$;

CREATE OR REPLACE FUNCTION private.wm_board_config_session_active()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE sid text:=auth.jwt()->>'session_id'; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR sid IS NULL OR sid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=sid::uuid AND s.user_id=actor
  AND (s.not_after IS NULL OR s.not_after>pg_catalog.now()));
END $function$;

CREATE OR REPLACE FUNCTION private.ws01_signed_actor_session()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid();
 sid_text text:=auth.jwt()->>'session_id';
 v_sid uuid;
BEGIN
 IF v_actor IS NULL OR sid_text IS NULL OR sid_text !~
  '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  OR NOT private.wm_board_config_session_active()
  OR NOT EXISTS(SELECT 1 FROM auth.users u
   WHERE u.id=v_actor AND u.email_confirmed_at IS NOT NULL
    AND u.is_anonymous IS FALSE)
  OR NOT EXISTS(SELECT 1 FROM public.profiles
   WHERE id=v_actor AND status='active')
  OR NOT EXISTS(SELECT 1 FROM public.workspace_members
   WHERE user_id=v_actor AND active IS TRUE)
 THEN RAISE EXCEPTION 'Signed workspace lifecycle denied' USING ERRCODE='42501';
 END IF;
 v_sid:=sid_text::uuid;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions
  WHERE id=v_sid AND user_id=v_actor AND (not_after IS NULL OR not_after>now()))
 THEN RAISE EXCEPTION 'Signed workspace session revoked' USING ERRCODE='42501';
 END IF;
 RETURN v_sid;
END $function$;

CREATE OR REPLACE FUNCTION public.current_workspace_id(p_user_id uuid DEFAULT auth.uid())
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_fallback uuid;
 v_session text;
 v_chosen uuid;
BEGIN
 SELECT m.workspace_id INTO v_fallback
 FROM public.workspace_members m
 JOIN public.profiles p ON p.id=m.user_id
 WHERE m.user_id=p_user_id AND m.active IS TRUE AND p.status='active'
 ORDER BY m.created_at ASC LIMIT 1;
 IF v_fallback IS NULL OR p_user_id IS DISTINCT FROM auth.uid() OR
  NOT EXISTS(SELECT 1 FROM private.ws01_lifecycle_flags
   WHERE id IS TRUE AND selection_enabled IS TRUE)
 THEN RETURN v_fallback; END IF;
 -- Once session-based authority is enabled, NEVER fall back to a workspace
 -- for a revoked, expired, malformed or missing signed session. The former
 -- return-v_fallback would let existing board/module readers retain access.
 v_session:=auth.jwt()->>'session_id';
 IF v_session IS NULL OR v_session !~
   '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
   OR NOT private.wm_board_config_session_active()
 THEN RETURN NULL; END IF;
 SELECT choice.workspace_id INTO v_chosen
 FROM private.ws01_session_choices choice
 JOIN auth.sessions s ON s.id=choice.session_id AND s.user_id=choice.actor_id
 JOIN public.workspace_members m ON m.workspace_id=choice.workspace_id
  AND m.user_id=choice.actor_id AND m.active IS TRUE
 JOIN public.profiles p ON p.id=choice.actor_id AND p.status='active'
 WHERE choice.session_id=v_session::uuid AND choice.actor_id=p_user_id
  AND (s.not_after IS NULL OR s.not_after>now());
 RETURN coalesce(v_chosen,v_fallback);
END $function$;

CREATE OR REPLACE FUNCTION public.apsyntra_crm_effective_role(p_user uuid, p_workspace uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT CASE
  WHEN EXISTS (
   SELECT 1
   FROM private.ws02_personal_workspaces personal
   JOIN private.ws01_member_roles owner_role
     ON owner_role.workspace_id=personal.workspace_id
    AND owner_role.user_id=personal.user_id
   WHERE personal.user_id=p_user
     AND personal.workspace_id=p_workspace
     AND lower(btrim(owner_role.relation))='owner'
  ) THEN 'admin'
  ELSE coalesce(
   (SELECT a.role
    FROM public.apsyntra_crm_platform_roles a
    WHERE a.user_id=p_user
      AND a.workspace_id=p_workspace),
   CASE p.platform_role
    WHEN 'admin_general_manager' THEN 'admin'
    WHEN 'hr' THEN 'supervisor'
    WHEN 'supervisor' THEN 'supervisor'
    ELSE 'employee'
   END
  )
 END
 FROM public.profiles p
 JOIN public.workspace_members wm ON wm.user_id=p.id
 WHERE p.id=p_user
   AND p.status='active'
   AND wm.workspace_id=p_workspace
   AND wm.active
 LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.apsyntra_role_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT auth.uid() IS NOT NULL AND EXISTS (
  SELECT 1
  FROM public.profiles p
  JOIN public.workspace_members wm ON wm.user_id=p.id
  WHERE p.id=auth.uid()
    AND p.status='active'
    AND wm.active IS TRUE
    AND wm.workspace_id=public.current_workspace_id(p.id)
    AND public.apsyntra_crm_effective_role(p.id,wm.workspace_id)='admin'
 );
$function$;
INSERT INTO public.workspaces VALUES ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO public.profiles VALUES
 ('20000000-0000-4000-8000-000000000001','Fixture admin','admin@example.test','active','admin_general_manager'),
 ('20000000-0000-4000-8000-000000000002','Fixture employee','employee@example.test','active','employee'),
 ('20000000-0000-4000-8000-000000000003','Outside employee','outside@example.test','active','employee');
INSERT INTO auth.users SELECT id,now(),false FROM public.profiles;
INSERT INTO public.workspace_members VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',true,now()-interval '1 day'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',true,now()),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',true,now()),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003',true,now());
INSERT INTO auth.sessions VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',now()+interval '1 hour'),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001',now()-interval '1 hour'),
 ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001',now()+interval '1 hour');
INSERT INTO private.ws01_lifecycle_flags VALUES(true,true);
INSERT INTO private.ws01_session_choices VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
 ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002');
\ir cp-crm-teams-03a-organizational-CANDIDATE-NOT-APPLIED.sql
SET ROLE authenticated;
SET request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001"}';
DO $$
DECLARE w uuid:='10000000-0000-4000-8000-000000000001';
 other_w uuid:='10000000-0000-4000-8000-000000000002';
 person uuid:='20000000-0000-4000-8000-000000000002'; t uuid;s jsonb;claims text;
BEGIN
 s:=public.apsyntra_org_teams_snapshot(w);
 IF s->>'revision'<>'0' OR jsonb_array_length(s->'directory')<>2 THEN RAISE EXCEPTION 'signed scope mismatch'; END IF;
 t:=(public.apsyntra_org_teams_change(w,'create',null,null,null,'Project team',0)->>'teamId')::uuid;
 PERFORM public.apsyntra_org_teams_change(w,'add_member',t,person,null,null,1);
 PERFORM public.apsyntra_org_teams_change(w,'rename',t,null,null,'Renamed project',2);
 s:=public.apsyntra_org_teams_snapshot(w);
 IF s->>'revision'<>'3' OR s->'teams'->0->>'name'<>'Renamed project' OR s->'members'->0->>'userId'<>person::text THEN RAISE EXCEPTION 'signed readback mismatch'; END IF;
 PERFORM set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000004"}',true);
 s:=public.apsyntra_org_teams_snapshot(other_w);
 IF jsonb_array_length(s->'teams')<>0 THEN RAISE EXCEPTION 'cross-workspace visibility'; END IF;
 BEGIN PERFORM public.apsyntra_org_teams_snapshot(w); RAISE EXCEPTION 'wrong selected workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 FOREACH claims IN ARRAY ARRAY[
  '{"sub":"20000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002"}',
  '{"sub":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000003"}',
  '{"sub":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000002"}',
  '{"sub":"20000000-0000-4000-8000-000000000001"}',
  '{"sub":"20000000-0000-4000-8000-000000000001","session_id":"malformed"}',
  '{"sub":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000099"}'
 ] LOOP
  PERFORM set_config('request.jwt.claims',claims,true);
  BEGIN PERFORM public.apsyntra_org_teams_snapshot(w); RAISE EXCEPTION 'invalid read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.apsyntra_org_teams_change(w,'rename',t,null,null,'Forbidden',3); RAISE EXCEPTION 'invalid write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='30000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SET request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001"}';
DO $$ BEGIN
 BEGIN PERFORM public.apsyntra_org_teams_snapshot('10000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'revoked session accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT revision FROM private.apsyntra_org_teams_revision)<>3 OR (SELECT count(*) FROM private.apsyntra_org_teams_audit)<>3 OR (SELECT count(*) FROM public.workspace_members)<>4 OR (SELECT count(*) FROM public.apsyntra_crm_platform_roles)<>0 THEN RAISE EXCEPTION 'persistent state or role mismatch'; END IF;
END $$;
SELECT 'CP_CRM_TEAMS_03A1_SIGNED_CONTRACT_PASS' AS acceptance;

-- Non-destructive rollback rehearsal: suspend only new endpoints, preserve rows.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.apsyntra_org_teams_snapshot(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint) FROM authenticated;
DO $$ BEGIN
 IF has_function_privilege('authenticated','public.apsyntra_org_teams_snapshot(uuid)','EXECUTE') OR has_function_privilege('authenticated','public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint)','EXECUTE') OR (SELECT count(*) FROM private.apsyntra_org_teams)<>1 OR (SELECT count(*) FROM private.apsyntra_org_team_members)<>1 THEN RAISE EXCEPTION 'rollback mismatch'; END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.apsyntra_org_teams_snapshot(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint) TO authenticated;
COMMIT;
DO $$ BEGIN
 IF NOT has_function_privilege('authenticated','public.apsyntra_org_teams_snapshot(uuid)','EXECUTE') OR NOT has_function_privilege('authenticated','public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint)','EXECUTE') OR (SELECT count(*) FROM private.apsyntra_org_teams_audit)<>3 THEN RAISE EXCEPTION 'resumption mismatch'; END IF;
END $$;
SELECT 'CP_CRM_TEAMS_03A1_ROLLBACK_PASS' AS acceptance;
