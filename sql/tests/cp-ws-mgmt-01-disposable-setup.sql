-- CP-WS-MGMT-01 disposable harness (PostgreSQL 16). Stub auth/profile tables plus the
-- shipped bodies of private.ws01_signed_actor_session, public.wm_ws01_create,
-- public.current_workspace_id and public.wm_ws01_select copied from
-- 20261106090007_* and 20261110155627_*. Run on an empty database, then apply
-- supabase/migrations/20261229200000_cp_ws_mgmt_01_monday_workspaces.sql, then
-- sql/tests/cp-ws-mgmt-01-disposable-acceptance.sql. Never run on production.

DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; END$$;
CREATE SCHEMA auth; CREATE SCHEMA private;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fx.actor',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('session_id',nullif(current_setting('fx.sid',true),'')) $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz DEFAULT now(),is_anonymous boolean DEFAULT false);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text DEFAULT 'active',platform_role text DEFAULT 'employee');
CREATE TABLE public.workspaces(id uuid PRIMARY KEY,name text NOT NULL);
CREATE TABLE public.workspace_members(workspace_id uuid REFERENCES public.workspaces,user_id uuid REFERENCES public.profiles,active boolean DEFAULT true,created_at timestamptz DEFAULT clock_timestamp(),PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.apsyntra_crm_platform_roles(user_id uuid,workspace_id uuid,role text,PRIMARY KEY(user_id,workspace_id));
CREATE TABLE private.ws01_workspace_policy(workspace_id uuid PRIMARY KEY REFERENCES public.workspaces ON DELETE CASCADE,privacy text NOT NULL DEFAULT 'closed' CHECK(privacy IN('open','closed')),created_by uuid NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE private.ws01_member_roles(workspace_id uuid NOT NULL,user_id uuid NOT NULL,relation text NOT NULL CHECK(relation IN('owner','member','collaborator')),created_at timestamptz DEFAULT now(),PRIMARY KEY(workspace_id,user_id),FOREIGN KEY(workspace_id,user_id) REFERENCES public.workspace_members ON DELETE CASCADE);
CREATE TABLE private.ws01_create_requests(actor_id uuid NOT NULL,request_id uuid NOT NULL,workspace_id uuid NOT NULL UNIQUE,requested_name text NOT NULL,requested_privacy text NOT NULL,created_at timestamptz DEFAULT now(),PRIMARY KEY(actor_id,request_id));
CREATE TABLE private.ws01_session_choices(session_id uuid PRIMARY KEY,actor_id uuid NOT NULL,workspace_id uuid NOT NULL,updated_at timestamptz DEFAULT now());
CREATE TABLE private.ws01_lifecycle_flags(id boolean PRIMARY KEY,creation_enabled boolean,selection_enabled boolean);
INSERT INTO private.ws01_lifecycle_flags VALUES(true,true,true);
CREATE TABLE private.ws01_events(id bigserial,workspace_id uuid,actor_id uuid,session_id uuid,action text CHECK(action IN('workspace.created','workspace.selected')),created_at timestamptz DEFAULT now());
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;

CREATE FUNCTION private.ws01_signed_actor_session()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $actor$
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
END $actor$;
REVOKE ALL ON FUNCTION private.ws01_signed_actor_session() FROM PUBLIC,anon,authenticated;

-- Only verified, non-anonymous active users with an established membership.
-- Registration/verification must first idempotently provision Main Workspace.
-- Authorization is platform-role-independent: existing admin roles never arise
-- from workspace creation. Workspace ownership remains workspace-local.
-- Idempotent, atomic owner+membership creation. NO automatic session switch.
-- Open privacy is metadata only; unrestricted join/discovery is NOT enabled.
CREATE FUNCTION public.wm_ws01_create(
 p_name text,p_privacy text,p_request_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE v_actor uuid:=auth.uid();
 v_sid uuid;
 v_name text:=pg_catalog.btrim(p_name);
 v_existing private.ws01_create_requests%ROWTYPE;
 v_id uuid;
 v_status text;
BEGIN
 v_sid:=private.ws01_signed_actor_session();
 IF NOT EXISTS(SELECT 1 FROM private.ws01_lifecycle_flags
   WHERE id IS TRUE AND creation_enabled IS TRUE)
 THEN RAISE EXCEPTION 'Workspace creation not activated' USING ERRCODE='42501';
 END IF;
 IF p_request_id IS NULL OR v_name IS NULL OR
  pg_catalog.char_length(v_name) NOT BETWEEN 2 AND 80 OR
  v_name ~ '[[:cntrl:]<>]' OR p_privacy IS NULL OR
  p_privacy NOT IN('open','closed')
 THEN RAISE EXCEPTION 'Invalid workspace creation parameters' USING ERRCODE='22023';
 END IF;
 -- Serialize an actor's concurrent idempotency claims without global locks.
 SELECT status INTO v_status FROM public.profiles
  WHERE id=v_actor FOR UPDATE;
 IF v_status IS DISTINCT FROM 'active'
 THEN RAISE EXCEPTION 'Workspace profile disabled' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_existing FROM private.ws01_create_requests
  WHERE actor_id=v_actor AND request_id=p_request_id;
 IF FOUND THEN
  IF v_existing.requested_name IS DISTINCT FROM v_name OR
     v_existing.requested_privacy IS DISTINCT FROM p_privacy
  THEN RAISE EXCEPTION 'Workspace request replay conflict' USING ERRCODE='40001'; END IF;
  RETURN pg_catalog.jsonb_build_object('schemaVersion',1,
   'workspaceId',v_existing.workspace_id,'relation','owner',
   'privacy',p_privacy,'idempotent',true,'active',false);
 END IF;
 v_id:=gen_random_uuid();
 INSERT INTO public.workspaces(id,name) VALUES(v_id,v_name);
 INSERT INTO public.workspace_members(workspace_id,user_id,active)
 VALUES(v_id,v_actor,true);
 INSERT INTO private.ws01_workspace_policy(workspace_id,privacy,created_by)
 VALUES(v_id,p_privacy,v_actor);
 INSERT INTO private.ws01_member_roles(workspace_id,user_id,relation)
 VALUES(v_id,v_actor,'owner');
 INSERT INTO private.ws01_create_requests(
  actor_id,request_id,workspace_id,requested_name,requested_privacy
 ) VALUES(v_actor,p_request_id,v_id,v_name,p_privacy);
 INSERT INTO private.ws01_events(workspace_id,actor_id,session_id,action)
 VALUES(v_id,v_actor,v_sid,'workspace.created');
 RETURN pg_catalog.jsonb_build_object('schemaVersion',1,
  'workspaceId',v_id,'relation','owner','privacy',p_privacy,
  'idempotent',false,'active',false);
END $create$;
REVOKE ALL ON FUNCTION public.wm_ws01_create(text,text,uuid)
 FROM PUBLIC,anon,authenticated;
-- Intentional: no authenticated EXECUTE grant and creation_enabled=false.



CREATE OR REPLACE FUNCTION public.current_workspace_id(
 p_user_id uuid DEFAULT auth.uid()
) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $scope$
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
END $scope$;

CREATE FUNCTION public.wm_ws01_select(
 p_workspace_id uuid,p_expected_workspace_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $select$
DECLARE
 v_actor uuid:=auth.uid();
 v_session uuid;
 v_current uuid;
 v_active boolean;
BEGIN
 v_session:=private.ws01_signed_actor_session();
 -- Lock this GoTrue session before evaluating the expected active scope.
 -- Concurrent switches on the SAME session cannot both pass a stale CAS.
 PERFORM 1 FROM auth.sessions s WHERE s.id=v_session
  AND s.user_id=v_actor AND (s.not_after IS NULL OR s.not_after>now())
  FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Workspace session revoked during selection'
   USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private.ws01_lifecycle_flags
  WHERE id IS TRUE AND selection_enabled IS TRUE)
 THEN RAISE EXCEPTION 'Workspace switching not activated' USING ERRCODE='42501';
 END IF;
 IF p_workspace_id IS NULL OR p_expected_workspace_id IS NULL
 THEN RAISE EXCEPTION 'Missing workspace scope' USING ERRCODE='22023'; END IF;
 v_current:=public.current_workspace_id(v_actor);
 IF v_current IS DISTINCT FROM p_expected_workspace_id
 THEN RAISE EXCEPTION 'Stale workspace context' USING ERRCODE='40001'; END IF;
 -- Protect membership active=true from concurrent revocation in this txn.
 SELECT m.active INTO v_active FROM public.workspace_members m
 WHERE m.workspace_id=p_workspace_id AND m.user_id=v_actor FOR SHARE;
 IF v_active IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Foreign workspace selection denied' USING ERRCODE='42501';
 END IF;
 IF p_workspace_id=v_current THEN
  RETURN pg_catalog.jsonb_build_object('schemaVersion',1,
   'workspaceId',v_current,'previousWorkspaceId',v_current,'switched',false);
 END IF;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id)
 VALUES(v_session,v_actor,p_workspace_id)
 ON CONFLICT(session_id) DO UPDATE SET
  workspace_id=excluded.workspace_id,
  actor_id=excluded.actor_id,
  updated_at=now();
 -- Verify the persisted choice directly inside this VOLATILE write RPC.
 -- current_workspace_id() is STABLE and must be checked by the caller in a
 -- later SQL statement, not re-read from the same statement's old snapshot.
 IF NOT EXISTS (
  SELECT 1 FROM private.ws01_session_choices choice
  WHERE choice.session_id=v_session AND choice.actor_id=v_actor
   AND choice.workspace_id=p_workspace_id
 ) THEN RAISE EXCEPTION 'Server workspace choice was not persisted'
  USING ERRCODE='42501'; END IF;
 INSERT INTO private.ws01_events(workspace_id,actor_id,session_id,action)
 VALUES(p_workspace_id,v_actor,v_session,'workspace.selected');
 RETURN pg_catalog.jsonb_build_object('schemaVersion',1,
  'workspaceId',p_workspace_id,'previousWorkspaceId',v_current,'switched',true);
END $select$;
-- Revocation must not reactivate a previously selected workspace when
-- membership is later restored in the same still-valid GoTrue session.
CREATE FUNCTION private.ws01_prune_session_choices()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $prune$
BEGIN
 IF TG_OP='DELETE' THEN
  DELETE FROM private.ws01_session_choices
  WHERE actor_id=OLD.user_id AND workspace_id=OLD.workspace_id;
 ELSIF OLD.active IS TRUE AND NEW.active IS DISTINCT FROM TRUE THEN
  DELETE FROM private.ws01_session_choices
  WHERE actor_id=OLD.user_id AND workspace_id=OLD.workspace_id;
 END IF;
 RETURN NULL;
END $prune$;
REVOKE ALL ON FUNCTION private.ws01_prune_session_choices()
 FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ws01_prune_session_choices
AFTER UPDATE OF active OR DELETE ON public.workspace_members
FOR EACH ROW EXECUTE FUNCTION private.ws01_prune_session_choices();
GRANT EXECUTE ON FUNCTION public.wm_ws01_create(text,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws01_select(uuid,uuid) TO authenticated;

-- Seed test users and memberships before testing the migration itself.
INSERT INTO public.profiles(id,platform_role) VALUES
 ('a0000000-0000-4000-8000-000000000001','admin_general_manager'),
 ('a0000000-0000-4000-8000-000000000002','employee'),
 ('a0000000-0000-4000-8000-000000000003','employee');
INSERT INTO auth.users(id) SELECT id FROM public.profiles;
INSERT INTO auth.sessions(id,user_id) VALUES
 ('50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('50000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002'),
 ('50000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003');
INSERT INTO public.workspaces VALUES ('b0000000-0000-4000-8000-000000000001','Work Management'),
 ('b0000000-0000-4000-8000-000000000002','APSGroup of Companies'),('b0000000-0000-4000-8000-000000000003','Emp Personal');
INSERT INTO public.workspace_members(workspace_id,user_id) VALUES
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002'),
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003');
INSERT INTO public.workspace_members(workspace_id,user_id,created_at) VALUES
 ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003',now()+interval '1 min');
INSERT INTO private.ws01_member_roles VALUES ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003','owner');
INSERT INTO public.apsyntra_crm_platform_roles VALUES ('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','admin');
GRANT USAGE ON SCHEMA public TO authenticated;

-- Multiple sessions can point to the same workspace. Seed BEFORE the migration.
INSERT INTO auth.sessions(id,user_id) VALUES
 ('50000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000003'),
 ('50000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003'),
 ('50000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000003');
INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id,updated_at) VALUES
 ('50000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001','2026-12-27 08:00:00+00'),
 ('50000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001','2026-12-28 08:00:00+00'),
 ('50000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000002','2026-12-29 08:00:00+00');
