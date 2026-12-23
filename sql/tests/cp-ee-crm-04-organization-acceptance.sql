SET ROLE authenticated;
DO $test$
DECLARE ctx jsonb; organization jsonb; staff jsonb; expected jsonb;
BEGIN
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000001',true);
 ctx:=public.employee_evaluation_management_snapshot();
 SELECT payload INTO expected FROM ee_prior WHERE actor='admin' AND kind='management';
 IF ctx-'organization' IS DISTINCT FROM expected THEN RAISE EXCEPTION 'admin original snapshot changed'; END IF;
 organization:=ctx->'organization';
 IF organization->>'contract' IS DISTINCT FROM 'cp-ee-organization-v1' OR jsonb_array_length(organization->'rows')<>5
 THEN RAISE EXCEPTION 'admin scoped metadata mismatch'; END IF;
 SELECT r INTO staff FROM jsonb_array_elements(organization->'rows') r WHERE r->>'employeeId'='30000000-0000-4000-8000-000000000003';
 IF staff->>'departmentName' IS DISTINCT FROM 'Finance and Accounting' OR jsonb_array_length(staff->'teams')<>2
 THEN RAISE EXCEPTION 'multi-team/department lookup failed'; END IF;
 IF organization::text LIKE '%Foreign project%' OR organization::text LIKE '%30000000-0000-4000-8000-000000000006%'
 OR organization::text LIKE '%30000000-0000-4000-8000-000000000007%' OR organization::text LIKE '%auth_user_id%'
 THEN RAISE EXCEPTION 'unlinked, unenrolled or foreign record leaked'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000002',true);
 ctx:=public.employee_evaluation_management_snapshot();
 SELECT payload INTO expected FROM ee_prior WHERE actor='supervisor' AND kind='management';
 IF ctx-'organization' IS DISTINCT FROM expected OR jsonb_array_length(ctx#>'{organization,rows}')<>2
 OR ctx#>'{organization,rows,0,teams}' IS DISTINCT FROM '[]'::jsonb
 OR ctx#>'{organization,rows,0,departmentName}' IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'supervisor scope or no-team status changed'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000003',true);
 ctx:=public.employee_evaluation_my_snapshot();
 SELECT payload INTO expected FROM ee_prior WHERE actor='employee' AND kind='personal';
 IF ctx-'organization' IS DISTINCT FROM expected OR jsonb_array_length(ctx#>'{organization,rows}')<>1
 OR jsonb_array_length(ctx#>'{organization,rows,0,teams}')<>2
 THEN RAISE EXCEPTION 'personal scope changed'; END IF;
 BEGIN PERFORM public.employee_evaluation_management_snapshot(); RAISE EXCEPTION 'employee obtained management scope'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.workspace','10000000-0000-4000-8000-000000000002',true);
 BEGIN PERFORM public.employee_evaluation_my_snapshot(); RAISE EXCEPTION 'foreign workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.workspace','10000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('fixture.enabled','no',true);
 BEGIN PERFORM public.employee_evaluation_my_snapshot(); RAISE EXCEPTION 'disabled module accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
DO $acl$
BEGIN
 IF has_function_privilege('anon','public.employee_evaluation_my_snapshot()','EXECUTE')
 OR has_function_privilege('anon','public.employee_evaluation_management_snapshot()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.employee_evaluation_my_snapshot()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.employee_evaluation_management_snapshot()','EXECUTE')
 THEN RAISE EXCEPTION 'existing grants changed'; END IF;
 IF (SELECT count(*) FROM private.apsyntra_org_team_members)<>4 OR
 (SELECT department_snapshot->>'name' FROM public.employee_evaluation_evaluations) IS DISTINCT FROM 'Historical department'
 THEN RAISE EXCEPTION 'historical or membership data changed'; END IF;
END $acl$;
DELETE FROM private.apsyntra_org_team_members WHERE team_id='40000000-0000-4000-8000-000000000001';
UPDATE private.tt_employee_departments SET department='Engineering' WHERE workspace_id='10000000-0000-4000-8000-000000000001' AND user_id='20000000-0000-4000-8000-000000000003';
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
DO $refresh$
DECLARE ctx jsonb;
BEGIN
 ctx:=public.employee_evaluation_my_snapshot();
 IF jsonb_array_length(ctx#>'{organization,rows,0,teams}')<>1 OR
 ctx#>>'{organization,rows,0,teams,0,name}' IS DISTINCT FROM 'Project B'
 OR ctx#>>'{organization,rows,0,departmentName}' IS DISTINCT FROM 'Engineering'
 OR ctx#>>'{evaluations,0,department_snapshot,name}' IS DISTINCT FROM 'Historical department'
 THEN RAISE EXCEPTION 'refresh or history preservation failed'; END IF;
END $refresh$;
RESET ROLE;
SELECT 'CP_EE_CRM_04_SCOPED_ORGANIZATION_PASS';
