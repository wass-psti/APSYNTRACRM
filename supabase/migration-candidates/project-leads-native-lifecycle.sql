-- Inactive candidate. Depends on project-leads-native-intake.sql.
-- Port of certified standalone leads.service.ts update, replaceAssignees and changeStage.
BEGIN;
CREATE FUNCTION project_leads.lock_lead(k uuid,expected integer) RETURNS project_leads.leads
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE l project_leads.leads%ROWTYPE;
BEGIN
 IF k IS NULL OR expected IS NULL OR expected<1 THEN RAISE EXCEPTION 'Lead and version required' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='22023'; END IF;
 IF l.version<>expected THEN RAISE EXCEPTION 'Lead changed. Reload before saving.' USING ERRCODE='PT409'; END IF;
 RETURN l;
END $pl$;

CREATE FUNCTION project_leads.update_lead(w uuid,k uuid,expected integer,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 old_row project_leads.leads%ROWTYPE; l project_leads.leads%ROWTYPE;
 ty project_leads.lead_type_definitions%ROWTYPE; src project_leads.lead_source_definitions%ROWTYPE;
 effective jsonb; field_name text; missing text[]:=ARRAY[]::text[];
BEGIN
 IF fields IS NULL OR jsonb_typeof(fields)<>'object' OR fields-ARRAY['name','clientId','typeKey','sourceKey','contactId','siteId','description','designObjectives','dueDate','timelineStart','timelineEnd','scopeIn','scopeOut','standards','priority']<>'{}'::jsonb
 OR EXISTS(SELECT 1 FROM jsonb_each(fields) e WHERE jsonb_typeof(e.value) NOT IN ('string','null')) THEN RAISE EXCEPTION 'Invalid lead edit' USING ERRCODE='22023'; END IF;
 old_row:=project_leads.lock_lead(k,expected); l:=old_row;
 IF fields ? 'name' THEN l.name:=btrim(fields->>'name'); END IF;
 IF coalesce(project_leads.normalize_client_name(l.name),'')='' OR length(l.name)>240 THEN RAISE EXCEPTION 'Valid lead name required' USING ERRCODE='22023'; END IF;
 IF fields ? 'clientId' THEN
  l."clientId":=(fields->>'clientId')::uuid;
  IF l."clientId" IS NULL THEN RAISE EXCEPTION 'Active client required' USING ERRCODE='22023'; END IF;
 END IF;
 IF l."clientId" IS NOT NULL THEN
  PERFORM 1 FROM project_leads.clients WHERE id=l."clientId" AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active client required' USING ERRCODE='22023'; END IF;
 END IF;
 IF fields ? 'contactId' THEN l."contactId":=nullif(fields->>'contactId','')::uuid;
 ELSIF l."clientId" IS DISTINCT FROM old_row."clientId" THEN l."contactId":=NULL; END IF;
 IF fields ? 'siteId' THEN l."siteId":=nullif(fields->>'siteId','')::uuid;
 ELSIF l."clientId" IS DISTINCT FROM old_row."clientId" THEN l."siteId":=NULL; END IF;
 IF l."contactId" IS NOT NULL THEN
  PERFORM 1 FROM project_leads.contacts WHERE id=l."contactId" AND "clientId"=l."clientId" AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contact must belong to client' USING ERRCODE='22023'; END IF;
 END IF;
 IF l."siteId" IS NOT NULL THEN
  PERFORM 1 FROM project_leads.sites WHERE id=l."siteId" AND "clientId"=l."clientId" AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site must belong to client' USING ERRCODE='22023'; END IF;
 END IF;
 IF fields ? 'typeKey' THEN
  SELECT * INTO ty FROM project_leads.lead_type_definitions WHERE key=fields->>'typeKey' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active lead type required' USING ERRCODE='22023'; END IF;
  l."typeId":=ty.id;
 ELSE SELECT * INTO ty FROM project_leads.lead_type_definitions WHERE id=l."typeId"; END IF;
 IF fields ? 'sourceKey' THEN
  SELECT * INTO src FROM project_leads.lead_source_definitions WHERE key=fields->>'sourceKey' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active lead source required' USING ERRCODE='22023'; END IF;
  l."sourceId":=src.id;
 ELSE SELECT * INTO src FROM project_leads.lead_source_definitions WHERE id=l."sourceId"; END IF;
 IF fields ? 'description' THEN l.description:=nullif(btrim(fields->>'description'),''); END IF;
 IF fields ? 'designObjectives' THEN l."designObjectives":=nullif(btrim(fields->>'designObjectives'),''); END IF;
 IF fields ? 'scopeIn' THEN l."scopeIn":=nullif(btrim(fields->>'scopeIn'),''); END IF;
 IF fields ? 'scopeOut' THEN l."scopeOut":=nullif(btrim(fields->>'scopeOut'),''); END IF;
 IF fields ? 'standards' THEN l.standards:=nullif(btrim(fields->>'standards'),''); END IF;
 IF fields ? 'dueDate' THEN l."dueDate":=nullif(fields->>'dueDate','')::date; END IF;
 IF fields ? 'timelineStart' THEN l."timelineStart":=nullif(fields->>'timelineStart','')::date; END IF;
 IF fields ? 'timelineEnd' THEN l."timelineEnd":=nullif(fields->>'timelineEnd','')::date; END IF;
 IF fields ? 'priority' THEN l.priority:=btrim(fields->>'priority'); END IF;
 IF coalesce(l.priority,'')='' OR length(l.priority)>20 OR l."timelineStart">l."timelineEnd" THEN RAISE EXCEPTION 'Invalid priority or timeline' USING ERRCODE='22023'; END IF;
 effective:=to_jsonb(l)||jsonb_build_object('typeKey',ty.key,'sourceKey',src.key);
 FOREACH field_name IN ARRAY coalesce(ty."requiredFields",ARRAY[]::text[]) LOOP
  IF field_name='assignees' THEN
   IF NOT EXISTS(SELECT 1 FROM project_leads.lead_assignees WHERE "leadId"=k AND "archivedAt" IS NULL) THEN missing:=array_append(missing,field_name); END IF;
  ELSIF coalesce(btrim(effective->>field_name),'')='' THEN missing:=array_append(missing,field_name); END IF;
 END LOOP;
 IF cardinality(missing)>0 THEN RAISE EXCEPTION 'Complete configured required fields: %',array_to_string(missing,', ') USING ERRCODE='22023'; END IF;
 UPDATE project_leads.leads SET name=l.name,"clientId"=l."clientId","typeId"=l."typeId","sourceId"=l."sourceId",
 "contactId"=l."contactId","siteId"=l."siteId",description=l.description,"designObjectives"=l."designObjectives","scopeIn"=l."scopeIn","scopeOut"=l."scopeOut",standards=l.standards,
 "dueDate"=l."dueDate","timelineStart"=l."timelineStart","timelineEnd"=l."timelineEnd",priority=l.priority,
 "updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=k;
 PERFORM project_leads.client_audit(actor,'lead.updated','lead',k,jsonb_build_object('before',jsonb_build_object('name',old_row.name,'designObjectives',old_row."designObjectives"),'after',jsonb_build_object('name',l.name,'designObjectives',l."designObjectives")));
 RETURN project_leads.read_lead_overview(w,k);
END $pl$;

CREATE FUNCTION project_leads.replace_lead_assignees(w uuid,k uuid,expected integer,desired jsonb,reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid; l project_leads.leads%ROWTYPE;
 item jsonb; uid uuid; role_value text; ids uuid[]:=ARRAY[]::uuid[]; new_ids uuid[]:=ARRAY[]::uuid[];
 a project_leads.lead_assignees%ROWTYPE; event_name text;
BEGIN
 IF jsonb_typeof(desired) IS DISTINCT FROM 'array' OR jsonb_array_length(desired) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Select at least one active assignee' USING ERRCODE='22023'; END IF;
 l:=project_leads.lock_lead(k,expected);
 FOR item IN SELECT value FROM jsonb_array_elements(desired) LOOP
  IF jsonb_typeof(item)<>'object' OR item-ARRAY['userId','roleOnLead']<>'{}'::jsonb OR jsonb_typeof(item->'userId') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'roleOnLead') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid assignee' USING ERRCODE='22023'; END IF;
  uid:=(item->>'userId')::uuid; role_value:=btrim(item->>'roleOnLead');
  IF uid IS NULL OR uid=ANY(ids) OR coalesce(role_value,'')='' OR length(role_value)>40 THEN RAISE EXCEPTION 'Unique assignee and lead role required' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM project_leads.users WHERE id=uid AND status='ACTIVE' AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Every assignee must be active' USING ERRCODE='22023'; END IF;
  ids:=array_append(ids,uid);
 END LOOP;
 FOR a IN SELECT * FROM project_leads.lead_assignees WHERE "leadId"=k AND "archivedAt" IS NULL AND NOT ("userId"=ANY(ids)) LOOP
  UPDATE project_leads.lead_assignees SET "archivedAt"=clock_timestamp(),"updatedAt"=clock_timestamp(),"updatedById"=actor,version=version+1 WHERE id=a.id;
  INSERT INTO project_leads.lead_assignment_history(id,"leadId","userId","assignedById",action,reason,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,a."userId",actor,'UNASSIGNED',reason,actor,actor,clock_timestamp());
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(desired) LOOP
  uid:=(item->>'userId')::uuid; role_value:=btrim(item->>'roleOnLead'); event_name:=NULL;
  SELECT * INTO a FROM project_leads.lead_assignees WHERE "leadId"=k AND "userId"=uid;
  IF NOT FOUND THEN
   INSERT INTO project_leads.lead_assignees(id,"leadId","userId","roleOnLead","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,uid,role_value,actor,actor,clock_timestamp());
   event_name:='ASSIGNED'; new_ids:=array_append(new_ids,uid);
  ELSIF a."archivedAt" IS NOT NULL THEN
   UPDATE project_leads.lead_assignees SET "archivedAt"=NULL,"roleOnLead"=role_value,"updatedAt"=clock_timestamp(),"updatedById"=actor,version=version+1 WHERE id=a.id;
   event_name:='REASSIGNED'; new_ids:=array_append(new_ids,uid);
  ELSIF a."roleOnLead" IS DISTINCT FROM role_value THEN
   UPDATE project_leads.lead_assignees SET "roleOnLead"=role_value,"updatedAt"=clock_timestamp(),"updatedById"=actor,version=version+1 WHERE id=a.id;
   event_name:='ROLE_CHANGED';
  END IF;
  IF event_name IS NOT NULL THEN
   INSERT INTO project_leads.lead_assignment_history(id,"leadId","userId","assignedById",action,reason,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,uid,actor,event_name,reason,actor,actor,clock_timestamp());
  END IF;
 END LOOP;
 UPDATE project_leads.leads SET "updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=k;
 INSERT INTO project_leads.notifications(id,"userId",type,"entityType","entityId",payload,channel,"createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),u.id,'assignment','lead',k,jsonb_build_object('leadId',k,'title',l.name),'in_app',actor,actor,clock_timestamp()
 FROM project_leads.users u WHERE u.id=ANY(new_ids) AND u.id<>actor AND coalesce(u."notificationPreferences"->'assignment','true'::jsonb)<>'false'::jsonb;
 PERFORM project_leads.client_audit(actor,'lead.assignees.replaced','lead',k,jsonb_build_object('assignees',desired,'reason',reason));
 RETURN project_leads.read_lead_overview(w,k);
END $pl$;

CREATE FUNCTION project_leads.change_lead_stage(w uuid,k uuid,expected integer,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid; l project_leads.leads%ROWTYPE;
 target project_leads.stage_definitions%ROWTYPE; current_key text; owner_id uuid; lost_id uuid; review_required jsonb; review_row project_leads.design_deliverables%ROWTYPE;
 missing text[]:=ARRAY[]::text[]; stage_reason text;
BEGIN
 IF fields IS NULL OR jsonb_typeof(fields)<>'object' OR fields-ARRAY['stageKey','reason','stuckReason','stuckOwnerId','lostReasonId']<>'{}'::jsonb OR EXISTS(SELECT 1 FROM jsonb_each(fields) e WHERE jsonb_typeof(e.value) NOT IN ('string','null')) THEN RAISE EXCEPTION 'Invalid stage change' USING ERRCODE='22023'; END IF;
 l:=project_leads.lock_lead(k,expected);
 SELECT key INTO current_key FROM project_leads.stage_definitions WHERE id=l."stageId";
 SELECT * INTO target FROM project_leads.stage_definitions WHERE key=fields->>'stageKey' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active stage required' USING ERRCODE='22023'; END IF;
 IF target.id=l."stageId" THEN RETURN project_leads.read_lead_overview(w,k); END IF;
 IF current_key='handed_over' OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Handover is completed. Reopen before changing the stage.' USING ERRCODE='PT409'; END IF;
 IF target.key='costing' THEN
  IF coalesce(btrim(l."designObjectives"),'')='' THEN missing:=array_append(missing,'Add design objectives'); END IF;
  IF NOT EXISTS(SELECT 1 FROM project_leads.lead_assignees WHERE "leadId"=k AND "archivedAt" IS NULL) THEN missing:=array_append(missing,'Assign at least one person'); END IF;
  SELECT value INTO review_required FROM project_leads.settings WHERE key='engineering_review_required:'||k::text AND "archivedAt" IS NULL AND "effectiveFrom"<=statement_timestamp()::timestamptz(3) ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
  IF review_required='true'::jsonb THEN
   SELECT * INTO review_row FROM project_leads.design_deliverables WHERE "leadId"=k AND kind='Technical review' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
   IF review_row.status IS DISTINCT FROM 'APPROVED' OR review_row."reviewedById" IS NULL OR review_row."reviewedAt" IS NULL THEN missing:=array_append(missing,'Record technical review sign-off'); END IF;
  END IF;
 ELSIF target.key='quoted' THEN
  IF NOT EXISTS(SELECT 1 FROM project_leads.quotes WHERE "leadId"=k AND status='SENT' AND "archivedAt" IS NULL) THEN missing:=array_append(missing,'Send a quote before moving to Quoted'); END IF;
  IF EXISTS(SELECT 1 FROM project_leads.quotes q JOIN project_leads.quote_lines ql ON ql."quoteId"=q.id JOIN project_leads.boq_lines b ON b.id=ql."boqLineId" WHERE q."leadId"=k AND q.status='SENT' AND q."archivedAt" IS NULL AND b."priceStatus"<>'PRICED') THEN missing:=array_append(missing,'Included BOQ lines still need buying prices'); END IF;
 ELSIF target.key='po_received' THEN
  IF NOT EXISTS(SELECT 1 FROM project_leads.quotes WHERE "leadId"=k AND status='ACCEPTED' AND "archivedAt" IS NULL) AND NOT EXISTS(SELECT 1 FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL) THEN missing:=array_append(missing,'Record an accepted quote or purchase order'); END IF;
 ELSIF target.key='handed_over' THEN missing:=array_append(missing,'Use the handover action');
 ELSIF target.key='stuck' THEN
  owner_id:=nullif(fields->>'stuckOwnerId','')::uuid;
  IF coalesce(btrim(fields->>'stuckReason'),'')='' THEN missing:=array_append(missing,'Enter a Stuck reason'); END IF;
  IF NOT EXISTS(SELECT 1 FROM project_leads.users WHERE id=owner_id AND status='ACTIVE' AND "archivedAt" IS NULL) THEN missing:=array_append(missing,'Choose an active Stuck owner'); END IF;
 ELSIF target.key='lost' THEN
  lost_id:=nullif(fields->>'lostReasonId','')::uuid;
  IF NOT EXISTS(SELECT 1 FROM project_leads.lost_reasons WHERE id=lost_id AND "isActive" AND "archivedAt" IS NULL) THEN missing:=array_append(missing,'Choose an active lost reason'); END IF;
 END IF;
 IF cardinality(missing)>0 THEN RAISE EXCEPTION 'Stage requirements: %',array_to_string(missing,'; ') USING ERRCODE='PT409'; END IF;
 stage_reason:=coalesce(nullif(btrim(fields->>'reason'),''),CASE WHEN target.key='stuck' THEN nullif(btrim(fields->>'stuckReason'),'') END);
 UPDATE project_leads.leads SET "stageId"=target.id,"stuckReason"=CASE WHEN target.key='stuck' THEN btrim(fields->>'stuckReason') ELSE l."stuckReason" END,
 "stuckOwnerId"=CASE WHEN target.key='stuck' THEN owner_id ELSE l."stuckOwnerId" END,"lostReasonId"=CASE WHEN target.key='lost' THEN lost_id ELSE l."lostReasonId" END,
 "updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=k;
 INSERT INTO project_leads.stage_history(id,"leadId","fromStageId","toStageId","changedById",reason,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,l."stageId",target.id,actor,stage_reason,actor,actor,clock_timestamp());
 INSERT INTO project_leads.notifications(id,"userId",type,"entityType","entityId",payload,channel,"createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),u.id,'stage','lead',k,jsonb_build_object('leadId',k,'stage',target.key),'in_app',actor,actor,clock_timestamp()
 FROM project_leads.lead_assignees a JOIN project_leads.users u ON u.id=a."userId" WHERE a."leadId"=k AND a."archivedAt" IS NULL AND u.id<>actor AND u.status='ACTIVE' AND u."archivedAt" IS NULL AND coalesce(u."notificationPreferences"->'stage','true'::jsonb)<>'false'::jsonb;
 PERFORM project_leads.client_audit(actor,'lead.stage.changed','lead',k,jsonb_build_object('from',current_key,'to',target.key,'reason',coalesce(fields->>'reason',fields->>'stuckReason')));
 RETURN project_leads.read_lead_overview(w,k);
END $pl$;

CREATE FUNCTION public.project_leads_update_lead_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.update_lead(p_workspace_id,p_lead_id,p_expected_version,p_fields) $pl$;
CREATE FUNCTION public.project_leads_replace_assignees_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_assignees jsonb,p_reason text DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.replace_lead_assignees(p_workspace_id,p_lead_id,p_expected_version,p_assignees,p_reason) $pl$;
CREATE FUNCTION public.project_leads_change_stage_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.change_lead_stage(p_workspace_id,p_lead_id,p_expected_version,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.lock_lead(uuid,integer),project_leads.update_lead(uuid,uuid,integer,jsonb),project_leads.replace_lead_assignees(uuid,uuid,integer,jsonb,text),project_leads.change_lead_stage(uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.update_lead(uuid,uuid,integer,jsonb),project_leads.replace_lead_assignees(uuid,uuid,integer,jsonb,text),project_leads.change_lead_stage(uuid,uuid,integer,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_update_lead_v1(uuid,uuid,integer,jsonb),public.project_leads_replace_assignees_v1(uuid,uuid,integer,jsonb,text),public.project_leads_change_stage_v1(uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_update_lead_v1(uuid,uuid,integer,jsonb),public.project_leads_replace_assignees_v1(uuid,uuid,integer,jsonb,text),public.project_leads_change_stage_v1(uuid,uuid,integer,jsonb) TO authenticated;
COMMIT;
