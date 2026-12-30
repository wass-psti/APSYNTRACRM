\set ON_ERROR_STOP on
BEGIN;
DO $acceptance$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 ordinary uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 creator uuid; sid uuid; doc uuid; payload jsonb; saved jsonb; receipt jsonb;
 c record; missing_field text; n integer:=0;
 base constant jsonb:=jsonb_build_object(
   'documentType','esi','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP OPTIONAL TIN synthetic client',
   'verifiedBy','msenagan@watchdogautomation.com.ph',
   'approvedBy','asenagan@watchdogautomation.com.ph',
   'items',jsonb_build_array(jsonb_build_object(
    'id','optional-tin-line','kind','item','description','Synthetic ESI item',
    'quantity',1,'unitPrice',10,'unit','pc')));
BEGIN
 FOREACH creator IN ARRAY ARRAY[gm,ordinary] LOOP
   SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=creator LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',creator::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   FOR c IN SELECT * FROM (VALUES
    ('PHP'::text,NULL::text),('USD',''),('SGD','   '),('USD','TIN-SYNTHETIC-001')
   ) AS cases(currency,tin) LOOP
    payload:=base||jsonb_build_object('currency',c.currency);
    IF c.tin IS NOT NULL THEN payload:=payload||jsonb_build_object('customerTin',c.tin); END IF;
    doc:=gen_random_uuid();
    SET LOCAL ROLE authenticated;
    receipt:=public.tl03_document_create(board,doc,payload,'draft');
    IF receipt->>'state' IS DISTINCT FROM 'draft' THEN
     RAISE EXCEPTION 'Optional TIN draft create failed';
    END IF;
    receipt:=public.tl03_document_submit(board,doc,1);
    RESET ROLE;
    SELECT content INTO STRICT saved FROM public.tradelink_documents WHERE id=doc;
    IF receipt->>'state' IS DISTINCT FROM 'submitted' OR receipt->>'revision' IS DISTINCT FROM '2'
     OR saved->>'currency' IS DISTINCT FROM c.currency
     OR saved->>'customerTin' IS DISTINCT FROM c.tin
     OR saved->>'verifiedBy' IS DISTINCT FROM base->>'verifiedBy'
     OR saved->>'approvedBy' IS DISTINCT FROM base->>'approvedBy'
     OR saved->'items' IS DISTINCT FROM payload->'items'
     OR private.tl03_revision_approval_policy(doc,2) IS DISTINCT FROM
       CASE WHEN creator=gm THEN 'gm-creator-approval-free-v1' ELSE 'standard-dual-v1' END
    THEN RAISE EXCEPTION 'Optional TIN submission changed workflow, content or policy: %',receipt; END IF;
    n:=n+1;
   END LOOP;
   FOREACH missing_field IN ARRAY ARRAY['verifiedBy','approvedBy'] LOOP
    doc:=gen_random_uuid();
    payload:=(base||jsonb_build_object('currency','PHP'))-missing_field;
    SET LOCAL ROLE authenticated;
    receipt:=public.tl03_document_create(board,doc,payload,'draft');
    BEGIN
     PERFORM public.tl03_document_submit(board,doc,1);
     RAISE EXCEPTION 'Required reviewer accepted without %',missing_field;
    EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
    END;
    RESET ROLE;
    IF (SELECT revision FROM public.tradelink_documents WHERE id=doc) IS DISTINCT FROM 1::bigint
     OR (SELECT workflow_state FROM public.tradelink_documents WHERE id=doc) IS DISTINCT FROM 'draft'
    THEN RAISE EXCEPTION 'Rejected ESI submit changed record'; END IF;
   END LOOP;
 END LOOP;
 RAISE NOTICE 'PASS % signed optional TIN ESI submissions across both approval policies; reviewer failures preserve drafts',n;
END $acceptance$;
ROLLBACK;
