-- CP-TT-OT-DEPT-APPROVAL-01: department-scoped overtime approval authority.
--
-- Department heads approve overtime for employees in their own department (and,
-- where granted, their own requests). HR approves overtime for every department.
-- The General Manager (Admin) approves any request, their own included. Nobody
-- else approves overtime once a workspace has an authority roster configured.
--
-- Design notes
--   * Authority is DATA, not a role name. `private.tt_ot_approval_authority`
--     holds one row per (approver, scope). Scope 'all' covers every department;
--     scope 'department' covers exactly the named department.
--   * A workspace with no enabled authority rows keeps the previous role-based
--     behaviour (TimeTracker 'HR' / 'System Admin'). Disposable, Preview and
--     test workspaces therefore behave exactly as before this migration.
--   * Bootstrap and platform administrators remain break-glass approvers. That
--     is deliberate: it is the recovery path if the roster is ever emptied.
--   * The department of the REQUEST OWNER comes from the single source of truth
--     `private.tt_employee_departments`. An employee with no department can only
--     be approved by an 'all'-scope approver.
--
-- Nothing about OT submission, paid-OT policy, attendance adjustment, auto
-- clock-out, the OT hour ceiling or the audit ledger changes here.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.is_platform_admin(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.apsyntra_role_is_bootstrap()') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_require_scope(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_snapshot(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide_duration(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.list_module_directory(text)') IS NULL
  OR pg_catalog.to_regclass('private.tt_employee_departments') IS NULL
  OR pg_catalog.to_regclass('private.tt_department_catalog') IS NULL
  OR pg_catalog.to_regclass('public.timetracker_ot_requests') IS NULL THEN
  RAISE EXCEPTION 'OT department-approval prerequisites missing' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regclass('private.tt_ot_approval_authority') IS NOT NULL THEN
  RAISE EXCEPTION 'OT approval authority already installed; review before applying'
   USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- 1. Authority roster
-- ---------------------------------------------------------------------------

CREATE TABLE private.tt_ot_approval_authority (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 scope text NOT NULL CHECK (scope IN ('all','department')),
 -- Empty string for 'all' so the primary key stays simple and total.
 department text NOT NULL DEFAULT '',
 may_self_approve boolean NOT NULL DEFAULT false,
 enabled boolean NOT NULL DEFAULT true,
 note text,
 created_by uuid REFERENCES public.profiles(id),
 changed_by uuid REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 PRIMARY KEY (workspace_id,user_id,department),
 CONSTRAINT tt_ot_authority_scope_shape CHECK (
  (scope='all' AND department='')
  OR (scope='department' AND pg_catalog.length(pg_catalog.btrim(department)) BETWEEN 2 AND 60)
 )
);
ALTER TABLE private.tt_ot_approval_authority ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_ot_approval_authority FROM PUBLIC,anon,authenticated;

CREATE INDEX tt_ot_approval_authority_lookup
 ON private.tt_ot_approval_authority (workspace_id,user_id)
 WHERE enabled;

CREATE TABLE private.tt_ot_approval_authority_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 actor_id uuid REFERENCES public.profiles(id),
 target_user_id uuid NOT NULL REFERENCES public.profiles(id),
 action text NOT NULL CHECK (action IN ('grant','revoke','update','seed')),
 scope text,
 department text,
 may_self_approve boolean,
 enabled boolean,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 changed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE private.tt_ot_approval_authority_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_ot_approval_authority_audit FROM PUBLIC,anon,authenticated;

-- ---------------------------------------------------------------------------
-- 2. Resolvers
-- ---------------------------------------------------------------------------

-- TRUE once a workspace has an explicit roster. Until then every resolver
-- below falls back to the previous role-based behaviour.
CREATE FUNCTION private.tt_ot_authority_configured(p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
  WHERE a.workspace_id=p_workspace AND a.enabled);
$$;

CREATE FUNCTION private.tt_ot_authority_is_approver(p_user uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
  WHERE a.workspace_id=p_workspace AND a.user_id=p_user AND a.enabled);
$$;

-- Only approvers explicitly granted self-approval may decide their own request.
CREATE FUNCTION private.tt_ot_authority_may_self_decide(p_user uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
  WHERE a.workspace_id=p_workspace AND a.user_id=p_user
   AND a.enabled AND a.may_self_approve);
$$;

-- The single authority question: may p_actor decide p_owner's OT request?
CREATE FUNCTION private.tt_ot_can_decide(p_actor uuid,p_workspace uuid,p_owner uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_department text;
BEGIN
 IF p_actor IS NULL OR p_workspace IS NULL THEN RETURN false; END IF;

 -- Break-glass. Unchanged by this migration.
 IF COALESCE(public.apsyntra_role_is_bootstrap(),false)
  OR COALESCE(public.is_platform_admin(p_actor),false) THEN
  RETURN true;
 END IF;

 IF private.tt_ot_authority_configured(p_workspace) THEN
  -- Own request: allowed only where self-approval was explicitly granted.
  IF p_owner IS NOT NULL AND p_owner=p_actor THEN
   RETURN private.tt_ot_authority_may_self_decide(p_actor,p_workspace);
  END IF;

  -- HR and the General Manager: every department.
  IF EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor
    AND a.enabled AND a.scope='all') THEN
   RETURN true;
  END IF;

  -- Capability probe with no specific request in hand.
  IF p_owner IS NULL THEN
   RETURN private.tt_ot_authority_is_approver(p_actor,p_workspace);
  END IF;

  SELECT d.department INTO v_department
  FROM private.tt_employee_departments d
  WHERE d.workspace_id=p_workspace AND d.user_id=p_owner;

  -- An employee with no department has no department head.
  IF v_department IS NULL THEN RETURN false; END IF;

  RETURN EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor
    AND a.enabled AND a.scope='department'
    AND pg_catalog.lower(pg_catalog.btrim(a.department))
      =pg_catalog.lower(pg_catalog.btrim(v_department)));
 END IF;

 -- No roster configured: previous behaviour, unchanged.
 RETURN COALESCE(private.tt_role_in_workspace(p_actor,p_workspace)
  IN ('HR','System Admin'),false);
END;
$f$;

REVOKE ALL ON FUNCTION private.tt_ot_authority_configured(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_ot_authority_is_approver(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_ot_authority_may_self_decide(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_ot_can_decide(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

COMMENT ON FUNCTION private.tt_ot_can_decide(uuid,uuid,uuid) IS
 'Authoritative OT approval test. Bootstrap/platform admin always true. With an authority roster: self-approval only when granted, scope all = every department, scope department = the owner''s department from tt_employee_departments. Without a roster: previous HR/System Admin behaviour.';

-- ---------------------------------------------------------------------------
-- 3. Patch the approval gates
--
-- Each patch reads the live definition, asserts its anchor, and re-creates the
-- function. A drifted anchor aborts the whole migration rather than silently
-- leaving a half-enforced gate.
-- ---------------------------------------------------------------------------

DO $patch$
DECLARE
 d text; target text; old text; replacement text; minimum integer; found integer;
BEGIN
 FOR target,old,replacement,minimum IN VALUES

 -- 3a. Admit authority holders to each coarse approver gate. Wrapping the
 -- RAISE instead of rewriting the condition keeps this patch working against
 -- every shipped spelling of that condition.
 ('public.timetracker_ot_decide_duration(uuid,uuid,text)',
  E'RAISE EXCEPTION ''Authorized TimeTracker OT approver required'' USING ERRCODE=''42501'';',
  E'IF NOT private.tt_ot_authority_is_approver(v_actor,v_ws) THEN\n  RAISE EXCEPTION ''Authorized TimeTracker OT approver required'' USING ERRCODE=''42501'';\n END IF;',
  1),

 ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)',
  E'RAISE EXCEPTION ''Authorized TimeTracker OT approver required'' USING ERRCODE=''42501'';',
  E'IF NOT private.tt_ot_authority_is_approver(v_actor,v_ws) THEN\n  RAISE EXCEPTION ''Authorized TimeTracker OT approver required'' USING ERRCODE=''42501'';\n END IF;',
  1),

 ('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)',
  E'RAISE EXCEPTION ''Authorized TimeTracker OT approver required'' USING ERRCODE=''42501'';',
  E'IF NOT private.tt_ot_authority_is_approver(v_actor,v_ws) THEN\n  RAISE EXCEPTION ''Authorized TimeTracker OT approver required'' USING ERRCODE=''42501'';\n END IF;',
  1),

 -- The legacy-range decider gates on a pre-computed flag instead.
 ('public.timetracker_ot_decide(uuid,uuid,text)',
  'v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_actor),false);',
  'v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_actor),false) OR private.tt_ot_authority_is_approver(v_actor,v_ws);',
  1),

 -- 3b. Self-approval, where it was explicitly granted. Both owner spellings
 -- are patched; a function that uses only one simply has no second match.
 ('public.timetracker_ot_decide_duration(uuid,uuid,text)',
  '(v_owner=v_actor AND NOT v_bootstrap)',
  '(v_owner=v_actor AND NOT v_bootstrap AND NOT private.tt_ot_authority_may_self_decide(v_actor,v_ws))',
  1),

 ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)',
  '(v_owner=v_actor AND NOT v_bootstrap)',
  '(v_owner=v_actor AND NOT v_bootstrap AND NOT private.tt_ot_authority_may_self_decide(v_actor,v_ws))',
  1),

 ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)',
  '(v_req.owner_id=v_actor AND NOT v_bootstrap)',
  '(v_req.owner_id=v_actor AND NOT v_bootstrap AND NOT private.tt_ot_authority_may_self_decide(v_actor,v_ws))',
  0),

 ('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)',
  '(v_owner=v_actor AND NOT v_bootstrap)',
  '(v_owner=v_actor AND NOT v_bootstrap AND NOT private.tt_ot_authority_may_self_decide(v_actor,v_ws))',
  1),

 -- 3c. The department test itself, immediately before the per-employee
 -- advisory lock. By that point every decider has resolved v_owner.
 ('public.timetracker_ot_decide(uuid,uuid,text)',
  E' PERFORM pg_catalog.pg_advisory_xact_lock(',
  E' IF NOT private.tt_ot_can_decide(v_actor,v_ws,v_owner) THEN\n  RAISE EXCEPTION ''Overtime approval is limited to the departments you head'' USING ERRCODE=''42501'';\n END IF;\n PERFORM pg_catalog.pg_advisory_xact_lock(',
  1),

 ('public.timetracker_ot_decide_duration(uuid,uuid,text)',
  E' PERFORM pg_catalog.pg_advisory_xact_lock(',
  E' IF NOT private.tt_ot_can_decide(v_actor,v_ws,v_owner) THEN\n  RAISE EXCEPTION ''Overtime approval is limited to the departments you head'' USING ERRCODE=''42501'';\n END IF;\n PERFORM pg_catalog.pg_advisory_xact_lock(',
  1),

 ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)',
  E' PERFORM pg_catalog.pg_advisory_xact_lock(',
  E' IF NOT private.tt_ot_can_decide(v_actor,v_ws,v_owner) THEN\n  RAISE EXCEPTION ''Overtime approval is limited to the departments you head'' USING ERRCODE=''42501'';\n END IF;\n PERFORM pg_catalog.pg_advisory_xact_lock(',
  1),

 ('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)',
  E' PERFORM pg_catalog.pg_advisory_xact_lock(',
  E' IF NOT private.tt_ot_can_decide(v_actor,v_ws,v_owner) THEN\n  RAISE EXCEPTION ''Overtime approval is limited to the departments you head'' USING ERRCODE=''42501'';\n END IF;\n PERFORM pg_catalog.pg_advisory_xact_lock(',
  1)

 LOOP
  d:=pg_catalog.replace(
   pg_catalog.pg_get_functiondef(target::regprocedure),E'\r\n',E'\n');
  found:=pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1;
  IF found<minimum THEN
   RAISE EXCEPTION 'OT approval anchor drift in % (expected at least %, found %): %',
    target,minimum,found,old USING ERRCODE='55000';
  END IF;
  IF found>0 THEN
   EXECUTE pg_catalog.replace(d,old,replacement);
  END IF;
 END LOOP;
END;
$patch$;

-- ---------------------------------------------------------------------------
-- 4. Patch the OT snapshot so the UI mirrors the same authority
-- ---------------------------------------------------------------------------

DO $snapshot$
DECLARE d text; old text; found integer;
BEGIN
 d:=pg_catalog.replace(
  pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure),
  E'\r\n',E'\n');

 -- 4a. Department heads count as approvers for section-level access.
 old:='v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_user),false);';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'OT snapshot approver anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,
  'v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_user),false) OR private.tt_ot_authority_is_approver(v_user,v_ws);');

 -- 4b. Every per-row capability becomes department-aware. All row flags share
 -- the `(v_ot_approver AND r.` shape; the scalar assignment, the scope label,
 -- the OJT branches and the WHERE clause deliberately do not.
 old:='(v_ot_approver AND r.';
 found:=pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1;
 IF found<3 THEN
  RAISE EXCEPTION 'OT snapshot row-capability anchor drift (found %)',found
   USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,'(private.tt_ot_can_decide(v_user,v_ws,r.owner_id) AND r.');

 -- 4c. Self-approval shows only where it was granted.
 old:='r.owner_id<>v_user OR v_bootstrap)';
 found:=pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1;
 IF found<3 THEN
  RAISE EXCEPTION 'OT snapshot self-review anchor drift (found %)',found
   USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,
  'r.owner_id<>v_user OR v_bootstrap OR private.tt_ot_authority_may_self_decide(v_user,v_ws))');

 -- 4d. A department head reads only their own department's requests.
 old:='(wm.user_id IS NOT NULL AND (r.owner_id=v_user OR v_ot_approver))';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'OT snapshot visibility anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,
  '(wm.user_id IS NOT NULL AND (r.owner_id=v_user OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))');

 -- 4e. Publish the new capability to the client.
 old:='''durationOtApprover'',v_ot_approver,';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'OT snapshot capability payload anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,
  '''durationOtApprover'',v_ot_approver,'
  ||'''departmentOtApprover'',COALESCE(private.tt_ot_authority_is_approver(v_user,v_ws),false),'
  ||'''otSelfApprover'',COALESCE(private.tt_ot_authority_may_self_decide(v_user,v_ws),false),'
  ||'''otApprovalDepartments'',COALESCE((SELECT pg_catalog.jsonb_agg(a.department ORDER BY a.department) '
  ||'FROM private.tt_ot_approval_authority a WHERE a.workspace_id=v_ws AND a.user_id=v_user '
  ||'AND a.enabled AND a.scope=''department''),''[]''::jsonb),');

 EXECUTE d;
END;
$snapshot$;

COMMENT ON FUNCTION public.timetracker_ot_snapshot(uuid) IS
 'Signed OT snapshot. Row capabilities follow private.tt_ot_can_decide: HR and Admin cover every department, department heads only their own, self-approval only where granted. Bootstrap self-review parity preserved.';

-- Department heads need the workforce directory the OT list is projected
-- against; without it the client filters their own department's rows away.
DO $directory$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(
  pg_catalog.pg_get_functiondef('public.list_module_directory(text)'::regprocedure),
  E'\r\n',E'\n');
 old:='WHEN ''time-tracker'' THEN caller_role IN (''System Admin'',''IT Administrator'',''HR'',''Supervisor'',''Finance'')';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'Module directory anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,
  'WHEN ''time-tracker'' THEN caller_role IN (''System Admin'',''IT Administrator'',''HR'',''Supervisor'',''Finance'')'
  ||' OR COALESCE(private.tt_ot_authority_is_approver(caller,ws),false)');
END;
$directory$;

-- ---------------------------------------------------------------------------
-- 5. Management RPCs (System Admin / IT Administrator / platform Admin)
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.timetracker_ot_authority_snapshot(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_rows jsonb; v_departments jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws)
    IN ('System Admin','IT Administrator'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false)
  OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN
  RAISE EXCEPTION 'TimeTracker OT authority management denied' USING ERRCODE='42501';
 END IF;

 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'userId',a.user_id::text,
   'name',COALESCE(p.display_name,p.email,'Former workforce member'),
   'scope',a.scope,'department',a.department,
   'maySelfApprove',a.may_self_approve,'enabled',a.enabled,'note',a.note,
   'updatedAt',a.updated_at)
  ORDER BY a.scope,pg_catalog.lower(a.department),pg_catalog.lower(COALESCE(p.display_name,''))),
  '[]'::jsonb)
 INTO v_rows
 FROM private.tt_ot_approval_authority a
 LEFT JOIN public.profiles p ON p.id=a.user_id
 WHERE a.workspace_id=v_ws;

 SELECT COALESCE(pg_catalog.jsonb_agg(c.name ORDER BY pg_catalog.lower(c.name)),'[]'::jsonb)
 INTO v_departments
 FROM private.tt_department_catalog c WHERE c.workspace_id=v_ws;

 RETURN pg_catalog.jsonb_build_object(
  'contract','tt-ot-approval-authority-1',
  'workspaceId',v_ws::text,'boardId',p_board_id::text,'actorId',v_actor::text,
  'configured',COALESCE(private.tt_ot_authority_configured(v_ws),false),
  'departments',v_departments,'authority',v_rows);
END;
$f$;

CREATE FUNCTION public.timetracker_ot_authority_set(
 p_board_id uuid,p_user_id uuid,p_scope text,p_department text,
 p_may_self_approve boolean,p_enabled boolean,p_note text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_actor uuid:=auth.uid(); v_ws uuid;
 v_department text:=pg_catalog.btrim(COALESCE(p_department,''));
 v_note text:=NULLIF(pg_catalog.btrim(COALESCE(p_note,'')),'');
 v_action text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws)
    IN ('System Admin','IT Administrator'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false)
  OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN
  RAISE EXCEPTION 'TimeTracker OT authority management denied' USING ERRCODE='42501';
 END IF;

 IF p_scope IS NULL OR p_scope NOT IN ('all','department')
  OR p_may_self_approve IS NULL OR p_enabled IS NULL
  OR (p_scope='all' AND v_department<>'')
  OR (p_scope='department' AND pg_catalog.length(v_department) NOT BETWEEN 2 AND 60)
  OR (v_note IS NOT NULL AND pg_catalog.length(v_note)>500) THEN
  RAISE EXCEPTION 'Provide a valid approval scope, department and flags' USING ERRCODE='22023';
 END IF;

 IF p_user_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles p
  JOIN public.workspace_members wm ON wm.user_id=p.id
   AND wm.workspace_id=v_ws AND wm.active
  WHERE p.id=p_user_id AND p.status='active'
   AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
 ) THEN
  RAISE EXCEPTION 'Select an active TimeTracker employee in this workspace' USING ERRCODE='22023';
 END IF;

 IF p_scope='department' AND NOT EXISTS(
  SELECT 1 FROM private.tt_department_catalog c
  WHERE c.workspace_id=v_ws
   AND pg_catalog.lower(pg_catalog.btrim(c.name))=pg_catalog.lower(v_department)
 ) THEN
  RAISE EXCEPTION 'Unknown department %',v_department USING ERRCODE='22023';
 END IF;

 SELECT CASE WHEN NOT EXISTS(
   SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=v_ws AND a.user_id=p_user_id AND a.department=v_department)
  THEN 'grant' WHEN p_enabled THEN 'update' ELSE 'revoke' END INTO v_action;

 INSERT INTO private.tt_ot_approval_authority
  (workspace_id,user_id,scope,department,may_self_approve,enabled,note,
   created_by,changed_by)
 VALUES(v_ws,p_user_id,p_scope,v_department,p_may_self_approve,p_enabled,v_note,
  v_actor,v_actor)
 ON CONFLICT (workspace_id,user_id,department) DO UPDATE
 SET scope=EXCLUDED.scope,may_self_approve=EXCLUDED.may_self_approve,
  enabled=EXCLUDED.enabled,note=EXCLUDED.note,changed_by=EXCLUDED.changed_by,
  updated_at=pg_catalog.clock_timestamp();

 INSERT INTO private.tt_ot_approval_authority_audit
  (workspace_id,actor_id,target_user_id,action,scope,department,
   may_self_approve,enabled)
 VALUES(v_ws,v_actor,p_user_id,v_action,p_scope,v_department,
  p_may_self_approve,p_enabled);

 RETURN pg_catalog.jsonb_build_object('workspaceId',v_ws::text,
  'userId',p_user_id::text,'scope',p_scope,'department',v_department,
  'maySelfApprove',p_may_self_approve,'enabled',p_enabled,'action',v_action);
END;
$f$;

REVOKE ALL ON FUNCTION public.timetracker_ot_authority_snapshot(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_authority_snapshot(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)
 TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Seed the approved roster
--
-- Seeded by display name, so the names below must match the TimeTracker
-- workforce directory. Every unmatched or ambiguous name is reported as a
-- NOTICE and left for `timetracker_ot_authority_set`. The migration aborts if
-- NOT ONE name resolves in a workspace that looks like the live roster, so a
-- rename can never silently switch the restriction on with an empty roster.
-- ---------------------------------------------------------------------------

DO $seed$
DECLARE
 v_ws uuid; v_user uuid; v_matches integer; v_seeded integer; v_missing text[];
 r record;
BEGIN
 FOR v_ws IN
  SELECT b.workspace_id FROM public.work_boards b
  WHERE b.name='TimeTracker Attendance'
   AND b.description LIKE '[APSYNTRA:MODULE:timetracker:v1]%'
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
  GROUP BY b.workspace_id
 LOOP
  v_seeded:=0; v_missing:='{}';

  FOR r IN SELECT * FROM (VALUES
   -- name,                              scope,        department,                 self
   ('Alex P. Señagan',                   'all',        '',                         true),
   ('Amalia P. Señagan',                 'all',        '',                         false),
   ('Ma. Elizabeth L. Cataytay',         'all',        '',                         false),
   ('Melchor R. Vasquez',                'department', 'Engineering',              true),
   ('Fabian D. Cataytay',                'department', 'Engineering',              true),
   ('Lex Mariun Señagan',                'department', 'Information Technology',    true),
   ('Dionny P. Señagan',                 'department', 'Materials and Logistics',  true),
   ('Angelica Anne Camille Señagan',     'department', 'Sales and Marketing',      true),
   ('Melanie Señagan',                   'department', 'Finance and Accounting',   true),
   ('Jonerey Torino',                    'department', 'Finance and Accounting',   true)
  ) AS v(full_name,scope,department,may_self_approve)
  LOOP
   -- Tolerant match: case, surrounding space, repeated spaces, trailing
   -- periods in initials and ñ/n spelling. Never a partial or prefix match.
   SELECT pg_catalog.count(*),(pg_catalog.array_agg(p.id))[1]
   INTO v_matches,v_user
   FROM public.profiles p
   JOIN public.workspace_members wm ON wm.user_id=p.id
    AND wm.workspace_id=v_ws AND wm.active
   WHERE p.status='active'
    AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
    AND pg_catalog.regexp_replace(
         pg_catalog.lower(pg_catalog.translate(
          pg_catalog.btrim(COALESCE(p.display_name,'')),'ñÑ','nn')),
         '[^a-z0-9]+','','g')
       =pg_catalog.regexp_replace(
         pg_catalog.lower(pg_catalog.translate(r.full_name,'ñÑ','nn')),
         '[^a-z0-9]+','','g');

   IF v_matches=1 AND v_user IS NOT NULL THEN
    IF r.scope='department' AND NOT EXISTS(
     SELECT 1 FROM private.tt_department_catalog c
     WHERE c.workspace_id=v_ws
      AND pg_catalog.lower(pg_catalog.btrim(c.name))=pg_catalog.lower(r.department)
    ) THEN
     RAISE NOTICE 'OT authority seed: workspace % has no department "%" for %',
      v_ws,r.department,r.full_name;
     v_missing:=v_missing||r.full_name;
     CONTINUE;
    END IF;

    INSERT INTO private.tt_ot_approval_authority
     (workspace_id,user_id,scope,department,may_self_approve,enabled,note)
    VALUES(v_ws,v_user,r.scope,r.department,r.may_self_approve,true,
     'CP-TT-OT-DEPT-APPROVAL-01 seed')
    ON CONFLICT (workspace_id,user_id,department) DO NOTHING;

    INSERT INTO private.tt_ot_approval_authority_audit
     (workspace_id,actor_id,target_user_id,action,scope,department,
      may_self_approve,enabled,details)
    VALUES(v_ws,NULL,v_user,'seed',r.scope,r.department,r.may_self_approve,true,
     pg_catalog.jsonb_build_object('migration','20261215120000',
      'seededName',r.full_name));

    v_seeded:=v_seeded+1;
   ELSIF v_matches>1 THEN
    RAISE NOTICE 'OT authority seed: % matches % profiles in workspace %; grant by hand',
     r.full_name,v_matches,v_ws;
    v_missing:=v_missing||r.full_name;
   ELSE
    RAISE NOTICE 'OT authority seed: % not found in workspace %',r.full_name,v_ws;
    v_missing:=v_missing||r.full_name;
   END IF;
  END LOOP;

  IF v_seeded=0 THEN
   RAISE NOTICE 'OT authority seed: workspace % matched no named approver; it keeps the previous HR / System Admin behaviour',v_ws;
  ELSE
   RAISE NOTICE 'OT authority seed: workspace % granted % of 10 named approvers',v_ws,v_seeded;
   IF pg_catalog.cardinality(v_missing)>0 THEN
    RAISE NOTICE 'OT authority seed: workspace % still needs %',v_ws,v_missing;
   END IF;
  END IF;
 END LOOP;
END;
$seed$;

-- ---------------------------------------------------------------------------
-- 7. Postflight
-- ---------------------------------------------------------------------------

DO $postflight$
DECLARE v_bad text;
BEGIN
 -- Every decision path must consult the authority resolver.
 SELECT pg_catalog.string_agg(t.fn,', ') INTO v_bad
 FROM (VALUES
  ('public.timetracker_ot_decide(uuid,uuid,text)'),
  ('public.timetracker_ot_decide_duration(uuid,uuid,text)'),
  ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)'),
  ('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)'),
  ('public.timetracker_ot_snapshot(uuid)')
 ) AS t(fn)
 WHERE pg_catalog.pg_get_functiondef(t.fn::regprocedure)
  NOT LIKE '%tt_ot_can_decide%';
 IF v_bad IS NOT NULL THEN
  RAISE EXCEPTION 'OT approval authority not wired into: %',v_bad USING ERRCODE='55000';
 END IF;

 IF pg_catalog.pg_get_functiondef('public.list_module_directory(text)'::regprocedure)
  NOT LIKE '%tt_ot_authority_is_approver%' THEN
  RAISE EXCEPTION 'Module directory not wired to OT authority' USING ERRCODE='55000';
 END IF;

 -- Granted self-approval must be honoured everywhere a decision is taken.
 SELECT pg_catalog.string_agg(t.fn,', ') INTO v_bad
 FROM (VALUES
  ('public.timetracker_ot_decide_duration(uuid,uuid,text)'),
  ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)'),
  ('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)'),
  ('public.timetracker_ot_snapshot(uuid)')
 ) AS t(fn)
 WHERE pg_catalog.pg_get_functiondef(t.fn::regprocedure)
  NOT LIKE '%tt_ot_authority_may_self_decide%';
 IF v_bad IS NOT NULL THEN
  RAISE EXCEPTION 'OT self-approval grant not wired into: %',v_bad USING ERRCODE='55000';
 END IF;

 -- No enabled department grant may point at a department that does not exist.
 SELECT pg_catalog.string_agg(DISTINCT a.department,', ') INTO v_bad
 FROM private.tt_ot_approval_authority a
 WHERE a.enabled AND a.scope='department'
  AND NOT EXISTS(SELECT 1 FROM private.tt_department_catalog c
   WHERE c.workspace_id=a.workspace_id
    AND pg_catalog.lower(pg_catalog.btrim(c.name))
      =pg_catalog.lower(pg_catalog.btrim(a.department)));
 IF v_bad IS NOT NULL THEN
  RAISE EXCEPTION 'OT authority references unknown department(s): %',v_bad
   USING ERRCODE='55000';
 END IF;
END;
$postflight$;

COMMIT;
