-- CP-TL-QUOTATION-APPROVAL-01E: atomic production migration candidate.
-- No production configuration or data changes. Do not activate before qualified delivery.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- Component 01b; qualified source Git blob 6d79def69a14938bcd3ed83f41bed1f505bdd198
-- Inactive CP-TL-QUOTATION-APPROVAL-01B.1 candidate; disposable only.

CREATE FUNCTION private.tl03_quotation_route(p_content jsonb,p_aps_creator boolean)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE currency text:=p_content->>'currency'; subtotal numeric; discount numeric;
 total_cents numeric; rate numeric; policy text; roles text[];
BEGIN
 IF p_content->>'documentType' IS DISTINCT FROM 'quotation' THEN RETURN NULL; END IF;
 IF p_aps_creator IS NULL OR currency IS NULL OR currency NOT IN
 ('PHP','USD','EUR','GBP','JPY','CNY','SGD','AUD','SAR') THEN
  RAISE EXCEPTION 'Invalid quotation routing input' USING ERRCODE='22023';
 END IF;
 IF currency<>'PHP' THEN
  RETURN jsonb_build_object('policy','quotation-foreign-gm-v1','requiredRoles',ARRAY['gm'],'phpTotalCentavos',NULL);
 END IF;
 IF jsonb_typeof(p_content->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_content->'items')>250 THEN
  RAISE EXCEPTION 'Invalid quotation items' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_content->'items') i
  WHERE i->>'kind' IS NULL OR i->>'kind' NOT IN ('item','note') OR
   (i->>'kind'='item' AND (jsonb_typeof(i->'quantity') IS DISTINCT FROM 'number'
   OR jsonb_typeof(i->'unitPrice') IS DISTINCT FROM 'number'
   OR (i->>'quantity')::numeric NOT BETWEEN 0 AND 1000000000
   OR (i->>'unitPrice')::numeric NOT BETWEEN 0 AND 1000000000))) THEN
  RAISE EXCEPTION 'Invalid quotation line amount' USING ERRCODE='22023';
 END IF;
 IF p_content ? 'discountValue' AND (jsonb_typeof(p_content->'discountValue') IS DISTINCT FROM 'number'
  OR (p_content->>'discountValue')::numeric NOT BETWEEN 0 AND 1000000000000) THEN
  RAISE EXCEPTION 'Invalid discount' USING ERRCODE='22023';
 END IF;
 IF p_content ? 'discountType' AND coalesce(p_content->>'discountType','') NOT IN ('percentage','fixed') THEN
  RAISE EXCEPTION 'Invalid discount method' USING ERRCODE='22023';
 END IF;
 IF p_content ? 'vatType' AND coalesce(p_content->>'vatType','') NOT IN ('12','15_tkm','15_ksa','zero','exempt') THEN
  RAISE EXCEPTION 'Invalid VAT' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(sum((i->>'quantity')::numeric*(i->>'unitPrice')::numeric),0)
 INTO subtotal FROM jsonb_array_elements(p_content->'items') i WHERE i->>'kind'='item';
 discount:=coalesce((p_content->>'discountValue')::numeric,0);
 discount:=CASE WHEN p_content->>'discountType'='percentage' THEN subtotal*least(discount,100)/100 ELSE discount END;
 rate:=CASE p_content->>'vatType' WHEN '12' THEN 0.12 WHEN '15_tkm' THEN 0.15 WHEN '15_ksa' THEN 0.15 ELSE 0 END;
 total_cents:=round(greatest(0,subtotal-discount)*(1+rate)*100,0);
 IF total_cents>=100000000 THEN
  policy:='quotation-local-high-v1'; roles:=ARRAY['sales-head','rd-head','ifab-head','gm'];
 ELSIF p_aps_creator THEN
  policy:='quotation-local-gm-exempt-v1'; roles:=ARRAY[]::text[];
 ELSE
  policy:='quotation-local-heads-v1'; roles:=ARRAY['sales-head','rd-head','ifab-head'];
 END IF;
 RETURN jsonb_build_object('policy',policy,'requiredRoles',roles,'phpTotalCentavos',total_cents);
END $$;

CREATE TABLE private.tradelink_quotation_review_plans(
 document_id uuid NOT NULL, revision bigint NOT NULL,
 policy text NOT NULL CHECK(policy IN ('quotation-local-high-v1','quotation-local-gm-exempt-v1','quotation-local-heads-v1','quotation-foreign-gm-v1')),
 php_total_centavos numeric,
 PRIMARY KEY(document_id,revision),
 FOREIGN KEY(document_id,revision) REFERENCES private.tradelink_document_revision_snapshots(document_id,revision) ON DELETE RESTRICT,
 CHECK((policy='quotation-foreign-gm-v1' AND php_total_centavos IS NULL) OR
  (php_total_centavos IS NOT NULL AND php_total_centavos=trunc(php_total_centavos) AND
   ((policy='quotation-local-high-v1' AND php_total_centavos>=100000000) OR
    (policy IN ('quotation-local-heads-v1','quotation-local-gm-exempt-v1') AND php_total_centavos>=0 AND php_total_centavos<100000000))))
);
CREATE TABLE private.tradelink_quotation_review_assignments(
 document_id uuid NOT NULL, revision bigint NOT NULL,
 stage text NOT NULL CHECK(stage IN ('sales-head','rd-head','ifab-head','gm')),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 assigned_email text NOT NULL CHECK(assigned_email<>''),
 PRIMARY KEY(document_id,revision,stage), UNIQUE(document_id,revision,actor_id),
 FOREIGN KEY(document_id,revision) REFERENCES private.tradelink_quotation_review_plans(document_id,revision) ON DELETE RESTRICT
);
ALTER TABLE private.tradelink_document_reviews DROP CONSTRAINT tradelink_document_reviews_stage_check;
ALTER TABLE private.tradelink_document_reviews ADD CONSTRAINT tradelink_document_reviews_stage_check
 CHECK(stage IN ('primary','secondary','sales-head','rd-head','ifab-head','gm'));
CREATE TRIGGER tl03_quotation_plan_immutable BEFORE UPDATE OR DELETE ON private.tradelink_quotation_review_plans
 FOR EACH ROW EXECUTE FUNCTION private.tl03_deny_revision_snapshot_change();
CREATE TRIGGER tl03_quotation_assignment_immutable BEFORE UPDATE OR DELETE ON private.tradelink_quotation_review_assignments
 FOR EACH ROW EXECUTE FUNCTION private.tl03_deny_revision_snapshot_change();

-- Internal only: the future signed submission transaction supplies a trusted
-- account map, never a client-provided map or mutable display-name lookup.
CREATE FUNCTION private.tl03_capture_quotation_plan(p_document_id uuid,p_revision bigint,p_accounts jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s private.tradelink_document_revision_snapshots%rowtype;
 route jsonb; stage_name text; account uuid; account_email text; ids uuid[]:=ARRAY[]::uuid[];
BEGIN
 SELECT * INTO STRICT s FROM private.tradelink_document_revision_snapshots
 WHERE document_id=p_document_id AND revision=p_revision;
 IF s.document_type<>'quotation' THEN RAISE EXCEPTION 'Quotation snapshot required' USING ERRCODE='22023'; END IF;
 IF jsonb_typeof(p_accounts) IS DISTINCT FROM 'object' OR
  (p_accounts-ARRAY['sales-head','rd-head','ifab-head','gm'])<>'{}'::jsonb THEN
  RAISE EXCEPTION 'Invalid configured account map' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM private.tradelink_document_reviews r WHERE r.document_id=s.document_id AND r.document_revision=s.revision) THEN
  RAISE EXCEPTION 'Existing revision review evidence must not be reclassified' USING ERRCODE='PT409';
 END IF;
 FOREACH stage_name IN ARRAY ARRAY['sales-head','rd-head','ifab-head','gm'] LOOP
  account:=(p_accounts->>stage_name)::uuid;
  IF account IS NULL OR account=ANY(ids) OR NOT EXISTS(
   SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id
   JOIN public.workspace_members wm ON wm.user_id=u.id AND wm.workspace_id=s.workspace_id AND wm.active
   WHERE u.id=account AND u.email_confirmed_at IS NOT NULL AND p.status='active'
   AND public.module_role_for('tradelink',u.id) IS NOT NULL AND nullif(btrim(u.email),'') IS NOT NULL
  ) THEN RAISE EXCEPTION 'Unresolved or duplicate configured approver' USING ERRCODE='22023'; END IF;
  ids:=array_append(ids,account);
 END LOOP;
 route:=private.tl03_quotation_route(private.tl03_validate_draft(s.content),s.created_by=(p_accounts->>'gm')::uuid);
 INSERT INTO private.tradelink_quotation_review_plans(document_id,revision,policy,php_total_centavos)
 VALUES(s.document_id,s.revision,route->>'policy',(route->>'phpTotalCentavos')::numeric);
 FOR stage_name IN SELECT jsonb_array_elements_text(route->'requiredRoles') LOOP
  account:=(p_accounts->>stage_name)::uuid;
  SELECT lower(btrim(email)) INTO STRICT account_email FROM auth.users WHERE id=account;
  INSERT INTO private.tradelink_quotation_review_assignments VALUES(s.document_id,s.revision,stage_name,account,account_email);
 END LOOP;
 RETURN route;
END $$;

CREATE FUNCTION private.tl03_quotation_plan_complete(p_document_id uuid,p_revision bigint)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT
  (SELECT coalesce(array_agg(a.stage ORDER BY a.stage),ARRAY[]::text[])
   FROM private.tradelink_quotation_review_assignments a WHERE a.document_id=p.document_id AND a.revision=p.revision)
   = CASE p.policy
    WHEN 'quotation-local-high-v1' THEN ARRAY['gm','ifab-head','rd-head','sales-head']
    WHEN 'quotation-local-heads-v1' THEN ARRAY['ifab-head','rd-head','sales-head']
    WHEN 'quotation-foreign-gm-v1' THEN ARRAY['gm'] ELSE ARRAY[]::text[] END
  AND NOT EXISTS(SELECT 1 FROM private.tradelink_quotation_review_assignments a
   WHERE a.document_id=p.document_id AND a.revision=p.revision AND NOT EXISTS(
    SELECT 1 FROM private.tradelink_document_reviews r WHERE r.document_id=a.document_id
    AND r.document_revision=a.revision AND r.stage=a.stage AND r.actor_id=a.actor_id AND r.assigned_email=a.assigned_email))
  AND NOT EXISTS(SELECT 1 FROM private.tradelink_document_reviews r
   WHERE r.document_id=p.document_id AND r.document_revision=p.revision AND NOT EXISTS(
    SELECT 1 FROM private.tradelink_quotation_review_assignments a WHERE a.document_id=r.document_id
    AND a.revision=r.document_revision AND a.stage=r.stage AND a.actor_id=r.actor_id AND a.assigned_email=r.assigned_email))
 FROM private.tradelink_quotation_review_plans p WHERE p.document_id=p_document_id AND p.revision=p_revision),false)
$$;

-- Internal record core only. The future signed RPC must use the completion
-- result to atomically transition document/board/activity; do not expose yet.
CREATE FUNCTION private.tl03_record_quotation_assignment(p_board_id uuid,p_document_id uuid,p_revision bigint,p_stage text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); d public.tradelink_documents%rowtype;
 a private.tradelink_quotation_review_assignments%rowtype; r private.tradelink_document_reviews%rowtype;
 inserted boolean;
BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed TradeLink reviewer session required' USING ERRCODE='42501';
 END IF;
 SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id AND board_id=p_board_id FOR UPDATE;
 IF d.id IS NULL OR d.document_type<>'quotation' OR d.workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR d.revision IS DISTINCT FROM p_revision OR d.archived_at IS NOT NULL OR d.deleted_at IS NOT NULL
  OR d.workflow_state NOT IN ('for-approval','approved') THEN
  RAISE EXCEPTION 'Stale, archived or non-pending quotation' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO a FROM private.tradelink_quotation_review_assignments WHERE document_id=d.id AND revision=d.revision AND stage=p_stage;
 IF a.actor_id IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Not assigned to quotation stage' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_items b WHERE b.id=d.board_item_id AND b.board_id=p_board_id
  AND b.title=d.document_number AND b.archived_at IS NULL FOR UPDATE) THEN
  RAISE EXCEPTION 'Quotation board projection changed' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO r FROM private.tradelink_document_reviews WHERE document_id=d.id AND document_revision=d.revision AND stage=p_stage;
 IF FOUND THEN
  IF r.actor_id IS DISTINCT FROM a.actor_id OR r.assigned_email IS DISTINCT FROM a.assigned_email THEN
   RAISE EXCEPTION 'Existing approval evidence mismatch' USING ERRCODE='PT409';
  END IF;
  inserted:=false;
 ELSE
  IF d.workflow_state='approved' THEN RAISE EXCEPTION 'Approved quotation missing evidence' USING ERRCODE='PT409'; END IF;
  INSERT INTO private.tradelink_document_reviews(document_id,board_id,workspace_id,document_revision,stage,assigned_email,actor_id)
  VALUES(d.id,d.board_id,d.workspace_id,d.revision,p_stage,a.assigned_email,actor) RETURNING * INTO r;
  inserted:=true;
 END IF;
 RETURN jsonb_build_object('documentId',d.id,'revision',d.revision,'stage',p_stage,'reviewId',r.review_id,
 'recordedAt',r.recorded_at,'idempotent',NOT inserted,'complete',private.tl03_quotation_plan_complete(d.id,d.revision));
END $$;
REVOKE ALL ON private.tradelink_quotation_review_plans,private.tradelink_quotation_review_assignments FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tl03_quotation_route(jsonb,boolean),
 private.tl03_capture_quotation_plan(uuid,bigint,jsonb),private.tl03_quotation_plan_complete(uuid,bigint),
 private.tl03_record_quotation_assignment(uuid,uuid,bigint,text) FROM PUBLIC,anon,authenticated;

-- Component 01b2; qualified source Git blob 5affb9df9a9f2289bebc4bcef875c456a6d83c24
-- CP-TL-QUOTATION-APPROVAL-01B.2: signed review/validation dispatch candidate.
-- Requires the inactive 01B.1 core. Not a production migration.


-- The signed dispatcher calls this only for a captured quotation plan.
-- The record helper retains the existing signed session, scope, and row locks.
CREATE FUNCTION private.tl03_record_quotation_approval(p_board_id uuid,p_document_id uuid,p_revision bigint,p_stage text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE receipt jsonb; d public.tradelink_documents%rowtype;
 policy text; target_state text; modified_at timestamptz; actor uuid:=auth.uid();
BEGIN
 receipt:=private.tl03_record_quotation_assignment(p_board_id,p_document_id,p_revision,p_stage);
 SELECT * INTO STRICT d FROM public.tradelink_documents WHERE id=p_document_id;
 SELECT p.policy INTO STRICT policy FROM private.tradelink_quotation_review_plans p
 WHERE p.document_id=d.id AND p.revision=d.revision;
 IF (receipt->>'idempotent')::boolean THEN
  target_state:=d.workflow_state;
 ELSE
  target_state:=CASE WHEN (receipt->>'complete')::boolean THEN 'approved' ELSE 'for-approval' END;
  modified_at:=pg_catalog.clock_timestamp();
  UPDATE public.tradelink_documents SET workflow_state=target_state,updated_by=actor,updated_at=modified_at
   WHERE id=d.id AND revision=p_revision;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation revision changed' USING ERRCODE='PT409'; END IF;
  UPDATE public.work_board_items SET updated_by=actor,updated_at=modified_at
   WHERE id=d.board_item_id AND board_id=p_board_id AND title=d.document_number AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation board projection changed' USING ERRCODE='PT409'; END IF;
  PERFORM public.work_board_log(p_board_id,
   CASE WHEN target_state='approved' THEN 'tradelink.document.approved' ELSE 'tradelink.document.reviewed.'||p_stage END,
   CASE WHEN target_state='approved' THEN 'TradeLink quotation approved by all required reviewers'
   ELSE 'TradeLink assigned quotation reviewer validated document' END,
   'tradelink-document',d.id::text,
   jsonb_build_object('revision',d.revision,'stage',p_stage,'workflowState',target_state,'approvalPolicy',policy,
    'recordedAt',receipt->'recordedAt'));
 END IF;
 RETURN receipt||jsonb_build_object('boardItemId',d.board_item_id,'state',target_state,
 'approvalPolicy',policy,'primaryAt',NULL,'secondaryAt',NULL);
END $$;
REVOKE ALL ON FUNCTION private.tl03_record_quotation_approval(uuid,uuid,bigint,text) FROM PUBLIC,anon,authenticated;

-- Modify in place to preserve current ownership, grants, wrappers and legacy
-- behavior. A unique source anchor is mandatory; fail the transaction on drift.
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_record_review_stage(uuid,uuid,bigint,text)'::regprocedure);
 anchor:='BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE';
 replacement:='BEGIN
 IF EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p
  WHERE p.document_id=p_document_id AND p.revision=p_expected_revision) THEN
  RETURN private.tl03_record_quotation_approval(p_board_id,p_document_id,p_expected_revision,p_stage);
 END IF;
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Review dispatch source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_approval_evidence_complete(uuid,bigint)'::regprocedure);
 anchor:='SELECT CASE WHEN private.tl03_revision_approval_policy';
 replacement:='SELECT CASE WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p
 WHERE p.document_id=p_document_id AND p.revision=p_revision)
 THEN private.tl03_quotation_plan_complete(p_document_id,p_revision)
 WHEN private.tl03_revision_approval_policy';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Approval evidence source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_validate_review_again(uuid,uuid,bigint,text,uuid)'::regprocedure);
 anchor:='OR p_stage IS NULL OR p_stage NOT IN (''primary'',''secondary'')';
 replacement:='OR p_stage IS NULL OR p_stage NOT IN (''primary'',''secondary'',''sales-head'',''rd-head'',''ifab-head'',''gm'')';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Repeat validation source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;

-- Component 01b3; qualified source Git blob d8dab71e5c9b48ffdfd7cb66deebba7fde220188
-- CP-TL-QUOTATION-APPROVAL-01B.3: inactive automatic capture candidate.
-- Requires 01B.1 and 01B.2. No production identities/configuration inserted.

CREATE TABLE private.tradelink_quotation_approver_config(
 board_id uuid PRIMARY KEY REFERENCES public.work_boards(id),
 sales_head uuid NOT NULL REFERENCES auth.users(id),
 rd_head uuid NOT NULL REFERENCES auth.users(id),
 ifab_head uuid NOT NULL REFERENCES auth.users(id),
 gm uuid NOT NULL REFERENCES auth.users(id),
 CHECK(sales_head<>rd_head AND sales_head<>ifab_head AND sales_head<>gm
 AND rd_head<>ifab_head AND rd_head<>gm AND ifab_head<>gm)
);
REVOKE ALL ON private.tradelink_quotation_approver_config FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.tl03_quotation_approver_map(p_board_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('sales-head',sales_head,'rd-head',rd_head,'ifab-head',ifab_head,'gm',gm)
 FROM private.tradelink_quotation_approver_config WHERE board_id=p_board_id
$$;
REVOKE ALL ON FUNCTION private.tl03_quotation_approver_map(uuid) FROM PUBLIC,anon,authenticated;

-- Configured quotations replace legacy reviewer metadata; legacy document
-- types and already-captured historical revisions are not reclassified.
CREATE OR REPLACE FUNCTION private.tl03_revision_approval_policy(p_document_id uuid,p_revision bigint)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT p.policy FROM private.tradelink_quotation_review_plans p
 WHERE p.document_id=p_document_id AND p.revision=p_revision),
 (SELECT e.policy FROM private.tradelink_revision_approval_exemptions e
 WHERE e.document_id=p_document_id AND e.revision=p_revision),'standard-dual-v1')
$$;
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_capture_revision_approval_exemption()'::regprocedure);
 anchor:=' selected_policy:=private.tl03_gm_approval_policy(NEW.board_id,NEW.created_by,NEW.document_type,NEW.content);';
 replacement:=' IF NEW.document_type=''quotation'' AND private.tl03_quotation_approver_map(NEW.board_id) IS NOT NULL THEN
  RETURN NEW;
 END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Snapshot exemption source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure);
 anchor:='approval_policy text; document_creator uuid; policy_transition boolean:=false;';
 replacement:=anchor||' quotation_accounts jsonb; quotation_route jsonb;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Save declaration drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' approval_policy:=private.tl03_gm_approval_policy(p_board_id,document_creator,payload->>''documentType'',payload);';
 replacement:=' IF payload->>''documentType''=''quotation'' THEN
  quotation_accounts:=private.tl03_quotation_approver_map(p_board_id);
 END IF;
 IF quotation_accounts IS NOT NULL THEN
  payload:=payload-ARRAY[''verifiedBy'',''verifiedByEmail'',''approvedBy'',''approvedByEmail''];
  approval_policy:=''standard-dual-v1'';
  IF p_initial_state=''for-approval'' THEN
   quotation_route:=private.tl03_quotation_route(payload,document_creator=(quotation_accounts->>''gm'')::uuid);
   approval_policy:=quotation_route->>''policy'';
   IF jsonb_array_length(quotation_route->''requiredRoles'')=0 THEN target_state:=''approved''; END IF;
  END IF;
 ELSE
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Save policy drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  USING ERRCODE=''22023''; END IF;
 END IF;
 IF p_operation=''create'' THEN';
 replacement:='  USING ERRCODE=''22023''; END IF;
 END IF;
 END IF; -- configured quotation versus legacy reviewer validation
 IF p_operation=''create'' THEN';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Save validation drift'; END IF;
 definition:=replace(definition,anchor,replacement);

 anchor:='  IF private.tl03_revision_approval_policy(p_document_id,rev) IS DISTINCT FROM approval_policy';
 replacement:='  IF quotation_route IS NOT NULL THEN
   PERFORM private.tl03_capture_quotation_plan(p_document_id,rev,quotation_accounts);
  END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Create capture anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' IF private.tl03_revision_approval_policy(d.id,rev) IS DISTINCT FROM approval_policy';
 replacement:=' IF quotation_route IS NOT NULL THEN
  PERFORM private.tl03_capture_quotation_plan(d.id,rev,quotation_accounts);
 END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Update capture anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);

 -- A new quotation plan is derived from the new revision rather than the
 -- manually selected reviewer fields of its historical predecessor.
 anchor:='    NOT (private.tl03_revision_approval_policy(d.id,d.revision)=''gm-creator-approval-free-v1''';
 replacement:='    quotation_accounts IS NULL AND NOT (private.tl03_revision_approval_policy(d.id,d.revision)=''gm-creator-approval-free-v1''';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Historical revise anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  AND approval_policy=''gm-creator-approval-free-v1''
  AND private.tl03_revision_approval_policy(d.id,d.revision)<>approval_policy;';
 replacement:='  AND (approval_policy=''gm-creator-approval-free-v1'' OR quotation_route IS NOT NULL)
  AND private.tl03_revision_approval_policy(d.id,d.revision)<>approval_policy;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Policy transition anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='    WHEN policy_transition THEN ''gm-sales-supervisor-exemption'' ELSE NULL END));';
 replacement:='    WHEN policy_transition AND quotation_route IS NOT NULL THEN ''quotation-approval-policy-transition''
    WHEN policy_transition THEN ''gm-sales-supervisor-exemption'' ELSE NULL END));';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Policy audit anchor drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 -- Preserve the original submit access and all commercial readiness checks.
 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=' c jsonb; items jsonb; total numeric;';
 replacement:=anchor||' quotation_accounts jsonb; quotation_route jsonb;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit declaration drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' c:=private.tl03_validate_draft(d.content);';
 replacement:=anchor||'
 IF d.document_type=''quotation'' THEN quotation_accounts:=private.tl03_quotation_approver_map(p_board_id); END IF;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit validation drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='     pg_catalog.btrim(coalesce(c->>''paymentTerms'',''''))='''' OR
     pg_catalog.btrim(coalesce(c->>''approvedBy'',''''))='''') THEN
  RAISE EXCEPTION ''Quotation source readiness incomplete''';
 replacement:='     pg_catalog.btrim(coalesce(c->>''paymentTerms'',''''))='''' OR
     (quotation_accounts IS NULL AND pg_catalog.btrim(coalesce(c->>''approvedBy'',''''))='''')) THEN
  RAISE EXCEPTION ''Quotation source readiness incomplete''';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit reviewer readiness drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' target:=CASE WHEN d.document_type=''packing'' THEN ''completed'' ELSE ''submitted'' END;';
 replacement:=anchor||'
 IF quotation_accounts IS NOT NULL THEN
  quotation_route:=private.tl03_quotation_route(c,d.created_by=(quotation_accounts->>''gm'')::uuid);
  c:=c-ARRAY[''verifiedBy'',''verifiedByEmail'',''approvedBy'',''approvedByEmail''];
  target:=CASE WHEN jsonb_array_length(quotation_route->''requiredRoles'')=0 THEN ''approved'' ELSE ''for-approval'' END;
 END IF;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit route drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  SET workflow_state=target,revision=revision+1,updated_by=actor,';
 replacement:='  SET workflow_state=target,content=c,revision=revision+1,updated_by=actor,';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit update drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  WHERE id=d.id RETURNING revision,updated_at INTO rev,modified_at;';
 replacement:=anchor||'
 IF quotation_route IS NOT NULL THEN
  PERFORM private.tl03_capture_quotation_plan(d.id,rev,quotation_accounts);
 END IF;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit capture drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;

-- Component 01c; qualified source Git blob 7780e81431e26d108d901da22d1bdb465e940438
-- CP-TL-QUOTATION-APPROVAL-01C.1: signed negative decisions and revision evidence.
-- Disposable candidate only, after 01B.1-01B.3.

CREATE TABLE private.tradelink_quotation_review_decisions(
 document_id uuid NOT NULL,revision bigint NOT NULL,stage text NOT NULL,
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 action text NOT NULL CHECK(action IN ('reject','request-revision')),
 reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 3 AND 1500),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(document_id,revision),
 FOREIGN KEY(document_id,revision,stage) REFERENCES private.tradelink_quotation_review_assignments(document_id,revision,stage) ON DELETE RESTRICT
);
CREATE TRIGGER tl03_quotation_decision_immutable BEFORE UPDATE OR DELETE ON private.tradelink_quotation_review_decisions
 FOR EACH ROW EXECUTE FUNCTION private.tl03_deny_revision_snapshot_change();
REVOKE ALL ON private.tradelink_quotation_review_decisions FROM PUBLIC,anon,authenticated;

-- The older submitted-workflow decision RPC is not activated in production.
-- Use the same signed-review access predicate and locked document/board
-- transaction as the existing approval RPC; expose only quotation decisions.
CREATE FUNCTION private.tl03_quotation_decide(p_board_id uuid,p_document_id uuid,p_expected_revision bigint,p_action text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); d public.tradelink_documents%rowtype;
 assignment private.tradelink_quotation_review_assignments%rowtype;
 decision private.tradelink_quotation_review_decisions%rowtype;
 reason_text text:=btrim(coalesce(p_reason,'')); target_state text; stamp timestamptz;
BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed TradeLink reviewer session required' USING ERRCODE='42501';
 END IF;
 IF p_document_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1
  OR p_action IS NULL OR p_action NOT IN ('reject','request-revision')
  OR char_length(reason_text) NOT BETWEEN 3 AND 1500 OR p_reason~'[[:cntrl:]]' THEN
  RAISE EXCEPTION 'Invalid quotation decision or reason' USING ERRCODE='22023';
 END IF;
 SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id AND board_id=p_board_id FOR UPDATE;
 IF d.id IS NULL OR d.document_type<>'quotation' OR d.workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR d.revision IS DISTINCT FROM p_expected_revision OR d.archived_at IS NOT NULL OR d.deleted_at IS NOT NULL THEN
  RAISE EXCEPTION 'Stale or unavailable quotation decision' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO assignment FROM private.tradelink_quotation_review_assignments a
  WHERE a.document_id=d.id AND a.revision=d.revision AND a.actor_id=actor;
 IF assignment.actor_id IS DISTINCT FROM actor THEN
  RAISE EXCEPTION 'Only a signed assigned reviewer may decide' USING ERRCODE='42501';
 END IF;
 target_state:=CASE WHEN p_action='reject' THEN 'rejected' ELSE 'revision-required' END;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_items b WHERE b.id=d.board_item_id
  AND b.board_id=p_board_id AND b.title=d.document_number AND b.archived_at IS NULL FOR UPDATE) THEN
  RAISE EXCEPTION 'Quotation board projection changed' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO decision FROM private.tradelink_quotation_review_decisions x
  WHERE x.document_id=d.id AND x.revision=d.revision;
 IF FOUND THEN
  IF decision.actor_id IS DISTINCT FROM actor OR decision.action IS DISTINCT FROM p_action
   OR decision.reason IS DISTINCT FROM reason_text OR d.workflow_state IS DISTINCT FROM target_state THEN
   RAISE EXCEPTION 'Quotation revision already has a different decision' USING ERRCODE='PT409';
  END IF;
  RETURN jsonb_build_object('documentId',d.id,'boardItemId',d.board_item_id,'revision',d.revision,
   'state',d.workflow_state,'stage',decision.stage,'action',decision.action,'reason',decision.reason,
   'recordedAt',decision.recorded_at,'idempotent',true);
 END IF;
 IF d.workflow_state<>'for-approval' OR private.tl03_quotation_plan_complete(d.id,d.revision) THEN
  RAISE EXCEPTION 'Quotation revision is not pending' USING ERRCODE='PT409';
 END IF;
 stamp:=clock_timestamp();
 INSERT INTO private.tradelink_quotation_review_decisions(document_id,revision,stage,actor_id,action,reason,recorded_at)
 VALUES(d.id,d.revision,assignment.stage,actor,p_action,reason_text,stamp);
 UPDATE public.tradelink_documents SET workflow_state=target_state,updated_by=actor,updated_at=stamp WHERE id=d.id;
 UPDATE public.work_board_items SET updated_by=actor,updated_at=stamp
 WHERE id=d.board_item_id AND board_id=p_board_id AND title=d.document_number AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quotation board decision projection changed' USING ERRCODE='PT409'; END IF;
 PERFORM public.work_board_log(p_board_id,'tradelink.document.'||target_state,
  CASE WHEN target_state='rejected' THEN 'TradeLink quotation rejected' ELSE 'TradeLink quotation revision requested' END,
  'tradelink-document',d.id::text,jsonb_build_object('revision',d.revision,'stage',assignment.stage,
   'action',p_action,'reason',reason_text,'workflowState',target_state,'recordedAt',stamp));
 RETURN jsonb_build_object('documentId',d.id,'boardItemId',d.board_item_id,'revision',d.revision,
  'state',target_state,'stage',assignment.stage,'action',p_action,'reason',reason_text,
  'recordedAt',stamp,'idempotent',false);
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_decide(uuid,uuid,bigint,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_quotation_decide(uuid,uuid,bigint,text,text) TO authenticated;
CREATE FUNCTION public.tl03_quotation_decide(p_board_id uuid,p_document_id uuid,p_expected_revision bigint,p_action text,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT private.tl03_quotation_decide(p_board_id,p_document_id,p_expected_revision,p_action,p_reason)
$$;
REVOKE ALL ON FUNCTION public.tl03_quotation_decide(uuid,uuid,bigint,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_quotation_decide(uuid,uuid,bigint,text,text) TO authenticated;

-- Revision history is derived from immutable evidence rather than changing
-- the original captured document snapshot when a decision arrives.
CREATE FUNCTION private.tl03_quotation_decision_state(p_document_id uuid,p_revision bigint)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE action WHEN 'reject' THEN 'rejected' ELSE 'revision-required' END
 FROM private.tradelink_quotation_review_decisions WHERE document_id=p_document_id AND revision=p_revision
$$;
REVOKE ALL ON FUNCTION private.tl03_quotation_decision_state(uuid,bigint) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('public.tl03_document_revision_bundle(uuid,uuid,bigint)'::regprocedure);
 anchor:='CASE WHEN coalesce(a.approved,FALSE) THEN ''approved'' ELSE s.workflow_state END';
 replacement:='coalesce(private.tl03_quotation_decision_state(s.document_id,s.revision),CASE WHEN coalesce(a.approved,FALSE) THEN ''approved'' ELSE s.workflow_state END)';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'History list source drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='CASE WHEN v_approved THEN ''approved'' ELSE v_snapshot.workflow_state END';
 replacement:='coalesce(private.tl03_quotation_decision_state(v_snapshot.document_id,v_snapshot.revision),CASE WHEN v_approved THEN ''approved'' ELSE v_snapshot.workflow_state END)';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'History selected source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;

-- Component 01c2; qualified source Git blob f8426a96074509c8fbdd3ae662eed3a89b8e0763
-- CP-TL-QUOTATION-APPROVAL-01C.2: revision-bound read model.
-- Candidate only. Requires 01B.1-01C.1; no production activation.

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

-- Component 01d; qualified source Git blob 17d643ce28f15bbe108ae9402e8fed38c6a2af52
-- CP-TL-QUOTATION-APPROVAL-01D.1: signed configuration discovery and save receipts.
-- Inactive candidate only; no account configuration or production migration.

CREATE FUNCTION private.tl03_quotation_configuration(p_board_id uuid,p_document_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); creator uuid:=actor; accounts jsonb; d public.tradelink_documents%rowtype;
BEGIN
 IF actor IS NULL OR private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed TradeLink document read denied' USING ERRCODE='42501';
 END IF;
 IF p_document_id IS NOT NULL THEN
  SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id AND board_id=p_board_id
   AND workspace_id=public.current_workspace_id(actor) AND deleted_at IS NULL AND archived_at IS NULL;
  IF d.id IS NULL OR d.document_type<>'quotation' OR
   (d.hidden_at IS NOT NULL AND private.tl03_can_manage(p_board_id) IS DISTINCT FROM TRUE) THEN
   RAISE EXCEPTION 'Quotation configuration document unavailable' USING ERRCODE='PT404';
  END IF;
  creator:=d.created_by;
 END IF;
 accounts:=private.tl03_quotation_approver_map(p_board_id);
 RETURN jsonb_build_object('enabled',accounts IS NOT NULL,'documentId',p_document_id,
  'creatorIsGm',coalesce(creator=(accounts->>'gm')::uuid,false));
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_configuration(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_quotation_configuration(uuid,uuid) TO authenticated;
CREATE FUNCTION public.tl03_quotation_configuration(p_board_id uuid,p_document_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT private.tl03_quotation_configuration(p_board_id,p_document_id)
$$;
REVOKE ALL ON FUNCTION public.tl03_quotation_configuration(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_quotation_configuration(uuid,uuid) TO authenticated;

-- Called only inside already-authorized signed transactions, including retries.
-- Legacy and draft receipts remain byte-for-byte compatible at the JSON level.
CREATE FUNCTION private.tl03_quotation_enrich_receipt(p_receipt jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE plan jsonb;
BEGIN
 plan:=private.tl03_quotation_approval_projection((p_receipt->>'documentId')::uuid,(p_receipt->>'revision')::bigint,true);
 IF plan IS NULL THEN RETURN p_receipt; END IF;
 RETURN p_receipt||jsonb_build_object('approvalPolicy',plan->>'policy','quotationApproval',plan);
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_enrich_receipt(jsonb) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE definition text; anchor text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure);
 anchor:='RETURN pg_catalog.jsonb_build_object(''documentId'',';
 IF length(definition)-length(replace(definition,anchor,''))<>5*length(anchor) THEN RAISE EXCEPTION 'Save receipt source drift'; END IF;
 definition:=replace(definition,anchor,'RETURN private.tl03_quotation_enrich_receipt(pg_catalog.jsonb_build_object(''documentId'',');
 anchor:='''operation'',''create'',''idempotent'',TRUE);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Create replay receipt drift'; END IF;
 definition:=replace(definition,anchor,'''operation'',''create'',''idempotent'',TRUE));');
 anchor:='''operation'',''create'',''idempotent'',FALSE);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Create receipt drift'; END IF;
 definition:=replace(definition,anchor,'''operation'',''create'',''idempotent'',FALSE));');
 anchor:='''operation'',''update'',''idempotent'',TRUE);';
 IF length(definition)-length(replace(definition,anchor,''))<>2*length(anchor) THEN RAISE EXCEPTION 'Update replay receipt drift'; END IF;
 definition:=replace(definition,anchor,'''operation'',''update'',''idempotent'',TRUE));');
 anchor:='''operation'',''update'',''idempotent'',FALSE);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Update receipt drift'; END IF;
 EXECUTE replace(definition,anchor,'''operation'',''update'',''idempotent'',FALSE));');
 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:='RETURN pg_catalog.jsonb_build_object(';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit receipt source drift'; END IF;
 definition:=replace(definition,anchor,'RETURN private.tl03_quotation_enrich_receipt(pg_catalog.jsonb_build_object(');
 anchor:='''state'',target,''operation'',''submit'',''from'',d.workflow_state);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit receipt end drift'; END IF;
 EXECUTE replace(definition,anchor,'''state'',target,''operation'',''submit'',''from'',d.workflow_state));');
END $patch$;

-- Component 01d2; qualified source Git blob 43dce4637cd319da31dd5c4fb301b7d9e75d54f6
-- CP-TL-QUOTATION-APPROVAL-01D.2: action-required notifications.
-- Source-only candidate; pending assignments are not unread message records.

CREATE INDEX tradelink_quotation_assignments_actor_idx
 ON private.tradelink_quotation_review_assignments(actor_id,document_id,revision);
CREATE FUNCTION private.tl03_quotation_pending_approvals(p_board_id uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
  RAISE EXCEPTION 'Invalid signed quotation notification request' USING ERRCODE='22023';
 END IF;
 IF private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE
  OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE
  OR private.tl03_quotation_approver_map(p_board_id) IS NULL THEN
  RETURN jsonb_build_object('enabled',false,'pendingCount',0,'items','[]'::jsonb);
 END IF;
 WITH pending AS MATERIALIZED (
  SELECT d.id,d.document_number,d.revision,a.stage,s.captured_at
  FROM private.tradelink_quotation_review_assignments a
  JOIN public.tradelink_documents d ON d.id=a.document_id AND d.revision=a.revision
  JOIN private.tradelink_document_revision_snapshots s ON s.document_id=d.id AND s.revision=d.revision
  WHERE a.actor_id=actor AND d.board_id=p_board_id AND d.workspace_id=public.current_workspace_id(actor)
   AND d.document_type='quotation' AND d.workflow_state='for-approval'
   AND d.archived_at IS NULL AND d.deleted_at IS NULL
   AND (d.hidden_at IS NULL OR private.tl03_can_manage(p_board_id))
   AND NOT EXISTS(SELECT 1 FROM private.tradelink_document_reviews r WHERE r.document_id=d.id
    AND r.document_revision=d.revision AND r.stage=a.stage)
 ), page AS (
  SELECT * FROM pending ORDER BY captured_at DESC,id DESC LIMIT p_limit
 )
 SELECT jsonb_build_object('enabled',true,'pendingCount',(SELECT count(*) FROM pending),
  'items',coalesce(jsonb_agg(jsonb_build_object('documentId',id,'documentNumber',document_number,
   'revision',revision,'stage',stage,'createdAt',captured_at) ORDER BY captured_at DESC,id DESC),'[]'::jsonb))
 INTO result FROM page;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_pending_approvals(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_quotation_pending_approvals(uuid,integer) TO authenticated;
CREATE FUNCTION public.tl03_quotation_pending_approvals(p_board_id uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT private.tl03_quotation_pending_approvals(p_board_id,p_limit)
$$;
REVOKE ALL ON FUNCTION public.tl03_quotation_pending_approvals(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_quotation_pending_approvals(uuid,integer) TO authenticated;

COMMIT;
