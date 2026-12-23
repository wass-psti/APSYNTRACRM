-- Runs after registry acceptance. Restore only disposable Admin mapping.
UPDATE project_leads.crm_membership SET enabled=true WHERE crm_user_id='30000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',false),set_config('fixture.session','active',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; target uuid:='30000000-0000-4000-8000-000000000002'; a jsonb;
BEGIN
 -- Platform administrator is intentionally not mapped to the application.
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000005',false);
 a:=public.project_leads_access_snapshot_v1(w);
 IF jsonb_array_length(a->'assignments')<>4 THEN RAISE EXCEPTION 'Expected four explicit mappings'; END IF;
 a:=public.project_leads_set_access_v1(w,target,false,1);
 IF a->>'role'<>'sales_estimator' OR (a->>'enabled')::boolean OR (a->>'revision')::int<>2 THEN RAISE EXCEPTION 'Access mutation changed role'; END IF;
 BEGIN PERFORM public.project_leads_set_access_v1(w,target,true,1); RAISE EXCEPTION 'Stale update accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_set_role_v1(w,target,'admin',2); RAISE EXCEPTION 'Unmapped platform admin changed app role'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Application Admin may manage local roles without platform admin fallback.
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',false);
 IF jsonb_array_length(public.project_leads_role_snapshot_v1(w)->'assignments')<>4 THEN RAISE EXCEPTION 'Role snapshot'; END IF;
 a:=public.project_leads_set_role_v1(w,target,'engineer',2);
 IF a->>'role'<>'engineer' OR (a->>'enabled')::boolean OR (a->>'revision')::int<>3 THEN RAISE EXCEPTION 'Role mutation restored access'; END IF;
 BEGIN PERFORM public.project_leads_set_access_v1(w,target,true,3); RAISE EXCEPTION 'Local admin granted central access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_set_role_v1(w,target,'super_admin',3); RAISE EXCEPTION 'Unsupported role accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000005',false);
 a:=public.project_leads_set_access_v1(w,target,true,3);
 IF a->>'role'<>'engineer' OR NOT (a->>'enabled')::boolean OR (a->>'revision')::int<>4 THEN RAISE EXCEPTION 'Restore changed role'; END IF;
 a:=public.project_leads_set_access_v1(w,target,true,4);
 IF (a->>'revision')::int<>4 THEN RAISE EXCEPTION 'No-op revision changed'; END IF;
 PERFORM set_config('fixture.uid',target::text,false);
 IF public.project_leads_context_v1(w)->'actor'->>'role'<>'engineer' THEN RAISE EXCEPTION 'Role not persisted'; END IF;
 BEGIN PERFORM public.project_leads_role_snapshot_v1(w); RAISE EXCEPTION 'Engineer role snapshot allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_set_role_v1(w,'30000000-0000-4000-8000-000000000003','admin',1); RAISE EXCEPTION 'Engineer role write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_access_snapshot_v1(w); RAISE EXCEPTION 'Engineer access snapshot allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','revoked',false);
 BEGIN PERFORM public.project_leads_role_snapshot_v1(w); RAISE EXCEPTION 'Revoked session allowed'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM project_leads.membership_audit)<>3 THEN RAISE EXCEPTION 'Audit count mismatch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM project_leads.membership_audit WHERE operation='role' AND actor_crm_id='30000000-0000-4000-8000-000000000001' AND before_state->>'role'='sales_estimator' AND after_state->>'role'='engineer') THEN RAISE EXCEPTION 'Role audit attribution'; END IF;
 IF (SELECT count(*) FROM project_leads.membership_audit WHERE operation='access' AND actor_crm_id='30000000-0000-4000-8000-000000000005')<>2 THEN RAISE EXCEPTION 'Central audit attribution'; END IF;
END $$;
SELECT 'PROJECT_LEADS_ACCESS_ROLE_SEPARATION_PASS';
