-- CP-WS-OJT-ADMIN-ONLY-01 (2026-12-31): OJT interns in Manage workspace -> Teams are
-- configured only by the people who may configure anything else in Workspace
-- Management: workspace owners, Admins and System Admins
-- (private.apsyntra_workspace_teams_manager, the same rule as departments, job titles
-- and roles since CP-WS-VIEW-ONLY-01).
--
-- Before this, the OJT intern roster, the shared OJT login and intern late rules
-- used TimeTracker roles: "IT Administrator" (and "HR" for late rules) could change
-- them even though they are not workspace Admins, while a workspace Admin without
-- the TimeTracker System Admin role could not open them at all.
--
-- Only the five configuration functions change, and only their permission check. The
-- function bodies are otherwise identical to production. OJT attendance, OT and
-- corrections inside TimeTracker keep their TimeTracker permissions
-- (private.tt_ojt_admin is unchanged). No rows are changed.
BEGIN;
DO $gate$
BEGIN
 IF to_regprocedure('private.apsyntra_workspace_teams_manager(uuid,uuid)') IS NULL
  OR to_regprocedure('private.tt_ojt_scope(uuid)') IS NULL THEN
  RAISE EXCEPTION 'CP-WS-OJT-ADMIN-ONLY-01 prerequisites missing (apply CP-WS-VIEW-ONLY-01 first)' USING ERRCODE = '42501';
 END IF;
END $gate$;

CREATE OR REPLACE FUNCTION private.ws_ojt_config_admin(p_board_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE v_ws uuid;
 BEGIN
  v_ws:=private.tt_ojt_scope(p_board_id);
  IF NOT (COALESCE(public.apsyntra_role_is_bootstrap(),false)
    OR COALESCE(private.apsyntra_workspace_teams_manager(auth.uid(),v_ws),false)) THEN
   RAISE EXCEPTION 'Only workspace Admins and System Admins can change OJT interns' USING ERRCODE='42501';
  END IF;
  RETURN v_ws;
 END $function$;
REVOKE ALL ON FUNCTION private.ws_ojt_config_admin(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.timetracker_ojt_admin_snapshot(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE v_ws uuid;
 BEGIN
  v_ws:=private.ws_ojt_config_admin(p_board_id);
  RETURN jsonb_build_object('contract','tt-ojt-admin-1',
   'actorId',auth.uid()::text,'workspaceId',v_ws::text,
   'boardId',p_board_id::text,
   'groups',coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'userId',g.shared_user_id::text,'enabled',g.enabled,
      'interns',coalesce((
       SELECT jsonb_agg(jsonb_build_object(
        'id',i.id::text,'name',i.display_name,'active',i.active)
        ORDER BY i.display_name,i.id)
       FROM private.tt_ojt_interns i
       WHERE i.workspace_id=g.workspace_id AND i.board_id=g.board_id
        AND i.shared_user_id=g.shared_user_id
      ),'[]'::jsonb)) ORDER BY g.shared_user_id)
    FROM private.tt_ojt_shared_accounts g
    WHERE g.workspace_id=v_ws AND g.board_id=p_board_id
   ),'[]'::jsonb));
 END $function$;

CREATE OR REPLACE FUNCTION public.timetracker_ojt_intern_set(p_board_id uuid, p_shared_user_id uuid, p_intern_id uuid, p_name text, p_active boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE v_ws uuid;v_id uuid;v_name text:=pg_catalog.btrim(COALESCE(p_name,''));
 BEGIN
  v_ws:=private.ws_ojt_config_admin(p_board_id);
  IF p_active IS NULL OR pg_catalog.length(v_name) NOT BETWEEN 2 AND 100
   OR NOT EXISTS(SELECT 1 FROM private.tt_ojt_shared_accounts g
    WHERE g.workspace_id=v_ws AND g.board_id=p_board_id
     AND g.shared_user_id=p_shared_user_id) THEN
   RAISE EXCEPTION 'Valid OJT roster group, name and status are required'
    USING ERRCODE='22023';
  END IF;
  IF p_intern_id IS NULL THEN
   INSERT INTO private.tt_ojt_interns
    (workspace_id,board_id,shared_user_id,display_name,active,created_by)
   VALUES(v_ws,p_board_id,p_shared_user_id,v_name,p_active,auth.uid())
   RETURNING id INTO v_id;
  ELSE
   SELECT id INTO v_id FROM private.tt_ojt_interns
    WHERE id=p_intern_id AND workspace_id=v_ws AND board_id=p_board_id
     AND shared_user_id=p_shared_user_id FOR UPDATE;
   IF v_id IS NULL THEN
    RAISE EXCEPTION 'Intern record not found in this roster' USING ERRCODE='42501';
   END IF;
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_ws::text||':tt-ojt:'||v_id::text,0));
   IF NOT p_active AND EXISTS(
    SELECT 1 FROM private.tt_ojt_attendance a
    WHERE a.workspace_id=v_ws AND a.board_id=p_board_id
     AND a.shared_user_id=p_shared_user_id AND a.intern_id=v_id
     AND a.clock_out_at IS NULL
   ) THEN
    RAISE EXCEPTION 'End this intern active session before deactivating the profile'
     USING ERRCODE='PT409';
   END IF;
   UPDATE private.tt_ojt_interns SET
    display_name=v_name,active=p_active,updated_at=pg_catalog.clock_timestamp()
   WHERE id=v_id;
  END IF;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,action)
   VALUES(v_ws,p_board_id,auth.uid(),v_id,
    CASE WHEN p_intern_id IS NULL THEN 'intern_created'
     WHEN NOT p_active THEN 'intern_disabled' ELSE 'intern_updated' END);
  RETURN pg_catalog.jsonb_build_object('contract','tt-ojt-admin-write-1',
   'workspaceId',v_ws::text,'boardId',p_board_id::text,
   'internId',v_id::text,'active',p_active);
 END
 $function$;

CREATE OR REPLACE FUNCTION public.timetracker_ojt_group_set(p_board_id uuid, p_shared_user_id uuid, p_enabled boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE v_ws uuid;
 BEGIN
  v_ws:=private.ws_ojt_config_admin(p_board_id);
  IF p_shared_user_id IS NULL OR p_enabled IS NULL THEN
   RAISE EXCEPTION 'OJT account and status are required' USING ERRCODE='22023';
  END IF;
  IF p_enabled AND NOT private.tt_ojt_eligible_shared(v_ws,p_shared_user_id) THEN
   RAISE EXCEPTION 'Only the verified Employee account in the OJT department can be enabled'
    USING ERRCODE='42501';
  END IF;
  IF NOT p_enabled AND NOT EXISTS(
    SELECT 1 FROM private.tt_ojt_shared_accounts g
    WHERE g.workspace_id=v_ws AND g.board_id=p_board_id
     AND g.shared_user_id=p_shared_user_id
  ) THEN
   RAISE EXCEPTION 'The OJT account is not configured on this board'
    USING ERRCODE='42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
   v_ws::text||':tt-ojt-group:'||p_shared_user_id::text,0));
  IF NOT p_enabled AND EXISTS(
    SELECT 1 FROM private.tt_ojt_attendance a
    WHERE a.workspace_id=v_ws AND a.board_id=p_board_id
     AND a.shared_user_id=p_shared_user_id AND a.clock_out_at IS NULL
  ) THEN
   RAISE EXCEPTION 'End all active intern sessions before disabling the shared OJT login'
    USING ERRCODE='PT409';
  END IF;
  INSERT INTO private.tt_ojt_shared_accounts
   (workspace_id,board_id,shared_user_id,enabled,updated_by)
  VALUES(v_ws,p_board_id,p_shared_user_id,p_enabled,auth.uid())
  ON CONFLICT(workspace_id,board_id,shared_user_id) DO UPDATE
   SET enabled=excluded.enabled,updated_by=excluded.updated_by,
       updated_at=pg_catalog.clock_timestamp();
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,action)
   VALUES(v_ws,p_board_id,auth.uid(),
    CASE WHEN p_enabled THEN 'group_enabled' ELSE 'group_disabled' END);
  RETURN pg_catalog.jsonb_build_object('contract','tt-ojt-admin-write-1',
   'workspaceId',v_ws::text,'boardId',p_board_id::text,
   'userId',p_shared_user_id::text,'enabled',p_enabled);
 END
 $function$;

CREATE OR REPLACE FUNCTION public.timetracker_ojt_late_rules(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE ws uuid:=private.ws_ojt_config_admin(p_board_id);
BEGIN
 RETURN jsonb_build_object('contract','tt-ojt-late-rules-1','actorId',auth.uid(),'workspaceId',ws,'boardId',p_board_id,
 'interns',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'name',i.display_name,'rule',i.late_rule) ORDER BY i.display_name,i.id)
 FROM private.tt_ojt_interns i WHERE i.workspace_id=ws AND i.board_id=p_board_id AND i.active),'[]'::jsonb));
END;
$function$;

CREATE OR REPLACE FUNCTION public.timetracker_ojt_late_rule_set(p_board_id uuid, p_intern_id uuid, p_expected_rule text, p_rule text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE ws uuid:=private.ws_ojt_config_admin(p_board_id); prior private.tt_ojt_interns; why text:=btrim(COALESCE(p_reason,''));
BEGIN
 IF p_intern_id IS NULL OR p_rule IS NULL OR p_rule NOT IN ('standard','extended','flexible')
 OR p_expected_rule IS NULL OR p_expected_rule NOT IN ('standard','extended','flexible') OR length(why) NOT BETWEEN 1 AND 500
 THEN RAISE EXCEPTION 'Invalid intern rule or reason' USING ERRCODE='22023'; END IF;
 -- Roster edits already take the roster row before the intern advisory lock.
 SELECT * INTO prior FROM private.tt_ojt_interns WHERE id=p_intern_id AND workspace_id=ws AND board_id=p_board_id AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Intern unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||p_intern_id::text,0));
 IF prior.late_rule IS DISTINCT FROM p_expected_rule THEN RAISE EXCEPTION 'Refresh intern rule' USING ERRCODE='40001'; END IF;
 IF prior.late_rule IS DISTINCT FROM p_rule THEN
  UPDATE private.tt_ojt_interns SET late_rule=p_rule,updated_at=clock_timestamp() WHERE id=p_intern_id;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,action,before_row,after_row,reason)
  VALUES(ws,p_board_id,auth.uid(),p_intern_id,'late-rule-changed',jsonb_build_object('late_rule',prior.late_rule),
   jsonb_build_object('late_rule',p_rule),why);
 END IF;
 RETURN jsonb_build_object('contract','tt-ojt-late-rule-1','actorId',auth.uid(),'workspaceId',ws,'boardId',p_board_id,
  'internId',p_intern_id,'rule',p_rule);
END;
$function$;

COMMIT;
