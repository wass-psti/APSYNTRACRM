-- Inactive CP-TL-QUOTATION-APPROVAL-01B.1 candidate; disposable only.
BEGIN;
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
COMMIT;
