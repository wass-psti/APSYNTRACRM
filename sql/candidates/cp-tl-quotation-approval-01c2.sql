-- CP-TL-QUOTATION-APPROVAL-01C.2: revision-bound read model.
-- Candidate only. Requires 01B.1-01C.1; no production activation.
BEGIN;
ALTER TABLE private.tradelink_quotation_review_assignments ADD COLUMN assigned_name text;
DO $capture$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_capture_quotation_plan(uuid,bigint,jsonb)'::regprocedure);
 anchor:='account_email text; ids uuid[]';
 replacement:='account_email text; account_name text; ids uuid[]';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Capture declaration drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  SELECT lower(btrim(email)) INTO STRICT account_email FROM auth.users WHERE id=account;
  INSERT INTO private.tradelink_quotation_review_assignments VALUES(s.document_id,s.revision,stage_name,account,account_email);';
 replacement:='  SELECT lower(btrim(u.email)),coalesce(nullif(btrim(p.display_name),''''),lower(btrim(u.email)))
  INTO STRICT account_email,account_name FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE u.id=account;
  INSERT INTO private.tradelink_quotation_review_assignments(document_id,revision,stage,actor_id,assigned_email,assigned_name)
  VALUES(s.document_id,s.revision,stage_name,account,account_email,account_name);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Capture name source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $capture$;

CREATE FUNCTION private.tl03_quotation_assigned_stage(p_document_id uuid,p_revision bigint,p_actor uuid)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT stage FROM private.tradelink_quotation_review_assignments
 WHERE document_id=p_document_id AND revision=p_revision AND actor_id=p_actor
$$;
CREATE FUNCTION private.tl03_quotation_approval_projection(p_document_id uuid,p_revision bigint,p_live boolean)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object(
  'revision',p.revision,'policy',p.policy,'phpTotalCentavos',p.php_total_centavos::text,
  'complete',private.tl03_quotation_plan_complete(p.document_id,p.revision),
  'assignments',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'stage',a.stage,'actorId',a.actor_id,'assignedEmail',a.assigned_email,
   'assignedName',coalesce(a.assigned_name,a.assigned_email),
   'recordedAt',r.recorded_at,
   'latestValidation',CASE WHEN p_live THEN private.tl03_latest_validation(a.document_id,a.revision,a.stage) ELSE NULL END
  ) ORDER BY CASE a.stage WHEN 'sales-head' THEN 1 WHEN 'rd-head' THEN 2 WHEN 'ifab-head' THEN 3 ELSE 4 END)
   FROM private.tradelink_quotation_review_assignments a
   LEFT JOIN private.tradelink_document_reviews r ON r.document_id=a.document_id
    AND r.document_revision=a.revision AND r.stage=a.stage AND r.actor_id=a.actor_id AND r.assigned_email=a.assigned_email
   WHERE a.document_id=p.document_id AND a.revision=p.revision),'[]'::jsonb),
  'decision',(SELECT jsonb_build_object('stage',x.stage,'actorId',x.actor_id,'action',x.action,'reason',x.reason,'recordedAt',x.recorded_at)
   FROM private.tradelink_quotation_review_decisions x WHERE x.document_id=p.document_id AND x.revision=p.revision))
 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=p_document_id AND p.revision=p_revision
$$;
REVOKE ALL ON FUNCTION private.tl03_quotation_assigned_stage(uuid,bigint,uuid),
 private.tl03_quotation_approval_projection(uuid,bigint,boolean) FROM PUBLIC,anon,authenticated;

-- Preserve the original authorization and response envelopes. Planned
-- quotations use immutable UUID assignments; legacy rows use old email slots.
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_document_review_stages(uuid,uuid)'::regprocedure);
 anchor:='  IF actor_email NOT IN (
   private.tl03_review_assignee(d.document_type,d.content,''primary''),
   private.tl03_review_assignee(d.document_type,d.content,''secondary'')) THEN';
 replacement:='  IF (CASE WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=d.id AND p.revision=d.revision)
    THEN private.tl03_quotation_assigned_stage(d.id,d.revision,actor) IS NULL
    ELSE actor_email NOT IN (
     private.tl03_review_assignee(d.document_type,d.content,''primary''),
     private.tl03_review_assignee(d.document_type,d.content,''secondary'')) END) THEN';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Review stage read access drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='''state'',d.workflow_state,''approvalPolicy'',private.tl03_revision_approval_policy(d.id,d.revision),';
 replacement:=anchor||'
  ''quotationApproval'',private.tl03_quotation_approval_projection(d.id,d.revision,true),';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Review stage projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_document_read_assigned(uuid,uuid)'::regprocedure);
 anchor:='  OR actor_email NOT IN (
   private.tl03_review_assignee(d.document_type,d.content,''primary''),
   private.tl03_review_assignee(d.document_type,d.content,''secondary''))';
 replacement:='  OR (CASE WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=d.id AND p.revision=d.revision)
    THEN private.tl03_quotation_assigned_stage(d.id,d.revision,actor) IS NULL
    ELSE actor_email NOT IN (
     private.tl03_review_assignee(d.document_type,d.content,''primary''),
     private.tl03_review_assignee(d.document_type,d.content,''secondary'')) END)';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Assigned read access drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' RETURN pg_catalog.to_jsonb(d);';
 replacement:=' RETURN pg_catalog.to_jsonb(d)||jsonb_build_object(''quotationApproval'',private.tl03_quotation_approval_projection(d.id,d.revision,true));';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Assigned read projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_assigned_documents(uuid,integer)'::regprocedure);
 anchor:='   AND actor_email IN (
    private.tl03_review_assignee(d.document_type,d.content,''primary''),
    private.tl03_review_assignee(d.document_type,d.content,''secondary''))';
 replacement:='   AND CASE WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=d.id AND p.revision=d.revision)
    THEN private.tl03_quotation_assigned_stage(d.id,d.revision,actor) IS NOT NULL
    ELSE actor_email IN (
     private.tl03_review_assignee(d.document_type,d.content,''primary''),
     private.tl03_review_assignee(d.document_type,d.content,''secondary'')) END';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Assigned list access drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='''assignedStage'',CASE WHEN actor_email=a.primary_email THEN ''primary''';
 replacement:='''quotationApproval'',private.tl03_quotation_approval_projection(a.id,a.revision,true),
  ''assignedStage'',CASE WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=a.id AND p.revision=a.revision)
   THEN private.tl03_quotation_assigned_stage(a.id,a.revision,actor)
   WHEN actor_email=a.primary_email THEN ''primary''';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Assigned list stage drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure);
 anchor:='''assignedStage'',CASE
    WHEN v_can_review AND v_actor_email=r.primary_email THEN ''primary''';
 replacement:='''quotationApproval'',CASE WHEN v_can_manage OR (v_can_review AND private.tl03_quotation_assigned_stage(r.id,r.revision,v_actor) IS NOT NULL)
    THEN private.tl03_quotation_approval_projection(r.id,r.revision,true) ELSE NULL END,
   ''assignedStage'',CASE
    WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=r.id AND p.revision=r.revision)
    THEN CASE WHEN v_can_review THEN private.tl03_quotation_assigned_stage(r.id,r.revision,v_actor) ELSE NULL END
    WHEN v_can_review AND v_actor_email=r.primary_email THEN ''primary''';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Shared list stage drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('public.tl03_document_revision_bundle(uuid,uuid,bigint)'::regprocedure);
 anchor:='''current'',s.revision=d.revision';
 replacement:='''quotationApproval'',private.tl03_quotation_approval_projection(s.document_id,s.revision,p_revision IS NULL AND s.revision=d.revision),
   ''current'',s.revision=d.revision';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'History list approval drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='''primary_reviewed_at'',v_primary_at,''secondary_reviewed_at'',v_secondary_at';
 replacement:=anchor||',
   ''quotationApproval'',private.tl03_quotation_approval_projection(v_snapshot.document_id,v_snapshot.revision,p_revision IS NULL AND v_snapshot.revision=d.revision)';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Selected revision approval drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_record_quotation_approval(uuid,uuid,bigint,text)'::regprocedure);
 anchor:='''approvalPolicy'',policy,''primaryAt'',NULL,''secondaryAt'',NULL);';
 replacement:='''approvalPolicy'',policy,''primaryAt'',NULL,''secondaryAt'',NULL,
 ''quotationApproval'',private.tl03_quotation_approval_projection(d.id,d.revision,true));';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Signed receipt projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_validate_review_again(uuid,uuid,bigint,text,uuid)'::regprocedure);
 anchor:=' RETURN receipt||pg_catalog.jsonb_build_object(''idempotent'',duplicate,';
 replacement:=' IF EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=d.id AND p.revision=d.revision) THEN
  receipt:=receipt||jsonb_build_object(''quotationApproval'',private.tl03_quotation_approval_projection(d.id,d.revision,true));
 END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Repeat receipt projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;
COMMIT;
