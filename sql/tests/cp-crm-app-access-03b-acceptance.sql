\set ON_ERROR_STOP on
-- All changes below are disposable synthetic fixtures.
CREATE FUNCTION public.test_dda_submit(w uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT dda.signed_submit(w,'99999999-9999-4999-8999-999999999999'::uuid,1,'test','{}'::jsonb)
$$;
REVOKE ALL ON FUNCTION public.test_dda_submit(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.test_dda_submit(uuid) TO authenticated;
SET ROLE authenticated;
DO $test$
DECLARE
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 foreign_w constant uuid:='22222222-2222-4222-8222-222222222222';
 admin constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 target constant uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 protected_user constant uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 other_user constant uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 inactive_user constant uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 keys constant text[]:=ARRAY['fm1-ticketing','chatroom','daily-department-activity','intracom','inventory','paseo-de-lomboy'];
 k text; peer text; receipt jsonb; status jsonb; row_data jsonb;
 role_baseline jsonb; revision timestamptz; context_revision timestamptz; next_context_revision timestamptz;
BEGIN
 PERFORM set_config('test.workspace',w::text,false);
 PERFORM set_config('test.actor',admin::text,false);
 status:=public.apsyntra_auxiliary_access_snapshot_v1(w);
 IF jsonb_array_length(status->'assignments')<>24 OR EXISTS(
  SELECT 1 FROM jsonb_array_elements(status->'assignments') a
   WHERE a->>'source'<>'inherited' OR a->>'enabled'<>'true' OR a->'updatedAt'<>'null'::jsonb
 ) THEN RAISE EXCEPTION 'Initial effective access was not preserved'; END IF;
 role_baseline:=public.apsyntra_role_scoped_six_snapshot(w);
 FOREACH k IN ARRAY keys LOOP
  receipt:=public.apsyntra_auxiliary_access_set_v1(w,target,k,true,NULL);
  IF receipt->>'changed'<>'false' OR receipt->>'source'<>'inherited' THEN
   RAISE EXCEPTION 'Inherited grant was not idempotent for %',k;
  END IF;
  PERFORM set_config('test.actor',target::text,false);
  context_revision:=(public.wm_auth_access_context()->>'revision')::timestamptz;
  IF NOT public.test_auxiliary_entry(w,k) THEN RAISE EXCEPTION 'Inherited entry failed: %',k; END IF;
  PERFORM set_config('test.actor',admin::text,false);
  receipt:=public.apsyntra_auxiliary_access_set_v1(w,target,k,false,NULL);
  revision:=(receipt->>'updatedAt')::timestamptz;
  IF receipt->>'changed'<>'true' OR receipt->>'enabled'<>'false' OR revision IS NULL THEN
   RAISE EXCEPTION 'Revoke failed for %',k;
  END IF;
  SELECT a INTO row_data FROM jsonb_array_elements(public.apsyntra_auxiliary_access_snapshot_v1(w)->'assignments') a
   WHERE a->>'userId'=target::text AND a->>'moduleId'=k;
  IF row_data->>'enabled'<>'false' OR row_data->>'source'<>'explicit'
    OR (row_data->>'updatedAt')::timestamptz IS DISTINCT FROM revision THEN
   RAISE EXCEPTION 'Authoritative administrator readback failed for %',k;
  END IF;
  BEGIN
   PERFORM public.apsyntra_auxiliary_access_set_v1(w,target,k,true,NULL);
   RAISE EXCEPTION 'Expected stale-write rejection';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  receipt:=public.apsyntra_auxiliary_access_set_v1(w,target,k,false,revision);
  IF receipt->>'changed'<>'false' OR (receipt->>'updatedAt')::timestamptz IS DISTINCT FROM revision THEN
   RAISE EXCEPTION 'Repeated revoke changed revision for %',k;
  END IF;
  IF public.apsyntra_role_scoped_six_snapshot(w) IS DISTINCT FROM role_baseline THEN
   RAISE EXCEPTION 'Existing six-module snapshot changed';
  END IF;
  PERFORM set_config('test.actor',target::text,false);
  status:=public.apsyntra_auxiliary_access_my_v1(w);
  IF status->>'userId'<>target::text OR status->'applications'->>k<>'false'
   OR public.wm_auth_access_context()->'auxiliary_application_access' IS DISTINCT FROM status->'applications' THEN
   RAISE EXCEPTION 'Signed self readback failed for %',k;
  END IF;
  next_context_revision:=(public.wm_auth_access_context()->>'revision')::timestamptz;
  IF next_context_revision IS NULL OR next_context_revision<=context_revision OR next_context_revision<revision THEN
   RAISE EXCEPTION 'Signed context revision did not advance after revoke for %',k;
  END IF;
  context_revision:=next_context_revision;
  BEGIN
   PERFORM public.test_auxiliary_entry(w,k);
   RAISE EXCEPTION 'Revoked application still entered: %',k;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF k='daily-department-activity' THEN
   BEGIN
    PERFORM public.test_dda_submit(w);
    RAISE EXCEPTION 'Revoked WorkTracer write still entered';
   EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
  FOREACH peer IN ARRAY keys LOOP
   IF peer<>k THEN
    IF status->'applications'->>peer<>'true' OR NOT public.test_auxiliary_entry(w,peer) THEN
     RAISE EXCEPTION 'Cross-application access changed: % -> %',k,peer;
    END IF;
   END IF;
  END LOOP;
  IF public.wm_auth_access_context()->'assignments' IS DISTINCT FROM
     '[{"module_id":"time-tracker","role":"Supervisor"}]'::jsonb THEN
   RAISE EXCEPTION 'Existing signed operational-role projection changed';
  END IF;
  PERFORM set_config('test.actor',other_user::text,false);
  IF NOT public.test_auxiliary_entry(w,k) THEN RAISE EXCEPTION 'Other account was affected: %',k; END IF;
  PERFORM set_config('test.actor',admin::text,false);
  receipt:=public.apsyntra_auxiliary_access_set_v1(w,target,k,true,revision);
  IF receipt->>'changed'<>'true' OR receipt->>'enabled'<>'true'
    OR receipt->>'source'<>'explicit' THEN RAISE EXCEPTION 'Regrant failed for %',k; END IF;
  PERFORM set_config('test.actor',target::text,false);
  IF public.apsyntra_auxiliary_access_my_v1(w)->'applications'->>k<>'true'
    OR public.wm_auth_access_context()->'auxiliary_application_access'->>k<>'true'
    OR NOT public.test_auxiliary_entry(w,k) THEN RAISE EXCEPTION 'Regrant readback failed: %',k; END IF;
  next_context_revision:=(public.wm_auth_access_context()->>'revision')::timestamptz;
  IF next_context_revision IS NULL OR next_context_revision<=context_revision
    OR next_context_revision<(receipt->>'updatedAt')::timestamptz THEN
   RAISE EXCEPTION 'Signed context revision did not advance after regrant for %',k;
  END IF;
  IF k='daily-department-activity' THEN PERFORM public.test_dda_submit(w); END IF;
  PERFORM set_config('test.actor',admin::text,false);
  RAISE NOTICE 'PASS: % inherited access, revoke, stale-write denial, repeat, isolated regrant',k;
 END LOOP;
 -- The ordinary CRM grant never confers Paseo administrator membership.
 PERFORM set_config('test.actor',target::text,false);
 status:=public.paseo_crm_entry_v1(w);
 IF status->>'status'<>'GUEST' OR status ? 'reservations' OR status ? 'courtCount' THEN
  RAISE EXCEPTION 'Ordinary Paseo access exposed management data';
 END IF;
 -- Existing venue admin retains management, but CRM entry revocation denies its signed projection.
 PERFORM set_config('test.actor',other_user::text,false);
 status:=public.paseo_crm_entry_v1(w);
 IF status->>'status'<>'VERIFIED' OR status->>'courtCount'<>'1' OR status->>'enabledCourtCount'<>'1'
  OR jsonb_array_length(status->'reservations')<>1
  OR status->'reservations'->0->>'name'<>'Fixture guest'
  OR status->'reservations'->0 ? 'email' OR status->'reservations'->0 ? 'phone' THEN
  RAISE EXCEPTION 'Existing Paseo administrator projection did not preserve bounded read access';
 END IF;
 PERFORM set_config('test.actor',admin::text,false);
 receipt:=public.apsyntra_auxiliary_access_set_v1(w,other_user,'paseo-de-lomboy',false,NULL);
 revision:=(receipt->>'updatedAt')::timestamptz;
 PERFORM set_config('test.actor',other_user::text,false);
 BEGIN
  PERFORM public.paseo_crm_entry_v1(w);
  RAISE EXCEPTION 'Revoked Paseo administrator CRM projection remained available';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.actor',admin::text,false);
 PERFORM public.apsyntra_auxiliary_access_set_v1(w,other_user,'paseo-de-lomboy',true,revision);
 PERFORM set_config('test.actor',other_user::text,false);
 IF public.paseo_crm_entry_v1(w)->>'status'<>'VERIFIED' THEN
  RAISE EXCEPTION 'Paseo administrator CRM regrant failed';
 END IF;
 PERFORM set_config('test.actor',admin::text,false);
 RAISE NOTICE 'PASS: Paseo ordinary guest entry, existing administrator bounded read, revoke/regrant without promotion';
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_set_v1(w,protected_user,'chatroom',false,NULL);
  RAISE EXCEPTION 'Protected identity was editable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_set_v1(w,admin,'chatroom',false,NULL);
  RAISE EXCEPTION 'Self assignment was editable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_set_v1(w,inactive_user,'chatroom',false,NULL);
  RAISE EXCEPTION 'Inactive identity was editable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_set_v1(w,target,'unregistered-app',false,NULL);
  RAISE EXCEPTION 'Unknown application contract accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('test.workspace',foreign_w::text,false);
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_set_v1(foreign_w,target,'chatroom',false,NULL);
  RAISE EXCEPTION 'Foreign workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.actor',target::text,false);
 IF NOT public.test_auxiliary_entry(foreign_w,'fm1-ticketing') OR
    NOT public.test_auxiliary_entry(foreign_w,'daily-department-activity') THEN
  RAISE EXCEPTION 'Existing foreign workspace service behavior changed';
 END IF;
 PERFORM set_config('test.workspace',w::text,false);
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_snapshot_v1(w);
  RAISE EXCEPTION 'Ordinary user accessed administrator snapshot';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_set_v1(w,other_user,'inventory',false,NULL);
  RAISE EXCEPTION 'Ordinary user changed access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.revoked','true',false);
 BEGIN
  PERFORM public.apsyntra_auxiliary_access_my_v1(w);
  RAISE EXCEPTION 'Revoked session read access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.revoked','false',false);
 RAISE NOTICE 'PASS: existing scope, identity, session and cross-workspace boundaries';
END;
$test$;
RESET ROLE;

DO $verify$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 target uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 other_user uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
BEGIN
 IF (SELECT count(*) FROM public.apsyntra_workspace_module_roles WHERE role='access-only')<>7
  OR (SELECT count(*) FROM public.apsyntra_workspace_module_roles WHERE role='access-only' AND enabled)<>7
  OR (SELECT count(*) FROM public.apsyntra_role_change_requests)<>14
  OR (SELECT count(*) FROM public.apsyntra_role_change_audit)<>14
  OR (SELECT count(*) FROM public.workspace_members)<>6
  OR (SELECT count(*) FROM private.domain_memberships)<>3
  OR EXISTS(SELECT 1 FROM public.apsyntra_workspace_module_roles WHERE role='access-only' AND (workspace_id<>w OR (user_id<>target AND NOT(user_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid AND module_id='paseo-de-lomboy'))))
  OR (SELECT count(*) FROM pdl_booking.admin_users)<>1
  OR NOT EXISTS(SELECT 1 FROM pdl_booking.admin_users WHERE user_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid AND active)
  OR public.pdl_backend_v1('admin_check',jsonb_build_object('actorId','dddddddd-dddd-4ddd-8ddd-dddddddddddd'))->'allowed' IS DISTINCT FROM 'true'::jsonb
  OR public.pdl_backend_v1('admin_check',jsonb_build_object('actorId',target))->'allowed' IS DISTINCT FROM 'false'::jsonb
  OR public.apsyntra_scoped_module_role('time-tracker',target,w) IS DISTINCT FROM 'Supervisor'
  OR public.apsyntra_scoped_module_role('chatroom',target,w) IS NOT NULL
 THEN RAISE EXCEPTION 'Persistence, audit or operational role isolation failed'; END IF;
 IF has_function_privilege('anon','public.apsyntra_auxiliary_access_my_v1(uuid)','EXECUTE')
  OR has_function_privilege('anon','public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz)','EXECUTE')
  OR has_function_privilege('authenticated','private.apsyntra_auxiliary_access_enabled(uuid,uuid,text)','EXECUTE')
  OR has_function_privilege('authenticated','private.apsyntra_auxiliary_access_map(uuid,uuid)','EXECUTE')
  OR has_function_privilege('anon','public.paseo_crm_entry_v1(uuid,text,timestamptz,uuid)','EXECUTE')
  OR has_function_privilege('authenticated','public.pdl_backend_v1(text,jsonb)','EXECUTE')
  OR has_function_privilege('authenticated','public.pdl_admin_lifecycle_v1(text,jsonb)','EXECUTE')
  OR has_table_privilege('authenticated','public.apsyntra_workspace_module_roles','INSERT')
 THEN RAISE EXCEPTION 'Unexpected direct access privilege'; END IF;
 BEGIN
  INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled,updated_at)
  VALUES(w,other_user,'chatroom','Manager',true,clock_timestamp());
  RAISE EXCEPTION 'Operational role was accepted for an application-entry-only module';
 EXCEPTION WHEN check_violation THEN NULL; END;
 RAISE NOTICE 'PASS: seven persisted access-only rows, fourteen audited changes, unchanged venue/domain/workspace memberships and legacy role projections';
END;
$verify$;
