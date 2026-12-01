-- CP-EE-CRM-02A.1 candidate only: not applied, not in migration replay.
-- Extends existing EE admin directory contract. Does not grant module access.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
-- Nullable canonical reference. Preserve legacy labels and do not backfill automatically.
ALTER TABLE public.employee_evaluation_employees ADD COLUMN dda_department_id text;
ALTER TABLE public.employee_evaluation_employees ADD CONSTRAINT employee_eval_dda_department_fk
 FOREIGN KEY(workspace_id,dda_department_id) REFERENCES dda.department(workspace_id,id);

-- Legacy free-text edits must not retain a stale canonical reference.
CREATE FUNCTION public.employee_evaluation_clear_stale_department_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.dda_department_id IS NOT NULL AND NEW.dda_department_id IS NOT DISTINCT FROM OLD.dda_department_id
 AND NEW.department IS DISTINCT FROM OLD.department
 AND NOT EXISTS(SELECT 1 FROM dda.department d WHERE d.workspace_id=NEW.workspace_id
 AND d.id=NEW.dda_department_id AND d.name=NEW.department) THEN
  NEW.dda_department_id:=NULL;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.employee_evaluation_clear_stale_department_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER employee_eval_clear_stale_department BEFORE UPDATE OF department ON public.employee_evaluation_employees
 FOR EACH ROW EXECUTE FUNCTION public.employee_evaluation_clear_stale_department_v1();

CREATE FUNCTION public.employee_evaluation_personnel_snapshot_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); w uuid; employees jsonb; personnel jsonb; departments jsonb;
BEGIN
 w:=public.current_workspace_id(u);
 IF u IS NULL OR w IS NULL OR w IS DISTINCT FROM p_workspace_id OR NOT coalesce(public.has_module_access('employee-eval',u),false)
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=w AND m.user_id=u AND m.active)
 OR NOT EXISTS(SELECT 1 FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.auth_user_id=u AND e.active AND e.role='admin')
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'linked',e.auth_user_id IS NOT NULL,
 'revision',e.revision,'departmentId',e.dda_department_id,
 'suggestedDepartmentId',(SELECT d.id FROM dda.department d WHERE d.workspace_id=w AND lower(d.name)=lower(e.department))) ORDER BY e.id),'[]'::jsonb)
 INTO employees FROM public.employee_evaluation_employees e WHERE e.workspace_id=w;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
 'personId',d.id,'name',d.name,'email',p.email,'employeeCode',coalesce(nullif(btrim(d.employee_id),''),d.id::text),
 'position',d.position,'departmentId',d.department_id,'department',dep.name,
 'linkedEmployeeId',linked.id,'matchingUnlinkedEmployeeId',unlinked.id,
 'conflictingEmployeeId',(SELECT x.id FROM public.employee_evaluation_employees x WHERE x.workspace_id=w
 AND x.auth_user_id IS DISTINCT FROM d.id AND lower(x.employee_code)=lower(coalesce(nullif(btrim(d.employee_id),''),d.id::text)) LIMIT 1),
 'conflictingEmailEmployeeId',(SELECT x.id FROM public.employee_evaluation_employees x WHERE x.workspace_id=w
 AND x.auth_user_id IS NOT NULL AND x.auth_user_id<>d.id AND lower(x.email)=lower(btrim(p.email)) LIMIT 1)
 ) ORDER BY d.name,d.id),'[]'::jsonb)
 INTO personnel FROM dda.person d
 JOIN public.profiles p ON p.id=d.id AND p.status='active' AND nullif(btrim(p.email),'') IS NOT NULL
 JOIN public.workspace_members m ON m.workspace_id=d.workspace_id AND m.user_id=d.id AND m.active
 JOIN dda.department dep ON dep.workspace_id=d.workspace_id AND dep.id=d.department_id
 LEFT JOIN public.employee_evaluation_employees linked ON linked.workspace_id=w AND linked.auth_user_id=d.id
 LEFT JOIN public.employee_evaluation_employees unlinked ON unlinked.workspace_id=w AND unlinked.auth_user_id IS NULL AND lower(unlinked.email)=lower(btrim(p.email))
 WHERE d.workspace_id=w;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'parentId',d.parent_id,'short',d.abbreviation) ORDER BY d.name,d.id),'[]'::jsonb)
 INTO departments FROM dda.department d WHERE d.workspace_id=w;
 RETURN jsonb_build_object('contract','cp-ee-personnel-v1','workspaceId',w,'employees',employees,
 'personnel',personnel,'departments',departments);
END $$;
REVOKE ALL ON FUNCTION public.employee_evaluation_personnel_snapshot_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_personnel_snapshot_v1(uuid) TO authenticated;

CREATE FUNCTION public.employee_evaluation_link_personnel_v1(p_workspace_id uuid,p_person_id uuid,p_employee_id uuid DEFAULT NULL,p_expected_revision bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); w uuid; person dda.person%ROWTYPE; profile public.profiles%ROWTYPE;
 dep_name text; target_role text; old_row public.employee_evaluation_employees%ROWTYPE;
 saved public.employee_evaluation_employees%ROWTYPE; created jsonb; target_id uuid;
BEGIN
 w:=public.current_workspace_id(u);
 IF u IS NULL OR w IS NULL OR w IS DISTINCT FROM p_workspace_id OR NOT coalesce(public.has_module_access('employee-eval',u),false)
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=w AND m.user_id=u AND m.active)
 OR NOT EXISTS(SELECT 1 FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.auth_user_id=u AND e.active AND e.role='admin')
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_person_id IS NULL OR (p_employee_id IS NULL AND p_expected_revision IS NOT NULL)
 OR (p_employee_id IS NOT NULL AND (p_expected_revision IS NULL OR p_expected_revision<1))
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 -- Match the deployed scoped role writer's lock and lock order.
 PERFORM pg_advisory_xact_lock(hashtextextended(w::text||':'||p_person_id::text||':employee-eval',0));
 SELECT d.* INTO person FROM dda.person d WHERE d.workspace_id=w AND d.id=p_person_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_PERSON_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT p.* INTO profile FROM public.profiles p
 JOIN public.workspace_members m ON m.user_id=p.id AND m.workspace_id=w AND m.active
 WHERE p.id=p_person_id AND p.status='active' AND nullif(btrim(p.email),'') IS NOT NULL FOR SHARE OF p,m;
 IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_PERSON_NOT_VERIFIED' USING ERRCODE='22023'; END IF;
 SELECT d.name INTO STRICT dep_name FROM dda.department d WHERE d.workspace_id=w AND d.id=person.department_id FOR SHARE;
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.auth_user_id=p_person_id)
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ALREADY_LINKED' USING ERRCODE='23505'; END IF;
 -- Preserve the existing independent role authority; do not mutate any grants.
 -- Platform-admin domain provisioning is intentionally not inferred from a global override.
 target_role:=coalesce(public.apsyntra_scoped_module_role('employee-eval',p_person_id,w),'employee');
 IF target_role NOT IN ('admin','supervisor','employee') THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ROLE_RECONCILIATION_REQUIRED' USING ERRCODE='22023'; END IF;
 IF p_employee_id IS NULL THEN
  created:=public.employee_evaluation_create_employee(jsonb_build_object(
   'employeeCode',coalesce(nullif(btrim(person.employee_id),''),person.id::text),
   'name',person.name,'email',profile.email,'jobTitle',person.position,'department',dep_name,
   'role',target_role,'active',true));
  target_id:=(created->>'id')::uuid;
 ELSE
  target_id:=p_employee_id;
 END IF;
 SELECT e.* INTO old_row FROM public.employee_evaluation_employees e WHERE e.id=target_id AND e.workspace_id=w FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_EMPLOYEE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF old_row.revision<>coalesce(p_expected_revision,1) THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 IF old_row.auth_user_id IS NOT NULL THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ALREADY_LINKED' USING ERRCODE='23505'; END IF;
 IF NOT old_row.active OR lower(btrim(old_row.email)) IS DISTINCT FROM lower(btrim(profile.email))
 OR old_row.role IS DISTINCT FROM target_role
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_IDENTITY_RECONCILIATION_REQUIRED' USING ERRCODE='22023'; END IF;
 UPDATE public.employee_evaluation_employees e SET auth_user_id=p_person_id,
 dda_department_id=CASE WHEN p_employee_id IS NULL THEN person.department_id ELSE e.dda_department_id END,
 revision=e.revision+1,updated_at=clock_timestamp()
 WHERE e.id=target_id AND e.workspace_id=w RETURNING * INTO saved;
 INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary,actor_user_id,metadata)
 VALUES(w,'UPDATE','employee',target_id::text,'Verified personnel identity linked',u,
 jsonb_build_object('previousRevision',old_row.revision,'revision',saved.revision,'identifierKind','crm_personnel_uuid'));
 RETURN (to_jsonb(saved)-'auth_user_id')||jsonb_build_object('linked',true);
END $$;
REVOKE ALL ON FUNCTION public.employee_evaluation_link_personnel_v1(uuid,uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_link_personnel_v1(uuid,uuid,uuid,bigint) TO authenticated;
-- An explicit selection records the canonical ID and a point-in-time label.
-- Renaming a DDA department does not rewrite historical employee labels.
CREATE FUNCTION public.employee_evaluation_assign_department_v1(p_workspace_id uuid,p_employee_id uuid,p_expected_revision bigint,p_department_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); w uuid; old_row public.employee_evaluation_employees%ROWTYPE;
 saved public.employee_evaluation_employees%ROWTYPE; dep_name text;
BEGIN
 w:=public.current_workspace_id(u);
 IF u IS NULL OR w IS NULL OR w IS DISTINCT FROM p_workspace_id OR NOT coalesce(public.has_module_access('employee-eval',u),false)
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=w AND m.user_id=u AND m.active)
 OR NOT EXISTS(SELECT 1 FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.auth_user_id=u AND e.active AND e.role='admin')
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_employee_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1 OR nullif(btrim(p_department_id),'') IS NULL
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 SELECT d.name INTO dep_name FROM dda.department d WHERE d.workspace_id=w AND d.id=p_department_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_DEPARTMENT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT e.* INTO old_row FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.id=p_employee_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_EMPLOYEE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF old_row.revision<>p_expected_revision THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 IF old_row.dda_department_id IS NOT DISTINCT FROM p_department_id AND old_row.department IS NOT DISTINCT FROM dep_name
 THEN RETURN to_jsonb(old_row)-'auth_user_id'; END IF;
 UPDATE public.employee_evaluation_employees e SET dda_department_id=p_department_id,department=dep_name,
 revision=e.revision+1,updated_at=clock_timestamp() WHERE e.workspace_id=w AND e.id=p_employee_id RETURNING * INTO saved;
 INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary,actor_user_id,metadata)
 VALUES(w,'UPDATE','employee',p_employee_id::text,'Canonical department assigned',u,
 jsonb_build_object('previousRevision',old_row.revision,'revision',saved.revision,
 'previousDepartmentId',old_row.dda_department_id,'previousDepartment',old_row.department,
 'departmentId',saved.dda_department_id,'department',saved.department,'supervisorId',old_row.supervisor_id));
 RETURN to_jsonb(saved)-'auth_user_id';
END $$;
REVOKE ALL ON FUNCTION public.employee_evaluation_assign_department_v1(uuid,uuid,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_assign_department_v1(uuid,uuid,bigint,text) TO authenticated;
-- Linked participation lifecycle is independent of module access.
-- Reuse the role writer's lock; reactivation reconciles an enabled assignment.
CREATE FUNCTION public.employee_evaluation_linked_lifecycle_v1(p_workspace_id uuid,p_employee_id uuid,p_expected_revision bigint,p_active boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); w uuid; target uuid; old_row public.employee_evaluation_employees%ROWTYPE;
 saved public.employee_evaluation_employees%ROWTYPE; next_role text;
BEGIN
 w:=public.current_workspace_id(u);
 IF u IS NULL OR w IS NULL OR w IS DISTINCT FROM p_workspace_id OR NOT coalesce(public.has_module_access('employee-eval',u),false)
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=w AND m.user_id=u AND m.active)
 OR NOT EXISTS(SELECT 1 FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.auth_user_id=u AND e.active AND e.role='admin')
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_employee_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1 OR p_active IS NULL
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 SELECT e.auth_user_id INTO target FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.id=p_employee_id;
 IF NOT FOUND OR target IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_LINKED_EMPLOYEE_REQUIRED' USING ERRCODE='P0002'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(w::text||':'||target::text||':employee-eval',0));
 SELECT e.* INTO old_row FROM public.employee_evaluation_employees e WHERE e.workspace_id=w AND e.id=p_employee_id FOR UPDATE;
 IF NOT FOUND OR old_row.auth_user_id IS DISTINCT FROM target THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_IDENTITY_RECONCILIATION_REQUIRED' USING ERRCODE='40001'; END IF;
 IF old_row.revision<>p_expected_revision THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 IF old_row.active=p_active THEN RETURN to_jsonb(old_row)-'auth_user_id'; END IF;
 IF target=u AND NOT p_active THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_SELF_ADMIN_PROTECTED' USING ERRCODE='42501'; END IF;
 next_role:=old_row.role;
 IF p_active THEN
  IF NOT EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
   WHERE m.workspace_id=w AND m.user_id=target AND m.active)
  THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_PERSON_NOT_VERIFIED' USING ERRCODE='22023'; END IF;
  IF NOT public.is_platform_admin(target) THEN
   next_role:=coalesce(public.apsyntra_scoped_module_role('employee-eval',target,w),old_row.role);
  END IF;
  IF next_role NOT IN ('admin','supervisor','employee') THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ROLE_RECONCILIATION_REQUIRED' USING ERRCODE='22023'; END IF;
 END IF;
 IF (NOT p_active OR next_role='employee') AND EXISTS(SELECT 1 FROM public.employee_evaluation_employees e
 WHERE e.workspace_id=w AND e.supervisor_id=p_employee_id AND e.active)
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_DIRECT_REPORTS_PRESENT' USING ERRCODE='22023'; END IF;
 UPDATE public.employee_evaluation_employees e SET active=p_active,role=next_role,revision=e.revision+1,updated_at=clock_timestamp()
 WHERE e.workspace_id=w AND e.id=p_employee_id RETURNING * INTO saved;
 INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary,actor_user_id,metadata)
 VALUES(w,'UPDATE','employee',p_employee_id::text,'Linked employee participation changed',u,
 jsonb_build_object('previousRevision',old_row.revision,'revision',saved.revision,'previousActive',old_row.active,
 'active',saved.active,'previousRole',old_row.role,'role',saved.role,'supervisorId',old_row.supervisor_id));
 RETURN to_jsonb(saved)-'auth_user_id';
END $$;
REVOKE ALL ON FUNCTION public.employee_evaluation_linked_lifecycle_v1(uuid,uuid,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_linked_lifecycle_v1(uuid,uuid,bigint,boolean) TO authenticated;
COMMIT;
