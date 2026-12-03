-- CP-TT-CRM-02A.8 disposable-only Tool Traceability pre-03A function state.
-- The 20261130040758 role-policy migration validates the original production
-- personnel-management function before replacing it with the policy-aware
-- implementation. Restore the exact source retained in the CP-03A production
-- baseline acceptance record; CREATE OR REPLACE preserves its existing ACL.
BEGIN;

DO $personnel_preflight$
BEGIN
 IF to_regprocedure('public.tool_traceability_personnel_manage_v2(uuid,text,text,text,text,boolean,bigint)') IS NULL THEN
  RAISE EXCEPTION 'Tool Traceability personnel function prerequisite is missing';
 END IF;
END;
$personnel_preflight$;

CREATE OR REPLACE FUNCTION public.tool_traceability_personnel_manage_v2(p_workspace_id uuid, p_person_id text, p_name text, p_person_role text, p_team text, p_active boolean, p_expected_version bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_actor uuid:=auth.uid();v_row public.tool_traceability_personnel_v2%rowtype;v_id text;v_count integer;
BEGIN
 IF v_actor IS NULL OR p_workspace_id IS NULL OR NOT private.tool_traceability_can_manage(p_workspace_id) THEN
  RAISE EXCEPTION 'Only active module ADMIN/LOGISTICS may manage personnel' USING ERRCODE='42501';END IF;
 IF p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 2 AND 160 OR p_person_role NOT IN ('Team Leader','Team Member') OR
 p_team IS NULL OR length(trim(p_team)) NOT BETWEEN 2 AND 100 OR p_active IS NULL THEN
  RAISE EXCEPTION 'Invalid personnel data' USING ERRCODE='22023';END IF;
 IF p_person_id IS NULL THEN
  IF p_expected_version IS NOT NULL OR p_active=false THEN RAISE EXCEPTION 'New personnel must be active and unversioned' USING ERRCODE='22023';END IF;
  SELECT count(*) INTO v_count FROM public.tool_traceability_personnel_v2 WHERE workspace_id=p_workspace_id;
  IF v_count>=200 THEN RAISE EXCEPTION 'Personnel directory capacity reached' USING ERRCODE='54000';END IF;
  v_id:='tt-person-'||gen_random_uuid()::text;
  INSERT INTO public.tool_traceability_personnel_v2(workspace_id,id,name,role,team,active)
   VALUES(p_workspace_id,v_id,trim(p_name),p_person_role,trim(p_team),p_active) RETURNING * INTO v_row;
 ELSE
  IF p_person_id !~ '^(eng-[1-9][0-9]{0,4}|tt-person-[0-9a-f-]{36})$' OR p_expected_version IS NULL OR p_expected_version<1 THEN
   RAISE EXCEPTION 'Invalid personnel identity or version' USING ERRCODE='22023';END IF;
  UPDATE public.tool_traceability_personnel_v2 SET name=trim(p_name),role=p_person_role,team=trim(p_team),active=p_active,
   version=version+1,updated_at=clock_timestamp()
  WHERE workspace_id=p_workspace_id AND id=p_person_id AND version=p_expected_version RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personnel changed, missing, or version conflict' USING ERRCODE='40001';END IF;
 END IF;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'state',v_row.id,v_actor,'personnel_configured',jsonb_build_object('role',v_row.role,'active',v_row.active,'version',v_row.version));
 RETURN jsonb_build_object('id',v_row.id,'name',v_row.name,'role',v_row.role,'team',v_row.team,'active',v_row.active,'version',v_row.version);
END;$function$;

DO $personnel_postflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc
     WHERE oid='public.tool_traceability_personnel_manage_v2(uuid,text,text,text,text,boolean,bigint)'::regprocedure)
    IS DISTINCT FROM 'b88874970f716e30bb6ae3add17219b2' THEN
  RAISE EXCEPTION 'Tool Traceability personnel pre-03A function fingerprint mismatch';
 END IF;
END;
$personnel_postflight$;

COMMIT;


-- CP-TT-CRM-02A.8 production-catalog delta reconstruction.
-- Exact catalog DDL; disposable replay only. No production rows, credentials,
-- secrets, or live sequence values are copied.
BEGIN;

SET LOCAL search_path = public, private, toolbox_private, extensions;

-- Disposable replay only. Reconstructs production catalog definitions, not production records.

DO $preflight$ BEGIN

 IF to_regclass('public.toolbox_issue_dependencies') IS NOT NULL OR to_regclass('public.toolbox_notification_deliveries') IS NOT NULL OR to_regclass('public.toolbox_notification_preferences') IS NOT NULL OR to_regclass('toolbox_private.toolbox_attachment_scans') IS NOT NULL OR to_regclass('toolbox_private.toolbox_attachment_reconcile_candidates') IS NOT NULL THEN

  RAISE EXCEPTION 'A production-only Toolbox relation unexpectedly exists before catalog reconstruction';

 END IF;

END; $preflight$;

CREATE SCHEMA IF NOT EXISTS toolbox_private;

REVOKE ALL ON SCHEMA toolbox_private FROM PUBLIC, anon, authenticated, service_role; GRANT USAGE ON SCHEMA toolbox_private TO authenticated;

DROP TRIGGER IF EXISTS profiles_touch_updated_at ON public.profiles; DROP FUNCTION IF EXISTS public.touch_updated_at(); ALTER TABLE public.work_board_groups DROP CONSTRAINT IF EXISTS work_board_groups_accent_color_check; ALTER TABLE public.toolbox_issues_memberships DROP CONSTRAINT IF EXISTS toolbox_issues_memberships_role_check; ALTER TABLE public.toolbox_issues_memberships ADD CONSTRAINT toolbox_issues_memberships_role_check CHECK (role = ANY (ARRAY['admin'::text, 'supervisor'::text, 'employee'::text, 'viewer'::text]));

DO $rebuild$ BEGIN IF EXISTS (SELECT 1 FROM public.toolbox_issue_updates) THEN RAISE EXCEPTION 'Replay fixture expected empty toolbox_issue_updates before column-order reconstruction'; END IF; DROP TABLE public.toolbox_issue_updates CASCADE; END $rebuild$;

CREATE TABLE public.toolbox_issue_dependencies (
  workspace_id uuid NOT NULL,
  blocker_id bigint NOT NULL,
  blocked_id bigint NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT toolbox_dependency_key PRIMARY KEY (workspace_id, blocker_id, blocked_id),
  CONSTRAINT toolbox_dependency_no_self CHECK (blocker_id <> blocked_id),
  CONSTRAINT toolbox_issue_dependencies_blocked_id_fkey FOREIGN KEY (blocked_id) REFERENCES toolbox_issues(id) ON DELETE CASCADE,
  CONSTRAINT toolbox_issue_dependencies_blocker_id_fkey FOREIGN KEY (blocker_id) REFERENCES toolbox_issues(id) ON DELETE CASCADE
);

CREATE TABLE public.toolbox_issue_updates (
  id bigint GENERATED BY DEFAULT AS IDENTITY NOT NULL,
  workspace_id uuid NOT NULL,
  issue_id bigint NOT NULL,
  creator_user_id uuid NOT NULL,
  text_body text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  parent_update_id bigint,
  reply_to_update_id bigint,
  CONSTRAINT toolbox_issue_updates_issue_id_fkey FOREIGN KEY (issue_id) REFERENCES toolbox_issues(id) ON DELETE CASCADE,
  CONSTRAINT toolbox_issue_updates_pkey PRIMARY KEY (id),
  CONSTRAINT toolbox_issue_updates_reply_to_update_id_fkey FOREIGN KEY (reply_to_update_id) REFERENCES toolbox_issue_updates(id),
  CONSTRAINT toolbox_issue_updates_text_body_check CHECK (char_length(text_body) >= 1 AND char_length(text_body) <= 20000),
  CONSTRAINT toolbox_updates_parent_fk FOREIGN KEY (parent_update_id) REFERENCES toolbox_issue_updates(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE TABLE public.toolbox_notification_deliveries (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  workspace_id uuid NOT NULL,
  event_id bigint NOT NULL,
  user_id uuid NOT NULL,
  message text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  read_at timestamp with time zone,
  email_state text DEFAULT 'in_app_only'::text NOT NULL,
  attempts smallint DEFAULT 0 NOT NULL,
  next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
  lease_until timestamp with time zone,
  delivered_at timestamp with time zone,
  last_error text,
  CONSTRAINT toolbox_notification_deliveries_attempts_check CHECK (attempts >= 0 AND attempts <= 5),
  CONSTRAINT toolbox_notification_deliveries_email_state_check CHECK (email_state = ANY (ARRAY['in_app_only'::text, 'queued'::text, 'sending'::text, 'retry'::text, 'sent'::text, 'failed'::text, 'suppressed'::text])),
  CONSTRAINT toolbox_notification_deliveries_event_id_fkey FOREIGN KEY (event_id) REFERENCES toolbox_issues_activity(id) ON DELETE RESTRICT,
  CONSTRAINT toolbox_notification_deliveries_event_id_user_id_key UNIQUE (event_id, user_id),
  CONSTRAINT toolbox_notification_deliveries_message_check CHECK (char_length(message) >= 1 AND char_length(message) <= 160),
  CONSTRAINT toolbox_notification_deliveries_pkey PRIMARY KEY (id),
  CONSTRAINT toolbox_notification_deliveries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE public.toolbox_notification_preferences (
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  email_enabled boolean DEFAULT false NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT toolbox_notification_preferences_pkey PRIMARY KEY (workspace_id, user_id),
  CONSTRAINT toolbox_notification_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE toolbox_private.toolbox_attachment_reconcile_candidates (
  storage_path text NOT NULL,
  workspace_id uuid NOT NULL,
  first_observed_at timestamp with time zone DEFAULT now() NOT NULL,
  last_observed_at timestamp with time zone DEFAULT now() NOT NULL,
  state text DEFAULT 'candidate'::text NOT NULL,
  attempts integer DEFAULT 0 NOT NULL,
  claim_at timestamp with time zone,
  next_attempt_at timestamp with time zone,
  completed_at timestamp with time zone,
  last_error_code text,
  CONSTRAINT toolbox_attachment_reconcile_candidates_attempts_check CHECK (attempts >= 0 AND attempts <= 5),
  CONSTRAINT toolbox_attachment_reconcile_candidates_last_error_code_check CHECK (last_error_code = ANY (ARRAY['storage_error'::text, 'receipt_error'::text, 'invalid_response'::text])),
  CONSTRAINT toolbox_attachment_reconcile_candidates_pkey PRIMARY KEY (storage_path),
  CONSTRAINT toolbox_attachment_reconcile_candidates_state_check CHECK (state = ANY (ARRAY['candidate'::text, 'deleting'::text, 'retry'::text, 'deleted'::text, 'failed'::text, 'rescinded'::text, 'absent'::text]))
);

CREATE TABLE toolbox_private.toolbox_attachment_scans (
  storage_path text NOT NULL,
  workspace_id uuid NOT NULL,
  issue_id bigint NOT NULL,
  state text DEFAULT 'pending'::text NOT NULL,
  attempts integer DEFAULT 0 NOT NULL,
  claim_token uuid,
  claim_at timestamp with time zone,
  next_attempt_at timestamp with time zone,
  checked_at timestamp with time zone,
  error_code text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT toolbox_attachment_scans_attempts_check CHECK (attempts >= 0 AND attempts <= 5),
  CONSTRAINT toolbox_attachment_scans_claim_consistency CHECK (state = 'scanning'::text AND claim_token IS NOT NULL AND claim_at IS NOT NULL OR state <> 'scanning'::text AND claim_token IS NULL),
  CONSTRAINT toolbox_attachment_scans_error_code_check CHECK (error_code = ANY (ARRAY['storage_unavailable'::text, 'scanner_unavailable'::text, 'invalid_response'::text, 'scan_timeout'::text, 'too_large'::text])),
  CONSTRAINT toolbox_attachment_scans_pkey PRIMARY KEY (storage_path),
  CONSTRAINT toolbox_attachment_scans_state_check CHECK (state = ANY (ARRAY['pending'::text, 'scanning'::text, 'retry'::text, 'clean'::text, 'infected'::text, 'failed'::text, 'legacy'::text]))
);

ALTER TABLE public.toolbox_issue_attachments ADD CONSTRAINT toolbox_issue_attachments_update_id_fkey FOREIGN KEY (update_id) REFERENCES public.toolbox_issue_updates(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS toolbox_activity_workspace_cursor_idx ON public.toolbox_issues_activity USING btree (workspace_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS toolbox_attachment_reconcile_due_idx ON toolbox_private.toolbox_attachment_reconcile_candidates USING btree (state, first_observed_at, next_attempt_at);

CREATE INDEX IF NOT EXISTS toolbox_attachment_scans_due_idx ON toolbox_private.toolbox_attachment_scans USING btree (state, next_attempt_at, created_at);

CREATE INDEX IF NOT EXISTS toolbox_dependency_inbound_idx ON public.toolbox_issue_dependencies USING btree (workspace_id, blocked_id, blocker_id);

CREATE INDEX IF NOT EXISTS toolbox_issue_updates_issue_idx ON public.toolbox_issue_updates USING btree (workspace_id, issue_id, created_at DESC);

CREATE INDEX IF NOT EXISTS toolbox_issue_updates_parent_idx ON public.toolbox_issue_updates USING btree (workspace_id, issue_id, reply_to_update_id) WHERE (reply_to_update_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS toolbox_issues_activity_workspace_idx ON public.toolbox_issues_activity USING btree (workspace_id, created_at DESC);

CREATE INDEX IF NOT EXISTS toolbox_issues_reporting_scope_idx ON public.toolbox_issues USING btree (workspace_id, archived_at, created_at);

CREATE INDEX IF NOT EXISTS toolbox_issues_workspace_active_idx ON public.toolbox_issues USING btree (workspace_id, archived_at, updated_at DESC);

CREATE INDEX IF NOT EXISTS toolbox_notifications_inbox_idx ON public.toolbox_notification_deliveries USING btree (workspace_id, user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS toolbox_notifications_worker_idx ON public.toolbox_notification_deliveries USING btree (next_attempt_at, id) WHERE (email_state = ANY (ARRAY['queued'::text, 'retry'::text, 'sending'::text]));

CREATE INDEX IF NOT EXISTS toolbox_updates_parent_lookup_idx ON public.toolbox_issue_updates USING btree (workspace_id, issue_id, parent_update_id, id);

CREATE INDEX IF NOT EXISTS work_board_item_values_column_idx ON public.work_board_item_values USING btree (column_id, item_id);

CREATE INDEX IF NOT EXISTS work_board_item_values_match_text_idx ON public.work_board_item_values USING btree (column_id, lower(btrim(COALESCE((value #>> '{}'::text[]), ''::text))), item_id);

CREATE INDEX IF NOT EXISTS work_board_item_values_search_prefix_idx ON public.work_board_item_values USING btree ("left"(lower(COALESCE((value #>> '{}'::text[]), (value)::text, ''::text)), 2));

CREATE INDEX IF NOT EXISTS work_board_item_values_search_trgm_idx ON public.work_board_item_values USING gin (lower(COALESCE((value #>> '{}'::text[]), (value)::text, ''::text)) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS work_board_items_active_board_count_idx ON public.work_board_items USING btree (board_id) WHERE (archived_at IS NULL);

CREATE INDEX IF NOT EXISTS work_board_items_assignee_idx ON public.work_board_items USING btree (assignee_id, archived_at);

CREATE INDEX IF NOT EXISTS work_board_items_board_id_idx ON public.work_board_items USING btree (board_id);

CREATE INDEX IF NOT EXISTS work_board_items_board_position_id_idx ON public.work_board_items USING btree (board_id, "position", id);

CREATE INDEX IF NOT EXISTS work_board_items_group_position_idx ON public.work_board_items USING btree (group_id, archived_at, "position", id);

CREATE INDEX IF NOT EXISTS work_board_items_match_status_idx ON public.work_board_items USING btree (lower(btrim(COALESCE(status, ''::text))), board_id, group_id) WHERE (archived_at IS NULL);

CREATE INDEX IF NOT EXISTS work_board_items_match_title_idx ON public.work_board_items USING btree (board_id, group_id, lower(btrim(title))) WHERE (archived_at IS NULL);

CREATE INDEX IF NOT EXISTS work_board_items_search_prefix_idx ON public.work_board_items USING btree ("left"(lower(((((COALESCE(title, ''::text) || ' '::text) || COALESCE(notes, ''::text)) || ' '::text) || COALESCE(status, ''::text))), 2));

CREATE INDEX IF NOT EXISTS work_board_items_search_trgm_idx ON public.work_board_items USING gin (lower(((((COALESCE(title, ''::text) || ' '::text) || COALESCE(notes, ''::text)) || ' '::text) || COALESCE(status, ''::text))) gin_trgm_ops);

CREATE OR REPLACE FUNCTION public.frt_host_workspaces()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('workspace_id',x.workspace_id,'name',x.name,'role',x.role) ORDER BY x.name), '[]'::jsonb)
 FROM (
  SELECT DISTINCT w.id AS workspace_id, w.name, private.frt_current_role(w.id) AS role
  FROM public.workspaces w JOIN public.workspace_members wm ON wm.workspace_id=w.id
  WHERE wm.user_id=(SELECT auth.uid()) AND wm.active=true
    AND EXISTS (SELECT 1 FROM public.frt_companies fc WHERE fc.workspace_id=w.id)
    AND private.frt_current_role(w.id) IS NOT NULL
 ) x;
$function$;

REVOKE ALL ON FUNCTION frt_host_workspaces() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION frt_host_workspaces() TO authenticated;

CREATE OR REPLACE FUNCTION public.frt_sec14_auto_foreign_denials(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE target_workspace uuid; dashboard_result text := 'BLOCKED'; list_result text := 'BLOCKED';
BEGIN
 IF (SELECT auth.uid()) IS NULL
    OR public.apsyntra_role_is_bootstrap() IS DISTINCT FROM false
    OR private.frt_current_role(p_workspace_id) IS NULL
 THEN
   RAISE EXCEPTION 'Signed nonbootstrap FRT access required' USING ERRCODE='42501';
 END IF;
 -- The caller must also be eligible for the safe read API. A missing or
 -- revoked own-workspace grant cannot masquerade as a foreign denial.
 IF NOT pg_catalog.has_function_privilege('authenticated',
    'public.frt_board_dashboard_safe(uuid,text)','EXECUTE')
    OR NOT pg_catalog.has_function_privilege('authenticated',
    'public.frt_board_list_safe(uuid,text,text)','EXECUTE') THEN
   RAISE EXCEPTION 'Restricted read grants unavailable' USING ERRCODE='42501';
 END IF;
 PERFORM public.frt_board_dashboard_safe(p_workspace_id,'WAO');
 PERFORM public.frt_board_list_safe(p_workspace_id,'WAO','');
 SELECT w.id INTO target_workspace
 FROM public.workspaces w
 WHERE w.id<>p_workspace_id AND NOT EXISTS (
    SELECT 1 FROM public.workspace_members m
    WHERE m.workspace_id=w.id AND m.user_id=(SELECT auth.uid()) AND m.active
 )
 ORDER BY w.id LIMIT 1;
 IF target_workspace IS NULL THEN
   RETURN jsonb_build_object('status','PENDING','reason','NO_INDEPENDENT_FOREIGN_WORKSPACE',
     'foreignWorkspaceExistence','NOT_VERIFIED','dashboard','PENDING','list','PENDING');
 END IF;
 BEGIN
   PERFORM public.frt_board_dashboard_safe(target_workspace,'WAO');
   dashboard_result := 'FAIL';
 EXCEPTION WHEN insufficient_privilege THEN dashboard_result := 'PASS';
 END;
 BEGIN
   PERFORM public.frt_board_list_safe(target_workspace,'WAO','');
   list_result := 'FAIL';
 EXCEPTION WHEN insufficient_privilege THEN list_result := 'PASS';
 END;
 RETURN jsonb_build_object('status',CASE WHEN dashboard_result='PASS' AND list_result='PASS' THEN 'PASS' ELSE 'FAIL' END,
  'reason',CASE WHEN dashboard_result='PASS' AND list_result='PASS' THEN 'FOREIGN_WORKSPACE_DENIAL_VERIFIED' ELSE 'FOREIGN_WORKSPACE_ACCESS_NOT_DENIED' END,
  'foreignWorkspaceExistence','VERIFIED','dashboard',dashboard_result,'list',list_result);
END $function$;

REVOKE ALL ON FUNCTION frt_sec14_auto_foreign_denials(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION frt_sec14_auto_foreign_denials(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.toolbox_issue_asset_json(a toolbox_issue_attachments)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select jsonb_build_object('id',a.id::text,'name',a.name,'size',a.size_bytes,'contentType',a.mime_type,'storagePath',a.storage_path,'url',null,'downloadUrl',null) $function$;

REVOKE ALL ON FUNCTION private.toolbox_issue_asset_json(toolbox_issue_attachments) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issue_asset_json(toolbox_issue_attachments) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issues_profile_json(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select coalesce((select jsonb_build_object('id',p.id::text,'name',coalesce(p.display_name,p.email,'User'),'email',coalesce(p.email,''),'photo_thumb',null) from public.profiles p where p.id=p_user),jsonb_build_object('id',p_user::text,'name','User','email','','photo_thumb',null)) $function$;

REVOKE ALL ON FUNCTION private.toolbox_issues_profile_json(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issues_profile_json(uuid) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issues_role(p_workspace_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select m.role from public.toolbox_issues_memberships m where m.workspace_id=p_workspace_id and m.user_id=(select auth.uid()) and m.enabled limit 1 $function$;

REVOKE ALL ON FUNCTION private.toolbox_issues_role(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issues_role(uuid) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issues_host_member(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from public.workspace_members wm where wm.workspace_id=p_workspace_id and wm.user_id=(select auth.uid()) and wm.active is true) $function$;

REVOKE ALL ON FUNCTION private.toolbox_issues_host_member(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issues_host_member(uuid) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issues_has_access(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select private.toolbox_issues_host_member(p_workspace_id) and exists(select 1 from public.toolbox_issues_memberships m where m.workspace_id=p_workspace_id and m.user_id=(select auth.uid()) and m.enabled) $function$;

REVOKE ALL ON FUNCTION private.toolbox_issues_has_access(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issues_has_access(uuid) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issues_can_configure_roles(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select private.toolbox_issues_role(p_workspace_id)='team_leader' $function$;

REVOKE ALL ON FUNCTION private.toolbox_issues_can_configure_roles(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issues_can_configure_roles(uuid) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issue_subitem_json(s toolbox_issue_subitems)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select coalesce(s.payload,'{}'::jsonb)||jsonb_build_object('id',s.id::text,'name',s.name,'status',s.status,'person',s.person,'boardId','18370784141','version',s.version,'createdAt',s.created_at,'updatedAt',s.updated_at) $function$;

REVOKE ALL ON FUNCTION private.toolbox_issue_subitem_json(toolbox_issue_subitems) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issue_subitem_json(toolbox_issue_subitems) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issue_update_json(u toolbox_issue_updates)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id',u.id::text,
    'text_body',u.text_body,
    'created_at',u.created_at,
    'replyTo',u.reply_to_update_id::text,
    'creator',private.toolbox_issues_profile_json(u.creator_user_id),
    'assets',coalesce((select jsonb_agg(private.toolbox_issue_asset_json(a) order by a.created_at)
      from public.toolbox_issue_attachments a
      where a.workspace_id=u.workspace_id and a.update_id=u.id and a.deleted_at is null),'[]'::jsonb))
$function$;

REVOKE ALL ON FUNCTION private.toolbox_issue_update_json(toolbox_issue_updates) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issue_update_json(toolbox_issue_updates) TO PUBLIC;

CREATE OR REPLACE FUNCTION private.toolbox_issue_json(i toolbox_issues)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(i.payload,'{}'::jsonb)||jsonb_build_object(
   'id',i.id::text,'name',i.name,'status',i.status,'person',i.person,
   'date',i.target_date,'timeTracking',i.time_tracking,
   'creator',private.toolbox_issues_profile_json(i.creator_user_id),
   'createdAt',i.created_at,'updatedAt',i.updated_at,'version',i.version,
   'subitems',coalesce((select jsonb_agg(private.toolbox_issue_subitem_json(s) order by s.id)
     from public.toolbox_issue_subitems s where s.workspace_id=i.workspace_id and s.issue_id=i.id),'[]'::jsonb),
   'updates',coalesce((select jsonb_agg(private.toolbox_issue_update_json(u) order by u.created_at desc)
     from public.toolbox_issue_updates u where u.workspace_id=i.workspace_id and u.issue_id=i.id),'[]'::jsonb),
   'assets',coalesce((select jsonb_agg(private.toolbox_issue_asset_json(a) order by a.created_at)
     from public.toolbox_issue_attachments a where a.workspace_id=i.workspace_id
       and a.issue_id=i.id and a.update_id is null and a.deleted_at is null),'[]'::jsonb),
   'pendingAttachmentCleanup',coalesce((select jsonb_agg(private.toolbox_issue_asset_json(a) order by a.created_at)
     from public.toolbox_issue_attachments a where a.workspace_id=i.workspace_id
       and a.issue_id=i.id and a.deleted_at is not null
       and a.storage_purged_at is null),'[]'::jsonb))
$function$;

REVOKE ALL ON FUNCTION private.toolbox_issue_json(toolbox_issues) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.toolbox_issue_json(toolbox_issues) TO PUBLIC;

CREATE OR REPLACE FUNCTION public.timetracker_monitor_snapshot(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_workspace uuid;
 v_actor uuid := auth.uid();
 v_sample record;
BEGIN
 -- This existing gate independently checks current GoTrue auth.sessions,
 -- signed board identity, module access, workspace isolation and board access.
 v_workspace := public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT public.apsyntra_role_is_bootstrap() THEN
  RAISE EXCEPTION 'Bootstrap-only operational diagnostics'
   USING ERRCODE='42501';
 END IF;
 SELECT
  s.numbackends,
  s.xact_commit,
  s.xact_rollback,
  s.blks_hit,
  s.blks_read,
  s.deadlocks,
  s.stats_reset
 INTO v_sample
 FROM pg_catalog.pg_stat_database s
 WHERE s.datname = pg_catalog.current_database();
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Aggregate database diagnostics unavailable'
   USING ERRCODE='P0002';
 END IF;
 -- Counters are cumulative since stats_reset. Never expose usernames,
 -- query SQL/text, connection addresses, tables, row counts or secrets.
 RETURN pg_catalog.jsonb_build_object(
  'mode','ACTIVE',
  'scope','BOOTSTRAP_AGGREGATE',
  'workspaceId',v_workspace::text,
  'boardId',p_board_id::text,
  'actorId',v_actor::text,
  'serverTime',pg_catalog.clock_timestamp(),
  'database',pg_catalog.jsonb_build_object(
   'connections',v_sample.numbackends,
   'transactionsCommitted',v_sample.xact_commit,
   'transactionsRolledBack',v_sample.xact_rollback,
   'cacheHits',v_sample.blks_hit,
   'diskReads',v_sample.blks_read,
   'deadlocks',v_sample.deadlocks,
   'statsReset',v_sample.stats_reset
  )
 );
END;
$function$;

REVOKE ALL ON FUNCTION timetracker_monitor_snapshot(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION timetracker_monitor_snapshot(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_attachment_reconcile_claim(p_limit integer DEFAULT 10)
 RETURNS TABLE(storage_path text, attempts integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE candidate record; v_attempt integer; v_count integer := 0;
BEGIN
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Backend service role required' USING ERRCODE='42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Claim page size must be 1..20' USING ERRCODE='22023';
  END IF;
  UPDATE toolbox_private.toolbox_attachment_reconcile_candidates c
  SET state='failed',completed_at=now(),claim_at=NULL,last_error_code='receipt_error'
  WHERE c.state='deleting' AND c.attempts=5
    AND c.claim_at < now()-interval '15 minutes';
  FOR candidate IN
    SELECT c.storage_path,c.attempts
    FROM toolbox_private.toolbox_attachment_reconcile_candidates c
    WHERE c.first_observed_at <= now()-interval '24 hours'
      AND c.attempts < 5
      AND (c.state='candidate'
        OR (c.state='retry' AND c.next_attempt_at <= now())
        OR (c.state='deleting' AND c.claim_at < now()-interval '15 minutes'))
    ORDER BY c.first_observed_at,c.storage_path
    LIMIT p_limit FOR UPDATE OF c SKIP LOCKED
  LOOP
    -- A NEW statement snapshot after obtaining the lock makes concurrent metadata
    -- inserts visible. The metadata insert trigger locks the same candidate row.
    IF EXISTS(SELECT 1 FROM public.toolbox_issue_attachments a WHERE a.storage_path=candidate.storage_path) THEN
      UPDATE toolbox_private.toolbox_attachment_reconcile_candidates c
      SET state='rescinded',completed_at=now(),last_error_code=NULL
      WHERE c.storage_path=candidate.storage_path;
      CONTINUE;
    END IF;
    IF NOT EXISTS(
      SELECT 1 FROM storage.objects s
      WHERE s.bucket_id='toolbox-issue-files' AND s.name=candidate.storage_path
    ) THEN
      UPDATE toolbox_private.toolbox_attachment_reconcile_candidates c
      SET state='absent',completed_at=now(),last_error_code=NULL
      WHERE c.storage_path=candidate.storage_path;
      CONTINUE;
    END IF;
    IF NOT EXISTS(
      SELECT 1 FROM storage.objects s WHERE s.bucket_id='toolbox-issue-files'
        AND s.name=candidate.storage_path
        AND s.created_at <= now()-interval '48 hours'
    ) THEN
      CONTINUE;
    END IF;
    v_attempt := candidate.attempts + 1;
    UPDATE toolbox_private.toolbox_attachment_reconcile_candidates c
    SET state='deleting', attempts=v_attempt, claim_at=now(), next_attempt_at=NULL,
        last_error_code=NULL
    WHERE c.storage_path=candidate.storage_path;
    storage_path := candidate.storage_path;
    attempts := v_attempt;
    RETURN NEXT;
    v_count := v_count + 1;
    EXIT WHEN v_count >= p_limit;
  END LOOP;
END $function$;

REVOKE ALL ON FUNCTION toolbox_attachment_reconcile_claim(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_attachment_reconcile_claim(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_attachment_reconcile_finish(p_path text, p_attempt integer, p_success boolean, p_error_code text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_count integer;
BEGIN
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Backend service role required' USING ERRCODE='42501';
  END IF;
  IF p_path IS NULL OR length(p_path)>500 OR p_attempt IS NULL
    OR p_attempt NOT BETWEEN 1 AND 5 OR p_success IS NULL
    OR (NOT p_success AND (p_error_code IS NULL OR p_error_code NOT IN ('storage_error','receipt_error','invalid_response'))) THEN
    RAISE EXCEPTION 'Invalid reconciliation receipt' USING ERRCODE='22023';
  END IF;
  UPDATE toolbox_private.toolbox_attachment_reconcile_candidates c SET
    state=CASE WHEN p_success THEN 'deleted' WHEN c.attempts>=5 THEN 'failed' ELSE 'retry' END,
    completed_at=CASE WHEN p_success OR c.attempts>=5 THEN now() ELSE NULL END,
    next_attempt_at=CASE WHEN p_success OR c.attempts>=5 THEN NULL ELSE now() + make_interval(mins=>30*(1 << (c.attempts-1))) END,
    claim_at=NULL,
    last_error_code=CASE WHEN p_success THEN NULL ELSE p_error_code END
  WHERE c.storage_path=p_path AND c.state='deleting' AND c.attempts=p_attempt;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count=1;
END $function$;

REVOKE ALL ON FUNCTION toolbox_attachment_reconcile_finish(text,integer,boolean,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_attachment_reconcile_finish(text,integer,boolean,text) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_attachment_reconcile_scan(p_limit integer DEFAULT 100)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_inserted integer;
BEGIN
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Backend service role required' USING ERRCODE='42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Scan page size must be 1..200' USING ERRCODE='22023';
  END IF;
  WITH scan AS (
    SELECT s.name, split_part(s.name,'/',1)::uuid AS workspace_id
    FROM storage.objects s
    WHERE s.bucket_id='toolbox-issue-files'
      AND s.created_at < now() - interval '24 hours'
      AND s.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-9][0-9]{0,17}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]{1,100}$'
      AND NOT EXISTS (SELECT 1 FROM public.toolbox_issue_attachments a WHERE a.storage_path=s.name)
      AND NOT EXISTS (SELECT 1 FROM toolbox_private.toolbox_attachment_reconcile_candidates c WHERE c.storage_path=s.name)
    ORDER BY s.created_at,s.name LIMIT p_limit
  )
  INSERT INTO toolbox_private.toolbox_attachment_reconcile_candidates(storage_path,workspace_id)
  SELECT name,workspace_id FROM scan ON CONFLICT(storage_path) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END $function$;

REVOKE ALL ON FUNCTION toolbox_attachment_reconcile_scan(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_attachment_reconcile_scan(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_attachment_scan_claim(p_limit integer DEFAULT 5)
 RETURNS TABLE(storage_path text, claim_token uuid, attempt integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
<<scan_claim>>
DECLARE r record;
BEGIN
 IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
   RAISE EXCEPTION 'Backend authorization required' USING ERRCODE='42501';
 END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
   RAISE EXCEPTION 'Invalid page size' USING ERRCODE='22023';
 END IF;
 FOR r IN
   SELECT s.storage_path,s.attempts FROM toolbox_private.toolbox_attachment_scans s
   WHERE s.attempts < 5 AND
    (s.state='pending' OR (s.state='retry' AND s.next_attempt_at<=now())
     OR (s.state='scanning' AND s.claim_at<now()-interval '5 minutes'))
   ORDER BY s.created_at,s.storage_path
   LIMIT p_limit FOR UPDATE OF s SKIP LOCKED
 LOOP
   claim_token:=gen_random_uuid();
   UPDATE toolbox_private.toolbox_attachment_scans s
    SET state='scanning',claim_token=scan_claim.claim_token,claim_at=now(),
        attempts=s.attempts+1,next_attempt_at=NULL,error_code=NULL
    WHERE s.storage_path=r.storage_path;
   storage_path:=r.storage_path;
   attempt:=r.attempts+1;
   RETURN NEXT;
 END LOOP;
END $function$;

REVOKE ALL ON FUNCTION toolbox_attachment_scan_claim(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_attachment_scan_claim(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_attachment_scan_finish(p_path text, p_token uuid, p_attempt integer, p_verdict text, p_error text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE changed integer;
BEGIN
 IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
   RAISE EXCEPTION 'Backend authorization required' USING ERRCODE='42501';
 END IF;
 IF p_path IS NULL OR length(p_path)>500 OR p_token IS NULL OR
   p_attempt IS NULL OR p_attempt NOT BETWEEN 1 AND 5 OR
   p_verdict IS NULL OR p_verdict NOT IN ('clean','infected','error') OR
   (p_verdict='error' AND (p_error IS NULL OR p_error NOT IN
    ('storage_unavailable','scanner_unavailable','invalid_response','scan_timeout','too_large'))) THEN
   RAISE EXCEPTION 'Invalid scan receipt' USING ERRCODE='22023';
 END IF;
 UPDATE toolbox_private.toolbox_attachment_scans s
 SET state=CASE WHEN p_verdict='clean' THEN 'clean'
     WHEN p_verdict='infected' THEN 'infected'
     WHEN s.attempts>=5 THEN 'failed' ELSE 'retry' END,
   claim_token=NULL,claim_at=NULL,
   checked_at=CASE WHEN p_verdict<>'error' OR s.attempts>=5 THEN now() ELSE NULL END,
   next_attempt_at=CASE WHEN p_verdict<>'error' OR s.attempts>=5 THEN NULL
       ELSE now()+make_interval(mins=>5*(1 << (s.attempts-1))) END,
   error_code=CASE WHEN p_verdict='error' THEN p_error ELSE NULL END
 WHERE s.storage_path=p_path AND s.state='scanning'
  AND s.claim_token=p_token AND s.attempts=p_attempt;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END $function$;

REVOKE ALL ON FUNCTION toolbox_attachment_scan_finish(text,uuid,integer,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_attachment_scan_finish(text,uuid,integer,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_attachment_scan_status(p_workspace uuid, p_issue_id bigint)
 RETURNS TABLE(attachment_id bigint, scan_state text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF p_workspace IS NULL OR p_issue_id IS NULL OR (SELECT auth.uid()) IS NULL
   OR NOT COALESCE(toolbox_private.can_access(p_workspace,false),false) THEN
   RAISE EXCEPTION 'Workspace access denied' USING ERRCODE='42501';
 END IF;
 RETURN QUERY SELECT a.id,coalesce(s.state,'pending')
 FROM public.toolbox_issue_attachments a
 LEFT JOIN toolbox_private.toolbox_attachment_scans s
  ON s.storage_path=a.storage_path AND s.workspace_id=a.workspace_id AND s.issue_id=a.issue_id
 WHERE a.workspace_id=p_workspace AND a.issue_id=p_issue_id
   AND EXISTS (SELECT 1 FROM public.toolbox_issues i
      WHERE i.id=a.issue_id AND i.workspace_id=a.workspace_id);
END $function$;

REVOKE ALL ON FUNCTION toolbox_attachment_scan_status(uuid,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_attachment_scan_status(uuid,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_daily_brief(p_workspace_id uuid, p_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_out jsonb;
BEGIN
  IF p_workspace_id IS NULL OR (SELECT auth.uid()) IS NULL OR
     NOT toolbox_private.can_access(p_workspace_id,false) THEN
    RAISE EXCEPTION 'Toolbox Issues membership required' USING ERRCODE='42501';
  END IF;
  IF p_day IS NULL OR p_day < DATE '1900-01-01' OR p_day > DATE '2100-12-31' THEN
    RAISE EXCEPTION 'Invalid UTC report day' USING ERRCODE='22023';
  END IF;
  -- One statement snapshot. A selected earlier date bounds CREATION, not past edits.
  WITH authorized_rows AS MATERIALIZED (
    SELECT i.id,i.name,i.status,i.target_date,i.created_at,i.person,i.payload
    FROM public.toolbox_issues i
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND i.created_at < ((p_day + 1)::timestamp AT TIME ZONE 'UTC')
  ),
  counts AS (
    SELECT count(*) AS total,
      count(*) FILTER (WHERE status <> 'Done') AS open,
      count(*) FILTER (WHERE status = 'Done') AS done,
      count(*) FILTER (WHERE status <> 'Done' AND target_date=p_day) AS due_today,
      count(*) FILTER (WHERE status <> 'Done' AND target_date<p_day) AS overdue,
      count(*) FILTER (WHERE created_at >= (p_day::timestamp AT TIME ZONE 'UTC')) AS created_today,
      count(*) FILTER (WHERE jsonb_typeof(person) IS DISTINCT FROM 'array' OR person='[]'::jsonb) AS unassigned,
      count(*) FILTER (WHERE status='Stuck') AS stuck,
      count(*) FILTER (WHERE status <> 'Done' AND target_date<=p_day) AS action_count
    FROM authorized_rows
  ),
  status_counts AS (SELECT status AS label,count(*) AS qty FROM authorized_rows GROUP BY 1),
  priority_counts AS (
    SELECT left(coalesce(nullif(payload->>'priority',''),'unspecified'),80) AS label,count(*) AS qty
    FROM authorized_rows GROUP BY 1
  ),
  action_rows AS MATERIALIZED (
    SELECT id,left(name,500) AS name,status,target_date,
      left(coalesce(nullif(payload->>'priority',''),'unspecified'),80) AS priority
    FROM authorized_rows
    WHERE status <> 'Done' AND target_date<=p_day
    ORDER BY target_date,id LIMIT 250
  )
  SELECT jsonb_build_object(
    'workspace_id',p_workspace_id,'day',p_day::text,'generated_at',statement_timestamp(),
    'total',c.total,'open',c.open,'done',c.done,'due_today',c.due_today,
    'overdue',c.overdue,'created_today',c.created_today,'unassigned',c.unassigned,
    'stuck',c.stuck,'action_count',c.action_count,
    'actions_truncated',c.action_count>250,
    'statuses',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',s.label,'count',s.qty) ORDER BY s.label),'[]'::jsonb) FROM status_counts s),
    'priorities',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',p.label,'count',p.qty) ORDER BY p.label),'[]'::jsonb) FROM priority_counts p),
    'actions',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'status',a.status,'target_date',a.target_date,'priority',a.priority) ORDER BY a.target_date,a.id),'[]'::jsonb) FROM action_rows a)
  ) INTO v_out FROM counts c;
  RETURN v_out;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_daily_brief(uuid,date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_daily_brief(uuid,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_get_issue_dependencies(p_workspace_id uuid, p_issue_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_out jsonb;
BEGIN
  IF p_workspace_id IS NULL OR p_issue_id IS NULL OR p_issue_id<1 OR
     (SELECT auth.uid()) IS NULL OR NOT COALESCE(toolbox_private.can_access(p_workspace_id,false),false) THEN
    RAISE EXCEPTION 'Toolbox Issues membership required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.toolbox_issues
                 WHERE id=p_issue_id AND workspace_id=p_workspace_id) THEN
    RAISE EXCEPTION 'Issue not visible in authorized workspace' USING ERRCODE='42501';
  END IF;
  SELECT jsonb_build_object(
    'workspace_id',p_workspace_id,'issue_id',p_issue_id,
    'blocked_by',COALESCE((SELECT jsonb_agg(jsonb_build_object(
       'id',i.id,'name',i.name,'status',i.status) ORDER BY i.id)
       FROM public.toolbox_issue_dependencies d
       JOIN public.toolbox_issues i ON i.id=d.blocker_id AND i.workspace_id=d.workspace_id
       WHERE d.workspace_id=p_workspace_id AND d.blocked_id=p_issue_id),'[]'::jsonb),
    'blocks',COALESCE((SELECT jsonb_agg(jsonb_build_object(
       'id',i.id,'name',i.name,'status',i.status) ORDER BY i.id)
       FROM public.toolbox_issue_dependencies d
       JOIN public.toolbox_issues i ON i.id=d.blocked_id AND i.workspace_id=d.workspace_id
       WHERE d.workspace_id=p_workspace_id AND d.blocker_id=p_issue_id),'[]'::jsonb)
  ) INTO v_out;
  RETURN v_out;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_get_issue_dependencies(uuid,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_get_issue_dependencies(uuid,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_issue_labels(p_workspace_id uuid, p_issue_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_labels jsonb;
  v_suggestions jsonb;
  v_truncated boolean;
BEGIN
  IF p_workspace_id IS NULL OR p_issue_id IS NULL OR (SELECT auth.uid()) IS NULL
     OR NOT COALESCE(toolbox_private.can_access(p_workspace_id,false),false) THEN
    RAISE EXCEPTION 'Issue labels read denied' USING ERRCODE='42501';
  END IF;
  SELECT COALESCE(payload->'labels','[]'::jsonb)
    INTO v_labels FROM public.toolbox_issues
    WHERE workspace_id=p_workspace_id AND id=p_issue_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Issue labels unavailable' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(v_labels)<>'array' THEN
    RAISE EXCEPTION 'Invalid saved issue labels' USING ERRCODE='22023';
  END IF;
  WITH label_counts AS (
    SELECT trim(j.label) AS label, count(*)::bigint AS occurrences
    FROM public.toolbox_issues i
    CROSS JOIN LATERAL jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(i.payload->'labels')='array' THEN i.payload->'labels' ELSE '[]'::jsonb END
    ) AS j(label)
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND char_length(trim(j.label)) BETWEEN 1 AND 40
    GROUP BY trim(j.label)
  ), ranked AS (
    SELECT label,occurrences FROM label_counts ORDER BY occurrences DESC,label LIMIT 101
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('label',label,'count',occurrences)
       ORDER BY occurrences DESC,label) FILTER (WHERE rn<=100),'[]'::jsonb),
       count(*)>100
    INTO v_suggestions,v_truncated
    FROM (SELECT label,occurrences,row_number() OVER(ORDER BY occurrences DESC,label) rn FROM ranked) s;
  RETURN jsonb_build_object('issue_id',p_issue_id,'workspace_id',p_workspace_id,
     'labels',v_labels,'suggestions',v_suggestions,'suggestions_truncated',COALESCE(v_truncated,false));
END $function$;

REVOKE ALL ON FUNCTION toolbox_issue_labels(uuid,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_issue_labels(uuid,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_issue_log_time(p_workspace_id uuid, p_issue_id bigint, p_seconds integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_row public.toolbox_issues%ROWTYPE;
  v_identity uuid := (SELECT auth.uid());
  v_original numeric;
  v_total bigint;
  v_tracking jsonb;
BEGIN
  IF v_identity IS NULL OR p_workspace_id IS NULL OR p_issue_id IS NULL
     OR p_seconds IS NULL OR p_seconds < 1 OR p_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid or unauthorized time entry' USING ERRCODE='42501';
  END IF;
  -- Lock the target row before reading its duration. Concurrent increments serialize.
  SELECT * INTO v_row FROM public.toolbox_issues
    WHERE id = p_issue_id AND workspace_id = p_workspace_id
      AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT (
      COALESCE(toolbox_private.can_access(p_workspace_id, true),false)
      OR (COALESCE(toolbox_private.is_employee(p_workspace_id),false)
          AND v_row.creator_user_id = v_identity)
    ) THEN
    RAISE EXCEPTION 'Issue time entry denied' USING ERRCODE='42501';
  END IF;
  v_tracking := COALESCE(v_row.time_tracking,'{}'::jsonb);
  IF jsonb_typeof(v_tracking) <> 'object' THEN
    RAISE EXCEPTION 'Invalid saved time tracking' USING ERRCODE='22023';
  END IF;
  -- Original v0.2.1 uses hours/minutes; newer clients may store exact seconds.
  IF v_tracking ? 'durationInSeconds' THEN
    IF jsonb_typeof(v_tracking->'durationInSeconds') <> 'number' THEN
      RAISE EXCEPTION 'Invalid existing duration' USING ERRCODE='22023';
    END IF;
    v_original := (v_tracking->>'durationInSeconds')::numeric;
  ELSE
    IF (v_tracking ? 'hours' AND jsonb_typeof(v_tracking->'hours') <> 'number')
      OR (v_tracking ? 'minutes' AND jsonb_typeof(v_tracking->'minutes') <> 'number') THEN
      RAISE EXCEPTION 'Invalid existing time values' USING ERRCODE='22023';
    END IF;
    v_original := COALESCE((v_tracking->>'hours')::numeric,0)*3600
                + COALESCE((v_tracking->>'minutes')::numeric,0)*60;
  END IF;
  IF v_original < 0 OR v_original <> trunc(v_original) OR v_original > 3599999 THEN
    RAISE EXCEPTION 'Existing time exceeds supported bounds' USING ERRCODE='22023';
  END IF;
  v_total := v_original::bigint + p_seconds;
  IF v_total > 3599999 THEN
    RAISE EXCEPTION 'Total time exceeds supported bounds' USING ERRCODE='22023';
  END IF;
  UPDATE public.toolbox_issues SET
    time_tracking = v_tracking || jsonb_build_object(
      'hours', v_total / 3600,
      'minutes', (v_total % 3600) / 60,
      'durationInSeconds', v_total
    ),
    updated_at = now()
  WHERE id = v_row.id AND workspace_id = v_row.workspace_id;
  -- Existing SQL 008 AFTER UPDATE trigger generates a real issue.updated audit row.
  RETURN jsonb_build_object('issue_id',v_row.id,'workspace_id',v_row.workspace_id,
                            'added_seconds',p_seconds,'total_seconds',v_total);
END $function$;

REVOKE ALL ON FUNCTION toolbox_issue_log_time(uuid,bigint,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_issue_log_time(uuid,bigint,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_issue_set_label(p_workspace_id uuid, p_issue_id bigint, p_label text, p_add boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_row public.toolbox_issues%ROWTYPE;
 v_actor uuid := (SELECT auth.uid());
 v_label text;
 v_json jsonb;
 v_labels text[];
 v_next text[];
 v_changed boolean;
BEGIN
 v_label:=btrim(p_label);
 IF v_actor IS NULL OR p_workspace_id IS NULL OR p_issue_id IS NULL OR p_add IS NULL
    OR v_label IS NULL OR char_length(v_label) NOT BETWEEN 1 AND 40
    OR v_label ~ '[[:cntrl:]]' THEN
   RAISE EXCEPTION 'Invalid issue label operation' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_row FROM public.toolbox_issues
   WHERE workspace_id=p_workspace_id AND id=p_issue_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR NOT (
   COALESCE(toolbox_private.can_access(p_workspace_id,true),false)
   OR (COALESCE(toolbox_private.is_employee(p_workspace_id),false)
       AND v_row.creator_user_id=v_actor)
 ) THEN RAISE EXCEPTION 'Issue labels write denied' USING ERRCODE='42501'; END IF;
 v_json:=COALESCE(v_row.payload->'labels','[]'::jsonb);
 IF jsonb_typeof(v_json)<>'array' OR jsonb_array_length(v_json)>10
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(v_json) AS x(item)
              WHERE jsonb_typeof(x.item)<>'string') THEN
   RAISE EXCEPTION 'Existing issue labels invalid' USING ERRCODE='22023';
 END IF;
 SELECT COALESCE(array_agg(x.label ORDER BY x.position),ARRAY[]::text[])
   INTO v_labels FROM jsonb_array_elements_text(v_json) WITH ORDINALITY AS x(label,position);
 v_next:=v_labels;
 IF p_add THEN
   IF NOT EXISTS(SELECT 1 FROM unnest(v_labels) x WHERE lower(x)=lower(v_label)) THEN
     IF COALESCE(array_length(v_labels,1),0)>=10 THEN
       RAISE EXCEPTION 'Issue label limit reached' USING ERRCODE='22023';
     END IF;
     v_next:=array_append(v_labels,v_label);
   END IF;
 ELSE
   SELECT COALESCE(array_agg(x ORDER BY ord),ARRAY[]::text[])
     INTO v_next FROM unnest(v_labels) WITH ORDINALITY AS t(x,ord)
     WHERE lower(x)<>lower(v_label);
 END IF;
 v_changed := v_labels IS DISTINCT FROM v_next;
 IF v_changed THEN
   UPDATE public.toolbox_issues SET
     payload=jsonb_set(COALESCE(v_row.payload,'{}'::jsonb),'{labels}',to_jsonb(v_next),true),
     updated_at=now()
     WHERE id=v_row.id AND workspace_id=v_row.workspace_id;
   -- SQL 008 AFTER UPDATE trigger records a genuine issue.updated event.
 END IF;
 RETURN jsonb_build_object('issue_id',v_row.id,'workspace_id',v_row.workspace_id,
       'changed',v_changed,'labels',to_jsonb(v_next));
END $function$;

REVOKE ALL ON FUNCTION toolbox_issue_set_label(uuid,bigint,text,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_issue_set_label(uuid,bigint,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_list_assignable_people(p_workspace uuid)
 RETURNS TABLE(user_id uuid, email text, display_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT toolbox_private.can_access(p_workspace,false) THEN
   RAISE EXCEPTION 'Toolbox Issues membership required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY SELECT p.id,p.email,p.display_name
 FROM public.toolbox_issues_memberships m
 JOIN public.profiles p ON p.id=m.user_id
 JOIN auth.users u ON u.id=p.id
 WHERE m.workspace_id=p_workspace AND m.enabled IS TRUE AND p.status='active'
 ORDER BY p.email LIMIT 500;
END; $function$;

REVOKE ALL ON FUNCTION toolbox_list_assignable_people(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_list_assignable_people(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_list_role_members(p_workspace uuid, p_search text DEFAULT ''::text)
 RETURNS TABLE(user_id uuid, email text, display_name text, role text, enabled boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.toolbox_issues_memberships m
    join public.profiles a on a.id=m.user_id
    where m.workspace_id=p_workspace and m.user_id=(select auth.uid())
      and m.role='admin' and m.enabled is true and a.status='active'
  ) then raise exception 'Not authorized to administer Toolbox Issues roles' using errcode='42501'; end if;
  return query
    select p.id,p.email,p.display_name,m.role,coalesce(m.enabled,false)
    from public.profiles p
    join auth.users u on u.id=p.id
    left join public.toolbox_issues_memberships m on m.user_id=p.id and m.workspace_id=p_workspace
    where p.status='active'
      and (coalesce(trim(p_search),'')='' or p.email ilike '%' || replace(replace(trim(p_search),'%', '\%'),'_', '\_') || '%' escape '\'
          or coalesce(p.display_name,'') ilike '%' || replace(replace(trim(p_search),'%', '\%'),'_', '\_') || '%' escape '\')
    order by p.email limit 100;
end;
$function$;

REVOKE ALL ON FUNCTION toolbox_list_role_members(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_list_role_members(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_notification_mark_read(p_workspace_id uuid, p_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_changed int;
BEGIN
  IF p_workspace_id IS NULL OR p_id IS NULL OR p_id<1 OR (SELECT auth.uid()) IS NULL
    OR NOT COALESCE(toolbox_private.can_access(p_workspace_id,false),false) THEN
    RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501';
  END IF;
  UPDATE public.toolbox_notification_deliveries SET read_at=now()
   WHERE id=p_id AND workspace_id=p_workspace_id AND user_id=(SELECT auth.uid())
     AND read_at IS NULL;
  GET DIAGNOSTICS v_changed=ROW_COUNT;
  RETURN v_changed=1;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_notification_mark_read(uuid,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_notification_mark_read(uuid,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_notification_set_email(p_workspace_id uuid, p_enabled boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=(SELECT auth.uid());
BEGIN
  IF p_workspace_id IS NULL OR p_enabled IS NULL OR v_actor IS NULL
    OR NOT COALESCE(toolbox_private.can_access(p_workspace_id,false),false) THEN
    RAISE EXCEPTION 'Notification preference access denied' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.toolbox_notification_preferences(workspace_id,user_id,email_enabled)
    VALUES (p_workspace_id,v_actor,p_enabled)
    ON CONFLICT(workspace_id,user_id) DO UPDATE
      SET email_enabled=EXCLUDED.email_enabled,updated_at=now();
  IF NOT p_enabled THEN
    UPDATE public.toolbox_notification_deliveries
      SET email_state='suppressed',lease_until=NULL
      WHERE workspace_id=p_workspace_id AND user_id=v_actor
        AND email_state IN ('queued','retry');
  END IF;
  RETURN p_enabled;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_notification_set_email(uuid,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_notification_set_email(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_notifications_claim(p_limit integer DEFAULT 20)
 RETURNS TABLE(id bigint, workspace_id uuid, user_id uuid, message text, attempts smallint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Service authorization required' USING ERRCODE='42501';
  END IF;
  IF p_limit IS NULL OR p_limit<1 OR p_limit>25 THEN
    RAISE EXCEPTION 'Invalid batch limit' USING ERRCODE='22023';
  END IF;
  RETURN QUERY
  WITH candidates AS (
    SELECT d.id FROM public.toolbox_notification_deliveries d
    WHERE d.attempts<5 AND (
      (d.email_state IN ('queued','retry') AND d.next_attempt_at<=now())
      OR (d.email_state='sending' AND d.lease_until<now()))
    ORDER BY d.next_attempt_at,d.id LIMIT p_limit FOR UPDATE SKIP LOCKED
  )
  UPDATE public.toolbox_notification_deliveries AS d
    SET email_state='sending',attempts=(d.attempts+1)::smallint,
      lease_until=now()+interval '3 minutes',last_error=NULL
  FROM candidates c WHERE d.id=c.id
  RETURNING d.id,d.workspace_id,d.user_id,d.message,d.attempts;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_notifications_claim(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_notifications_claim(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_notifications_finish(p_id bigint, p_attempt smallint, p_outcome text, p_error text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_changed int;
BEGIN
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Service authorization required' USING ERRCODE='42501';
  END IF;
  IF p_id IS NULL OR p_id<1 OR p_attempt IS NULL OR p_attempt<1
     OR p_outcome NOT IN ('sent','retry','suppressed') OR p_outcome IS NULL THEN
    RAISE EXCEPTION 'Invalid delivery receipt' USING ERRCODE='22023';
  END IF;
  UPDATE public.toolbox_notification_deliveries d
    SET email_state=CASE WHEN p_outcome='retry' AND d.attempts>=5 THEN 'failed'
          ELSE p_outcome END,
        delivered_at=CASE WHEN p_outcome='sent' THEN now() ELSE NULL END,
        lease_until=NULL,
        next_attempt_at=CASE WHEN p_outcome='retry'
          THEN now()+(LEAST(3600,60*power(2,d.attempts))::integer*interval '1 second')
          ELSE d.next_attempt_at END,
        last_error=CASE WHEN p_outcome='retry' THEN left(COALESCE(p_error,'Delivery failed'),160)
          ELSE NULL END
    WHERE d.id=p_id AND d.attempts=p_attempt AND d.email_state='sending';
  GET DIAGNOSTICS v_changed=ROW_COUNT;
  RETURN v_changed=1;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_notifications_finish(bigint,smallint,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_notifications_finish(bigint,smallint,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.toolbox_performance_analytics(p_workspace_id uuid, p_from date DEFAULT NULL::date, p_through date DEFAULT NULL::date, p_archived boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_result jsonb;
BEGIN
 IF p_workspace_id IS NULL OR (SELECT auth.uid()) IS NULL
    OR NOT toolbox_private.can_access(p_workspace_id,false) THEN
   RAISE EXCEPTION 'Toolbox Issues membership required' USING ERRCODE='42501';
 END IF;
 IF p_archived IS NULL OR (p_from IS NOT NULL AND p_through IS NOT NULL AND p_from > p_through) THEN
   RAISE EXCEPTION 'Invalid analytics filters' USING ERRCODE='22023';
 END IF;
 WITH scoped AS MATERIALIZED (
    SELECT i.id, i.status, i.target_date, i.person,
           coalesce(nullif(i.payload->>'priority',''),'unspecified') AS priority
    FROM public.toolbox_issues AS i
    WHERE i.workspace_id=p_workspace_id
      AND ((p_archived AND i.archived_at IS NOT NULL) OR
           (NOT p_archived AND i.archived_at IS NULL))
      AND (p_from IS NULL OR i.created_at >= (p_from::timestamp AT TIME ZONE 'UTC'))
      AND (p_through IS NULL OR i.created_at < ((p_through+1)::timestamp AT TIME ZONE 'UTC'))
 ),
 totals AS (
   SELECT count(*) AS total,
     count(*) FILTER (WHERE status='Done') AS done,
     count(*) FILTER (WHERE status='Stuck') AS stuck,
     count(*) FILTER (WHERE status='Working on it') AS working,
     count(*) FILTER (WHERE status IS DISTINCT FROM 'Done' AND target_date < (now() AT TIME ZONE 'UTC')::date) AS overdue,
     count(*) FILTER (WHERE coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(person)='array' THEN person ELSE '[]'::jsonb END),0)=0) AS unassigned
   FROM scoped
 ),
 statuses AS (SELECT coalesce(nullif(status,''),'unspecified') AS label,count(*) AS qty FROM scoped GROUP BY 1),
 priorities AS (SELECT priority AS label,count(*) AS qty FROM scoped GROUP BY 1),
 assignees AS (
   SELECT left(coalesce(nullif(btrim(p.person->>'name'),''),
                       nullif(btrim(p.person->>'email'),''),
                       nullif(btrim(p.person->>'id'),''),'Unidentified'),160) AS label,
          s.id,s.status,s.target_date
   FROM scoped s
   CROSS JOIN LATERAL jsonb_array_elements(
     CASE WHEN jsonb_typeof(s.person)='array' THEN s.person ELSE '[]'::jsonb END
   ) AS p(person)
 ),
 per_person AS MATERIALIZED (
    SELECT label,count(DISTINCT id) AS total,
      count(DISTINCT id) FILTER (WHERE status='Done') AS done,
      count(DISTINCT id) FILTER (WHERE status='Stuck') AS stuck,
      count(DISTINCT id) FILTER (WHERE status='Working on it') AS working,
      count(DISTINCT id) FILTER (WHERE status IS DISTINCT FROM 'Done' AND target_date < (now() AT TIME ZONE 'UTC')::date) AS overdue
    FROM assignees GROUP BY label
 )
 SELECT jsonb_build_object(
  'workspace_id',p_workspace_id,'generated_at',statement_timestamp(),
  'from',p_from,'through',p_through,'archived',p_archived,
  'total',(SELECT total FROM totals),'done',(SELECT done FROM totals),
  'stuck',(SELECT stuck FROM totals),'working',(SELECT working FROM totals),
  'overdue',(SELECT overdue FROM totals),'unassigned',(SELECT unassigned FROM totals),
  'statuses',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',label,'count',qty) ORDER BY label),'[]'::jsonb) FROM statuses),
  'priorities',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',label,'count',qty) ORDER BY label),'[]'::jsonb) FROM priorities),
  'personnel',(SELECT coalesce(jsonb_agg(jsonb_build_object('label',label,'total',total,'done',done,'stuck',stuck,'working',working,'overdue',overdue) ORDER BY total DESC,label),'[]'::jsonb)
     FROM (SELECT * FROM per_person ORDER BY total DESC,label LIMIT 100) q),
  'personnel_truncated',(SELECT count(*)>100 FROM per_person)
 ) INTO v_result;
 RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_performance_analytics(uuid,date,date,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_performance_analytics(uuid,date,date,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION toolbox_private.audit_issue_dependency()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v public.toolbox_issue_dependencies%ROWTYPE;
BEGIN
  IF TG_OP='DELETE' THEN v:=OLD; ELSE v:=NEW; END IF;
  INSERT INTO public.toolbox_issues_activity
    (workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
  VALUES (v.workspace_id,'issue',v.blocked_id::text,(SELECT auth.uid()),
    CASE WHEN TG_OP='DELETE' THEN 'dependency.removed' ELSE 'dependency.added' END,
    jsonb_build_object('blocker_id',v.blocker_id,'blocked_id',v.blocked_id));
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_private.audit_issue_dependency() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.audit_issue_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
  v_record jsonb;
  v_detail jsonb := '{}'::jsonb;
  v_actor uuid;
  v_workspace uuid;
  v_entity_id text;
  v_event text;
  v_entity text;
  v_field text;
  v_fields text[];
BEGIN
  -- Trust the actual database row, never a client-supplied actor or workspace.
  IF TG_OP = 'DELETE' THEN
    v_record := to_jsonb(OLD);
  ELSE
    v_record := to_jsonb(NEW);
  END IF;
  v_workspace := (v_record->>'workspace_id')::uuid;
  v_entity_id := v_record->>'id';
  v_actor := (SELECT auth.uid());  -- NULL for trusted backend/service operations; never impersonate the creator.

  CASE TG_TABLE_NAME
    WHEN 'toolbox_issues' THEN
      v_entity := 'issue';
      v_fields := ARRAY['name','status','target_date','archived_at','time_tracking'];
      IF TG_OP = 'INSERT' THEN
        v_event := 'issue.created';
        v_detail := jsonb_build_object('name',left(NEW.name,160),'status',NEW.status);
      ELSIF TG_OP = 'DELETE' THEN
        v_event := 'issue.deleted';
        v_detail := jsonb_build_object('name',left(OLD.name,160));
      ELSE
        v_event := CASE
          WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'issue.archived'
          WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'issue.restored'
          ELSE 'issue.updated' END;
      END IF;
    WHEN 'toolbox_issue_subitems' THEN
      v_entity := 'subitem';
      v_fields := ARRAY['name','status'];
      v_detail := jsonb_build_object('issue_id',v_record->>'issue_id');
      v_event := CASE TG_OP WHEN 'INSERT' THEN 'subitem.created' WHEN 'DELETE' THEN 'subitem.deleted' ELSE 'subitem.updated' END;
    WHEN 'toolbox_issue_updates' THEN
      v_entity := 'update';
      v_fields := ARRAY[]::text[];
      v_detail := jsonb_build_object('issue_id',v_record->>'issue_id', 'body_length',length(v_record->>'text_body'));
      v_event := CASE TG_OP WHEN 'INSERT' THEN 'update.posted' WHEN 'DELETE' THEN 'update.deleted' ELSE 'update.modified' END;
    WHEN 'toolbox_issue_attachments' THEN
      v_entity := 'attachment';
      v_fields := ARRAY[]::text[];
      v_detail := jsonb_build_object('issue_id',v_record->>'issue_id','file_name',left(v_record->>'name',160));
      v_event := CASE TG_OP WHEN 'INSERT' THEN 'attachment.registered' WHEN 'DELETE' THEN 'attachment.deleted' ELSE 'attachment.modified' END;
    ELSE
      RAISE EXCEPTION 'Unsupported audit source' USING ERRCODE='42501';
  END CASE;

  IF TG_OP = 'UPDATE' THEN
    v_before := to_jsonb(OLD);
    v_after := to_jsonb(NEW);
    FOREACH v_field IN ARRAY v_fields LOOP
      IF v_before->v_field IS DISTINCT FROM v_after->v_field THEN
        v_detail := v_detail || jsonb_build_object(v_field,
          jsonb_build_object('before',v_before->v_field,'after',v_after->v_field));
      END IF;
    END LOOP;
    -- Avoid copying arbitrary JSON payload or assignee PII into audit details.
    IF TG_TABLE_NAME = 'toolbox_issues' THEN
      IF v_before->'person' IS DISTINCT FROM v_after->'person' THEN
        v_detail := v_detail || jsonb_build_object('assignees_changed',true);
      END IF;
      IF v_before->'payload' IS DISTINCT FROM v_after->'payload' THEN
        v_detail := v_detail || jsonb_build_object('payload_changed',true);
      END IF;
      IF v_before->'payload'->'priority' IS DISTINCT FROM v_after->'payload'->'priority' THEN
        v_detail := v_detail || jsonb_build_object('priority_changed',true);
      END IF;
      IF v_before->'payload'->'labels' IS DISTINCT FROM v_after->'payload'->'labels' THEN
        v_detail := v_detail || jsonb_build_object('labels_changed',true);
      END IF;
    ELSIF TG_TABLE_NAME = 'toolbox_issue_subitems' THEN
      IF v_before->'payload' IS DISTINCT FROM v_after->'payload' THEN
        v_detail := v_detail || jsonb_build_object('payload_changed',true);
      END IF;
      IF v_before->'person' IS DISTINCT FROM v_after->'person' THEN
        v_detail := v_detail || jsonb_build_object('assignees_changed',true);
      END IF;
    END IF;
    -- Ignore no-op timestamp/version-only changes; no fabricated timeline events.
    IF v_detail = '{}'::jsonb OR
       (TG_TABLE_NAME = 'toolbox_issue_subitems' AND v_detail = jsonb_build_object('issue_id',v_record->>'issue_id')) THEN
      RETURN NEW;
    END IF;
  END IF;

  INSERT INTO public.toolbox_issues_activity
    (workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
  VALUES (v_workspace,v_entity,v_entity_id,v_actor,v_event,v_detail);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_private.audit_issue_row() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.can_access(p_workspace uuid, p_write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.toolbox_issues_memberships AS m
    JOIN public.profiles AS p ON p.id = m.user_id
    WHERE m.workspace_id = p_workspace
      AND m.user_id = (SELECT auth.uid())
      AND m.enabled IS TRUE
      AND p.status = 'active'
      AND m.role IN ('admin','supervisor','employee','viewer')
      AND (NOT p_write OR m.role IN ('admin','supervisor'))
  );
$function$;

REVOKE ALL ON FUNCTION toolbox_private.can_access(uuid,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.can_access(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION toolbox_private.can_read_issue_file(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS (
  SELECT 1 FROM public.toolbox_issue_attachments a
  JOIN toolbox_private.toolbox_attachment_scans s
   ON s.storage_path=a.storage_path AND s.workspace_id=a.workspace_id AND s.issue_id=a.issue_id
  WHERE a.storage_path=p_name
   AND s.state IN ('clean','legacy')
   AND toolbox_private.can_access(a.workspace_id,false)
   AND EXISTS(SELECT 1 FROM public.toolbox_issues i
      WHERE i.id=a.issue_id AND i.workspace_id=a.workspace_id)
 );
$function$;

REVOKE ALL ON FUNCTION toolbox_private.can_read_issue_file(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.can_read_issue_file(text) TO PUBLIC;
GRANT EXECUTE ON FUNCTION toolbox_private.can_read_issue_file(text) TO authenticated;

CREATE OR REPLACE FUNCTION toolbox_private.can_upload_issue_file(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN
   split_part(p_name,'/',1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND split_part(p_name,'/',2) ~ '^[0-9]{1,18}$'
   AND split_part(p_name,'/',3) = (SELECT auth.uid())::text
   AND split_part(p_name,'/',4) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND length(split_part(p_name,'/',5)) BETWEEN 1 AND 100
   AND array_length(string_to_array(p_name,'/'),1)=5
 THEN EXISTS (
  SELECT 1 FROM public.toolbox_issues i
  WHERE i.workspace_id=split_part(p_name,'/',1)::uuid
    AND i.id=split_part(p_name,'/',2)::bigint
    AND (toolbox_private.can_access(i.workspace_id,true)
         OR (toolbox_private.is_employee(i.workspace_id) AND i.creator_user_id=(SELECT auth.uid())))
 ) ELSE false END;
$function$;

REVOKE ALL ON FUNCTION toolbox_private.can_upload_issue_file(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.can_upload_issue_file(text) TO PUBLIC;

CREATE OR REPLACE FUNCTION toolbox_private.enforce_child_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
    OR NEW.issue_id IS DISTINCT FROM OLD.issue_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'Child identity fields are immutable' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_private.enforce_child_identity() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.enforce_child_identity() TO PUBLIC;

CREATE OR REPLACE FUNCTION toolbox_private.enforce_issue_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
    OR NEW.creator_user_id IS DISTINCT FROM OLD.creator_user_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'Issue identity fields are immutable' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_private.enforce_issue_identity() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.enforce_issue_identity() TO PUBLIC;

CREATE OR REPLACE FUNCTION toolbox_private.enforce_update_parent()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.parent_update_id IS DISTINCT FROM OLD.parent_update_id
     OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
     OR NEW.issue_id IS DISTINCT FROM OLD.issue_id
     OR NEW.creator_user_id IS DISTINCT FROM OLD.creator_user_id THEN
   RAISE EXCEPTION 'Update parent, workspace, issue and author are immutable' USING ERRCODE='42501';
  END IF;
 ELSIF NEW.parent_update_id IS NOT NULL THEN
  -- Every edge strictly decreases ID, so cycles are impossible.
  IF NEW.parent_update_id <= 0 OR NEW.parent_update_id >= NEW.id THEN
   RAISE EXCEPTION 'Invalid reply parent ordering' USING ERRCODE='23514';
  END IF;
  -- SECURITY INVOKER: parent must be visible via authenticated RLS AND
  -- explicitly belong to the same issue and workspace. Foreign-key alone
  -- is insufficient for tenancy isolation.
  IF NOT EXISTS (
   SELECT 1 FROM public.toolbox_issue_updates p
   WHERE p.id = NEW.parent_update_id AND p.workspace_id = NEW.workspace_id
     AND p.issue_id = NEW.issue_id
  ) THEN
   RAISE EXCEPTION 'Reply parent must belong to the same authorized issue' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_private.enforce_update_parent() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.enqueue_attachment_scan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 INSERT INTO toolbox_private.toolbox_attachment_scans(storage_path,workspace_id,issue_id,state)
 VALUES(NEW.storage_path,NEW.workspace_id,NEW.issue_id,'pending')
 ON CONFLICT(storage_path) DO NOTHING;
 RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION toolbox_private.enqueue_attachment_scan() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.enqueue_issue_notifications()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_creator uuid; v_message text; v_issue_id bigint;
BEGIN
  IF NEW.entity_type <> 'issue' OR NEW.event_type NOT IN
    ('issue.created','issue.updated','dependency.added','dependency.removed')
     OR NEW.entity_id IS NULL OR NEW.entity_id !~ '^[0-9]{1,18}$' THEN
    RETURN NEW;
  END IF;
  v_issue_id:=NEW.entity_id::bigint;
  SELECT i.creator_user_id INTO v_creator FROM public.toolbox_issues i
    WHERE i.id=v_issue_id AND i.workspace_id=NEW.workspace_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_message:=CASE NEW.event_type
    WHEN 'issue.created' THEN 'Issue created'
    WHEN 'issue.updated' THEN 'Issue updated'
    WHEN 'dependency.added' THEN 'Issue blocker added'
    ELSE 'Issue blocker removed' END || ' · #' || v_issue_id;
  INSERT INTO public.toolbox_notification_deliveries
    (workspace_id,event_id,user_id,message,email_state)
  SELECT NEW.workspace_id,NEW.id,m.user_id,v_message,
         CASE WHEN COALESCE(pref.email_enabled,false) THEN 'queued' ELSE 'in_app_only' END
  FROM public.toolbox_issues_memberships AS m
  JOIN public.profiles AS p ON p.id=m.user_id AND p.status='active'
  LEFT JOIN public.toolbox_notification_preferences AS pref
    ON pref.workspace_id=m.workspace_id AND pref.user_id=m.user_id
  WHERE m.workspace_id=NEW.workspace_id AND m.enabled=true
    AND m.role IN ('admin','supervisor','employee','viewer')
    AND (m.role IN ('admin','supervisor') OR m.user_id=v_creator)
    AND (NEW.actor_user_id IS NULL OR m.user_id<>NEW.actor_user_id)
  ON CONFLICT(event_id,user_id) DO NOTHING;
  RETURN NEW;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_private.enqueue_issue_notifications() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.guard_attachment_reconcile_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_state text;
BEGIN
  SELECT c.state INTO v_state
  FROM toolbox_private.toolbox_attachment_reconcile_candidates c
  WHERE c.storage_path = NEW.storage_path FOR UPDATE;
  IF v_state IN ('deleting','deleted','absent','failed') THEN
    RAISE EXCEPTION 'Attachment path is reserved for reconciliation' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION toolbox_private.guard_attachment_reconcile_link() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.is_admin(p_workspace uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.toolbox_issues_memberships AS m
    JOIN public.profiles AS p ON p.id = m.user_id
    WHERE m.workspace_id = p_workspace
      AND m.user_id = (SELECT auth.uid())
      AND m.role = 'admin'
      AND m.enabled IS TRUE
      AND p.status = 'active'
  );
$function$;

REVOKE ALL ON FUNCTION toolbox_private.is_admin(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.is_admin(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION toolbox_private.is_employee(p_workspace uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.toolbox_issues_memberships AS m
    JOIN public.profiles AS p ON p.id = m.user_id
    WHERE m.workspace_id = p_workspace
      AND m.user_id = (SELECT auth.uid())
      AND m.enabled IS TRUE
      AND p.status = 'active'
      AND m.role = 'employee'
  );
$function$;

REVOKE ALL ON FUNCTION toolbox_private.is_employee(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_private.is_employee(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION toolbox_private.prevent_activity_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  RAISE EXCEPTION 'Toolbox Issues activity history is append-only' USING ERRCODE='42501';
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_private.prevent_activity_mutation() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION toolbox_private.validate_issue_dependency()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.toolbox_issues i
    WHERE i.id=NEW.blocker_id AND i.workspace_id=NEW.workspace_id)
   OR NOT EXISTS (SELECT 1 FROM public.toolbox_issues i
    WHERE i.id=NEW.blocked_id AND i.workspace_id=NEW.workspace_id) THEN
    RAISE EXCEPTION 'Dependency endpoint does not belong to workspace' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;$function$;

REVOKE ALL ON FUNCTION toolbox_private.validate_issue_dependency() FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION public.toolbox_report_summary(p_workspace_id uuid, p_from date DEFAULT NULL::date, p_through date DEFAULT NULL::date, p_archived boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_report jsonb;
BEGIN
  IF p_workspace_id IS NULL OR (SELECT auth.uid()) IS NULL OR
     NOT toolbox_private.can_access(p_workspace_id, false) THEN
    RAISE EXCEPTION 'Toolbox Issues membership required' USING ERRCODE='42501';
  END IF;
  IF p_archived IS NULL THEN
    RAISE EXCEPTION 'Archive selector is required' USING ERRCODE='22023';
  END IF;
  IF p_from IS NOT NULL AND p_through IS NOT NULL AND p_from > p_through THEN
    RAISE EXCEPTION 'Report start date exceeds end date' USING ERRCODE='22023';
  END IF;

  WITH authorized_rows AS MATERIALIZED (
    SELECT i.id, i.status, i.target_date, i.created_at, i.person, i.payload
    FROM public.toolbox_issues AS i
    WHERE i.workspace_id = p_workspace_id
      AND ((p_archived AND i.archived_at IS NOT NULL)
        OR (NOT p_archived AND i.archived_at IS NULL))
      AND (p_from IS NULL OR i.created_at >= (p_from::timestamp AT TIME ZONE 'UTC'))
      AND (p_through IS NULL OR i.created_at < ((p_through + 1)::timestamp AT TIME ZONE 'UTC'))
  ),
  totals AS (
    SELECT count(*) AS total,
      count(*) FILTER (WHERE status = 'Done') AS done,
      count(*) FILTER (WHERE status = 'Stuck') AS stuck,
      count(*) FILTER (WHERE status = 'Working on it') AS working,
      count(*) FILTER (WHERE status <> 'Done' AND target_date < (now() AT TIME ZONE 'UTC')::date) AS overdue,
      count(*) FILTER (WHERE CASE WHEN jsonb_typeof(person) = 'array' THEN jsonb_array_length(person) > 0 ELSE false END) AS assigned
    FROM authorized_rows
  ),
  status_counts AS (
    SELECT status, count(*) AS qty FROM authorized_rows GROUP BY status
  ),
  priority_counts AS (
    SELECT coalesce(nullif(payload->>'priority',''),'unspecified') AS priority,
           count(*) AS qty
    FROM authorized_rows
    GROUP BY coalesce(nullif(payload->>'priority',''),'unspecified')
  ),
  person_counts AS MATERIALIZED (
    SELECT
      left(coalesce(nullif(btrim(p.person->>'name'),''),
                    nullif(btrim(p.person->>'email'),''),
                    nullif(btrim(p.person->>'id'),''),'Unidentified'),160) AS label,
      count(DISTINCT i.id) AS qty
    FROM authorized_rows AS i
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(i.person) = 'array' THEN i.person
           ELSE '[]'::jsonb END
    ) AS p(person)
    GROUP BY 1
  )
  SELECT jsonb_build_object(
    'generated_at', statement_timestamp(),
    'workspace_id', p_workspace_id,
    'from', p_from,
    'through', p_through,
    'archived', p_archived,
    'total', (SELECT total FROM totals),
    'done', (SELECT done FROM totals),
    'stuck', (SELECT stuck FROM totals),
    'working', (SELECT working FROM totals),
    'overdue', (SELECT overdue FROM totals),
    'assigned', (SELECT assigned FROM totals),
    'statuses', (SELECT coalesce(jsonb_agg(jsonb_build_object('label',s.status,'count',s.qty) ORDER BY s.status),'[]'::jsonb) FROM status_counts s),
    'priorities', (SELECT coalesce(jsonb_agg(jsonb_build_object('label',p.priority,'count',p.qty) ORDER BY p.priority),'[]'::jsonb) FROM priority_counts p),
    'personnel', (SELECT coalesce(jsonb_agg(jsonb_build_object('label',p.label,'count',p.qty) ORDER BY p.qty DESC,p.label),'[]'::jsonb) FROM (SELECT label,qty FROM person_counts ORDER BY qty DESC,label LIMIT 100) p),
    'personnel_truncated', (SELECT count(*) > 100 FROM person_counts)
  ) INTO v_report;
  RETURN v_report;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_report_summary(uuid,date,date,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_report_summary(uuid,date,date,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_search_issues(p_workspace_id uuid, p_query text DEFAULT ''::text, p_status text DEFAULT NULL::text, p_archived boolean DEFAULT false, p_before_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 25)
 RETURNS SETOF toolbox_issues
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_query text := btrim(coalesce(p_query,''));
BEGIN
  IF (SELECT auth.uid()) IS NULL OR
    NOT toolbox_private.can_access(p_workspace_id,false) THEN
    RAISE EXCEPTION 'Toolbox Issues membership required' USING ERRCODE='42501';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 THEN
    RAISE EXCEPTION 'Limit must be between 1 and 100' USING ERRCODE='22023';
  END IF;
  IF length(v_query) > 160 THEN
    RAISE EXCEPTION 'Search text exceeds 160 characters' USING ERRCODE='22023';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('Working on it','Stuck','Done') THEN
    RAISE EXCEPTION 'Invalid status filter' USING ERRCODE='22023';
  END IF;
  IF (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN
    RAISE EXCEPTION 'Cursor timestamp and ID are required together' USING ERRCODE='22023';
  END IF;
  RETURN QUERY
    SELECT i.* FROM public.toolbox_issues AS i
    WHERE i.workspace_id = p_workspace_id
      AND ((p_archived AND i.archived_at IS NOT NULL) OR
           (NOT p_archived AND i.archived_at IS NULL))
      AND (p_status IS NULL OR i.status = p_status)
      AND (v_query = '' OR i.name ILIKE '%' ||
           replace(replace(replace(v_query,'\','\\'),'%','\%'),'_','\_') || '%' ESCAPE '\')
      AND (p_before_created_at IS NULL OR (i.created_at,i.id) < (p_before_created_at,p_before_id))
    ORDER BY i.created_at DESC, i.id DESC
    LIMIT p_limit;
END;
$function$;

REVOKE ALL ON FUNCTION toolbox_search_issues(uuid,text,text,boolean,timestamp with time zone,bigint,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_search_issues(uuid,text,text,boolean,timestamp with time zone,bigint,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_set_issue_dependency(p_workspace_id uuid, p_blocker_id bigint, p_blocked_id bigint, p_enabled boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid := (SELECT auth.uid());
        v_editor boolean; v_employee boolean; v_changed integer:=0; v_cycle boolean;
BEGIN
  IF v_actor IS NULL OR p_workspace_id IS NULL OR p_blocker_id IS NULL OR
     p_blocked_id IS NULL OR p_blocker_id<1 OR p_blocked_id<1 OR
     p_blocker_id=p_blocked_id OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Invalid dependency request' USING ERRCODE='22023';
  END IF;
  v_editor:=COALESCE(toolbox_private.can_access(p_workspace_id,true),false);
  v_employee:=COALESCE(toolbox_private.is_employee(p_workspace_id),false);
  IF NOT v_editor AND NOT v_employee THEN
    RAISE EXCEPTION 'Workspace edit membership required' USING ERRCODE='42501';
  END IF;
  -- Serialize graph mutations in one workspace, including concurrent cycle attempts.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('toolbox.dependencies'),
                                          pg_catalog.hashtext(p_workspace_id::text));
  IF (SELECT count(*) FROM public.toolbox_issues i
      WHERE i.workspace_id=p_workspace_id AND i.id IN (p_blocker_id,p_blocked_id)
        AND (NOT p_enabled OR i.archived_at IS NULL)
        AND (v_editor OR i.creator_user_id=v_actor)) <> 2 THEN
    RAISE EXCEPTION 'Both active issue endpoints must be editable in workspace' USING ERRCODE='42501';
  END IF;
  IF p_enabled THEN
    WITH RECURSIVE descendants(id) AS (
      SELECT p_blocked_id
      UNION
      SELECT d.blocked_id FROM public.toolbox_issue_dependencies d
        JOIN descendants x ON x.id=d.blocker_id WHERE d.workspace_id=p_workspace_id
    ) SELECT EXISTS(SELECT 1 FROM descendants WHERE id=p_blocker_id) INTO v_cycle;
    IF v_cycle THEN
      RAISE EXCEPTION 'Cyclic dependency is not allowed' USING ERRCODE='22023';
    END IF;
    IF (SELECT count(*) FROM public.toolbox_issue_dependencies
        WHERE workspace_id=p_workspace_id AND (blocker_id=p_blocker_id OR blocked_id=p_blocked_id))>=1000 THEN
      RAISE EXCEPTION 'Dependency limit exceeded' USING ERRCODE='22023';
    END IF;
    INSERT INTO public.toolbox_issue_dependencies(workspace_id,blocker_id,blocked_id,created_by)
      VALUES(p_workspace_id,p_blocker_id,p_blocked_id,v_actor)
      ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_changed=ROW_COUNT;
  ELSE
    DELETE FROM public.toolbox_issue_dependencies
      WHERE workspace_id=p_workspace_id AND blocker_id=p_blocker_id AND blocked_id=p_blocked_id;
    GET DIAGNOSTICS v_changed=ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('workspace_id',p_workspace_id,'blocker_id',p_blocker_id,
      'blocked_id',p_blocked_id,'enabled',p_enabled,'changed',v_changed=1);
END;$function$;

REVOKE ALL ON FUNCTION toolbox_set_issue_dependency(uuid,bigint,bigint,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_set_issue_dependency(uuid,bigint,bigint,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.toolbox_set_role_member(p_workspace uuid, p_user uuid, p_role text, p_enabled boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not exists (
    select 1 from public.toolbox_issues_memberships m
    join public.profiles a on a.id=m.user_id
    where m.workspace_id=p_workspace and m.user_id=v_actor
      and m.role='admin' and m.enabled is true and a.status='active'
  ) then raise exception 'Not authorized to administer Toolbox Issues roles' using errcode='42501'; end if;
  if p_user is null or p_role is null or p_role not in ('admin','supervisor','employee','viewer') or p_enabled is null then
    raise exception 'Invalid role assignment' using errcode='22023'; end if;
  if not exists(select 1 from public.workspaces w where w.id=p_workspace) then
    raise exception 'Workspace not found' using errcode='22023'; end if;
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=p_user and p.status='active') then
    raise exception 'User must be an active existing Supabase account' using errcode='22023'; end if;
  if p_user=v_actor then
    raise exception 'Administrators cannot change their own role or enabled status' using errcode='42501'; end if;
  insert into public.toolbox_issues_memberships(workspace_id,user_id,role,enabled,assigned_by)
  values(p_workspace,p_user,p_role,p_enabled,v_actor)
  on conflict (workspace_id,user_id) do update
  set role=excluded.role,enabled=excluded.enabled,assigned_by=excluded.assigned_by,updated_at=now();
end;
$function$;

REVOKE ALL ON FUNCTION toolbox_set_role_member(uuid,uuid,text,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION toolbox_set_role_member(uuid,uuid,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_member_active(p_workspace_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR p_workspace_id IS NULL OR p_user_id IS NULL THEN RETURN false; END IF;
  IF public.current_workspace_id(v_actor) IS DISTINCT FROM p_workspace_id THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.workspace_members caller_membership
    JOIN public.profiles caller_profile ON caller_profile.id=caller_membership.user_id
    JOIN public.workspace_members target_membership ON
      target_membership.workspace_id=caller_membership.workspace_id
    JOIN public.profiles target_profile ON target_profile.id=target_membership.user_id
    WHERE caller_membership.workspace_id=p_workspace_id
      AND caller_membership.user_id=v_actor AND caller_membership.active
      AND caller_profile.status='active'
      AND target_membership.user_id=p_user_id AND target_membership.active
      AND target_profile.status='active'
  );
END;
$function$;

REVOKE ALL ON FUNCTION wm_board_member_active(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION wm_board_member_active(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_permission_allowed(p_workspace_id uuid, p_module_id text, p_capability text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_admin boolean;
BEGIN
  IF v_actor IS NULL OR p_workspace_id IS NULL OR
     p_module_id NOT IN ('toolbox-issues','tool-traceability') OR
     p_capability NOT IN ('read','create','update','archive','attach','transact','audit',
       'inventory.adjust','inventory.borrow.self','inventory.borrow.other','inventory.return')
    THEN RETURN false; END IF;
  IF p_module_id='toolbox-issues' AND p_capability LIKE 'inventory.%' THEN RETURN false; END IF;
  IF NOT public.wm_board_member_active(p_workspace_id,v_actor) THEN RETURN false; END IF;
  IF NOT public.has_module_access(p_module_id,v_actor) THEN RETURN false; END IF;
  v_admin := public.is_platform_admin(v_actor);
  -- The Toolbox source membership backend remains an independent operational
  -- gate even for central administrators. If absent, the function fails closed.
  IF p_module_id='toolbox-issues' AND NOT EXISTS (
    SELECT 1 FROM public.toolbox_issues_memberships m
    WHERE m.workspace_id=p_workspace_id AND m.user_id=v_actor AND m.enabled
  ) THEN RETURN false; END IF;
  IF p_capability='read' THEN RETURN true; END IF;
  -- Existing centralized administrator authority, not a new app-local admin.
  RETURN coalesce(v_admin,false);
END;
$function$;

REVOKE ALL ON FUNCTION wm_board_permission_allowed(uuid,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION wm_board_permission_allowed(uuid,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_get_board_shell(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  out_json jsonb;
  caller uuid := auth.uid();
BEGIN
  IF NOT public.work_board_access(p_board_id, 'view') THEN
    RAISE EXCEPTION 'Board access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'board', to_jsonb(b) || jsonb_build_object(
      'member_role', CASE WHEN public.is_platform_admin(caller) THEN 'owner' ELSE m.role END,
      'view_mode', coalesce(m.view_mode, 'table')
    ),
    'groups', coalesce((
      SELECT jsonb_agg(to_jsonb(g) ORDER BY g.position, g.id)
      FROM public.work_board_groups g
      WHERE g.board_id = b.id
    ), '[]'::jsonb),
    'members', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', bm.user_id,
          'role', bm.role,
          'display_name', p.display_name,
          'email', p.email
        ) ORDER BY p.display_name, p.email
      )
      FROM public.work_board_members bm
      JOIN public.profiles p ON p.id = bm.user_id
      WHERE bm.board_id = b.id
    ), '[]'::jsonb),
    'columns', coalesce((
      SELECT jsonb_agg(to_jsonb(c) ORDER BY c.position, c.id)
      FROM public.work_board_columns c
      WHERE c.board_id = b.id
    ), '[]'::jsonb)
  )
  INTO out_json
  FROM public.work_boards b
  LEFT JOIN public.work_board_members m
    ON m.board_id = b.id AND m.user_id = caller
  WHERE b.id = p_board_id;

  RETURN out_json;
END;
$function$;

REVOKE ALL ON FUNCTION wm_get_board_shell(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION wm_get_board_shell(uuid) TO authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issue_attachments FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.toolbox_issue_attachments TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issue_attachments TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issue_dependencies FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.toolbox_issue_dependencies TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issue_dependencies TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issue_subitems FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT ON TABLE public.toolbox_issue_subitems TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issue_subitems TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issue_updates FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT ON TABLE public.toolbox_issue_updates TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issue_updates TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issues FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT ON TABLE public.toolbox_issues TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issues TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issues_activity FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.toolbox_issues_activity TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issues_activity TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issues_memberships FROM PUBLIC, anon, authenticated, service_role;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issues_memberships TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_issues_state FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.toolbox_issues_state TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_issues_state TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_notification_deliveries FROM PUBLIC, anon, authenticated, service_role;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_notification_deliveries TO service_role;

REVOKE ALL PRIVILEGES ON TABLE public.toolbox_notification_preferences FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.toolbox_notification_preferences TO authenticated;
GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE public.toolbox_notification_preferences TO service_role;

REVOKE ALL PRIVILEGES ON TABLE toolbox_private.toolbox_attachment_reconcile_candidates FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL PRIVILEGES ON TABLE toolbox_private.toolbox_attachment_scans FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL ON SEQUENCE public.toolbox_issue_attachments_id_seq FROM PUBLIC, anon, authenticated, service_role, postgres;

GRANT USAGE ON SEQUENCE public.toolbox_issue_attachments_id_seq TO postgres;

REVOKE ALL ON SEQUENCE public.toolbox_issue_subitems_id_seq FROM PUBLIC, anon, authenticated, service_role, postgres;

GRANT USAGE ON SEQUENCE public.toolbox_issue_subitems_id_seq TO postgres;

REVOKE ALL ON SEQUENCE public.toolbox_issue_updates_id_seq FROM PUBLIC, anon, authenticated, service_role, postgres;

GRANT USAGE ON SEQUENCE public.toolbox_issue_updates_id_seq TO postgres;

REVOKE ALL ON SEQUENCE public.toolbox_issues_activity_id_seq FROM PUBLIC, anon, authenticated, service_role, postgres;

GRANT USAGE ON SEQUENCE public.toolbox_issues_activity_id_seq TO postgres;

REVOKE ALL ON SEQUENCE public.toolbox_issues_id_seq FROM PUBLIC, anon, authenticated, service_role, postgres;

GRANT USAGE ON SEQUENCE public.toolbox_issues_id_seq TO postgres;

REVOKE ALL ON SEQUENCE public.toolbox_notification_deliveries_id_seq FROM PUBLIC, anon, authenticated, service_role, postgres;

GRANT USAGE ON SEQUENCE public.toolbox_notification_deliveries_id_seq TO postgres;

ALTER TABLE public.toolbox_issue_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issue_attachments NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issue_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issue_dependencies NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issue_subitems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issue_subitems NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issue_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issue_updates NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issues NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issues_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issues_activity NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issues_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issues_memberships NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_issues_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_issues_state NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_notification_deliveries NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public.toolbox_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toolbox_notification_preferences NO FORCE ROW LEVEL SECURITY;

ALTER TABLE toolbox_private.toolbox_attachment_reconcile_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE toolbox_private.toolbox_attachment_reconcile_candidates NO FORCE ROW LEVEL SECURITY;

ALTER TABLE toolbox_private.toolbox_attachment_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE toolbox_private.toolbox_attachment_scans NO FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS toolbox_insert ON public.toolbox_issue_attachments;
CREATE POLICY toolbox_insert ON public.toolbox_issue_attachments AS permissive FOR INSERT TO authenticated WITH CHECK (((creator_user_id = ( SELECT auth.uid() AS uid)) AND ((size_bytes >= 1) AND (size_bytes <= 52428800)) AND (storage_path ~~ ((((((workspace_id)::text || '/'::text) || (issue_id)::text) || '/'::text) || (creator_user_id)::text) || '/%'::text)) AND (EXISTS ( SELECT 1
   FROM toolbox_issues i
  WHERE ((i.id = toolbox_issue_attachments.issue_id) AND (i.workspace_id = toolbox_issue_attachments.workspace_id) AND (toolbox_private.can_access(i.workspace_id, true) OR (toolbox_private.is_employee(i.workspace_id) AND (i.creator_user_id = ( SELECT auth.uid() AS uid))))))) AND ((update_id IS NULL) OR (EXISTS ( SELECT 1
   FROM toolbox_issue_updates u
  WHERE ((u.id = toolbox_issue_attachments.update_id) AND (u.issue_id = toolbox_issue_attachments.issue_id) AND (u.workspace_id = toolbox_issue_attachments.workspace_id)))))));

DROP POLICY IF EXISTS toolbox_read ON public.toolbox_issue_attachments;
CREATE POLICY toolbox_read ON public.toolbox_issue_attachments AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_dependency_read ON public.toolbox_issue_dependencies;
CREATE POLICY toolbox_dependency_read ON public.toolbox_issue_dependencies AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_insert ON public.toolbox_issue_subitems;
CREATE POLICY toolbox_insert ON public.toolbox_issue_subitems AS permissive FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM toolbox_issues i
  WHERE ((i.id = toolbox_issue_subitems.issue_id) AND (i.workspace_id = toolbox_issue_subitems.workspace_id) AND (toolbox_private.can_access(i.workspace_id, true) OR (toolbox_private.is_employee(i.workspace_id) AND (i.creator_user_id = ( SELECT auth.uid() AS uid))))))));

DROP POLICY IF EXISTS toolbox_read ON public.toolbox_issue_subitems;
CREATE POLICY toolbox_read ON public.toolbox_issue_subitems AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_update ON public.toolbox_issue_subitems;
CREATE POLICY toolbox_update ON public.toolbox_issue_subitems AS permissive FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM toolbox_issues i
  WHERE ((i.id = toolbox_issue_subitems.issue_id) AND (i.workspace_id = toolbox_issue_subitems.workspace_id) AND (toolbox_private.can_access(i.workspace_id, true) OR (toolbox_private.is_employee(i.workspace_id) AND (i.creator_user_id = ( SELECT auth.uid() AS uid)))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM toolbox_issues i
  WHERE ((i.id = toolbox_issue_subitems.issue_id) AND (i.workspace_id = toolbox_issue_subitems.workspace_id) AND (toolbox_private.can_access(i.workspace_id, true) OR (toolbox_private.is_employee(i.workspace_id) AND (i.creator_user_id = ( SELECT auth.uid() AS uid))))))));

DROP POLICY IF EXISTS toolbox_insert ON public.toolbox_issue_updates;
CREATE POLICY toolbox_insert ON public.toolbox_issue_updates AS permissive FOR INSERT TO authenticated WITH CHECK (((creator_user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM toolbox_issues i
  WHERE ((i.id = toolbox_issue_updates.issue_id) AND (i.workspace_id = toolbox_issue_updates.workspace_id) AND (toolbox_private.can_access(i.workspace_id, true) OR (toolbox_private.is_employee(i.workspace_id) AND (i.creator_user_id = ( SELECT auth.uid() AS uid)))))))));

DROP POLICY IF EXISTS toolbox_read ON public.toolbox_issue_updates;
CREATE POLICY toolbox_read ON public.toolbox_issue_updates AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_insert ON public.toolbox_issues;
CREATE POLICY toolbox_insert ON public.toolbox_issues AS permissive FOR INSERT TO authenticated WITH CHECK (((creator_user_id = ( SELECT auth.uid() AS uid)) AND (toolbox_private.can_access(workspace_id, true) OR toolbox_private.is_employee(workspace_id))));

DROP POLICY IF EXISTS toolbox_read ON public.toolbox_issues;
CREATE POLICY toolbox_read ON public.toolbox_issues AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_update ON public.toolbox_issues;
CREATE POLICY toolbox_update ON public.toolbox_issues AS permissive FOR UPDATE TO authenticated USING ((toolbox_private.can_access(workspace_id, true) OR (toolbox_private.is_employee(workspace_id) AND (creator_user_id = ( SELECT auth.uid() AS uid))))) WITH CHECK ((toolbox_private.can_access(workspace_id, true) OR (toolbox_private.is_employee(workspace_id) AND (creator_user_id = ( SELECT auth.uid() AS uid)))));

DROP POLICY IF EXISTS toolbox_read ON public.toolbox_issues_activity;
CREATE POLICY toolbox_read ON public.toolbox_issues_activity AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_own_membership ON public.toolbox_issues_memberships;
CREATE POLICY toolbox_own_membership ON public.toolbox_issues_memberships AS permissive FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) AND (enabled = true)));

DROP POLICY IF EXISTS toolbox_insert ON public.toolbox_issues_state;
CREATE POLICY toolbox_insert ON public.toolbox_issues_state AS permissive FOR INSERT TO authenticated WITH CHECK (toolbox_private.can_access(workspace_id, true));

DROP POLICY IF EXISTS toolbox_read ON public.toolbox_issues_state;
CREATE POLICY toolbox_read ON public.toolbox_issues_state AS permissive FOR SELECT TO authenticated USING (toolbox_private.can_access(workspace_id, false));

DROP POLICY IF EXISTS toolbox_templates_insert_admin_guard ON public.toolbox_issues_state;
CREATE POLICY toolbox_templates_insert_admin_guard ON public.toolbox_issues_state AS restrictive FOR INSERT TO authenticated WITH CHECK (((key <> 'issue_templates'::text) OR toolbox_private.is_admin(workspace_id)));

DROP POLICY IF EXISTS toolbox_templates_update_admin_guard ON public.toolbox_issues_state;
CREATE POLICY toolbox_templates_update_admin_guard ON public.toolbox_issues_state AS restrictive FOR UPDATE TO authenticated USING (((key <> 'issue_templates'::text) OR toolbox_private.is_admin(workspace_id))) WITH CHECK (((key <> 'issue_templates'::text) OR toolbox_private.is_admin(workspace_id)));

DROP POLICY IF EXISTS toolbox_update ON public.toolbox_issues_state;
CREATE POLICY toolbox_update ON public.toolbox_issues_state AS permissive FOR UPDATE TO authenticated USING (toolbox_private.can_access(workspace_id, true)) WITH CHECK (toolbox_private.can_access(workspace_id, true));

DROP POLICY IF EXISTS toolbox_notifications_read ON public.toolbox_notification_deliveries;
CREATE POLICY toolbox_notifications_read ON public.toolbox_notification_deliveries AS permissive FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) AND toolbox_private.can_access(workspace_id, false)));

DROP POLICY IF EXISTS toolbox_notification_pref_read ON public.toolbox_notification_preferences;
CREATE POLICY toolbox_notification_pref_read ON public.toolbox_notification_preferences AS permissive FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) AND toolbox_private.can_access(workspace_id, false)));

DROP TRIGGER IF EXISTS toolbox_attachment_reconcile_link_guard ON public.toolbox_issue_attachments;
CREATE TRIGGER toolbox_attachment_reconcile_link_guard BEFORE INSERT OR UPDATE OF storage_path ON toolbox_issue_attachments FOR EACH ROW EXECUTE FUNCTION toolbox_private.guard_attachment_reconcile_link();

DROP TRIGGER IF EXISTS toolbox_attachment_scan_enqueue ON public.toolbox_issue_attachments;
CREATE TRIGGER toolbox_attachment_scan_enqueue AFTER INSERT ON toolbox_issue_attachments FOR EACH ROW EXECUTE FUNCTION toolbox_private.enqueue_attachment_scan();

DROP TRIGGER IF EXISTS toolbox_audit_attachment_changes ON public.toolbox_issue_attachments;
CREATE TRIGGER toolbox_audit_attachment_changes AFTER INSERT OR DELETE ON toolbox_issue_attachments FOR EACH ROW EXECUTE FUNCTION toolbox_private.audit_issue_row();

DROP TRIGGER IF EXISTS toolbox_dependency_audit ON public.toolbox_issue_dependencies;
CREATE TRIGGER toolbox_dependency_audit AFTER INSERT OR DELETE ON toolbox_issue_dependencies FOR EACH ROW EXECUTE FUNCTION toolbox_private.audit_issue_dependency();

DROP TRIGGER IF EXISTS toolbox_dependency_endpoint_guard ON public.toolbox_issue_dependencies;
CREATE TRIGGER toolbox_dependency_endpoint_guard BEFORE INSERT OR UPDATE ON toolbox_issue_dependencies FOR EACH ROW EXECUTE FUNCTION toolbox_private.validate_issue_dependency();

DROP TRIGGER IF EXISTS toolbox_audit_subitem_changes ON public.toolbox_issue_subitems;
CREATE TRIGGER toolbox_audit_subitem_changes AFTER INSERT OR DELETE OR UPDATE ON toolbox_issue_subitems FOR EACH ROW EXECUTE FUNCTION toolbox_private.audit_issue_row();

DROP TRIGGER IF EXISTS toolbox_subitems_immutable_identity ON public.toolbox_issue_subitems;
CREATE TRIGGER toolbox_subitems_immutable_identity BEFORE UPDATE ON toolbox_issue_subitems FOR EACH ROW EXECUTE FUNCTION toolbox_private.enforce_child_identity();

DROP TRIGGER IF EXISTS toolbox_audit_update_changes ON public.toolbox_issue_updates;
CREATE TRIGGER toolbox_audit_update_changes AFTER INSERT OR DELETE ON toolbox_issue_updates FOR EACH ROW EXECUTE FUNCTION toolbox_private.audit_issue_row();

DROP TRIGGER IF EXISTS toolbox_updates_parent_guard ON public.toolbox_issue_updates;
CREATE TRIGGER toolbox_updates_parent_guard BEFORE INSERT OR UPDATE ON toolbox_issue_updates FOR EACH ROW EXECUTE FUNCTION toolbox_private.enforce_update_parent();

DROP TRIGGER IF EXISTS toolbox_audit_issue_changes ON public.toolbox_issues;
CREATE TRIGGER toolbox_audit_issue_changes AFTER INSERT OR DELETE OR UPDATE ON toolbox_issues FOR EACH ROW EXECUTE FUNCTION toolbox_private.audit_issue_row();

DROP TRIGGER IF EXISTS toolbox_issues_immutable_identity ON public.toolbox_issues;
CREATE TRIGGER toolbox_issues_immutable_identity BEFORE UPDATE ON toolbox_issues FOR EACH ROW EXECUTE FUNCTION toolbox_private.enforce_issue_identity();

DROP TRIGGER IF EXISTS toolbox_activity_immutable_rows ON public.toolbox_issues_activity;
CREATE TRIGGER toolbox_activity_immutable_rows BEFORE DELETE OR UPDATE ON toolbox_issues_activity FOR EACH ROW EXECUTE FUNCTION toolbox_private.prevent_activity_mutation();

DROP TRIGGER IF EXISTS toolbox_activity_no_truncate ON public.toolbox_issues_activity;
CREATE TRIGGER toolbox_activity_no_truncate BEFORE TRUNCATE ON toolbox_issues_activity FOR EACH STATEMENT EXECUTE FUNCTION toolbox_private.prevent_activity_mutation();

DROP TRIGGER IF EXISTS toolbox_notification_on_activity ON public.toolbox_issues_activity;
CREATE TRIGGER toolbox_notification_on_activity AFTER INSERT ON toolbox_issues_activity FOR EACH ROW EXECUTE FUNCTION toolbox_private.enqueue_issue_notifications();

COMMIT;
