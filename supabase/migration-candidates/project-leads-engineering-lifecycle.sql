-- Inactive R8 lifecycle candidate; depends on the qualified Engineering foundation.
-- Original FR-E3 through FR-E6. No schema/table changes, no binary processing.
BEGIN;
CREATE FUNCTION project_leads.engineering_text(f jsonb,k text,n integer,required boolean DEFAULT false) RETURNS text
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE v text;
BEGIN
 IF jsonb_typeof(f->k) IS DISTINCT FROM 'string' OR length(f->>k)>n THEN
  RAISE EXCEPTION 'Invalid engineering field: %',k USING ERRCODE='22023';
 END IF;
 v:=nullif(btrim(f->>k),'');
 IF required AND v IS NULL THEN RAISE EXCEPTION '% is required',k USING ERRCODE='22023'; END IF;
 RETURN v;
END $pl$;

CREATE FUNCTION project_leads.engineering_parent(k uuid) RETURNS project_leads.leads
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE l project_leads.leads%ROWTYPE;
BEGIN
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 RETURN l;
END $pl$;

CREATE FUNCTION project_leads.engineering_revision(k uuid,expected integer,actual integer) RETURNS void
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
BEGIN
 IF (k IS NULL AND expected IS NOT NULL) OR (k IS NOT NULL AND (expected IS NULL OR expected<1)) THEN
  RAISE EXCEPTION 'Invalid record revision' USING ERRCODE='22023';
 END IF;
 IF k IS NOT NULL AND actual IS DISTINCT FROM expected THEN
  RAISE EXCEPTION 'This record changed. Reload the engineering workspace before saving.' USING ERRCODE='PT409';
 END IF;
END $pl$;

CREATE FUNCTION project_leads.engineering_optional_date(f jsonb,k text) RETURNS date
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE v text;
BEGIN
 IF f->k IS NULL OR f->k='null'::jsonb THEN RETURN NULL; END IF;
 v:=project_leads.engineering_text(f,k,40,true);
 IF v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid date: %',k USING ERRCODE='22023'; END IF;
 RETURN v::date;
END $pl$;

CREATE FUNCTION project_leads.engineering_user(f jsonb,k text,previous uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE uid uuid;
BEGIN
 IF f->k IS NULL OR f->k='null'::jsonb THEN RETURN NULL; END IF;
 uid:=project_leads.engineering_text(f,k,36,true)::uuid;
 IF uid IS DISTINCT FROM previous THEN
  PERFORM 1 FROM project_leads.users WHERE id=uid AND status='ACTIVE' AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Select an active user' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN uid;
END $pl$;

CREATE FUNCTION project_leads.write_engineering_register(w uuid,k uuid,r uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 before_row project_leads.engineering_register_items%ROWTYPE; after_row project_leads.engineering_register_items%ROWTYPE;
 title_value text; description_value text; owner_id uuid; due date; resolved timestamptz; kind_value project_leads.engineering_item_kind; status_value project_leads.engineering_item_status;
BEGIN
 IF jsonb_typeof(f) IS DISTINCT FROM 'object' OR f-ARRAY['kind','title','description','ownerId','status','dueDate']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid register fields' USING ERRCODE='22023'; END IF;
 PERFORM project_leads.engineering_parent(k);
 IF r IS NOT NULL THEN
  SELECT * INTO before_row FROM project_leads.engineering_register_items WHERE id=r AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Engineering register item not found' USING ERRCODE='PT404'; END IF;
 END IF;
 PERFORM project_leads.engineering_revision(r,expected,before_row.version);
 kind_value:=project_leads.engineering_text(f,'kind',20,true)::project_leads.engineering_item_kind;
 status_value:=project_leads.engineering_text(f,'status',20,true)::project_leads.engineering_item_status;
 title_value:=project_leads.engineering_text(f,'title',240,true); description_value:=project_leads.engineering_text(f,'description',10000);
 owner_id:=project_leads.engineering_user(f,'ownerId',before_row."ownerId"); due:=project_leads.engineering_optional_date(f,'dueDate');
 resolved:=CASE WHEN status_value IN ('RESOLVED','CLOSED') THEN coalesce(before_row."resolvedAt",clock_timestamp()) END;
 IF r IS NULL THEN
  INSERT INTO project_leads.engineering_register_items(id,"leadId",kind,title,description,"ownerId",status,"dueDate","resolvedAt","createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),k,kind_value,title_value,description_value,owner_id,status_value,due,resolved,actor,actor,clock_timestamp()) RETURNING * INTO after_row;
 ELSE
  UPDATE project_leads.engineering_register_items SET kind=kind_value,title=title_value,description=description_value,"ownerId"=owner_id,status=status_value,"dueDate"=due,"resolvedAt"=resolved,"updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=r RETURNING * INTO after_row;
 END IF;
 PERFORM project_leads.client_audit(actor,CASE WHEN r IS NULL THEN 'engineering.register.created' ELSE 'engineering.register.updated' END,'engineering_register_item',after_row.id,CASE WHEN r IS NULL THEN to_jsonb(after_row) ELSE jsonb_build_object('before',to_jsonb(before_row),'after',to_jsonb(after_row)) END);
 RETURN project_leads.read_engineering(w,k,25,0)||jsonb_build_object('mutation',jsonb_build_object('kind','register','id',after_row.id,'leadId',k,'version',after_row.version));
END $pl$;

CREATE FUNCTION project_leads.write_engineering_visit(w uuid,k uuid,r uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 before_row project_leads.site_visits%ROWTYPE; after_row project_leads.site_visits%ROWTYPE;
 status_value project_leads.site_visit_status; scheduled timestamptz; scheduled_text text; completed timestamptz;
 findings_value text; item jsonb; label_value text; url_value text; items jsonb:='[]'; urls jsonb:='[]'; checklist_value jsonb;
BEGIN
 IF jsonb_typeof(f) IS DISTINCT FROM 'object' OR f-ARRAY['scheduledAt','status','findings','checklist','photoUrls']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid visit fields' USING ERRCODE='22023'; END IF;
 PERFORM project_leads.engineering_parent(k);
 IF r IS NOT NULL THEN
  SELECT * INTO before_row FROM project_leads.site_visits WHERE id=r AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site visit not found' USING ERRCODE='PT404'; END IF;
 END IF;
 PERFORM project_leads.engineering_revision(r,expected,before_row.version);
 scheduled_text:=project_leads.engineering_text(f,'scheduledAt',40,true);
 IF scheduled_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]{1,3})?)?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN RAISE EXCEPTION 'Select a valid visit date and time' USING ERRCODE='22023'; END IF;
 scheduled:=scheduled_text::timestamptz;
 status_value:=project_leads.engineering_text(f,'status',20,true)::project_leads.site_visit_status;
 findings_value:=project_leads.engineering_text(f,'findings',10000);
 IF jsonb_typeof(f->'checklist') IS DISTINCT FROM 'array' OR jsonb_typeof(f->'photoUrls') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid visit checklist or references' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(f->'checklist')>60 OR jsonb_array_length(f->'photoUrls')>20 THEN RAISE EXCEPTION 'Visit checklist or references exceed original limits' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(f->'checklist') LOOP
  IF jsonb_typeof(item)<>'object' OR item-ARRAY['label','done']<>'{}'::jsonb OR jsonb_typeof(item->'done') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid checklist item' USING ERRCODE='22023'; END IF;
  label_value:=project_leads.engineering_text(item,'label',240,true);
  items:=items||jsonb_build_array(jsonb_build_object('label',label_value,'done',item->'done'));
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(f->'photoUrls') LOOP
  IF jsonb_typeof(item)<>'string' THEN RAISE EXCEPTION 'Invalid photo reference' USING ERRCODE='22023'; END IF;
  url_value:=item#>>'{}';
  IF length(url_value)>2000 OR url_value !~ '^https://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$' THEN RAISE EXCEPTION 'Use HTTPS photo references' USING ERRCODE='22023'; END IF;
  IF NOT urls @> jsonb_build_array(url_value) THEN urls:=urls||jsonb_build_array(url_value); END IF;
 END LOOP;
 checklist_value:=jsonb_build_object('items',items,'photoUrls',urls);
 completed:=CASE WHEN status_value='COMPLETED' THEN coalesce(before_row."completedAt",clock_timestamp()) END;
 IF r IS NULL THEN
  INSERT INTO project_leads.site_visits(id,"leadId","scheduledAt","completedAt",status,findings,checklist,"createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),k,scheduled,completed,status_value,findings_value,checklist_value,actor,actor,clock_timestamp()) RETURNING * INTO after_row;
 ELSE
  UPDATE project_leads.site_visits SET "scheduledAt"=scheduled,"completedAt"=completed,status=status_value,findings=findings_value,checklist=checklist_value,"updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=r RETURNING * INTO after_row;
 END IF;
 PERFORM project_leads.client_audit(actor,CASE WHEN r IS NULL THEN 'engineering.visit.created' ELSE 'engineering.visit.updated' END,'site_visit',after_row.id,CASE WHEN r IS NULL THEN to_jsonb(after_row) ELSE jsonb_build_object('before',to_jsonb(before_row),'after',to_jsonb(after_row)) END);
 RETURN project_leads.read_engineering(w,k,25,0)||jsonb_build_object('mutation',jsonb_build_object('kind','visits','id',after_row.id,'leadId',k,'version',after_row.version));
END $pl$;

CREATE FUNCTION project_leads.write_engineering_deliverable(w uuid,k uuid,r uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 before_row project_leads.design_deliverables%ROWTYPE; after_row project_leads.design_deliverables%ROWTYPE;
 kind_value text; title_value text; revision_value text; status_value project_leads.deliverable_status;
 due date; reviewer uuid; reviewed_at timestamptz; notes text; changed_revision boolean; reviewed boolean;
BEGIN
 IF jsonb_typeof(f) IS DISTINCT FROM 'object' OR f-ARRAY['kind','title','revision','status','dueDate','reviewedById','reviewNotes']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid deliverable fields' USING ERRCODE='22023'; END IF;
 -- Always lock parent before child. Technical review changes serialize with stage transitions.
 PERFORM project_leads.engineering_parent(k);
 IF r IS NOT NULL THEN
  SELECT * INTO before_row FROM project_leads.design_deliverables WHERE id=r AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Design deliverable not found' USING ERRCODE='PT404'; END IF;
 END IF;
 PERFORM project_leads.engineering_revision(r,expected,before_row.version);
 kind_value:=project_leads.engineering_text(f,'kind',80,true); title_value:=project_leads.engineering_text(f,'title',240,true);
 revision_value:=project_leads.engineering_text(f,'revision',20,true); status_value:=project_leads.engineering_text(f,'status',20,true)::project_leads.deliverable_status;
 due:=project_leads.engineering_optional_date(f,'dueDate'); notes:=project_leads.engineering_text(f,'reviewNotes',10000);
 changed_revision:=r IS NOT NULL AND (before_row.revision<>revision_value OR before_row.kind<>kind_value);
 IF changed_revision THEN status_value:='DRAFT'; notes:=NULL; END IF;
 reviewed:=status_value IN ('APPROVED','REJECTED');
 IF reviewed THEN
  IF r IS NULL OR before_row.status NOT IN ('IN_REVIEW',status_value) THEN RAISE EXCEPTION 'Send this revision for review before recording its review result' USING ERRCODE='22023'; END IF;
  reviewer:=project_leads.engineering_user(f,'reviewedById');
  IF reviewer IS NULL THEN RAISE EXCEPTION 'Select the reviewer' USING ERRCODE='22023'; END IF;
  IF kind_value='Technical review' AND status_value='APPROVED' AND NOT EXISTS(SELECT 1 FROM project_leads.lead_assignees WHERE "leadId"=k AND "userId"=reviewer AND "archivedAt" IS NULL AND lower("roleOnLead")='lead engineer') THEN RAISE EXCEPTION 'Select an assigned lead engineer for the technical sign-off' USING ERRCODE='22023'; END IF;
  reviewed_at:=CASE WHEN before_row.status=status_value AND before_row."reviewedById"=reviewer THEN coalesce(before_row."reviewedAt",clock_timestamp()) ELSE clock_timestamp() END;
 END IF;
 IF kind_value='Technical review' OR before_row.kind='Technical review' THEN
  UPDATE project_leads.leads SET version=version+1,"updatedById"=actor,"updatedAt"=clock_timestamp() WHERE id=k;
 END IF;
 IF r IS NULL THEN
  INSERT INTO project_leads.design_deliverables(id,"leadId",kind,title,revision,status,"dueDate","reviewedById","reviewedAt","reviewNotes","createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),k,kind_value,title_value,revision_value,status_value,due,reviewer,reviewed_at,notes,actor,actor,clock_timestamp()) RETURNING * INTO after_row;
 ELSE
  UPDATE project_leads.design_deliverables SET kind=kind_value,title=title_value,revision=revision_value,status=status_value,"dueDate"=due,"reviewedById"=reviewer,"reviewedAt"=reviewed_at,"reviewNotes"=notes,"updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=r RETURNING * INTO after_row;
 END IF;
 PERFORM project_leads.client_audit(actor,CASE WHEN r IS NULL THEN 'engineering.deliverable.created' ELSE 'engineering.deliverable.updated' END,'design_deliverable',after_row.id,CASE WHEN r IS NULL THEN to_jsonb(after_row) ELSE jsonb_build_object('before',to_jsonb(before_row),'after',to_jsonb(after_row)) END);
 RETURN project_leads.read_engineering(w,k,25,0)||jsonb_build_object('mutation',jsonb_build_object('kind','deliverables','id',after_row.id,'leadId',k,'version',after_row.version));
END $pl$;

CREATE FUNCTION project_leads.save_engineering_review_policy(w uuid,k uuid,expected integer,required boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 before_value boolean; effective_at timestamptz:=date_trunc('milliseconds',now()); setting_key text:='engineering_review_required:'||k::text;
BEGIN
 IF c->'actor'->>'role'<>'admin' THEN RAISE EXCEPTION 'Technical review policy requires Admin' USING ERRCODE='42501'; END IF;
 IF required IS NULL THEN RAISE EXCEPTION 'Review policy required' USING ERRCODE='22023'; END IF;
 PERFORM project_leads.lock_lead(k,expected);
 SELECT s.value='true'::jsonb INTO before_value FROM project_leads.settings s WHERE key=setting_key AND "archivedAt" IS NULL AND "effectiveFrom"<=now() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 -- Preserve unique effective timestamps and avoid an older transaction superseding a newer setting.
 IF EXISTS(SELECT 1 FROM project_leads.settings WHERE key=setting_key AND "effectiveFrom">=effective_at AND "effectiveFrom"<=clock_timestamp()) THEN RAISE EXCEPTION 'Review policy changed. Reload before saving.' USING ERRCODE='PT409'; END IF;
 INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),setting_key,to_jsonb(required),effective_at,actor,actor,clock_timestamp());
 UPDATE project_leads.leads SET version=expected+1,"updatedById"=actor,"updatedAt"=clock_timestamp() WHERE id=k;
 PERFORM project_leads.client_audit(actor,'engineering.review-policy.updated','lead',k,jsonb_build_object('before',coalesce(before_value,false),'after',required));
 RETURN project_leads.read_engineering(w,k,25,0);
END $pl$;

CREATE FUNCTION public.project_leads_create_engineering_register_v1(p_workspace_id uuid,p_lead_id uuid,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_engineering_register(p_workspace_id,p_lead_id,NULL,NULL,p_fields) $pl$;
CREATE FUNCTION public.project_leads_update_engineering_register_v1(p_workspace_id uuid,p_lead_id uuid,p_record_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_engineering_register(p_workspace_id,p_lead_id,p_record_id,coalesce(p_expected_version,0),p_fields) $pl$;
CREATE FUNCTION public.project_leads_create_engineering_visit_v1(p_workspace_id uuid,p_lead_id uuid,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_engineering_visit(p_workspace_id,p_lead_id,NULL,NULL,p_fields) $pl$;
CREATE FUNCTION public.project_leads_update_engineering_visit_v1(p_workspace_id uuid,p_lead_id uuid,p_record_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_engineering_visit(p_workspace_id,p_lead_id,p_record_id,coalesce(p_expected_version,0),p_fields) $pl$;
CREATE FUNCTION public.project_leads_create_engineering_deliverable_v1(p_workspace_id uuid,p_lead_id uuid,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_engineering_deliverable(p_workspace_id,p_lead_id,NULL,NULL,p_fields) $pl$;
CREATE FUNCTION public.project_leads_update_engineering_deliverable_v1(p_workspace_id uuid,p_lead_id uuid,p_record_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_engineering_deliverable(p_workspace_id,p_lead_id,p_record_id,coalesce(p_expected_version,0),p_fields) $pl$;
CREATE FUNCTION public.project_leads_save_engineering_review_policy_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_required boolean) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.save_engineering_review_policy(p_workspace_id,p_lead_id,p_expected_version,p_required) $pl$;
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true,'engineeringLifecycle',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.engineering_text(jsonb,text,integer,boolean),project_leads.engineering_parent(uuid),project_leads.engineering_revision(uuid,integer,integer),project_leads.engineering_optional_date(jsonb,text),project_leads.engineering_user(jsonb,text,uuid),project_leads.write_engineering_register(uuid,uuid,uuid,integer,jsonb),project_leads.write_engineering_visit(uuid,uuid,uuid,integer,jsonb),project_leads.write_engineering_deliverable(uuid,uuid,uuid,integer,jsonb),project_leads.save_engineering_review_policy(uuid,uuid,integer,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.write_engineering_register(uuid,uuid,uuid,integer,jsonb),project_leads.write_engineering_visit(uuid,uuid,uuid,integer,jsonb),project_leads.write_engineering_deliverable(uuid,uuid,uuid,integer,jsonb),project_leads.save_engineering_review_policy(uuid,uuid,integer,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_create_engineering_register_v1(uuid,uuid,jsonb),public.project_leads_update_engineering_register_v1(uuid,uuid,uuid,integer,jsonb),public.project_leads_create_engineering_visit_v1(uuid,uuid,jsonb),public.project_leads_update_engineering_visit_v1(uuid,uuid,uuid,integer,jsonb),public.project_leads_create_engineering_deliverable_v1(uuid,uuid,jsonb),public.project_leads_update_engineering_deliverable_v1(uuid,uuid,uuid,integer,jsonb),public.project_leads_save_engineering_review_policy_v1(uuid,uuid,integer,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_create_engineering_register_v1(uuid,uuid,jsonb),public.project_leads_update_engineering_register_v1(uuid,uuid,uuid,integer,jsonb),public.project_leads_create_engineering_visit_v1(uuid,uuid,jsonb),public.project_leads_update_engineering_visit_v1(uuid,uuid,uuid,integer,jsonb),public.project_leads_create_engineering_deliverable_v1(uuid,uuid,jsonb),public.project_leads_update_engineering_deliverable_v1(uuid,uuid,uuid,integer,jsonb),public.project_leads_save_engineering_review_policy_v1(uuid,uuid,integer,boolean) TO authenticated;
COMMIT;
