-- CP-02D disposable PostgreSQL 17 acceptance. Never run on production.
-- Existing Toolbox fixture and source migration are loaded by the workflow.
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
END $roles$;

CREATE TABLE public.fueltrans_memberships(
 workspace_id uuid NOT NULL,user_id uuid NOT NULL,
 role text NOT NULL CHECK(role IN ('admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support',
 'call_center_specialist','unioil','aramco','rephil','petron','viewer')),
 client_code text,enabled boolean NOT NULL DEFAULT true,assigned_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','suspended','pending')),
 CHECK(role NOT IN ('unioil','aramco','rephil','petron') OR client_code IS NOT NULL),
 PRIMARY KEY(workspace_id,user_id));

-- Narrow fixtures for the two deployed domain-authority functions. The test
-- varies both independently; it does not claim to certify production RLS.
CREATE SCHEMA private;
CREATE FUNCTION private.fueltrans_current_role(uuid) RETURNS text LANGUAGE sql STABLE
 AS $$ SELECT current_setting('cp_test.fueltrans_role',true) $$;
CREATE FUNCTION private.fueltrans_crm_access(uuid,text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT $2='manage' AND current_setting('cp_test.fueltrans_manage',true)='yes' $$;

-- Load the existing FuelTrans snapshot and setter, including its exact-target correction.
CREATE FUNCTION public.is_platform_admin(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
\ir ../../supabase/migrations/20261117160134_cp_urm_fueltrans_activate01_workspace_role_rpcs.sql
\ir ../../supabase/migrations/20261118040000_cp_urm_fueltrans_nonbootstrap_admin_target.sql
\ir ../cp-native-access-split-02d-domain-contract-candidate.sql

DO $accept$
DECLARE
 w1 uuid:='11111111-1111-4111-8111-111111111111';
 w2 uuid:='22222222-2222-4222-8222-222222222222';
 actor uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 target uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 protected_target uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 rev timestamptz;r jsonb;old_rev timestamptz;old_shadow timestamptz;
 expected_status text;expected_enabled boolean;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,false);
 IF public.apsyntra_role_user_management_snapshot(w1)->>'nativeRoleOnlyContract' IS DISTINCT FROM 'cp-native-access-split-02d-v1'
 THEN RAISE EXCEPTION 'Toolbox capability marker missing'; END IF;
 IF public.apsyntra_role_fueltrans_workspace_snapshot(w1)->>'separatedContract' IS DISTINCT FROM 'cp-native-access-split-02d-v1'
 THEN RAISE EXCEPTION 'FuelTrans capability marker missing'; END IF;
 -- Existing Toolbox test left target active, role supervisor. Revoke via deployed
 -- central writer, then edit disabled role through the new isolated candidate.
 SELECT updated_at INTO old_shadow FROM public.module_role_assignments WHERE user_id=target AND module_id='toolbox-issues';
 SELECT updated_at INTO rev FROM public.toolbox_issues_memberships WHERE workspace_id=w1 AND user_id=target;
 r:=public.apsyntra_role_manage_user_access(w1,target,'module','toolbox-issues','supervisor',false,rev);
 rev:=(r->>'currentRevision')::timestamptz;old_rev:=rev;
 r:=public.apsyntra_role_toolbox_role_only_set(w1,target,'employee',rev);
 IF r#>>'{after,role}'<>'employee' OR r#>>'{after,enabled}'<>'false' THEN RAISE EXCEPTION 'Disabled Toolbox role-only failed'; END IF;
 rev:=(r->>'currentRevision')::timestamptz;
 IF NOT EXISTS(SELECT 1 FROM public.toolbox_issues_memberships WHERE workspace_id=w1 AND user_id=target AND role='employee' AND NOT enabled) THEN RAISE EXCEPTION 'Toolbox source readback mismatch'; END IF;
 BEGIN
  PERFORM public.apsyntra_role_toolbox_role_only_set(w1,target,'viewer',old_rev);
  RAISE EXCEPTION 'Toolbox stale write accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.apsyntra_role_toolbox_role_only_set(w1,target,'employee',rev);
 IF (r->>'currentRevision')::timestamptz IS DISTINCT FROM rev OR r->>'changeId' IS NOT NULL THEN RAISE EXCEPTION 'Toolbox no-op changed revision or audit'; END IF;
 r:=public.apsyntra_role_manage_user_access(w1,target,'module','toolbox-issues','employee',true,rev);
 IF r#>>'{after,enabled}'<>'true' OR r#>>'{after,role}'<>'employee' THEN RAISE EXCEPTION 'Toolbox restore lost edited role'; END IF;
 IF (SELECT updated_at FROM public.module_role_assignments WHERE user_id=target AND module_id='toolbox-issues') IS DISTINCT FROM old_shadow THEN RAISE EXCEPTION 'Toolbox global shadow changed'; END IF;
 BEGIN
  PERFORM public.apsyntra_role_toolbox_role_only_set(w2,target,'viewer',NULL);
  RAISE EXCEPTION 'Toolbox wrong workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_role_toolbox_role_only_set(w1,protected_target,'viewer',NULL);
  RAISE EXCEPTION 'Toolbox protected target accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_role_toolbox_role_only_set(w1,target,NULL,NULL);
  RAISE EXCEPTION 'Toolbox null role accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 RAISE NOTICE 'PASS Toolbox disabled edit, restore, revision, no-op, isolation, protected target and shadow retention';

 -- Exercise role-only updates for every lifecycle status with both raw flags.
 INSERT INTO public.fueltrans_memberships(workspace_id,user_id,role,enabled,status) VALUES(w1,target,'viewer',false,'pending');
 INSERT INTO public.fueltrans_memberships(workspace_id,user_id,role,enabled,status) VALUES(w2,target,'viewer',true,'active');
 FOREACH expected_status IN ARRAY ARRAY['active','inactive','pending','suspended'] LOOP
  FOREACH expected_enabled IN ARRAY ARRAY[true,false] LOOP
   UPDATE public.fueltrans_memberships SET role='viewer',enabled=expected_enabled,status=expected_status,updated_at=clock_timestamp()
   WHERE workspace_id=w1 AND user_id=target RETURNING updated_at INTO rev;
   r:=public.apsyntra_role_fueltrans_separated_set(w1,target,'role','local_l2_support',NULL,rev);
   IF NOT EXISTS(SELECT 1 FROM public.fueltrans_memberships WHERE workspace_id=w1 AND user_id=target
    AND role='local_l2_support' AND enabled=expected_enabled AND status=expected_status AND client_code IS NULL)
   THEN RAISE EXCEPTION 'FuelTrans ordinary role-only lost status or enabled flag: %, %',expected_status,expected_enabled; END IF;
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.apsyntra_role_fueltrans_workspace_snapshot(w1)->'assignments') a
    WHERE a->>'userId'=target::text AND (a->>'rawEnabled')::boolean=expected_enabled
     AND a->>'status'=expected_status AND (a->>'enabled')::boolean=(expected_enabled AND expected_status='active'))
   THEN RAISE EXCEPTION 'FuelTrans snapshot raw state mismatch'; END IF;
  END LOOP;
 END LOOP;
 RAISE NOTICE 'PASS FuelTrans ordinary role-only raw status/enabled preservation (8 combinations)';

 -- Client access changes may never rewrite the client code or role.
 UPDATE public.fueltrans_memberships SET role='unioil',client_code='UNIOIL',enabled=true,status='active',updated_at=clock_timestamp()
 WHERE workspace_id=w1 AND user_id=target RETURNING updated_at INTO rev;
 PERFORM set_config('cp_test.fueltrans_role','viewer',false);
 PERFORM set_config('cp_test.fueltrans_manage','yes',false);
 IF public.apsyntra_role_fueltrans_workspace_snapshot(w1)->>'clientAccessAvailable' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'FuelTrans unauthorized capability advertised'; END IF;
 BEGIN
  PERFORM public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,false,rev);
  RAISE EXCEPTION 'FuelTrans non-domain-admin access accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('cp_test.fueltrans_role','admin',false);
 PERFORM set_config('cp_test.fueltrans_manage','no',false);
 BEGIN
  PERFORM public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,false,rev);
  RAISE EXCEPTION 'FuelTrans board-manage missing accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('cp_test.fueltrans_manage','yes',false);
 IF public.apsyntra_role_fueltrans_workspace_snapshot(w1)->>'clientAccessAvailable' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'FuelTrans existing domain authority capability not advertised'; END IF;
 old_rev:=rev;
 r:=public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,false,rev);
 rev:=(r->>'currentRevision')::timestamptz;
 IF r#>>'{after,role}'<>'unioil' OR r#>>'{after,clientCode}'<>'UNIOIL' OR r#>>'{after,enabled}'<>'false'
 THEN RAISE EXCEPTION 'FuelTrans client revoke lost metadata'; END IF;
 BEGIN
  PERFORM public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,true,old_rev);
  RAISE EXCEPTION 'FuelTrans stale restore accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,true,rev);
 rev:=(r->>'currentRevision')::timestamptz;
 IF NOT EXISTS(SELECT 1 FROM public.fueltrans_memberships WHERE workspace_id=w1 AND user_id=target
  AND role='unioil' AND client_code='UNIOIL' AND enabled AND status='active') THEN RAISE EXCEPTION 'FuelTrans restore failed'; END IF;
 BEGIN
  PERFORM public.apsyntra_role_fueltrans_separated_set(w1,target,'role','viewer',NULL,rev);
  RAISE EXCEPTION 'FuelTrans client role silently overwritten';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.fueltrans_memberships SET enabled=false,status='suspended',updated_at=clock_timestamp()
 WHERE workspace_id=w1 AND user_id=target RETURNING updated_at INTO rev;
 BEGIN
  PERFORM public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,true,rev);
  RAISE EXCEPTION 'FuelTrans suspended status silently overridden';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.apsyntra_role_fueltrans_separated_set(w1,target,'access',NULL,false,rev);
 IF r#>>'{after,status}'<>'suspended' OR (r->>'currentRevision')::timestamptz IS DISTINCT FROM rev THEN RAISE EXCEPTION 'FuelTrans suspended no-op changed state'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.fueltrans_memberships WHERE workspace_id=w2 AND user_id=target AND role='viewer' AND enabled AND status='active') THEN RAISE EXCEPTION 'FuelTrans neighboring workspace changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.apsyntra_role_change_audit WHERE event='applied' AND detail->>'roleOnly'='true' AND detail->>'resourceId'='toolbox-issues') OR
    NOT EXISTS(SELECT 1 FROM public.apsyntra_role_change_audit WHERE event='applied' AND detail->>'operationKind'='access' AND detail->>'resourceId'='fueltrans')
 THEN RAISE EXCEPTION 'Separated operation audit missing'; END IF;
 IF has_function_privilege('anon','public.apsyntra_role_toolbox_role_only_set(uuid,uuid,text,timestamptz)','execute') OR
    has_function_privilege('anon','public.apsyntra_role_fueltrans_separated_set(uuid,uuid,text,text,boolean,timestamptz)','execute') OR
    NOT has_function_privilege('authenticated','public.apsyntra_role_toolbox_role_only_set(uuid,uuid,text,timestamptz)','execute') OR
    NOT has_function_privilege('authenticated','public.apsyntra_role_fueltrans_separated_set(uuid,uuid,text,text,boolean,timestamptz)','execute')
 THEN RAISE EXCEPTION 'RPC grants differ from existing authenticated contract'; END IF;
 RAISE NOTICE 'PASS FuelTrans client access revoke/restore, client identity, stale revision, existing authority, suspended status, workspace and audit';
END $accept$;
