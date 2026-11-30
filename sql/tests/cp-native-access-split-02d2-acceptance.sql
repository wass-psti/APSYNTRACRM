-- Disposable PostgreSQL acceptance: synthetic session settings are never
-- used against production. Assert the actual captured function contracts.
DO $test$
DECLARE w constant uuid:='00000000-0000-4000-8000-000000000001';
 other constant uuid:='00000000-0000-4000-8000-000000000002';
 board constant uuid:='b520cefe-6abb-446a-abec-ae5589329a99';
 employee constant uuid:='11111111-1111-4111-8111-111111111111';
 client constant uuid:='44444444-4444-4444-8444-444444444444';
 manual constant uuid:='33333333-3333-4333-8333-333333333333';
 module text; expected text; actual text; snapshot jsonb; before_revision timestamptz;
BEGIN
 IF (SELECT count(*) FROM private.crm_native_board_provision WHERE module_id='fueltrans')<>2
 OR (SELECT count(*) FROM private.crm_native_board_provision WHERE module_id<>'fueltrans')<>4
 THEN RAISE EXCEPTION 'Expected two new FuelTrans and four original provenance rows'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_members WHERE board_id=board AND role<>'viewer')
 OR EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=manual AND module_id='fueltrans')
 OR EXISTS(SELECT 1 FROM public.work_board_members WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a98')
 THEN RAISE EXCEPTION 'Generic authority, manual grant or foreign board changed'; END IF;

 PERFORM set_config('cp_test.actor',employee::text,false);
 PERFORM set_config('cp_test.workspace',w::text,false);
 PERFORM set_config('cp_test.session','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
 INSERT INTO public.apsyntra_workspace_module_roles VALUES
 (w,employee,'order-intake','User',true),(w,employee,'employee-eval','employee',true),
 (w,employee,'aps-aims','Viewer',true),(w,employee,'charter-navigator','user',true);
 snapshot:=public.apsyntra_crm_my_effective_access();
 FOR module,expected IN VALUES ('toolbox-issues','employee'),('material-request-hub','REQUESTOR'),
 ('tool-traceability','LOGISTICS'),('fueltrans','Viewer'),('time-tracker','Employee'),
 ('fueltrack-plus','User'),('tradelink','User'),('fund-released-tracker','REQUESTOR'),
 ('order-intake','User'),('employee-eval','employee'),('aps-aims','Viewer'),('charter-navigator','user')
 LOOP
  actual:=public.module_role_for(module,employee);
  IF actual IS DISTINCT FROM expected OR NOT public.has_module_access(module,employee)
   OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'modules') a WHERE a->>'moduleId'=module AND a->>'role'=expected AND (a->>'allowed')::boolean)
  THEN RAISE EXCEPTION 'Source/projection mismatch %, expected %, got %',module,expected,actual; END IF;
 END LOOP;
 IF NOT private.fueltrans_crm_access(w,'view') OR private.fueltrans_crm_access(w,'edit') OR private.fueltrans_crm_access(w,'manage')
 THEN RAISE EXCEPTION 'Viewer access boundary mismatch'; END IF;
 UPDATE public.toolbox_issues_memberships SET enabled=false WHERE user_id=employee;
 UPDATE public.material_request_hub_memberships SET status='inactive' WHERE user_id=employee;
 UPDATE public.tool_traceability_memberships SET enabled=false WHERE user_id=employee;
 UPDATE public.fueltrans_memberships SET enabled=false WHERE user_id=employee AND workspace_id=w;
 snapshot:=public.apsyntra_crm_my_effective_access();
 FOREACH module IN ARRAY ARRAY['toolbox-issues','material-request-hub','tool-traceability','fueltrans'] LOOP
  IF public.has_module_access(module,employee) OR EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'modules') a WHERE a->>'moduleId'=module AND (a->>'allowed')::boolean)
  THEN RAISE EXCEPTION 'Revoked source shadow resurrected: %',module; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.work_board_members WHERE board_id=board AND user_id=employee)
 THEN RAISE EXCEPTION 'Auto viewer retained on revoke'; END IF;
 UPDATE public.fueltrans_memberships SET enabled=true,status='active' WHERE user_id=employee AND workspace_id=w;
 SELECT updated_at INTO before_revision FROM public.work_board_members WHERE board_id=board AND user_id=employee;
 PERFORM private.crm_native_board_sync(employee,'fueltrans');
 IF (SELECT updated_at FROM public.work_board_members WHERE board_id=board AND user_id=employee) IS DISTINCT FROM before_revision
 THEN RAISE EXCEPTION 'Idempotent sync changed board revision'; END IF;
 UPDATE public.fueltrans_memberships SET role='local_l2_support' WHERE user_id=employee AND workspace_id=w;
 IF NOT private.fueltrans_crm_access(w,'edit') OR public.work_board_access(board,'edit')
 THEN RAISE EXCEPTION 'Ordinary operator native edit mismatch'; END IF;
 RAISE NOTICE 'PASS twelve source/projection grants, four revoked legacy shadows, viewer and ordinary operator boundaries, idempotence';

 PERFORM set_config('cp_test.actor',client::text,false);
 PERFORM set_config('cp_test.session','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
 IF NOT public.has_module_access('fueltrans') OR public.module_role_for('fueltrans') IS DISTINCT FROM 'User'
  OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.apsyntra_crm_my_effective_access()->'modules') a WHERE a->>'moduleId'='fueltrans' AND a->>'role'='User' AND (a->>'allowed')::boolean)
  OR NOT private.fueltrans_crm_access(w,'view') OR NOT private.fueltrans_crm_access(w,'edit')
  OR private.fueltrans_crm_access(w,'manage') OR public.work_board_access(board,'edit') OR public.work_board_access(board,'manage')
  OR private.fueltrans_current_role(w) IS DISTINCT FROM 'unioil' OR private.fueltrans_current_client(w) IS DISTINCT FROM 'UNIOIL' OR private.fueltrans_is_internal(w)
 THEN RAISE EXCEPTION 'Client entry, scoped native edit or generic authority mismatch'; END IF;
 IF (public.apsyntra_fueltrans_native_edit_access(w)->>'allowed')::boolean IS DISTINCT FROM true
  OR (public.apsyntra_fueltrans_native_edit_access(other)->>'allowed')::boolean IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Signed native edit receipt scope mismatch'; END IF;
 PERFORM set_config('cp_test.workspace',other::text,false);
 IF public.has_module_access('fueltrans') OR private.fueltrans_crm_access(w,'view') THEN RAISE EXCEPTION 'Cross-workspace grant'; END IF;
 PERFORM set_config('cp_test.workspace',w::text,false);
 UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE user_id=client;
 IF private.fueltrans_crm_access(w,'view') OR private.fueltrans_crm_access(w,'edit') THEN RAISE EXCEPTION 'Expired session accepted'; END IF;
 UPDATE auth.sessions SET not_after=null WHERE user_id=client;
 INSERT INTO public.apsyntra_crm_platform_roles VALUES(client,w,'viewer');
 PERFORM private.crm_native_board_sync(client,'fueltrans');
 IF public.has_module_access('fueltrans') OR private.fueltrans_crm_access(w,'edit') THEN RAISE EXCEPTION 'Explicit viewer ceiling ignored'; END IF;
 DELETE FROM public.apsyntra_crm_platform_roles WHERE user_id=client AND workspace_id=w;
 PERFORM private.crm_native_board_sync(client,'fueltrans');
 UPDATE public.fueltrans_memberships SET client_code='ARAMCO' WHERE user_id=client AND workspace_id=w;
 IF public.has_module_access('fueltrans') OR private.fueltrans_crm_access(w,'edit') THEN RAISE EXCEPTION 'Mismatched client role accepted'; END IF;
 UPDATE public.fueltrans_memberships SET client_code='UNIOIL' WHERE user_id=client AND workspace_id=w;
 UPDATE public.workspace_members SET active=false WHERE user_id=client AND workspace_id=w;
 IF private.fueltrans_crm_access(w,'view') OR EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=client AND module_id='fueltrans') THEN RAISE EXCEPTION 'Workspace deactivation not respected'; END IF;
 UPDATE public.workspace_members SET active=true WHERE user_id=client AND workspace_id=w;
 IF NOT private.fueltrans_crm_access(w,'edit') THEN RAISE EXCEPTION 'Workspace restoration failed'; END IF;
 RAISE NOTICE 'PASS client mapping, native-only edit, session and workspace checks, explicit ceiling, client binding';

 PERFORM set_config('cp_test.actor',manual::text,false);
 PERFORM set_config('cp_test.session','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
 IF NOT private.fueltrans_crm_access(w,'view') OR private.fueltrans_crm_access(w,'edit') THEN RAISE EXCEPTION 'Manual viewer authority changed'; END IF;
 UPDATE public.fueltrans_memberships SET enabled=false WHERE user_id=manual AND workspace_id=w;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_members WHERE board_id=board AND user_id=manual AND role='viewer') OR private.fueltrans_crm_access(w,'view')
 THEN RAISE EXCEPTION 'Manual membership not preserved or domain revoke bypassed'; END IF;
 IF has_function_privilege('anon','public.apsyntra_fueltrans_native_edit_access(uuid)','EXECUTE') OR NOT has_function_privilege('authenticated','public.apsyntra_fueltrans_native_edit_access(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected RPC grants'; END IF;
 RAISE NOTICE 'PASS manual grants, revocation and RPC scope';
END $test$;

-- Actual deployed restrictive/permissive expressions in a synthetic ticket table.
CREATE TABLE public.cp02d2_tickets(workspace_id uuid,client_code text,created_by uuid,deleted_at timestamptz);
INSERT INTO public.cp02d2_tickets VALUES
 ('00000000-0000-4000-8000-000000000001','UNIOIL','44444444-4444-4444-8444-444444444444',null),
 ('00000000-0000-4000-8000-000000000001','ARAMCO','44444444-4444-4444-8444-444444444444',null);
ALTER TABLE public.cp02d2_tickets ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.cp02d2_tickets TO authenticated;
GRANT USAGE ON SCHEMA private,auth TO authenticated;
CREATE POLICY client_select ON public.cp02d2_tickets FOR SELECT TO authenticated USING
 (deleted_at IS NULL AND (private.fueltrans_is_internal(workspace_id) OR upper(coalesce(client_code,''))=coalesce(private.fueltrans_current_client(workspace_id),'')));
CREATE POLICY crm_select ON public.cp02d2_tickets AS RESTRICTIVE FOR SELECT TO authenticated USING (private.fueltrans_crm_access(workspace_id,'view'));
CREATE POLICY client_insert ON public.cp02d2_tickets FOR INSERT TO authenticated WITH CHECK
 (created_by=auth.uid() AND (private.fueltrans_current_role(workspace_id) IN ('admin','call_center_specialist') OR
 (private.fueltrans_current_role(workspace_id) IN ('unioil','aramco','rephil','petron') AND upper(coalesce(client_code,''))=coalesce(private.fueltrans_current_client(workspace_id),''))));
CREATE POLICY crm_insert ON public.cp02d2_tickets AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.fueltrans_crm_access(workspace_id,'edit'));
SELECT set_config('cp_test.actor','44444444-4444-4444-8444-444444444444',false);
SELECT set_config('cp_test.session','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
SET ROLE authenticated;
DO $rls$
BEGIN
 IF (SELECT count(*) FROM public.cp02d2_tickets)<>1 OR EXISTS(SELECT 1 FROM public.cp02d2_tickets WHERE client_code<>'UNIOIL')
 THEN RAISE EXCEPTION 'Client cross-network read'; END IF;
 INSERT INTO public.cp02d2_tickets VALUES ('00000000-0000-4000-8000-000000000001','UNIOIL',auth.uid(),null);
 BEGIN
  INSERT INTO public.cp02d2_tickets VALUES ('00000000-0000-4000-8000-000000000001','ARAMCO',auth.uid(),null);
  RAISE EXCEPTION 'Client cross-network write accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS restrictive and permissive client RLS intersection';
END $rls$;
RESET ROLE;
