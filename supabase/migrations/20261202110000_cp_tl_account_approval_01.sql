-- CP-TL-ACCOUNT-APPROVAL-01: one assigned Management approval for dsenagan quotations.
-- Extends the existing revision-bound approval engine; preserves all historical evidence.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $preflight$
DECLARE policy_check text;
BEGIN
 IF to_regclass('private.tradelink_revision_approval_exemptions') IS NULL
  OR to_regclass('private.tradelink_document_reviews') IS NULL
  OR to_regclass('private.tradelink_document_revision_snapshots') IS NULL
  OR to_regprocedure('private.tl03_gm_approval_policy(uuid,uuid,text,jsonb)') IS NULL
  OR to_regprocedure('private.tl03_capture_revision_approval_exemption()') IS NULL
  OR to_regprocedure('private.tl03_approval_evidence_complete(uuid,bigint)') IS NULL
  OR to_regprocedure('private.tl03_record_review_stage(uuid,uuid,bigint,text)') IS NULL
  OR to_regprocedure('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)') IS NULL
  OR to_regprocedure('private.tl03_can_view_documents(uuid)') IS NULL
 THEN RAISE EXCEPTION 'CP-TL-ACCOUNT-APPROVAL-01 prerequisites missing'; END IF;
 IF md5(pg_catalog.pg_get_functiondef(
    'private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure))
     IS DISTINCT FROM '2295d31bd64d898e99c8ea5e6bda58db'
  OR md5(pg_catalog.pg_get_functiondef(
    'private.tl03_record_review_stage(uuid,uuid,bigint,text)'::regprocedure))
     IS DISTINCT FROM 'ba5caaf01e04f40643282dffff2e19f8'
  OR md5(pg_catalog.pg_get_functiondef(
    'private.tl03_approval_evidence_complete(uuid,bigint)'::regprocedure))
     IS DISTINCT FROM 'e11637d8ba87f25a4d1370f9a9c83a07'
  OR md5(pg_catalog.pg_get_functiondef(
    'private.tl03_gm_approval_policy(uuid,uuid,text,jsonb)'::regprocedure))
     IS DISTINCT FROM 'd42360e81bcc3abce942c49f24f5785a'
  OR md5(pg_catalog.pg_get_functiondef(
    'private.tl03_capture_revision_approval_exemption()'::regprocedure))
     IS DISTINCT FROM '311d63e3e52234d767a8426343246de1'
 THEN RAISE EXCEPTION 'CP-TL-ACCOUNT-APPROVAL-01 active TradeLink function baseline drift'; END IF;
 SELECT pg_catalog.pg_get_constraintdef(c.oid) INTO policy_check
 FROM pg_catalog.pg_constraint c
 WHERE c.conrelid='private.tradelink_revision_approval_exemptions'::regclass
  AND c.conname='tradelink_revision_approval_exemptions_policy_check';
 IF policy_check IS NULL OR position('gm-sales-supervisor-exempt-v1' in policy_check)=0
  OR position('gm-creator-approval-free-v1' in policy_check)=0
 THEN RAISE EXCEPTION 'CP-TL-ACCOUNT-APPROVAL-01 policy constraint drift'; END IF;
END $preflight$;
LOCK TABLE private.tradelink_revision_approval_exemptions IN ACCESS EXCLUSIVE MODE;
SELECT set_config('cp_tl_account_approval_01.baseline_digest',
 md5(coalesce(string_agg(document_id::text||':'||revision::text||':'||policy,',' ORDER BY document_id,revision),'')),true)
FROM private.tradelink_revision_approval_exemptions;
ALTER TABLE private.tradelink_revision_approval_exemptions
 DROP CONSTRAINT tradelink_revision_approval_exemptions_policy_check;
ALTER TABLE private.tradelink_revision_approval_exemptions
 ADD CONSTRAINT tradelink_revision_approval_exemptions_policy_check
 CHECK(policy IN ('gm-sales-supervisor-exempt-v1','gm-creator-approval-free-v1','dsenagan-management-single-v1'));
CREATE OR REPLACE FUNCTION private.tl03_gm_approval_policy(p_board_id uuid, p_creator uuid, p_document_type text, p_content jsonb)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN p_board_id='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
  AND p_document_type='quotation'
  AND EXISTS(
   SELECT 1 FROM auth.users u
   JOIN public.profiles p ON p.id=u.id
   JOIN public.work_boards b ON b.id=p_board_id
   JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
    AND wm.user_id=u.id AND wm.active
   WHERE u.id=p_creator
    AND lower(btrim(u.email))='dsenagan@watchdogautomation.com.ph'
    AND u.email_confirmed_at IS NOT NULL AND p.status='active'
    AND public.module_role_for('tradelink',u.id) IS NOT NULL
    AND public.current_workspace_id(u.id)=b.workspace_id
  ) THEN 'dsenagan-management-single-v1'
  WHEN p_creator=auth.uid()
  AND p_board_id='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
  AND p_document_type IN ('quotation','po')
  AND EXISTS(
   SELECT 1 FROM auth.users u
   JOIN public.profiles p ON p.id=u.id
   JOIN public.work_boards b ON b.id=p_board_id
   JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
     AND wm.user_id=u.id AND wm.active
   WHERE u.id=p_creator AND lower(btrim(u.email))='asenagan@watchdogautomation.com.ph'
    AND u.email_confirmed_at IS NOT NULL AND p.status='active'
    AND public.module_role_for('tradelink',u.id)='General Manager'
    AND public.current_workspace_id(u.id)=b.workspace_id
  ) THEN 'gm-creator-approval-free-v1' ELSE 'standard-dual-v1' END
$function$;

CREATE OR REPLACE FUNCTION private.tl03_capture_revision_approval_exemption()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $capture$
DECLARE selected_policy text;
BEGIN
 selected_policy:=private.tl03_gm_approval_policy(NEW.board_id,NEW.created_by,NEW.document_type,NEW.content);
 IF NEW.updated_by=auth.uid() AND selected_policy IN ('gm-sales-supervisor-exempt-v1','gm-creator-approval-free-v1','dsenagan-management-single-v1') THEN
  INSERT INTO private.tradelink_revision_approval_exemptions(document_id,revision,policy,recorded_by)
  VALUES(NEW.document_id,NEW.revision,selected_policy,NEW.updated_by);
 END IF;
 RETURN NEW;
END $capture$;

CREATE OR REPLACE FUNCTION private.tl03_approval_evidence_complete(p_document_id uuid, p_revision bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN private.tl03_revision_approval_policy(p_document_id,p_revision)='gm-creator-approval-free-v1' THEN EXISTS (
 SELECT 1 FROM private.tradelink_document_revision_snapshots s
 JOIN private.tradelink_revision_approval_exemptions e ON e.document_id=s.document_id AND e.revision=s.revision
 WHERE s.document_id=p_document_id AND s.revision=p_revision AND s.workflow_state='approved'
 AND s.document_type IN ('quotation','po') AND e.recorded_by=s.created_by AND e.recorded_by=s.updated_by
 AND NOT EXISTS (SELECT 1 FROM private.tradelink_document_reviews r WHERE r.document_id=s.document_id AND r.document_revision=s.revision)
 ) ELSE coalesce((
  SELECT CASE
    WHEN private.tl03_revision_approval_policy(p_document_id,p_revision)='gm-sales-supervisor-exempt-v1' THEN
      s.document_type IN ('quotation','po')
      AND (private.tl03_review_assignee(s.document_type,s.content,'primary')=
       'aacsenagan@watchdogautomation.com.ph'
       OR private.tl03_review_assignee(s.document_type,s.content,'secondary')=
       'asenagan@watchdogautomation.com.ph')
      AND count(*) FILTER(WHERE r.stage='primary')=0
      AND count(*) FILTER(WHERE r.stage='secondary')=1
      AND count(DISTINCT r.actor_id)=1
    WHEN private.tl03_revision_approval_policy(p_document_id,p_revision)='dsenagan-management-single-v1' THEN
      s.document_type='quotation'
      AND private.tl03_review_assignee(s.document_type,s.content,'primary')=''
      AND private.tl03_review_assignee(s.document_type,s.content,'secondary')=
       'asenagan@watchdogautomation.com.ph'
      AND count(*) FILTER(WHERE r.stage='primary')=0
      AND count(*) FILTER(WHERE r.stage='secondary')=1
      AND count(DISTINCT r.actor_id)=1
    WHEN private.tl03_revision_approval_policy(p_document_id,p_revision)='standard-dual-v1' THEN
      count(*) FILTER(WHERE r.stage='primary')=1
      AND count(*) FILTER(WHERE r.stage='secondary')=1
      AND count(DISTINCT r.actor_id)=2
    ELSE false END
   AND coalesce(bool_and(lower(r.assigned_email)=lower(u.email)
    AND r.assigned_email=private.tl03_review_assignee(s.document_type,s.content,r.stage)),false)
  FROM private.tradelink_document_revision_snapshots s
  JOIN private.tradelink_document_reviews r ON r.document_id=s.document_id
   AND r.document_revision=s.revision
  LEFT JOIN auth.users u ON u.id=r.actor_id
  WHERE s.document_id=p_document_id AND s.revision=p_revision
  GROUP BY s.document_type,s.content
 ),false) END
$function$;

CREATE OR REPLACE FUNCTION private.tl03_record_review_stage(p_board_id uuid, p_document_id uuid, p_expected_revision bigint, p_stage text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid:=auth.uid(); actor_email text; nominated text;
 d public.tradelink_documents%rowtype;
 projection public.work_board_items%rowtype;
 event_row private.tradelink_document_reviews%rowtype;
 inserted boolean:=FALSE; review_count integer; approval_policy text; primary_at timestamptz;
 secondary_at timestamptz; modified_at timestamptz; target_state text;
BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Signed TradeLink reviewer session required' USING ERRCODE='42501'; END IF;
 IF p_document_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1
  OR p_stage NOT IN ('primary','secondary') OR p_stage IS NULL
 THEN RAISE EXCEPTION 'Invalid TradeLink review stage command' USING ERRCODE='22023'; END IF;
 SELECT pg_catalog.lower(pg_catalog.btrim(email)) INTO actor_email
  FROM auth.users WHERE id=actor AND email_confirmed_at IS NOT NULL;
 IF actor_email IS NULL OR actor_email='' THEN
  RAISE EXCEPTION 'Confirmed reviewer account required' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM public.tradelink_documents
  WHERE id=p_document_id AND board_id=p_board_id FOR UPDATE;
 IF d.id IS NULL OR d.workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR d.revision IS DISTINCT FROM p_expected_revision OR d.archived_at IS NOT NULL
  OR d.workflow_state NOT IN ('for-approval','approved')
 THEN RAISE EXCEPTION 'Stale, archived, or non-pending TradeLink document'
  USING ERRCODE='PT409'; END IF;
 approval_policy:=private.tl03_revision_approval_policy(d.id,d.revision);
 IF approval_policy='gm-creator-approval-free-v1' THEN
  RAISE EXCEPTION 'No reviewer stage is required for this revision' USING ERRCODE='PT409';
 END IF;
 IF approval_policy IN ('gm-sales-supervisor-exempt-v1','dsenagan-management-single-v1') AND p_stage='primary' THEN
  RAISE EXCEPTION 'Sales Supervisor stage is exempt for this revision' USING ERRCODE='PT409';
 END IF;
 nominated:=private.tl03_review_assignee(d.document_type,d.content,p_stage);
 IF nominated='' OR nominated IS DISTINCT FROM actor_email
 THEN RAISE EXCEPTION 'Only the assigned reviewer account can record this stage'
  USING ERRCODE='42501'; END IF;
 IF approval_policy NOT IN ('gm-sales-supervisor-exempt-v1','dsenagan-management-single-v1')
  AND private.tl03_review_assignee(d.document_type,d.content,'primary')=
    private.tl03_review_assignee(d.document_type,d.content,'secondary')
 THEN RAISE EXCEPTION 'Two distinct assigned reviewers are required'
  USING ERRCODE='PT409'; END IF;
 SELECT * INTO projection FROM public.work_board_items
  WHERE id=d.board_item_id AND board_id=p_board_id FOR UPDATE;
 IF projection.id IS NULL OR projection.archived_at IS NOT NULL
  OR projection.title IS DISTINCT FROM d.document_number
 THEN RAISE EXCEPTION 'TradeLink Board projection changed' USING ERRCODE='PT409'; END IF;
 INSERT INTO private.tradelink_document_reviews(
  document_id,board_id,workspace_id,document_revision,stage,
  assigned_email,actor_id)
 VALUES(d.id,p_board_id,d.workspace_id,d.revision,p_stage,nominated,actor)
 ON CONFLICT(document_id,document_revision,stage) DO NOTHING
 RETURNING * INTO event_row;
 inserted:=FOUND;
 IF NOT inserted THEN
  SELECT * INTO event_row FROM private.tradelink_document_reviews
   WHERE document_id=d.id AND document_revision=d.revision AND stage=p_stage;
  IF event_row.actor_id IS DISTINCT FROM actor OR
    event_row.assigned_email IS DISTINCT FROM nominated
  THEN RAISE EXCEPTION 'This review stage was already recorded by its assigned account'
   USING ERRCODE='PT409'; END IF;
  SELECT recorded_at INTO primary_at FROM private.tradelink_document_reviews
   WHERE document_id=d.id AND document_revision=d.revision AND stage='primary';
  SELECT recorded_at INTO secondary_at FROM private.tradelink_document_reviews
   WHERE document_id=d.id AND document_revision=d.revision AND stage='secondary';
  RETURN pg_catalog.jsonb_build_object('documentId',d.id,
   'boardItemId',d.board_item_id,'revision',d.revision,'stage',p_stage,
   'recordedAt',event_row.recorded_at,'primaryAt',primary_at,
   'secondaryAt',secondary_at,'state',d.workflow_state,'approvalPolicy',approval_policy,'idempotent',TRUE);
 END IF;
 IF d.workflow_state='approved' THEN
  RAISE EXCEPTION 'Approved TradeLink document is missing its review event'
   USING ERRCODE='PT409'; END IF;
 SELECT count(*)::integer INTO review_count
  FROM private.tradelink_document_reviews
  WHERE document_id=d.id AND document_revision=d.revision;
 SELECT recorded_at INTO primary_at FROM private.tradelink_document_reviews
  WHERE document_id=d.id AND document_revision=d.revision AND stage='primary';
 SELECT recorded_at INTO secondary_at FROM private.tradelink_document_reviews
  WHERE document_id=d.id AND document_revision=d.revision AND stage='secondary';
 modified_at:=pg_catalog.clock_timestamp();
 target_state:=CASE
  WHEN approval_policy IN ('gm-sales-supervisor-exempt-v1','dsenagan-management-single-v1') THEN
   CASE WHEN private.tl03_approval_evidence_complete(d.id,d.revision)
    THEN 'approved' ELSE 'for-approval' END
  WHEN review_count=2 THEN 'approved' ELSE 'for-approval' END;
 UPDATE public.tradelink_documents SET
  workflow_state=target_state,updated_by=actor,updated_at=modified_at
 WHERE id=d.id;
 UPDATE public.work_board_items SET updated_by=actor,updated_at=modified_at
  WHERE id=d.board_item_id AND board_id=p_board_id
   AND title=d.document_number AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'TradeLink Board review projection changed'
  USING ERRCODE='PT409'; END IF;
 PERFORM public.work_board_log(p_board_id,
  CASE WHEN target_state='approved' THEN 'tradelink.document.approved' ELSE
   'tradelink.document.reviewed.'||p_stage END,
  CASE WHEN target_state='approved' AND approval_policy='dsenagan-management-single-v1'
   THEN 'TradeLink quotation approved by assigned Management reviewer'
   WHEN target_state='approved' AND approval_policy='gm-sales-supervisor-exempt-v1'
   THEN 'TradeLink document approved by Management; Sales Supervisor exempt'
   WHEN target_state='approved' THEN 'TradeLink document approved after both reviews' ELSE
   'TradeLink assigned reviewer validated document' END,
  'tradelink-document',d.id::text,
  pg_catalog.jsonb_build_object('revision',d.revision,'stage',p_stage,
   'workflowState',target_state,'approvalPolicy',approval_policy,'primaryAt',primary_at,'secondaryAt',secondary_at));
 RETURN pg_catalog.jsonb_build_object('documentId',d.id,
  'boardItemId',d.board_item_id,'revision',d.revision,'stage',p_stage,
  'recordedAt',event_row.recorded_at,'primaryAt',primary_at,
  'secondaryAt',secondary_at,'state',target_state,'approvalPolicy',approval_policy,'idempotent',NOT inserted);
END $function$;

CREATE OR REPLACE FUNCTION private.tl03_save(p_board_id uuid, p_document_id uuid, p_expected_revision bigint, p_operation text, p_data jsonb, p_initial_state text DEFAULT 'for-approval'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid:=auth.uid(); actor_workspace uuid;
 d public.tradelink_documents%rowtype;
 projection public.work_board_items%rowtype;
 payload jsonb; group_id uuid; item_id uuid; rev bigint;
 modified_at timestamptz; target_state text;
 primary_email text; secondary_email text;
 approval_policy text; document_creator uuid; policy_transition boolean:=false;
BEGIN
 IF actor IS NULL THEN
  RAISE EXCEPTION 'Signed TradeLink session required' USING ERRCODE='42501';
 END IF;
 IF p_document_id IS NULL OR p_expected_revision IS NULL
  OR p_expected_revision<0 OR p_operation NOT IN ('create','update','revise-approved')
  OR p_operation IS NULL OR p_initial_state NOT IN ('draft','for-approval')
 THEN RAISE EXCEPTION 'Invalid TradeLink save command' USING ERRCODE='22023'; END IF;
 IF (p_operation='create' AND p_expected_revision<>0)
  OR (p_operation IN ('update','revise-approved') AND p_expected_revision<1)
 THEN RAISE EXCEPTION 'Invalid TradeLink expected revision' USING ERRCODE='22023'; END IF;
 payload:=private.tl03_validate_draft(p_data);
 actor_workspace:=public.current_workspace_id(actor);
 target_state:=p_initial_state;
 -- Use the real document owner for revisions; never grant an exception
 -- merely because a manager edits a different creator's record.
 IF p_operation='create' THEN document_creator:=actor;
 ELSE SELECT created_by INTO document_creator FROM public.tradelink_documents
  WHERE id=p_document_id AND board_id=p_board_id AND workspace_id=actor_workspace;
 END IF;
 approval_policy:=private.tl03_gm_approval_policy(p_board_id,document_creator,payload->>'documentType',payload);
 primary_email:=private.tl03_review_assignee(payload->>'documentType',payload,'primary');
 secondary_email:=private.tl03_review_assignee(payload->>'documentType',payload,'secondary');
 IF approval_policy='gm-creator-approval-free-v1' THEN
  IF p_initial_state='for-approval' THEN target_state:='approved'; END IF;
 ELSE
 IF approval_policy='dsenagan-management-single-v1' AND
  (primary_email<>'' OR secondary_email<>'asenagan@watchdogautomation.com.ph')
 THEN RAISE EXCEPTION 'Dsenagan quotations require only asenagan@watchdogautomation.com.ph'
  USING ERRCODE='22023'; END IF;
 IF secondary_email='' OR (approval_policy NOT IN ('gm-sales-supervisor-exempt-v1','dsenagan-management-single-v1')
  AND (primary_email='' OR primary_email=secondary_email))
 THEN RAISE EXCEPTION 'Two different assigned TradeLink reviewers are required'
  USING ERRCODE='22023'; END IF;
 IF (approval_policy NOT IN ('gm-sales-supervisor-exempt-v1','dsenagan-management-single-v1') AND NOT EXISTS(SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id
   WHERE pg_catalog.lower(pg_catalog.btrim(u.email))=primary_email
    AND u.email_confirmed_at IS NOT NULL AND p.status='active'
    AND public.current_workspace_id(u.id)=actor_workspace
    AND public.module_role_for('tradelink',u.id) IS NOT NULL))
  OR NOT EXISTS(SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id
   WHERE pg_catalog.lower(pg_catalog.btrim(u.email))=secondary_email
    AND u.email_confirmed_at IS NOT NULL AND p.status='active'
    AND public.current_workspace_id(u.id)=actor_workspace
    AND public.module_role_for('tradelink',u.id) IS NOT NULL)
 THEN RAISE EXCEPTION 'Both assigned reviewers must be active confirmed TradeLink accounts in this workspace'
  USING ERRCODE='22023'; END IF;
 END IF;
 IF p_operation='create' THEN
  IF private.tl03_can_manage(p_board_id) IS DISTINCT FROM TRUE
   AND (
    private.tl03_can_create_draft(p_board_id) IS DISTINCT FROM TRUE
    OR EXISTS(
     SELECT 1 FROM public.tradelink_documents existing
     WHERE existing.id=p_document_id AND existing.board_id=p_board_id
      AND existing.workspace_id=actor_workspace AND existing.created_by<>actor
    )
   )
  THEN RAISE EXCEPTION 'TradeLink Create New capability required'
   USING ERRCODE='42501'; END IF;
 ELSE
  IF private.tl03_can_manage(p_board_id) IS DISTINCT FROM TRUE
   AND private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE
  THEN RAISE EXCEPTION 'Signed TradeLink document access required'
   USING ERRCODE='42501'; END IF;
 END IF;
 SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id FOR UPDATE;
 IF p_operation='create' THEN
  IF private.tl03_can_manage(p_board_id) IS DISTINCT FROM TRUE
   AND private.tl03_can_create_draft(p_board_id) IS DISTINCT FROM TRUE
  THEN RAISE EXCEPTION 'TradeLink Create New capability required'
   USING ERRCODE='42501'; END IF;
 ELSE
  IF private.tl03_can_manage(p_board_id) IS DISTINCT FROM TRUE
   AND private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE
  THEN RAISE EXCEPTION 'Signed TradeLink document access required'
   USING ERRCODE='42501'; END IF;
 END IF;
 IF p_operation='create' THEN
  IF d.id IS NOT NULL THEN
   IF d.board_id=p_board_id AND d.workspace_id=actor_workspace
    AND d.created_by=actor AND d.revision=1
    AND d.workflow_state=target_state AND d.archived_at IS NULL
    AND d.content=payload
    AND EXISTS(SELECT 1 FROM public.work_board_items i
      WHERE i.id=d.board_item_id AND i.board_id=p_board_id
       AND i.title=d.document_number AND i.archived_at IS NULL)
   THEN RETURN pg_catalog.jsonb_build_object('documentId',d.id,
     'boardItemId',d.board_item_id,'revision',1,'state',d.workflow_state,
     'operation','create','idempotent',TRUE); END IF;
   RAISE EXCEPTION 'Existing TradeLink document ID conflict' USING ERRCODE='PT409';
  END IF;
  SELECT id INTO group_id FROM public.work_board_groups
   WHERE board_id=p_board_id ORDER BY position,id LIMIT 1;
  IF group_id IS NULL THEN RAISE EXCEPTION 'TradeLink main group missing'
   USING ERRCODE='42501'; END IF;
  IF private.tl03_can_manage(p_board_id) IS TRUE THEN
   -- Preserve the existing manager path exactly.
   IF private.tl03_can_manage(p_board_id) IS TRUE THEN
   -- Preserve the existing manager path exactly.
   item_id:=public.wm_add_board_item(p_board_id,group_id,payload->>'documentNumber');
  ELSE
   -- The enclosing create branch has already verified the existing
   -- TradeLink User capability. Create the linked Board projection inside
   -- this same transaction without requiring generic Board edit membership.
   IF private.tl03_can_create_draft(p_board_id) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'TradeLink Create New capability required'
     USING ERRCODE='42501';
   END IF;
   DECLARE
    direct_title text;
    direct_group_id uuid;
    direct_position integer;
    direct_status_col public.work_board_columns%rowtype;
    direct_initial_status text;
   BEGIN
    direct_title:=pg_catalog.btrim(coalesce(payload->>'documentNumber',''));
    direct_group_id:=group_id;
    IF pg_catalog.char_length(direct_title) NOT BETWEEN 1 AND 240 THEN
     RAISE EXCEPTION 'Item title is required';
    END IF;

    -- Match the generic Board insert's ordering lock and group validation.
    PERFORM pg_catalog.pg_advisory_xact_lock(
     pg_catalog.hashtextextended(p_board_id::text,0));
    IF NOT EXISTS(
     SELECT 1 FROM public.work_board_groups
     WHERE id=direct_group_id AND board_id=p_board_id
    ) THEN RAISE EXCEPTION 'Group does not belong to board'; END IF;

    -- Preserve the existing Board status default behavior.
    SELECT * INTO direct_status_col
    FROM public.work_board_columns
    WHERE board_id=p_board_id AND system_key='status' AND data_type='status'
    ORDER BY position,id LIMIT 1;
    IF direct_status_col.id IS NULL THEN
     direct_initial_status:='not_started';
    ELSE
     direct_initial_status:=NULLIF(direct_status_col.config->>'default_label_id','');
     IF direct_initial_status IS NULL OR NOT EXISTS(
      SELECT 1
      FROM pg_catalog.jsonb_array_elements(
       coalesce(direct_status_col.config->'labels','[]'::jsonb)
      ) e
      WHERE e->>'id'=direct_initial_status
       AND coalesce((e->>'active')::boolean,true)
     ) THEN
      SELECT e->>'id' INTO direct_initial_status
      FROM pg_catalog.jsonb_array_elements(
       coalesce(direct_status_col.config->'labels','[]'::jsonb)
      ) e
      WHERE coalesce((e->>'active')::boolean,true)
      ORDER BY coalesce((e->>'position')::integer,0),e->>'id'
      LIMIT 1;
     END IF;
    END IF;

    SELECT count(*) INTO direct_position
    FROM public.work_board_items i
    WHERE i.group_id=direct_group_id AND i.archived_at IS NULL;

    INSERT INTO public.work_board_items(
     board_id,group_id,title,status,position,created_by,updated_by
    ) VALUES(
     p_board_id,direct_group_id,direct_title,direct_initial_status,
     direct_position,actor,actor
    ) RETURNING id INTO item_id;

    UPDATE public.work_boards
    SET updated_at=pg_catalog.now(),updated_by=actor
    WHERE id=p_board_id;

    PERFORM public.work_board_log(
     p_board_id,'item.created','Item added','item',item_id::text,
     pg_catalog.jsonb_build_object(
      'title',direct_title,'status',direct_initial_status,
      'position',direct_position
     )
    );
   END;
  END IF;

  ELSE
   -- The enclosing create branch has already verified the existing
   -- TradeLink User capability. Create the linked Board projection inside
   -- this same transaction without requiring generic Board edit membership.
   IF private.tl03_can_create_draft(p_board_id) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'TradeLink Create New capability required'
     USING ERRCODE='42501';
   END IF;
   DECLARE
    direct_title text;
    direct_group_id uuid;
    direct_position integer;
    direct_status_col public.work_board_columns%rowtype;
    direct_initial_status text;
   BEGIN
    direct_title:=pg_catalog.btrim(coalesce(payload->>'documentNumber',''));
    direct_group_id:=group_id;
    IF pg_catalog.char_length(direct_title) NOT BETWEEN 1 AND 240 THEN
     RAISE EXCEPTION 'Item title is required';
    END IF;

    -- Match the generic Board insert's ordering lock and group validation.
    PERFORM pg_catalog.pg_advisory_xact_lock(
     pg_catalog.hashtextextended(p_board_id::text,0));
    IF NOT EXISTS(
     SELECT 1 FROM public.work_board_groups
     WHERE id=direct_group_id AND board_id=p_board_id
    ) THEN RAISE EXCEPTION 'Group does not belong to board'; END IF;

    -- Preserve the existing Board status default behavior.
    SELECT * INTO direct_status_col
    FROM public.work_board_columns
    WHERE board_id=p_board_id AND system_key='status' AND data_type='status'
    ORDER BY position,id LIMIT 1;
    IF direct_status_col.id IS NULL THEN
     direct_initial_status:='not_started';
    ELSE
     direct_initial_status:=NULLIF(direct_status_col.config->>'default_label_id','');
     IF direct_initial_status IS NULL OR NOT EXISTS(
      SELECT 1
      FROM pg_catalog.jsonb_array_elements(
       coalesce(direct_status_col.config->'labels','[]'::jsonb)
      ) e
      WHERE e->>'id'=direct_initial_status
       AND coalesce((e->>'active')::boolean,true)
     ) THEN
      SELECT e->>'id' INTO direct_initial_status
      FROM pg_catalog.jsonb_array_elements(
       coalesce(direct_status_col.config->'labels','[]'::jsonb)
      ) e
      WHERE coalesce((e->>'active')::boolean,true)
      ORDER BY coalesce((e->>'position')::integer,0),e->>'id'
      LIMIT 1;
     END IF;
    END IF;

    SELECT count(*) INTO direct_position
    FROM public.work_board_items i
    WHERE i.group_id=direct_group_id AND i.archived_at IS NULL;

    INSERT INTO public.work_board_items(
     board_id,group_id,title,status,position,created_by,updated_by
    ) VALUES(
     p_board_id,direct_group_id,direct_title,direct_initial_status,
     direct_position,actor,actor
    ) RETURNING id INTO item_id;

    UPDATE public.work_boards
    SET updated_at=pg_catalog.now(),updated_by=actor
    WHERE id=p_board_id;

    PERFORM public.work_board_log(
     p_board_id,'item.created','Item added','item',item_id::text,
     pg_catalog.jsonb_build_object(
      'title',direct_title,'status',direct_initial_status,
      'position',direct_position
     )
    );
   END;
  END IF;
  INSERT INTO public.tradelink_documents(
   id,board_id,workspace_id,board_item_id,document_type,document_number,
   workflow_state,revision,content,created_by,updated_by)
  VALUES(p_document_id,p_board_id,actor_workspace,item_id,
   payload->>'documentType',payload->>'documentNumber',target_state,
   1,payload,actor,actor);
  rev:=1;modified_at:=pg_catalog.clock_timestamp();
  IF private.tl03_revision_approval_policy(p_document_id,rev) IS DISTINCT FROM approval_policy
   THEN RAISE EXCEPTION 'TradeLink approval policy changed during save; retry' USING ERRCODE='PT409'; END IF;
  UPDATE public.work_board_items SET updated_by=actor,updated_at=modified_at
   WHERE id=item_id AND board_id=p_board_id
    AND title=payload->>'documentNumber' AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'TradeLink Board item creation projection mismatch'
   USING ERRCODE='PT409'; END IF;
  INSERT INTO public.tradelink_document_events(
   document_id,board_id,workspace_id,revision,operation,actor_id,metadata)
  VALUES(p_document_id,p_board_id,actor_workspace,rev,'created',actor,
   pg_catalog.jsonb_build_object('documentType',payload->>'documentType',
    'workflowState',target_state,'approvalPolicy',approval_policy));
  PERFORM public.work_board_log(p_board_id,'tradelink.document.create',
   'TradeLink document saved','tradelink-document',p_document_id::text,
   pg_catalog.jsonb_build_object('revision',rev,'workflowState',target_state));
  RETURN pg_catalog.jsonb_build_object('documentId',p_document_id,
   'boardItemId',item_id,'revision',rev,'state',target_state,
   'operation','create','idempotent',FALSE);
 END IF;
 -- Retry only the immediately committed update from this same signed actor.
 -- The complete payload, state, audit actor/revision and Board projection must match.
 IF d.id IS NOT NULL
  AND d.board_id=p_board_id
  AND d.workspace_id=actor_workspace
  AND p_expected_revision<9223372036854775807
  AND d.revision=p_expected_revision+1
  AND d.archived_at IS NULL
  AND d.workflow_state=target_state
  AND d.document_type=payload->>'documentType'
  AND d.content=payload
  AND EXISTS(
   SELECT 1 FROM public.tradelink_document_events e
   WHERE e.document_id=d.id AND e.board_id=p_board_id
    AND e.workspace_id=actor_workspace AND e.revision=d.revision
    AND e.operation='updated' AND e.actor_id=actor
    AND e.metadata->>'toState'=target_state
    AND ((p_operation='revise-approved' AND e.metadata->>'fromState'='approved')
     OR (p_operation='update' AND e.metadata->>'fromState'<>'approved'))
  )
 THEN
  SELECT * INTO projection FROM public.work_board_items i
   WHERE i.id=d.board_item_id AND i.board_id=p_board_id FOR UPDATE;
  IF projection.id IS NOT NULL AND projection.archived_at IS NULL
   AND projection.title=d.document_number
   AND projection.updated_at>=d.updated_at
  THEN
   RETURN pg_catalog.jsonb_build_object('documentId',d.id,
    'boardItemId',d.board_item_id,'revision',d.revision,
    'state',d.workflow_state,'operation','update','idempotent',TRUE);
  END IF;
 END IF;
 IF d.id IS NULL OR d.board_id IS DISTINCT FROM p_board_id
  OR d.workspace_id IS DISTINCT FROM actor_workspace
  OR d.revision IS DISTINCT FROM p_expected_revision
  OR d.archived_at IS NOT NULL
  OR (p_operation='update' AND
    d.workflow_state NOT IN ('draft','for-approval','revision-required'))
  OR (p_operation='revise-approved' AND
    (d.workflow_state<>'approved' OR p_initial_state<>'for-approval'))
 THEN RAISE EXCEPTION 'TradeLink document is stale, archived, foreign, or not editable'
  USING ERRCODE='PT409'; END IF;
 IF payload->>'documentType' IS DISTINCT FROM d.document_type
 THEN RAISE EXCEPTION 'TradeLink document type cannot be changed' USING ERRCODE='42501'; END IF;
 IF p_operation='revise-approved' THEN
  -- Each historical Approved snapshot is immutable, current, and supported by
  -- two distinct signed approvals. An approved label alone is insufficient.
  IF NOT EXISTS(SELECT 1 FROM private.tradelink_document_revision_snapshots s
    WHERE s.document_id=d.id AND s.revision=d.revision
      AND s.content=d.content AND s.document_number=d.document_number
      AND s.board_id=d.board_id AND s.workspace_id=d.workspace_id
      AND s.board_item_id=d.board_item_id)
   OR private.tl03_approval_evidence_complete(d.id,d.revision)
       IS DISTINCT FROM TRUE
  THEN RAISE EXCEPTION 'Approved historical revision audit is incomplete'
    USING ERRCODE='PT409'; END IF;
  IF payload->>'documentNumber' IS DISTINCT FROM d.document_number
   OR NOT (
     (payload->>'vendorId' IS NOT DISTINCT FROM d.content->>'vendorId'
       AND payload->>'templateId' IS NOT DISTINCT FROM d.content->>'templateId')
     OR (d.content->>'vendorId' IS NULL
       AND d.content->>'templateId' IS NULL
       AND payload->>'vendorId'='watchdog-sales'
       AND payload->>'templateId'='watchdog-sales-reference-v1')
   )
   -- A non-creator revising an approval-free historical revision must use
   -- the standard signed reviewer workflow for the NEW revision. The prior
   -- snapshot and its approval evidence remain immutable.
   OR (
    NOT (private.tl03_revision_approval_policy(d.id,d.revision)='gm-creator-approval-free-v1'
      AND approval_policy='standard-dual-v1')
    AND (payload->>'verifiedByEmail' IS DISTINCT FROM d.content->>'verifiedByEmail'
      OR payload->>'approvedByEmail' IS DISTINCT FROM d.content->>'approvedByEmail')
   )
  THEN RAISE EXCEPTION 'Approved revision must preserve number, company and reviewers'
    USING ERRCODE='PT409'; END IF;
  IF payload=d.content THEN
   RAISE EXCEPTION 'An Approved revision requires an actual document change'
    USING ERRCODE='PT409';
  END IF;
 END IF;
 -- A signed GM re-save of an existing pending standard revision explicitly
 -- adopts the exemption in a NEW revision; no historical review is rewritten.
 policy_transition:=p_operation='update' AND d.workflow_state IN ('draft','for-approval','revision-required')
  AND approval_policy='gm-creator-approval-free-v1'
  AND private.tl03_revision_approval_policy(d.id,d.revision)<>approval_policy;
 IF d.content=payload AND d.workflow_state=target_state AND NOT policy_transition THEN
  RETURN pg_catalog.jsonb_build_object('documentId',d.id,
   'boardItemId',d.board_item_id,'revision',d.revision,
   'state',d.workflow_state,'operation','update','idempotent',TRUE);
 END IF;
 SELECT * INTO projection FROM public.work_board_items
  WHERE id=d.board_item_id AND board_id=p_board_id FOR UPDATE;
 IF projection.id IS NULL OR projection.archived_at IS NOT NULL
  OR projection.title IS DISTINCT FROM d.document_number
 THEN RAISE EXCEPTION 'TradeLink Board projection drift; reconcile before saving'
  USING ERRCODE='PT409'; END IF;
 IF payload->>'documentNumber' IS DISTINCT FROM d.document_number THEN
  IF private.tl03_can_manage(p_board_id) IS TRUE THEN
  PERFORM public.wm_set_board_cell_if_current(d.board_item_id,NULL,
   pg_catalog.to_jsonb(payload->>'documentNumber'),
   pg_catalog.to_jsonb(d.document_number));
  ELSE
   -- The linked item is already locked and its board, title and archive state verified.
   IF pg_catalog.char_length(payload->>'documentNumber') NOT BETWEEN 1 AND 240
    OR pg_catalog.btrim(payload->>'documentNumber') IS DISTINCT FROM payload->>'documentNumber'
   THEN RAISE EXCEPTION 'Item name must contain 1-240 characters'; END IF;
   UPDATE public.work_board_items SET title=payload->>'documentNumber',updated_by=actor,updated_at=pg_catalog.now()
    WHERE id=d.board_item_id AND board_id=p_board_id AND title=d.document_number AND archived_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'TradeLink Board projection changed during save' USING ERRCODE='PT409'; END IF;
   UPDATE public.work_boards SET updated_at=pg_catalog.now(),updated_by=actor WHERE id=p_board_id;
   PERFORM public.work_board_log(p_board_id,'item.cell_updated','Item name updated','item',d.board_item_id::text,
    pg_catalog.jsonb_build_object('column_id',NULL,'column_name','Item','column_key','title'));
  END IF;
 END IF;
 UPDATE public.tradelink_documents SET
  document_number=payload->>'documentNumber',content=payload,
  workflow_state=target_state,revision=revision+1,
  updated_by=actor,updated_at=pg_catalog.clock_timestamp()
 WHERE id=d.id RETURNING revision,updated_at INTO rev,modified_at;
 IF private.tl03_revision_approval_policy(d.id,rev) IS DISTINCT FROM approval_policy
 THEN RAISE EXCEPTION 'TradeLink approval policy changed during revision; retry' USING ERRCODE='PT409'; END IF;
 UPDATE public.work_board_items SET updated_by=actor,updated_at=modified_at
  WHERE id=d.board_item_id AND board_id=p_board_id
   AND title=payload->>'documentNumber' AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'TradeLink Board projection changed during save'
  USING ERRCODE='PT409'; END IF;
 INSERT INTO public.tradelink_document_events(
  document_id,board_id,workspace_id,revision,operation,actor_id,metadata)
 VALUES(d.id,p_board_id,d.workspace_id,rev,'updated',actor,
  pg_catalog.jsonb_build_object('documentType',d.document_type,
   'fromState',d.workflow_state,'toState',target_state,
   'approvalPolicy',approval_policy,
   'revisionReason',CASE WHEN p_operation='revise-approved' THEN 'approved-supersession'
    WHEN policy_transition THEN 'gm-sales-supervisor-exemption' ELSE NULL END));
 PERFORM public.work_board_log(p_board_id,'tradelink.document.update',
  'TradeLink document revision saved','tradelink-document',d.id::text,
  pg_catalog.jsonb_build_object('revision',rev,'workflowState',target_state));
 RETURN pg_catalog.jsonb_build_object('documentId',d.id,
  'boardItemId',d.board_item_id,'revision',rev,'state',target_state,
  'operation','update','idempotent',FALSE);
END $function$;
DO $verify$
DECLARE actual_digest text;
BEGIN
 SELECT md5(coalesce(string_agg(document_id::text||':'||revision::text||':'||policy,',' ORDER BY document_id,revision),'')) INTO actual_digest
 FROM private.tradelink_revision_approval_exemptions;
 IF actual_digest IS DISTINCT FROM current_setting('cp_tl_account_approval_01.baseline_digest')
 THEN RAISE EXCEPTION 'CP-TL-ACCOUNT-APPROVAL-01 changed historical approval evidence'; END IF;
 IF position('dsenagan-management-single-v1' in
  pg_get_functiondef('private.tl03_gm_approval_policy(uuid,uuid,text,jsonb)'::regprocedure))=0
 OR position('dsenagan-management-single-v1' in
  pg_get_functiondef('private.tl03_approval_evidence_complete(uuid,bigint)'::regprocedure))=0
 THEN RAISE EXCEPTION 'CP-TL-ACCOUNT-APPROVAL-01 policy installation incomplete'; END IF;
END $verify$;
COMMIT;
