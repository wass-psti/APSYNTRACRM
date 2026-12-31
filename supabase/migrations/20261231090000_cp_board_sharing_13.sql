-- CP-BOARD-SHARING-13
-- Invited people are editors, Admins are on every board without owning it, the
-- creator owns it, column widths are shared, and updates tell who saw and edited
-- them. App boards (TimeTracker, FuelTrans, TradeLink and so on) keep their roles.
-- Safe to run twice.
BEGIN;
SET LOCAL lock_timeout='10s';

-- ---------------------------------------------------------------------------
-- 1. Which boards follow the ordinary rules, archived ones included.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.wm_board_shared_rules_v1(p_board uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_board
  AND private.wm_board_is_protected(b.id) IS FALSE
  AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
  AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99')
  AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs'))
$function$;

-- ---------------------------------------------------------------------------
-- 2. Admins manage every board of their workspace without being an owner of it.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.work_board_access(p_board_id uuid, p_required text DEFAULT 'view'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller uuid:=auth.uid(); member_role text; ws uuid; board_ws uuid; cap text; allowed boolean;
BEGIN
 IF caller IS NULL THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p
               WHERE p.id=caller AND p.status='active') THEN RETURN false; END IF;
 SELECT workspace_id INTO board_ws FROM public.work_boards WHERE id=p_board_id;
 IF board_ws IS NULL THEN RETURN false; END IF;
 ws:=public.current_workspace_id(caller);
 IF ws IS NULL OR ws<>board_ws THEN RETURN false; END IF;
 IF p_required IS NULL OR p_required NOT IN ('view','edit','manage') THEN RETURN false; END IF;
 cap:=public.apsyntra_crm_explicit_role(caller,ws);
 IF cap='viewer' AND p_required IN ('edit','manage') THEN RETURN false; END IF;
 IF cap IN ('employee','supervisor') AND p_required='manage' THEN RETURN false; END IF;
 IF public.is_platform_admin(caller) THEN RETURN true; END IF;
 SELECT role INTO member_role FROM public.work_board_members
  WHERE board_id=p_board_id AND user_id=caller;
 allowed:=coalesce(CASE p_required WHEN 'manage' THEN member_role='owner'
  WHEN 'edit' THEN member_role IN ('owner','editor') ELSE member_role IN ('owner','editor','viewer') END,false);
 IF allowed THEN RETURN true; END IF;
 -- CP-BOARD-SHARING-13: an Admin of the workspace is not an owner by default,
 -- but passes every board control. App boards keep their own membership rules.
 RETURN private.wm_is_workspace_board_admin(caller,board_ws) IS TRUE AND private.wm_board_shared_rules_v1(p_board_id);
END;
$function$;

-- Admins are put on every board: as editors on ordinary boards, and as owners
-- on app boards, as before.
CREATE OR REPLACE FUNCTION private.wm_board_admin_owner_sync(p_board uuid DEFAULT NULL::uuid, p_user uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 r record;
 undone boolean := false;
 prior text := current_setting('apsyntra.wm_admin_owner_sync', true);
BEGIN
 PERFORM set_config('apsyntra.wm_admin_owner_sync', 'on', true);

 -- 1. Undo rows for people who are no longer admins of the board's workspace.
 FOR r IN
  SELECT g.board_id, g.user_id, g.previous_role
  FROM private.wm_board_admin_owner_grants g
  JOIN public.work_boards b ON b.id = g.board_id
  WHERE (p_board IS NULL OR g.board_id = p_board)
    AND (p_user IS NULL OR g.user_id = p_user)
    AND NOT private.wm_is_workspace_board_admin(g.user_id, b.workspace_id)
 LOOP
  IF r.previous_role IS NULL THEN
   DELETE FROM public.work_board_members WHERE board_id = r.board_id AND user_id = r.user_id;
  ELSE
   UPDATE public.work_board_members SET role = r.previous_role, updated_at = clock_timestamp()
   WHERE board_id = r.board_id AND user_id = r.user_id AND role IS DISTINCT FROM r.previous_role;
  END IF;
  DELETE FROM private.wm_board_admin_owner_grants WHERE board_id = r.board_id AND user_id = r.user_id;
  undone := true;
 END LOOP;
 -- Someone who stops being an Admin still opens Main boards, like everyone else.
 IF undone AND to_regprocedure('private.wm_board_main_sync_v1(uuid,uuid)') IS NOT NULL THEN
  PERFORM private.wm_board_main_sync_v1(p_board, p_user);
 END IF;

 -- 2. Put every admin on every board in their workspace.
 FOR r IN
  WITH admins AS (
   SELECT DISTINCT wm.workspace_id, wm.user_id
   FROM public.workspace_members wm
   WHERE wm.active IS TRUE
     AND (p_user IS NULL OR wm.user_id = p_user)
     AND (p_board IS NULL OR wm.workspace_id = (SELECT b0.workspace_id FROM public.work_boards b0 WHERE b0.id = p_board))
     AND private.wm_is_workspace_board_admin(wm.user_id, wm.workspace_id)
  )
  SELECT b.id AS board_id, a.user_id, m.role, CASE WHEN x.shared THEN 'editor' ELSE 'owner' END AS wanted
  FROM admins a
  JOIN public.work_boards b ON b.workspace_id = a.workspace_id AND (p_board IS NULL OR b.id = p_board)
  CROSS JOIN LATERAL (SELECT private.wm_board_shared_rules_v1(b.id) AS shared) x
  LEFT JOIN public.work_board_members m ON m.board_id = b.id AND m.user_id = a.user_id
  WHERE CASE WHEN x.shared THEN coalesce(m.role,'viewer') = 'viewer' ELSE m.role IS DISTINCT FROM 'owner' END
 LOOP
  INSERT INTO public.work_board_members (board_id, user_id, role, added_by)
  VALUES (r.board_id, r.user_id, r.wanted, NULL)
  ON CONFLICT (board_id, user_id) DO UPDATE SET role = excluded.role, updated_at = clock_timestamp();
  INSERT INTO private.wm_board_admin_owner_grants (board_id, user_id, previous_role)
  VALUES (r.board_id, r.user_id, CASE WHEN r.role IN ('editor','viewer') THEN r.role END)
  ON CONFLICT (board_id, user_id) DO NOTHING;
 END LOOP;

 PERFORM set_config('apsyntra.wm_admin_owner_sync', coalesce(prior, ''), true);
END;
$function$;

CREATE OR REPLACE FUNCTION private.wm_board_admin_owner_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE ws uuid; shared boolean;
BEGIN
 IF current_setting('apsyntra.wm_admin_owner_sync', true) = 'on' THEN
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
 END IF;
 IF TG_OP = 'UPDATE' AND NEW.role IS NOT DISTINCT FROM OLD.role THEN RETURN NEW; END IF;
 -- A board or profile that is being deleted takes its rows with it.
 SELECT b.workspace_id INTO ws FROM public.work_boards b WHERE b.id = OLD.board_id;
 IF ws IS NULL OR NOT private.wm_is_workspace_board_admin(OLD.user_id, ws) THEN
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
 END IF;
 shared := private.wm_board_shared_rules_v1(OLD.board_id);
 IF TG_OP = 'UPDATE' AND (NEW.role = 'owner' OR (shared AND NEW.role = 'editor')) THEN
  -- An ownership someone chose is kept if the person stops being an Admin.
  IF shared THEN DELETE FROM private.wm_board_admin_owner_grants WHERE board_id = OLD.board_id AND user_id = OLD.user_id AND NEW.role = 'owner'; END IF;
  RETURN NEW;
 END IF;
 IF NOT shared AND OLD.role <> 'owner' THEN RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END; END IF;
 RAISE EXCEPTION 'Admins and System Admins are on every board; they cannot be removed or made viewers'
  USING ERRCODE = '42501';
END;
$function$;

-- Main boards: turning one Private must not take an Admin off it.
DO $patch$
DECLARE src text; old_text text; new_text text;
BEGIN
 IF to_regprocedure('private.wm_board_main_sync_v1(uuid,uuid)') IS NULL THEN RETURN; END IF;
 src:=replace(pg_get_functiondef('private.wm_board_main_sync_v1(uuid,uuid)'::regprocedure),E'\r','');
 IF position('CP-BOARD-SHARING-13' in src)>0 THEN RETURN; END IF;
 old_text:='WHERE m.board_id=s.board_id AND m.user_id=s.user_id AND m.role<>''owner'';';
 new_text:='WHERE m.board_id=s.board_id AND m.user_id=s.user_id AND m.role<>''owner''
  -- CP-BOARD-SHARING-13: an Admin stays on every board.
  AND NOT private.wm_is_workspace_board_admin(m.user_id,(SELECT x.workspace_id FROM public.work_boards x WHERE x.id=m.board_id));';
 IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_main_sync_v1 is not the version this change was written for'; END IF;
 src:=replace(src,old_text,new_text);
 old_text:='AND m.board_id=s.board_id AND m.user_id=s.user_id AND m.role=''owner'' RETURNING g.board_id';
 IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_main_sync_v1 is not the version this change was written for'; END IF;
 src:=replace(src,old_text,'AND m.board_id=s.board_id AND m.user_id=s.user_id AND (m.role=''owner''
    OR private.wm_is_workspace_board_admin(m.user_id,(SELECT x.workspace_id FROM public.work_boards x WHERE x.id=m.board_id))) RETURNING g.board_id');
 EXECUTE src;
END $patch$;

-- Owners: the person who created a board keeps the crown unless an Admin takes it.
CREATE OR REPLACE FUNCTION public.wm_set_board_member_owner(p_board_id uuid, p_user_id uuid, p_owner boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid := auth.uid();
 role_now text;
 owner_count int;
 next_role text;
 board public.work_boards%ROWTYPE;
BEGIN
 IF actor IS NULL OR p_board_id IS NULL OR p_user_id IS NULL OR p_owner IS NULL THEN
  RAISE EXCEPTION 'Board, person and owner choice are required' USING ERRCODE = '22023';
 END IF;
 IF NOT public.work_board_access(p_board_id, 'manage') THEN
  RAISE EXCEPTION 'Board management access denied' USING ERRCODE = '42501';
 END IF;
 -- One owner change at a time per board, so two managers cannot remove the last owners together.
 SELECT * INTO board FROM public.work_boards WHERE id = p_board_id FOR UPDATE;
 SELECT role INTO role_now FROM public.work_board_members
 WHERE board_id = p_board_id AND user_id = p_user_id FOR UPDATE;
 IF role_now IS NULL THEN
  RAISE EXCEPTION 'Invite this person to the board first' USING ERRCODE = '22023';
 END IF;

 IF p_owner THEN
  IF role_now = 'owner' THEN
   RETURN jsonb_build_object('boardId', p_board_id, 'userId', p_user_id, 'role', 'owner', 'changed', false);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_members wm
    JOIN public.profiles p ON p.id = p_user_id AND p.status = 'active'
    WHERE wm.workspace_id = board.workspace_id AND wm.user_id = p_user_id AND wm.active IS TRUE) THEN
   RAISE EXCEPTION 'Only an active workspace member can own this board' USING ERRCODE = '22023';
  END IF;
  next_role := 'owner';
 ELSE
  IF role_now <> 'owner' THEN
   RETURN jsonb_build_object('boardId', p_board_id, 'userId', p_user_id, 'role', role_now, 'changed', false);
  END IF;
  IF board.created_by = p_user_id AND actor <> p_user_id
    AND private.wm_is_workspace_board_admin(actor, board.workspace_id) IS DISTINCT FROM TRUE THEN
   RAISE EXCEPTION 'Only an Admin can remove the person who created this board from its owners' USING ERRCODE = '42501';
  END IF;
  SELECT count(*) INTO owner_count FROM public.work_board_members WHERE board_id = p_board_id AND role = 'owner';
  IF owner_count <= 1 THEN
   RAISE EXCEPTION 'A board needs at least one owner' USING ERRCODE = '22023';
  END IF;
  next_role := 'editor';
 END IF;

 UPDATE public.work_board_members SET role = next_role, updated_at = now()
 WHERE board_id = p_board_id AND user_id = p_user_id;
 PERFORM public.work_board_log(p_board_id, 'member.updated',
  CASE WHEN next_role = 'owner' THEN 'Board owner added' ELSE 'Board owner removed' END,
  'member', p_user_id::text, jsonb_build_object('role', next_role, 'previousRole', role_now));
 RETURN jsonb_build_object('boardId', p_board_id, 'userId', p_user_id, 'role', next_role, 'changed', true);
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Inviting: everyone who is invited, or opens the link, can edit.
-- ---------------------------------------------------------------------------
-- Who on this board is an Admin, for the Invite dialog.
CREATE OR REPLACE FUNCTION public.wm_board_people_v1(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b public.work_boards%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 RETURN jsonb_build_object('boardId',b.id,'creatorId',b.created_by,
  'admin',private.wm_is_workspace_board_admin(auth.uid(),b.workspace_id) IS TRUE,
  'adminIds',(SELECT coalesce(jsonb_agg(m.user_id ORDER BY m.user_id),'[]'::jsonb) FROM public.work_board_members m
   WHERE m.board_id=b.id AND private.wm_is_workspace_board_admin(m.user_id,b.workspace_id)));
END $function$;

-- People a board owner can invite. Admins keep their own directory.
CREATE OR REPLACE FUNCTION public.wm_board_invitable_users(p_board_id uuid, p_query text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE q text:=lower(btrim(coalesce(p_query,'')));
BEGIN
 IF auth.uid() IS NULL OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board management access denied' USING ERRCODE='42501'; END IF;
 IF length(q)>120 THEN RAISE EXCEPTION 'Invalid search' USING ERRCODE='22023'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',x.id,'display_name',x.name,'email',x.email,'board_role',x.role)
   ORDER BY x.role IS NULL,lower(x.name),x.id),'[]'::jsonb) FROM (
  SELECT p.id,coalesce(nullif(btrim(p.display_name),''),p.email) AS name,p.email,m.role
  FROM public.work_boards b
  JOIN public.workspace_members w ON w.workspace_id=b.workspace_id AND w.active IS TRUE
  JOIN public.profiles p ON p.id=w.user_id AND p.status='active' AND p.email IS NOT NULL
  LEFT JOIN public.work_board_members m ON m.board_id=b.id AND m.user_id=p.id
  LEFT JOIN private.tt_employee_departments d ON d.workspace_id=b.workspace_id AND d.user_id=p.id
  WHERE b.id=p_board_id
   AND NOT EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities z WHERE z.user_id=p.id AND m.role IS NULL)
   AND (q='' OR position(q in lower(coalesce(p.display_name,'')))>0 OR position(q in lower(p.email))>0 OR position(q in lower(coalesce(d.department,'')))>0)
  ORDER BY m.role IS NULL,lower(coalesce(p.display_name,p.email)),p.id LIMIT 40) x);
END $function$;

-- A board owner invites or removes one person.
CREATE OR REPLACE FUNCTION public.wm_board_member_set_v1(p_board_id uuid, p_user_id uuid, p_member boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE ws uuid; role_now text; granted text;
BEGIN
 IF auth.uid() IS NULL OR p_user_id IS NULL OR p_member IS NULL OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board management access denied' USING ERRCODE='42501'; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 SELECT role INTO role_now FROM public.work_board_members WHERE board_id=p_board_id AND user_id=p_user_id FOR UPDATE;
 IF NOT p_member THEN
  PERFORM public.wm_remove_board_member(p_board_id,p_user_id);
  RETURN jsonb_build_object('boardId',p_board_id,'userId',p_user_id,'role',NULL);
 END IF;
 IF role_now IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.workspace_members w JOIN public.profiles p ON p.id=w.user_id AND p.status='active'
    WHERE w.workspace_id=ws AND w.user_id=p_user_id AND w.active IS TRUE)
    OR EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities z WHERE z.user_id=p_user_id) THEN
   RAISE EXCEPTION 'Only an active workspace member can be invited' USING ERRCODE='22023'; END IF;
  granted:=CASE WHEN public.apsyntra_crm_explicit_role(p_user_id,ws)='viewer' THEN 'viewer' ELSE 'editor' END;
  INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(p_board_id,p_user_id,granted,auth.uid());
  PERFORM public.work_board_log(p_board_id,'member.updated','Board membership updated','member',p_user_id::text,jsonb_build_object('role',granted));
  role_now:=granted;
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'userId',p_user_id,'role',role_now);
END $function$;

DO $patch$
DECLARE src text; old_text text; fn regprocedure;
BEGIN
 -- Whole departments.
 fn:=to_regprocedure('public.wm_board_invite_bulk_commit(uuid,uuid,boolean,text[],uuid[])');
 IF fn IS NOT NULL THEN
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('wm_board_shared_rules_v1' in src)=0 THEN
   IF position('SELECT p_board_id,u,''viewer'',actor' in src)=0 OR position('''requestedRole'',''viewer''' in src)=0 OR position('''role'',''viewer'',' in src)=0 THEN
    RAISE EXCEPTION 'wm_board_invite_bulk_commit is not the version this change was written for'; END IF;
   src:=replace(src,'SELECT p_board_id,u,''viewer'',actor','SELECT p_board_id,u,CASE WHEN private.wm_board_shared_rules_v1(p_board_id) AND public.apsyntra_crm_explicit_role(u,p_workspace_id) IS DISTINCT FROM ''viewer'' THEN ''editor'' ELSE ''viewer'' END,actor');
   src:=replace(src,'''requestedRole'',''viewer''','''requestedRole'',i.role');
   src:=replace(src,'''role'',''viewer'',','''role'',CASE WHEN private.wm_board_shared_rules_v1(p_board_id) THEN ''editor'' ELSE ''viewer'' END,');
   EXECUTE src;
  END IF;
 END IF;
 -- The board link.
 fn:=to_regprocedure('private.wm_board_join_link_view(uuid)');
 IF fn IS NOT NULL THEN
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('wm_board_shared_rules_v1' in src)=0 THEN
   old_text:='coalesce(l.link_role, ''viewer'')';
   IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_join_link_view is not the version this change was written for'; END IF;
   EXECUTE replace(src,old_text,'coalesce(l.link_role, CASE WHEN private.wm_board_shared_rules_v1(p_board_id) THEN ''editor'' ELSE ''viewer'' END)');
  END IF;
  fn:='public.wm_board_join_link_set(uuid,text,text)'::regprocedure;
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('wm_board_shared_rules_v1' in src)=0 THEN
   old_text:='coalesce(p_role, ''viewer'')';
   IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_join_link_set is not the version this change was written for'; END IF;
   EXECUTE replace(src,old_text,'coalesce(p_role, CASE WHEN private.wm_board_shared_rules_v1(p_board_id) THEN ''editor'' ELSE ''viewer'' END)');
  END IF;
 END IF;
END $patch$;

-- Editors may add columns and rename them. Types, settings and deletion stay with owners.
CREATE OR REPLACE FUNCTION private.wm_board_schema_editor_v1(p_board uuid, p_action text, p_column uuid, p_type text, p_config jsonb, p_visible boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 RETURN private.wm_r142_ordinary_board_v1(p_board,'edit') IS TRUE AND CASE p_action
  WHEN 'create' THEN coalesce(p_visible,true)
  WHEN 'update' THEN EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.id=p_column AND c.board_id=p_board
   AND c.data_type=p_type AND coalesce(c.config,'{}'::jsonb)=coalesce(p_config,'{}'::jsonb) AND c.visible=coalesce(p_visible,true)
   AND private.wm_column_can_edit_v1(c.id) AND private.wm_status_can_view_v1(c.id)
   AND NOT EXISTS(SELECT 1 FROM private.wm_status_policy_v1 s WHERE s.column_id=c.id AND s.edit_allowed_user_ids IS NOT NULL
    AND NOT auth.uid()=ANY(s.edit_allowed_user_ids)))
  ELSE false END;
END $function$;
DO $patch$
DECLARE src text; old_text text:=replace('NOT public.work_board_access(p_board_id,''manage'') THEN
  RAISE EXCEPTION ''Board structure management denied''',E'\r',''); -- Pasted from Windows, this text has CRLF line ends.
BEGIN
 src:=replace(pg_get_functiondef('public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean)'::regprocedure),E'\r','');
 IF position('wm_board_schema_editor_v1' in src)>0 THEN RETURN; END IF;
 IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_schema_mutate is not the version this change was written for'; END IF;
 EXECUTE replace(src,old_text,'NOT (public.work_board_access(p_board_id,''manage'')
    OR private.wm_board_schema_editor_v1(p_board_id,p_action,p_column_id,p_data_type,p_config,p_visible)) THEN
  RAISE EXCEPTION ''Board structure management denied''');
END $patch$;

-- Files, Phone, Rating and Percentage columns can have their editing restricted too.
CREATE OR REPLACE FUNCTION private.wm_column_access_target_v1(p_board uuid, p_column uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_board AND c.id=p_column AND c.data_type IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files') AND c.system_key IS NULL AND NOT c.required
 AND (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
 AND coalesce(c.config->'item_id_v1','false'::jsonb)<>'true'::jsonb);
$function$;
DO $patch$
DECLARE src text; old_text text; fn regprocedure; name text; edit_only text:=' OR p_mode=''view'' AND EXISTS(SELECT 1 FROM public.work_board_columns t WHERE t.id=p_column_id AND t.data_type IN (''phone'',''rating'',''percentage'',''files''))';
BEGIN
 fn:=to_regprocedure('public.wm_board_column_access_indicators_v1(uuid)');
 IF fn IS NULL THEN RETURN; END IF; -- A test database without column restrictions.
 src:=replace(pg_get_functiondef(fn),E'\r','');
 -- Version 2 beside version 1: a screen opened before this change does not know the new types.
 old_text:='''url'',''email'',''timeline'')';
 IF position(old_text in src)=0 OR position('''duplicate_supported'',eligible AND' in src)=0 OR position('wm_board_column_access_indicators_v1(' in src)=0 THEN
  RAISE EXCEPTION 'wm_board_column_access_indicators_v1 is not the version this change was written for'; END IF;
 src:=replace(src,'wm_board_column_access_indicators_v1(','wm_board_column_access_indicators_v2(');
 src:=replace(src,old_text,'''url'',''email'',''timeline'',''phone'',''rating'',''percentage'',''files'')');
 EXECUTE replace(src,'''duplicate_supported'',eligible AND','''duplicate_supported'',c.data_type<>''files'' AND eligible AND');
 REVOKE ALL ON FUNCTION public.wm_board_column_access_indicators_v2(uuid) FROM PUBLIC,anon;
 GRANT EXECUTE ON FUNCTION public.wm_board_column_access_indicators_v2(uuid) TO authenticated;
 FOREACH fn IN ARRAY ARRAY['public.wm_board_column_access_read_v1(uuid,uuid,timestamptz,text)'::regprocedure,'public.wm_board_column_access_set_v1(uuid,uuid,timestamptz,text,uuid[])'::regprocedure] LOOP
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('''percentage''' in src)=0 THEN
   old_text:='p_mode NOT IN (''edit'',''view'')';
   IF position(old_text in src)=0 THEN RAISE EXCEPTION 'Column access functions are not the version this change was written for'; END IF;
   EXECUTE replace(src,old_text,old_text||edit_only);
  END IF;
 END LOOP;
 -- A copied Files cell would share its files with the original.
 fn:=to_regprocedure('public.wm_board_column_duplicate_v1(uuid,uuid,timestamptz,boolean)');
 IF fn IS NOT NULL THEN
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('c.data_type IN (''status'',''files'')' in src)=0 THEN
   IF position('IF c.data_type=''status'' OR' in src)=0 THEN RAISE EXCEPTION 'wm_board_column_duplicate_v1 is not the version this change was written for'; END IF;
   EXECUTE replace(src,'IF c.data_type=''status'' OR','IF c.data_type IN (''status'',''files'') OR');
  END IF;
 END IF;
END $patch$;

-- ---------------------------------------------------------------------------
-- 4. One set of column widths for everyone on a board.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.wm_board_column_widths_v1 (
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 column_key text NOT NULL CHECK (column_key ~ '^(record|status|owner|due|col:[0-9a-f-]{36})$'),
 width integer NOT NULL CHECK (width BETWEEN 40 AND 1200),
 updated_by uuid, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (board_id,column_key)
);
ALTER TABLE private.wm_board_column_widths_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_column_widths_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_widths_view_v1(p_board uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 RETURN jsonb_build_object('boardId',p_board,'canSet',private.wm_r142_ordinary_board_v1(p_board,'edit') IS TRUE,
  'widths',(SELECT coalesce(jsonb_object_agg(w.column_key,w.width),'{}'::jsonb) FROM private.wm_board_column_widths_v1 w
   WHERE w.board_id=p_board AND (left(w.column_key,4)<>'col:' OR private.wm_status_can_view_v1(substr(w.column_key,5)::uuid))));
END $function$;
CREATE OR REPLACE FUNCTION public.wm_board_widths_read_v1(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Board access denied' USING ERRCODE='42501'; END IF;
 RETURN private.wm_board_widths_view_v1(p_board_id);
END $function$;
-- Saves the widths that changed. p_first only fills a board that has none yet.
CREATE OR REPLACE FUNCTION public.wm_board_widths_set_v1(p_board_id uuid, p_widths jsonb, p_first boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE changed int;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Board editing denied' USING ERRCODE='42501'; END IF;
 IF p_widths IS NULL OR jsonb_typeof(p_widths)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(p_widths)) NOT BETWEEN 1 AND 60
  OR EXISTS(SELECT 1 FROM jsonb_each(p_widths) x WHERE x.key !~ '^(record|status|owner|due|col:[0-9a-f-]{36})$' OR jsonb_typeof(x.value)<>'number'
   OR (x.value#>>'{}')::numeric NOT BETWEEN 40 AND 1200) THEN RAISE EXCEPTION 'Invalid column widths' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('board-widths:'||p_board_id::text,0));
 IF coalesce(p_first,false) AND EXISTS(SELECT 1 FROM private.wm_board_column_widths_v1 WHERE board_id=p_board_id) THEN
  RETURN private.wm_board_widths_view_v1(p_board_id); END IF;
 INSERT INTO private.wm_board_column_widths_v1 AS w(board_id,column_key,width,updated_by)
 SELECT p_board_id,x.key,round((x.value#>>'{}')::numeric)::int,auth.uid() FROM jsonb_each(p_widths) x
  WHERE left(x.key,4)<>'col:' OR EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_board_id AND 'col:'||c.id::text=x.key)
 ON CONFLICT(board_id,column_key) DO UPDATE SET width=excluded.width,updated_by=excluded.updated_by,updated_at=clock_timestamp() WHERE w.width<>excluded.width;
 GET DIAGNOSTICS changed=ROW_COUNT;
 -- Other open screens read the widths again. The board's own revision does not move.
 IF changed>0 THEN PERFORM realtime.send(jsonb_build_object('board_id',p_board_id,'entity','board','entity_id',p_board_id,'item_id',NULL,
  'action','UPDATE','actor_id',NULL,'occurred_at',clock_timestamp()),'board-change','board:'||p_board_id::text,true); END IF;
 RETURN private.wm_board_widths_view_v1(p_board_id);
END $function$;

-- ---------------------------------------------------------------------------
-- 5. Who has seen an update, on what, and who edited it.
-- ---------------------------------------------------------------------------
ALTER TABLE private.wm_board_update_seen_v1 ADD COLUMN IF NOT EXISTS device text CHECK (device IN ('desktop','mobile','tablet'));
ALTER TABLE private.wm_board_discussion_marks_v1 ADD COLUMN IF NOT EXISTS device text CHECK (device IN ('desktop','mobile','tablet'));

CREATE OR REPLACE FUNCTION public.wm_board_update_seen_batch_v2(p_board_id uuid, p_item_id uuid, p_update_ids bigint[], p_device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; fresh bigint[];
BEGIN
 IF p_device IS NULL OR p_device NOT IN ('desktop','mobile','tablet') THEN RAISE EXCEPTION 'Invalid device' USING ERRCODE='22023'; END IF;
 SELECT array_agg(x) INTO fresh FROM unnest(p_update_ids) x
  WHERE NOT EXISTS(SELECT 1 FROM private.wm_board_update_seen_v1 s WHERE s.update_id=x AND s.actor_id=auth.uid());
 result:=public.wm_board_update_seen_batch_v1(p_board_id,p_item_id,p_update_ids);
 -- The device of the first view stays, as the time does.
 UPDATE private.wm_board_update_seen_v1 SET device=p_device WHERE actor_id=auth.uid() AND update_id=ANY(fresh) AND device IS NULL;
 RETURN result;
END $function$;
CREATE OR REPLACE FUNCTION public.wm_board_discussion_seen_v2(p_board_id uuid, p_post_ids bigint[], p_device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; fresh bigint[];
BEGIN
 IF p_device IS NULL OR p_device NOT IN ('desktop','mobile','tablet') THEN RAISE EXCEPTION 'Invalid device' USING ERRCODE='22023'; END IF;
 SELECT array_agg(x) INTO fresh FROM unnest(p_post_ids) x
  WHERE NOT EXISTS(SELECT 1 FROM private.wm_board_discussion_marks_v1 s WHERE s.post_id=x AND s.actor_id=auth.uid() AND s.seen_at IS NOT NULL);
 result:=public.wm_board_discussion_mark_v1(p_board_id,p_post_ids,'seen',NULL);
 UPDATE private.wm_board_discussion_marks_v1 SET device=p_device WHERE actor_id=auth.uid() AND post_id=ANY(fresh) AND device IS NULL;
 RETURN result;
END $function$;

-- Everyone who has seen one update, or one Board Discussion post when p_item_id is the board.
CREATE OR REPLACE FUNCTION public.wm_board_update_seen_by_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE people jsonb; total int; post boolean:=p_item_id=p_board_id;
BEGIN
 IF p_update_id IS NULL OR p_item_id IS NULL OR (CASE WHEN post THEN private.wm_r142_ordinary_board_v1(p_board_id,'view')
   AND EXISTS(SELECT 1 FROM private.wm_board_discussion_posts_v1 d WHERE d.id=p_update_id AND d.board_id=p_board_id)
  ELSE private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,'view') END) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Update unavailable' USING ERRCODE='42501'; END IF;
 WITH seen AS (
  SELECT s.actor_id,s.seen_at,s.device FROM private.wm_board_update_seen_v1 s WHERE NOT post AND s.update_id=p_update_id
  UNION ALL SELECT s.actor_id,s.seen_at,s.device FROM private.wm_board_discussion_marks_v1 s WHERE post AND s.post_id=p_update_id AND s.seen_at IS NOT NULL
 ), page AS (SELECT * FROM seen ORDER BY seen_at DESC,actor_id LIMIT 100)
 SELECT (SELECT count(*) FROM seen),coalesce(jsonb_agg(jsonb_build_object('id',x.actor_id,'name',coalesce(nullif(btrim(p.display_name),''),'Former member'),
   'avatarPath',p.avatar_path,'device',x.device,'seenAt',x.seen_at) ORDER BY x.seen_at DESC,x.actor_id),'[]'::jsonb) INTO total,people
 FROM page x LEFT JOIN public.profiles p ON p.id=x.actor_id;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updateId',p_update_id::text,'total',total,'people',people);
END $function$;

-- An edit is recorded by itself: ticking a checklist also moves updated_at.
CREATE TABLE IF NOT EXISTS private.wm_board_update_edits_v1 (
 kind text NOT NULL CHECK (kind IN ('update','post')), entry_id bigint NOT NULL,
 edited_by uuid, edited_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (kind,entry_id)
);
ALTER TABLE private.wm_board_update_edits_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_update_edits_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.wm_board_update_edited_v1(p_kind text, p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT jsonb_build_object('at',e.edited_at,'by',e.edited_by,'name',coalesce(nullif(btrim(p.display_name),''),'Former member'))
 FROM private.wm_board_update_edits_v1 e LEFT JOIN public.profiles p ON p.id=e.edited_by WHERE e.kind=p_kind AND e.entry_id=p_id
$function$;
CREATE OR REPLACE FUNCTION private.wm_board_update_edits_clean_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 DELETE FROM private.wm_board_update_edits_v1 WHERE kind=TG_ARGV[0] AND entry_id=OLD.id;
 RETURN NULL;
END $function$;
DROP TRIGGER IF EXISTS wm_board_update_edits_clean ON public.work_board_item_updates;
CREATE TRIGGER wm_board_update_edits_clean AFTER DELETE ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_board_update_edits_clean_v1('update');
DROP TRIGGER IF EXISTS wm_board_update_edits_clean ON private.wm_board_discussion_posts_v1;
CREATE TRIGGER wm_board_update_edits_clean AFTER DELETE ON private.wm_board_discussion_posts_v1 FOR EACH ROW EXECUTE FUNCTION private.wm_board_update_edits_clean_v1('post');

DO $patch$
DECLARE src text; old_text text; fn regprocedure;
 mark text:='INSERT INTO private.wm_board_update_edits_v1(kind,entry_id,edited_by) VALUES(''%s'',%s,auth.uid()) ON CONFLICT(kind,entry_id) DO UPDATE SET edited_by=excluded.edited_by,edited_at=clock_timestamp();';
BEGIN
 fn:='public.wm_board_update_manage_v1(uuid,uuid,bigint,text,timestamptz,text,jsonb,boolean)'::regprocedure;
 src:=replace(pg_get_functiondef(fn),E'\r','');
 IF position('wm_board_update_edits_v1' in src)=0 THEN
  old_text:='PERFORM private.wm_board_update_mentions_from_doc_v1(u);';
  IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_update_manage_v1 is not the version this change was written for'; END IF;
  EXECUTE replace(src,old_text,old_text||E'\n   '||format(mark,'update','u.id'));
 END IF;
 fn:='private.wm_board_update_managed_row_v1(public.work_board_item_updates,boolean,boolean)'::regprocedure;
 src:=replace(pg_get_functiondef(fn),E'\r','');
 IF position('wm_board_update_edited_v1' in src)=0 THEN
  old_text:='''updatedAt'',u.updated_at,';
  IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_update_managed_row_v1 is not the version this change was written for'; END IF;
  EXECUTE replace(src,old_text,old_text||'''edited'',private.wm_board_update_edited_v1(''update'',u.id),');
 END IF;
 fn:='public.wm_board_discussion_manage_v1(uuid,bigint,text,timestamptz,text,jsonb,boolean,integer[])'::regprocedure;
 src:=replace(pg_get_functiondef(fn),E'\r','');
 IF position('wm_board_update_edits_v1' in src)=0 THEN
  old_text:='PERFORM private.wm_board_discussion_mention_v1(p_board_id,post.id,NULL,p_rich_content);';
  IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_discussion_manage_v1 is not the version this change was written for'; END IF;
  EXECUTE replace(src,old_text,old_text||E'\n  '||format(mark,'post','post.id'));
 END IF;
 fn:='private.wm_board_discussion_row_v1(private.wm_board_discussion_posts_v1)'::regprocedure;
 src:=replace(pg_get_functiondef(fn),E'\r','');
 IF position('wm_board_update_edited_v1' in src)=0 THEN
  old_text:='''updatedAt'',p.updated_at,';
  IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_discussion_row_v1 is not the version this change was written for'; END IF;
  EXECUTE replace(src,old_text,old_text||'''edited'',private.wm_board_update_edited_v1(''post'',p.id),');
 END IF;
END $patch$;

-- ---------------------------------------------------------------------------
-- 6. Bring today's ordinary boards in line. Runs once: a crown given later stays.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.wm_board_sharing_13_done (done_at timestamptz NOT NULL DEFAULT clock_timestamp());
REVOKE ALL ON private.wm_board_sharing_13_done FROM PUBLIC,anon,authenticated;
DO $now$
BEGIN
 IF EXISTS(SELECT 1 FROM private.wm_board_sharing_13_done) THEN RETURN; END IF;
 PERFORM set_config('apsyntra.realtime_suppress','on',true);
 PERFORM set_config('apsyntra.wm_admin_owner_sync','on',true);
 -- Owners only because they are Admins become editors. A creator, and the last owner, keep the crown.
 UPDATE public.work_board_members m SET role='editor',updated_at=clock_timestamp()
 FROM private.wm_board_admin_owner_grants g,public.work_boards b
 WHERE g.board_id=m.board_id AND g.user_id=m.user_id AND b.id=m.board_id AND m.role='owner'
  AND b.created_by IS DISTINCT FROM m.user_id AND private.wm_board_shared_rules_v1(b.id)
  AND EXISTS(SELECT 1 FROM public.work_board_members o WHERE o.board_id=m.board_id AND o.role='owner'
   AND (o.user_id=b.created_by OR NOT EXISTS(SELECT 1 FROM private.wm_board_admin_owner_grants x WHERE x.board_id=o.board_id AND x.user_id=o.user_id)));
 -- People invited as viewers become editors.
 UPDATE public.work_board_members m SET role='editor',updated_at=clock_timestamp()
 FROM public.work_boards b WHERE b.id=m.board_id AND m.role='viewer' AND private.wm_board_shared_rules_v1(b.id)
  AND public.apsyntra_crm_explicit_role(m.user_id,b.workspace_id) IS DISTINCT FROM 'viewer';
 IF to_regclass('private.wm_board_join_links') IS NOT NULL THEN
  UPDATE private.wm_board_join_links l SET link_role='editor' WHERE link_role<>'editor' AND private.wm_board_shared_rules_v1(l.board_id);
 END IF;
 PERFORM set_config('apsyntra.wm_admin_owner_sync','',true);
 INSERT INTO private.wm_board_sharing_13_done DEFAULT VALUES;
 PERFORM private.wm_board_admin_owner_sync(NULL,NULL);
 PERFORM set_config('apsyntra.realtime_suppress','',true);
END $now$;

REVOKE ALL ON FUNCTION private.wm_board_shared_rules_v1(uuid),private.wm_board_admin_owner_sync(uuid,uuid),private.wm_board_admin_owner_guard(),
 private.wm_board_schema_editor_v1(uuid,text,uuid,text,jsonb,boolean),private.wm_column_access_target_v1(uuid,uuid),private.wm_board_widths_view_v1(uuid),
 private.wm_board_update_edited_v1(text,bigint),private.wm_board_update_edits_clean_v1() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_people_v1(uuid),public.wm_board_invitable_users(uuid,text),public.wm_board_member_set_v1(uuid,uuid,boolean),
 public.wm_board_widths_read_v1(uuid),public.wm_board_widths_set_v1(uuid,jsonb,boolean),public.wm_board_update_seen_batch_v2(uuid,uuid,bigint[],text),
 public.wm_board_discussion_seen_v2(uuid,bigint[],text),public.wm_board_update_seen_by_v1(uuid,uuid,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_people_v1(uuid),public.wm_board_invitable_users(uuid,text),public.wm_board_member_set_v1(uuid,uuid,boolean),
 public.wm_board_widths_read_v1(uuid),public.wm_board_widths_set_v1(uuid,jsonb,boolean),public.wm_board_update_seen_batch_v2(uuid,uuid,bigint[],text),
 public.wm_board_discussion_seen_v2(uuid,bigint[],text),public.wm_board_update_seen_by_v1(uuid,uuid,bigint) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
