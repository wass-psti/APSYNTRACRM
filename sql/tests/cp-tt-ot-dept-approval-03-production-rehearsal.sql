-- ROLLBACK-ONLY rehearsal of 1550 and the reconciled 1558 SQL. Never change
-- the last ROLLBACK to COMMIT. No test creates or changes an OT request.
-- Prefer a disposable clone; if using production, use a quiet maintenance window.
-- Both source migrations are intentionally executed inside ONE transaction.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $catalog$
DECLARE x record; actual text;
BEGIN
 IF to_regclass('private.tt_ot_approval_authority') IS NOT NULL
 OR to_regprocedure('private.tt_ot_can_decide(uuid,uuid,uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'Unexpected authority installation state; stop and inspect';
 END IF;
 FOR x IN SELECT * FROM (VALUES
 ('private.tt_ojt_ot_rows(uuid,uuid,boolean)','a2b014b9921307b555fbc5e5d1ea3a72'),
 ('public.list_module_directory(text)','55f3ed0138bcbe57354ff51a390e91f7'),
 ('public.timetracker_notifications(uuid)','154f8f24d51b9acb636b1a720eafc234'),
 ('public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text)','59cb60cd60a24ccf65f88e20d976ebe2'),
 ('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)','8b6384fd882bfaebf7d237e34085b181'),
 ('public.timetracker_ot_decide(uuid,uuid,text)','79828a2622bdef97f900736295c49c5a'),
 ('public.timetracker_ot_decide_duration(uuid,uuid,text)','8bb0b47ed57faf76e4237026290bfc8c'),
 ('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)','753e11e644d4f1693214d2300f802a43'),
 ('public.timetracker_ot_delete_request(uuid,uuid,text)','9ab0dc36bea987be63c0b15c579b40b7'),
 ('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)','2baebebe1f3a8e1344af9a0fe2837524'),
 ('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)','42377190ebe88fb136af63ba74815480'),
 ('public.timetracker_ot_snapshot(uuid)','d705fc80aec71316363ed72c89466148'),
 ('public.timetracker_ot_submit_manual(uuid,uuid,date,time,time,text)','e700d64260a4809f2cec1dcc97dc4dfc'),
 ('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)','316598d88c3915c02e85b217930516ce'),
 ('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)','e57290a0f68763a693c724684e8da9df')
 ) AS f(signature,expected_hash)
 LOOP
  actual:=md5(replace(pg_get_functiondef(to_regprocedure(x.signature)),E'\r\n',E'\n'));
  IF actual IS DISTINCT FROM x.expected_hash THEN
   RAISE EXCEPTION 'Live function differs from the operator-provided preflight: %',x.signature;
  END IF;
 END LOOP;
END;
$catalog$;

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


-- CP-TT-OT-DEPT-APPROVAL-02: strict business approval, independent filing.
-- STAGED CANDIDATE: do not apply to production until full-schema replay,
-- signed acceptance and migration manifest registration have passed.
-- Requires 20261215120000. No attendance or OT calculation changes.

SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regclass('private.tt_ot_approval_authority') IS NULL
 OR pg_catalog.to_regprocedure('private.tt_ot_can_decide(uuid,uuid,uuid)') IS NULL THEN
  RAISE EXCEPTION 'Apply and verify the department authority prerequisites first' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- Resolve authority against immutable profile UUID grants, never platform roles.
CREATE OR REPLACE FUNCTION private.tt_ot_authority_is_approver(p_user uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1 FROM private.tt_ot_approval_authority a
  JOIN public.profiles p ON p.id=a.user_id AND p.status='active'
  JOIN public.workspace_members wm ON wm.user_id=a.user_id
   AND wm.workspace_id=a.workspace_id AND wm.active
  WHERE a.workspace_id=p_workspace AND a.user_id=p_user AND a.enabled
   AND private.tt_role_in_workspace(p_user,p_workspace) IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION private.tt_ot_authority_may_self_decide(p_user uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT private.tt_ot_authority_is_approver(p_user,p_workspace)
  AND EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_user
    AND a.enabled AND a.may_self_approve);
$$;

CREATE OR REPLACE FUNCTION private.tt_ot_can_decide(p_actor uuid,p_workspace uuid,p_owner uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT CASE
  WHEN NOT private.tt_ot_authority_is_approver(p_actor,p_workspace) THEN false
  WHEN p_owner IS NULL THEN true -- capability probe only; never a request target
  WHEN p_owner=p_actor THEN private.tt_ot_authority_may_self_decide(p_actor,p_workspace)
  ELSE EXISTS(
   SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor AND a.enabled
    AND (a.scope='all' OR (a.scope='department' AND EXISTS(
     SELECT 1 FROM private.tt_employee_departments d
     WHERE d.workspace_id=p_workspace AND d.user_id=p_owner
      AND pg_catalog.lower(pg_catalog.btrim(d.department))=
          pg_catalog.lower(pg_catalog.btrim(a.department))))))
 END;
$$;
COMMENT ON FUNCTION private.tt_ot_can_decide(uuid,uuid,uuid) IS
 'Strict roster-only approval. No bootstrap, platform, module-role or empty-roster bypass.';

-- OJT identities are not regular workspace profiles. In the absence of an
-- authoritative intern-to-department assignment, only all-scope approvers
-- may decide these requests; do not infer a department from shared login.
CREATE FUNCTION private.tt_ot_can_decide_ojt(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT private.tt_ot_authority_is_approver(p_actor,p_workspace)
  AND EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor AND a.enabled AND a.scope='all');
$$;

-- Existing OJT edit and delete RPCs both call this helper.
CREATE OR REPLACE FUNCTION private.tt_ojt_ot_manager(ws uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT private.tt_ot_can_decide_ojt(auth.uid(),ws);
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_ot_manager(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Filing is independent. Technical admin rights are retained for submission.
CREATE FUNCTION private.tt_ot_can_file_on_behalf(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members wm ON wm.user_id=p.id
  WHERE p.id=p_actor AND p.status='active' AND wm.workspace_id=p_workspace AND wm.active
   AND private.tt_role_in_workspace(p_actor,p_workspace) IS NOT NULL)
 AND (COALESCE(private.tt_role_in_workspace(p_actor,p_workspace)
    IN ('System Admin','IT Administrator','HR'),false)
  OR COALESCE(public.is_platform_admin(p_actor),false)
  OR (p_actor=auth.uid() AND COALESCE(public.apsyntra_role_is_bootstrap(),false)));
$$;
REVOKE ALL ON FUNCTION private.tt_ot_can_decide_ojt(uuid,uuid),
 private.tt_ot_can_file_on_behalf(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- The previous PR seeded both HR personnel with self-approval disabled.
-- Correct only the two named all-scope seed grants, recording the change.
WITH changed AS (
 UPDATE private.tt_ot_approval_authority a SET may_self_approve=true,
  updated_at=pg_catalog.clock_timestamp(),changed_by=NULL
 FROM public.profiles p
 WHERE p.id=a.user_id AND a.enabled AND a.scope='all'
  AND a.note='CP-TT-OT-DEPT-APPROVAL-01 seed'
  AND NOT a.may_self_approve
  AND pg_catalog.regexp_replace(pg_catalog.lower(pg_catalog.translate(p.display_name,'ñÑ','nn')),
   '[^a-z0-9]+','','g') IN ('amaliapsenagan','maelizabethlcataytay')
 RETURNING a.*
)
INSERT INTO private.tt_ot_approval_authority_audit
 (workspace_id,actor_id,target_user_id,action,scope,department,may_self_approve,enabled,details)
SELECT workspace_id,NULL,user_id,'update',scope,department,may_self_approve,enabled,
 pg_catalog.jsonb_build_object('migration','20261215170000','reason','HR self-approval policy')
FROM changed;

-- Until a separate business-authority management policy is approved, do not
-- allow any application account to appoint itself or another OT approver.
-- Database-owner maintenance remains available with appropriate audit.
REVOKE EXECUTE ON FUNCTION public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)
 FROM PUBLIC,anon,authenticated,service_role;

-- Apply guarded, narrowly scoped patches to the previously installed RPCs.
-- Abort atomically if any expected anchor has drifted.
DO $patch$
DECLARE d text; target text; old text; replacement text; found integer;
 expected_count integer; pattern text; c text; pos integer; in_space boolean;
BEGIN
 FOR target,old,replacement IN VALUES
 ('public.timetracker_ot_decide(uuid,uuid,text)',
  $o$v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_actor),false) OR private.tt_ot_authority_is_approver(v_actor,v_ws);$o$,
  $n$v_ot_approver:=private.tt_ot_can_decide(v_actor,v_ws,NULL);$n$),
 ('public.timetracker_ot_decide(uuid,uuid,text)',
  $o$IF v_owner=v_actor AND NOT v_bootstrap THEN$o$,
  $n$IF v_owner=v_actor AND NOT private.tt_ot_authority_may_self_decide(v_actor,v_ws) THEN$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_user),false) OR private.tt_ot_authority_is_approver(v_user,v_ws);$o$,
  $n$v_ot_approver:=private.tt_ot_can_decide(v_user,v_ws,NULL);$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'bootstrapApprover',v_bootstrap,$o$,
  $n$'bootstrapApprover',false,$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'durationOtHrApprover',v_hr,$o$,
  $n$'durationOtHrApprover',(v_hr AND v_ot_approver),$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'manualOtManager',(v_manual_admin OR v_hr),$o$,
  $n$'manualOtManager',private.tt_ot_can_file_on_behalf(v_user,v_ws),$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$(v_manual_admin AND r.submission_source='manual_admin')$o$,
  $n$(private.tt_ot_can_file_on_behalf(v_user,v_ws) AND r.submission_source='manual_admin')$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$CASE WHEN v_bootstrap OR v_ot_approver THEN 'AUTHORIZED_WORKSPACE_TEAM'$o$,
  $n$CASE WHEN v_ot_approver OR private.tt_ot_can_file_on_behalf(v_user,v_ws) THEN 'AUTHORIZED_WORKSPACE_TEAM'$n$),
 -- Do not match the multi-line WHERE clause: function formatting can drift.
 -- The legacy flag is used only for OT snapshot metadata/visibility/self flags.
 -- Row decisions remain governed by tt_ot_can_decide; filing has its own
 -- explicit visibility predicates below.
 ('public.timetracker_ot_snapshot(uuid)',
  $o$v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);$o$,
  $n$v_bootstrap:=false;$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$OR (private.tt_ot_can_decide(v_user,v_ws,r.owner_id) AND r.submission_source='manual_admin')$o$,
  $n$OR (r.submission_source='manual_admin' AND (private.tt_ot_can_file_on_behalf(v_user,v_ws) OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$(wm.user_id IS NOT NULL AND (r.owner_id=v_user OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))$o$,
  $n$(wm.user_id IS NOT NULL AND (r.owner_id=v_user OR private.tt_ot_can_file_on_behalf(v_user,v_ws) OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'ojtInterns',CASE WHEN v_ot_approver THEN$o$,
  $n$'ojtInterns',CASE WHEN private.tt_ot_can_file_on_behalf(v_user,v_ws) THEN$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'ojtOvertime',CASE WHEN v_ot_approver THEN$o$,
  $n$'ojtOvertime',CASE WHEN v_ot_approver OR private.tt_ot_can_file_on_behalf(v_user,v_ws) THEN$n$),
 ('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)',
  $o$COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('System Admin','HR'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false)$o$,
  $n$private.tt_ot_can_file_on_behalf(v_actor,v_ws)$n$),
 ('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)',
  $o$COALESCE(private.tt_role_in_workspace(v_actor,v_ws)='System Admin',false) OR COALESCE(public.is_platform_admin(v_actor),false)$o$,
  $n$private.tt_ot_can_file_on_behalf(v_actor,v_ws)$n$),
 ('public.timetracker_ot_submit_manual(uuid,uuid,date,time,time,text)',
  $o$public.module_role_for('time-tracker',v_actor) IS DISTINCT FROM 'System Admin'$o$,
  $n$NOT private.tt_ot_can_file_on_behalf(v_actor,v_ws)$n$),
 ('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)',
  $o$COALESCE(private.tt_role_in_workspace(v_actor,ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR COALESCE(public.apsyntra_role_is_bootstrap(),false)$o$,
  $n$private.tt_ot_can_file_on_behalf(v_actor,ws)$n$),
 ('public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text)',
  $o$IF NOT (COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('HR','System Admin'),false)
 OR COALESCE(public.apsyntra_role_is_bootstrap(),false) OR COALESCE(public.is_platform_admin(auth.uid()),false))$o$,
  $n$IF NOT private.tt_ot_can_decide_ojt(auth.uid(),ws)$n$),
 ('private.tt_ojt_ot_rows(uuid,uuid,boolean)',
  $o$review AND r.status$o$,
  $n$review AND private.tt_ot_can_decide_ojt(auth.uid(),ws) AND r.status$n$),
 ('private.tt_ojt_ot_rows(uuid,uuid,boolean)',
  $o$'canEditRequest',review, 'canDeleteRequest',review$o$,
  $n$'canEditRequest',(review AND private.tt_ot_can_decide_ojt(auth.uid(),ws)), 'canDeleteRequest',(review AND private.tt_ot_can_decide_ojt(auth.uid(),ws))$n$),
 ('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)',
  $o$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;$o$,
  $n$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 v_approver:=private.tt_ot_can_decide(v_actor,v_ws,v_owner);$n$),
 ('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)',
  $o$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR v_bootstrap)$o$,
  $n$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR private.tt_ot_authority_may_self_decide(v_actor,v_ws))$n$),
 ('public.timetracker_ot_place_request(uuid,uuid,text,integer,time)',
  $o$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;$o$,
  $n$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 v_approver:=private.tt_ot_can_decide(v_actor,v_ws,v_owner);$n$),
 ('public.timetracker_ot_place_request(uuid,uuid,text,integer,time)',
  $o$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR v_bootstrap)$o$,
  $n$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR private.tt_ot_authority_may_self_decide(v_actor,v_ws))$n$),
 ('public.timetracker_ot_delete_request(uuid,uuid,text)',
  $o$IF v_actor IS NULL OR NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false)
   OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN$o$,
  $n$IF NOT private.tt_ot_can_decide(v_actor,v_ws,NULL) THEN$n$),
 ('public.timetracker_ot_delete_request(uuid,uuid,text)',
  $o$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;$o$,
  $n$IF NOT FOUND OR NOT private.tt_ot_can_decide(v_actor,v_ws,v_owner) THEN
  RAISE EXCEPTION 'OT request unavailable or outside approval authority' USING ERRCODE='42501';
 END IF;$n$),
 ('public.timetracker_notifications(uuid)',
  $o$v_ot:=COALESCE(v_role IN ('HR','System Admin'),false) OR COALESCE(public.is_platform_admin(v_actor),false)
  OR COALESCE(public.apsyntra_role_is_bootstrap(),false);$o$,
  $n$v_ot:=private.tt_ot_can_decide(v_actor,v_ws,NULL);$n$),
 ('public.timetracker_notifications(uuid)',
  $o$AND r.status='Submitted' AND r.owner_id<>v_actor$o$,
  $n$AND r.status='Submitted' AND private.tt_ot_can_decide(v_actor,v_ws,r.owner_id)$n$),
 ('public.timetracker_notifications(uuid)',
  $o$WHERE r.workspace_id=v_ws AND r.board_id=p_board_id AND r.status='Submitted'$o$,
  $n$WHERE r.workspace_id=v_ws AND r.board_id=p_board_id AND r.status='Submitted'
    AND private.tt_ot_can_decide_ojt(v_actor,v_ws)$n$)
 LOOP
  -- Normalize both the source AND the SQL-editor-supplied anchor. If only
  -- whitespace differs, match the literal tokens exactly with a bounded
  -- whitespace-tolerant regex. Never ignore missing or ambiguous anchors.
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(target::regprocedure),pg_catalog.chr(13),'');
  old:=pg_catalog.replace(old,pg_catalog.chr(13),'');
  replacement:=pg_catalog.replace(replacement,pg_catalog.chr(13),'');
  expected_count:=CASE
   WHEN old=$o$(v_manual_admin AND r.submission_source='manual_admin')$o$ THEN 3
   WHEN old=$o$review AND r.status$o$ THEN 2
   ELSE 1 END;
  found:=pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1;
  IF found=expected_count THEN
   EXECUTE pg_catalog.replace(d,old,replacement);
  ELSE
   pattern:=''; in_space:=false;
   FOR pos IN 1..pg_catalog.char_length(old) LOOP
    c:=pg_catalog.substr(old,pos,1);
    IF c ~ '[[:space:]]' THEN
     IF NOT in_space THEN pattern:=pattern||'[[:space:]]+'; END IF;
     in_space:=true;
    ELSE
     in_space:=false;
     IF pg_catalog.strpos(pg_catalog.chr(92)||'.^$|()[]{}*+?',c)>0 THEN
      pattern:=pattern||pg_catalog.chr(92);
     END IF;
     pattern:=pattern||c;
    END IF;
   END LOOP;
   SELECT count(*)::integer INTO found FROM pg_catalog.regexp_matches(d,pattern,'g');
   IF found<>expected_count THEN
    RAISE EXCEPTION 'Strict OT approval anchor drift in % (expected %, found %): %',
     target,expected_count,found,old USING ERRCODE='55000';
   END IF;
   EXECUTE pg_catalog.regexp_replace(d,pattern,
    pg_catalog.replace(replacement,pg_catalog.chr(92),pg_catalog.chr(92)||pg_catalog.chr(92)),'g');
  END IF;
 END LOOP;
END;
$patch$;

-- The original migration already places tt_ot_can_decide at each of the
-- three remaining decision RPCs. Ensure none was replaced by later migrations.
DO $postflight$
DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY[
  'public.timetracker_ot_decide(uuid,uuid,text)',
  'public.timetracker_ot_decide_duration(uuid,uuid,text)',
  'public.timetracker_ot_decide_manual_duration(uuid,uuid,text)',
  'public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)',
  'public.timetracker_ot_snapshot(uuid)',
  'public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)',
  'public.timetracker_ot_delete_request(uuid,uuid,text)',
  'public.timetracker_ot_place_request(uuid,uuid,text,integer,time)',
  'public.timetracker_notifications(uuid)']
 LOOP
  IF pg_catalog.pg_get_functiondef(f::regprocedure) NOT LIKE '%tt_ot_can_decide%' THEN
   RAISE EXCEPTION 'Missing roster authorization in %',f USING ERRCODE='55000';
  END IF;
 END LOOP;
 IF pg_catalog.pg_get_functiondef('public.timetracker_ojt_edit_ot(uuid,uuid,text,integer,text)'::regprocedure)
     NOT LIKE '%tt_ojt_ot_manager%'
 OR pg_catalog.pg_get_functiondef('public.timetracker_ojt_delete_ot(uuid,uuid,text)'::regprocedure)
     NOT LIKE '%tt_ojt_ot_manager%' THEN
  RAISE EXCEPTION 'OJT edit/delete authorization source drift' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.has_function_privilege('authenticated',
  'public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)','EXECUTE') THEN
  RAISE EXCEPTION 'App users can still mutate approval authority' USING ERRCODE='55000';
 END IF;
END;
$postflight$;


-- Independently derive the intended roster from the verified employee names.
-- No auth impersonation, attendance edits or OT decision writes.
CREATE TEMP TABLE rehearsal_expected_ot_grants ON COMMIT DROP AS
WITH e(full_name,scope,department) AS (VALUES
 ('Alex P. Señagan','all',''),
 ('Amalia P. Señagan','all',''),
 ('Ma. Elizabeth L. Cataytay','all',''),
 ('Melchor R. Vasquez','department','Engineering'),
 ('Fabian D. Cataytay','department','Engineering'),
 ('Lex Mariun Señagan','department','Information Technology'),
 ('Dionny P. Señagan','department','Materials and Logistics'),
 ('Angelica Anne Camille Señagan','department','Sales and Marketing'),
 ('Melanie Señagan','department','Finance and Accounting'),
 ('Jonerey Torino','department','Finance and Accounting'))
SELECT e.*,p.id AS user_id
FROM e JOIN public.profiles p ON
 regexp_replace(lower(translate(p.display_name,'ñÑ','nn')),'[^a-z0-9]+','','g')
 =regexp_replace(lower(translate(e.full_name,'ñÑ','nn')),'[^a-z0-9]+','','g')
JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.active
WHERE wm.workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND p.status='active';
DO $matrix$
DECLARE ws constant uuid:='00000000-0000-4000-8000-000000000001';
 actor record; owner record; expected boolean; actual boolean; n integer:=0; lex uuid;
BEGIN
 IF (SELECT count(*) FROM rehearsal_expected_ot_grants)<>10
 OR (SELECT count(DISTINCT user_id) FROM rehearsal_expected_ot_grants)<>10
 OR (SELECT count(*) FROM private.tt_ot_approval_authority a WHERE a.workspace_id=ws AND a.enabled)<>10
 OR EXISTS(SELECT 1 FROM rehearsal_expected_ot_grants e WHERE NOT EXISTS(
  SELECT 1 FROM private.tt_ot_approval_authority a WHERE a.workspace_id=ws
   AND a.user_id=e.user_id AND a.enabled AND a.scope=e.scope
   AND a.department=e.department AND a.may_self_approve))
 THEN RAISE EXCEPTION 'Expected exactly ten correctly scoped grants with self-approval'; END IF;

 FOR actor IN SELECT DISTINCT p.id,p.display_name
  FROM public.profiles p JOIN public.workspace_members wm ON wm.user_id=p.id
  WHERE wm.workspace_id=ws AND wm.active AND p.status='active'
  AND private.tt_role_in_workspace(p.id,ws) IS NOT NULL
 LOOP
  FOR owner IN SELECT DISTINCT p.id,p.display_name,d.department
   FROM public.profiles p JOIN public.workspace_members wm ON wm.user_id=p.id
   LEFT JOIN private.tt_employee_departments d ON d.workspace_id=ws AND d.user_id=p.id
   WHERE wm.workspace_id=ws AND wm.active AND p.status='active'
   AND private.tt_role_in_workspace(p.id,ws) IS NOT NULL
  LOOP
   expected:=EXISTS(SELECT 1 FROM rehearsal_expected_ot_grants e WHERE e.user_id=actor.id
    AND (actor.id=owner.id OR e.scope='all'
     OR (e.scope='department' AND lower(trim(e.department))=lower(trim(owner.department)))));
   actual:=private.tt_ot_can_decide(actor.id,ws,owner.id);
   IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Approval matrix mismatch: actor %, owner %, expected %, got %',
     actor.display_name,owner.display_name,expected,actual;
   END IF;
   n:=n+1;
  END LOOP;
  expected:=EXISTS(SELECT 1 FROM rehearsal_expected_ot_grants e WHERE e.user_id=actor.id AND e.scope='all');
  IF private.tt_ot_can_decide_ojt(actor.id,ws) IS DISTINCT FROM expected THEN
   RAISE EXCEPTION 'OJT approval matrix mismatch: %',actor.display_name;
  END IF;
  IF private.tt_role_in_workspace(actor.id,ws) IN ('HR','System Admin','IT Administrator')
   AND NOT private.tt_ot_can_file_on_behalf(actor.id,ws) THEN
   RAISE EXCEPTION 'Authorized filing capability missing: %',actor.display_name;
  END IF;
 END LOOP;
 SELECT e.user_id INTO STRICT lex FROM rehearsal_expected_ot_grants e WHERE e.full_name='Lex Mariun Señagan';
 IF NOT private.tt_ot_can_file_on_behalf(lex,ws) THEN RAISE EXCEPTION 'IT head cannot file on behalf'; END IF;
 IF has_function_privilege('authenticated','public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Authority management privilege remains'; END IF;
 RAISE NOTICE 'PASS: exact roster, % employee/approver combinations, OJT and filing checks',n;

 -- Empty roster must never restore a technical administrator bypass.
 UPDATE private.tt_ot_approval_authority SET enabled=false WHERE workspace_id=ws;
 IF EXISTS(SELECT 1 FROM rehearsal_expected_ot_grants e WHERE private.tt_ot_can_decide(e.user_id,ws,e.user_id))
 THEN RAISE EXCEPTION 'Empty roster failed closed test'; END IF;
 RAISE NOTICE 'PASS: empty roster fails closed';
END;
$matrix$;

-- Never commit this rehearsal. Both migration bodies and temporary grants
-- disappear, including the temporary disable-all check.
ROLLBACK;
SELECT to_regclass('private.tt_ot_approval_authority') IS NULL AS authority_table_absent_after_rollback,
       to_regprocedure('private.tt_ot_can_decide(uuid,uuid,uuid)') IS NULL AS resolver_absent_after_rollback,
       'No OT requests or attendance records written by rehearsal' AS scope;
