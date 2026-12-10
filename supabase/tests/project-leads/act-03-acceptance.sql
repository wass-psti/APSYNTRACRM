-- Included in a disposable rollback transaction after boq-read-fixture.sql.
UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
UPDATE project_leads.boq_lines SET "archivedAt"=now() WHERE id IN ('87100000-0000-4000-8000-000000000004','87100000-0000-4000-8000-000000000005');
UPDATE project_leads.boq_lines SET note='Verbatim internal note' WHERE id='87100000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; empty_id uuid:='87000000-0000-4000-8000-000000000003';
 f jsonb:='{"showNotes":false,"letterheadName":"Disposable quotation","paymentTerms":"30 days"}'; p jsonb; x jsonb; q uuid; v integer; i integer;
BEGIN
 p:=public.project_leads_quote_preview_v1(w,k,1,f);
 IF p->>'ready'<>'true' OR p->'customerSnapshot'->'totals'->>'subtotal'<>'1026.00' OR p->'customerSnapshot'->'totals'->>'taxTotal'<>'123.12' OR p->'customerSnapshot'->'totals'->>'grandTotal'<>'1149.12' OR p->'customerSnapshot'->'lines'->0->>'note' IS NOT NULL OR p->'customerSnapshot'->'lines'->0?'unitCost' OR p->'customerSnapshot'->'lines'->2->>'lineTotal'<>'0.00' THEN RAISE EXCEPTION 'Quote preview parity: %',p; END IF;
 IF public.project_leads_quote_preview_v1(w,empty_id,1,f)->>'ready'<>'false' THEN RAISE EXCEPTION 'Empty BOQ accepted'; END IF;
 x:=public.project_leads_quote_write_v1(w,k,1,'create',NULL,NULL,f);q:=(x->>'recordId')::uuid;v:=(x->'lead'->>'version')::integer;
 IF v<>2 OR x->'quote'->>'status'<>'DRAFT' OR x->'quote'->>'revision'<>'1' THEN RAISE EXCEPTION 'Draft create: %',x; END IF;
 BEGIN PERFORM public.project_leads_quote_write_v1(w,k,1,'update',q,1,f); RAISE EXCEPTION 'Stale lead accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_quote_write_v1(w,k,v,'revise',q,1,f); RAISE EXCEPTION 'Unissued revision accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 x:=public.project_leads_quote_write_v1(w,k,v,'update',q,1,f||'{"showNotes":true}');
 IF x->'quote'->>'version'<>'2' OR x->'quote'->'customerSnapshot'->'lines'->0->>'note'<>'Verbatim internal note' THEN RAISE EXCEPTION 'Draft edit failed'; END IF;
 FOR i IN 2..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_quotes_v1(w,k,q);
  IF jsonb_array_length(p->'items')<>1 OR p->'items'->0->>'id'<>q::text OR (p->'items'->0?'costTotal') IS DISTINCT FROM (i=2) OR p->'items'->0->'customerSnapshot'->'lines'->0?'unitCost' THEN RAISE EXCEPTION 'Role projection %',i; END IF;
  IF i>2 THEN
   BEGIN PERFORM public.project_leads_quote_preview_v1(w,k,3,f); RAISE EXCEPTION 'Ordinary preview accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.project_leads_quote_write_v1(w,k,3,'update',q,2,f); RAISE EXCEPTION 'Ordinary write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
 END LOOP;
END $pl$;
RESET ROLE;
DO $pl$ BEGIN
 IF (SELECT count(*) FROM project_leads.quote_lines x JOIN project_leads.quotes q ON q.id=x."quoteId" WHERE q."leadId"='87000000-0000-4000-8000-000000000002' AND x."archivedAt" IS NULL)<>3 THEN RAISE EXCEPTION 'Draft line preservation'; END IF;
 IF has_function_privilege('authenticated','project_leads.quote_calculate(uuid,uuid,integer,jsonb)','EXECUTE') OR has_function_privilege('anon','public.project_leads_quotes_v1(uuid,uuid,uuid,integer,integer,text)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected helper grants'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_ACT_03_DRAFT_CONTRACT_PASS';
