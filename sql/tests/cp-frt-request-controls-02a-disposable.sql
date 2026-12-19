-- CP-FRT-REQUEST-CONTROLS-02A: role matrix, deletion evidence, import atomicity and OPEX rules.
-- Synthetic records only; everything rolls back.
BEGIN;
CREATE TEMP TABLE t(k text PRIMARY KEY,v text); GRANT ALL ON t TO authenticated;
INSERT INTO public.workspaces(id) VALUES('0a000000-0000-4000-8000-000000000001');
INSERT INTO auth.users(id) SELECT ('0a000000-0000-4000-8000-00000000001'||n)::uuid FROM generate_series(1,6) n;
INSERT INTO public.frt_memberships(workspace_id,user_id,role,display_name) VALUES
 ('0a000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000011','REQUESTOR','Requestor One'),
 ('0a000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000012','REQUESTOR','Requestor Two'),
 ('0a000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000013','FINANCE_APPROVER','Finance Approver'),
 ('0a000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000014','FINANCE_MANAGER','Finance Manager'),
 ('0a000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000015','GENERAL_MANAGER','Admin');
INSERT INTO public.frt_companies(workspace_id,code,name,display_order) VALUES
 ('0a000000-0000-4000-8000-000000000001','WASS','Watchdog',1),('0a000000-0000-4000-8000-000000000001','PSTI','Process',2);

CREATE FUNCTION pg_temp.be(n integer) RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub','0a000000-0000-4000-8000-00000000001'||n,true) $$;
CREATE FUNCTION pg_temp.ws() RETURNS uuid LANGUAGE sql AS $$ SELECT '0a000000-0000-4000-8000-000000000001'::uuid $$;
CREATE FUNCTION pg_temp.pay(amount text,extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('company','WASS','department','Engineering','fundSource','CASH ON HAND','description','Synthetic request',
  'requestDate','2026-12-10','dateNeeded','2026-12-20','recipientName','Payee '||amount,'recipientAccount','0012345678',
  'items',jsonb_build_array(jsonb_build_object('category','Fuel, Oil & Lubricants','amount',amount)))||extra $$;
CREATE FUNCTION pg_temp.fails(q text,code text,label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE failed boolean:=false; BEGIN
 BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN failed:=true;
  IF SQLSTATE<>code THEN RAISE EXCEPTION '% raised % (%) instead of %',label,SQLSTATE,SQLERRM,code; END IF; END;
 IF NOT failed THEN RAISE EXCEPTION '% was allowed',label; END IF; END $$;
CREATE FUNCTION pg_temp.row(id text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT e FROM jsonb_array_elements(public.frt_register_page(pg_temp.ws(),'WASS','',100)->'rows') e WHERE e->>'id'=id $$;
CREATE FUNCTION pg_temp.file(amount text,extra jsonb DEFAULT '{}') RETURNS text LANGUAGE sql AS $$
 SELECT public.frt_file_request(pg_temp.ws(),pg_temp.pay(amount,extra))->>'id' $$;
SET LOCAL ROLE authenticated;

-- Filing and On Behalf Of: any member; the filer stays the requestor.
SELECT pg_temp.be(1);
INSERT INTO t SELECT 'own',pg_temp.file('100.00','{"onBehalfOf":"  Someone   Else "}');
INSERT INTO t SELECT 'own2',pg_temp.file('200.00');
DO $$ DECLARE x jsonb:=pg_temp.row((SELECT v FROM t WHERE k='own')); BEGIN
 ASSERT x->>'on_behalf_of'='Someone Else','on behalf of not saved';
 ASSERT x->>'requestor_name'='Requestor One','filer must stay requestor';
 ASSERT x->>'amount'='100.00' AND x->>'is_own'='true','amount or ownership missing';
 ASSERT x->'delete_block'='null'::jsonb AND x->>'can_archive'='false' AND x->>'can_edit_own'='true','requestor flags';
END $$;
SELECT pg_temp.fails($q$SELECT public.frt_file_request(pg_temp.ws(),pg_temp.pay('5.00','{"onBehalfOf":"x"}'))$q$,'22023','one-letter name');

-- Another requestor sees the row but can only read it.
SELECT pg_temp.be(2);
DO $$ DECLARE x jsonb:=pg_temp.row((SELECT v FROM t WHERE k='own')); BEGIN
 ASSERT x->>'amount'='100.00' AND x->>'requestor_name'='Requestor One','amount and requestor are visible to all';
 ASSERT x->>'delete_block'='DENIED','other requestor must not delete';
END $$;
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''not mine'')',(SELECT v FROM t WHERE k='own')),'42501','delete of another user''s request');
SELECT pg_temp.fails(format('SELECT public.frt_archive_request(pg_temp.ws(),%L)',(SELECT v FROM t WHERE k='own')),'42501','requestor archive');
SELECT pg_temp.fails(format('SELECT public.frt_restore_request(pg_temp.ws(),%L)',(SELECT v FROM t WHERE k='own')),'42501','requestor recover');
SELECT pg_temp.fails($q$SELECT public.frt_bulk_import_requests(pg_temp.ws(),gen_random_uuid(),jsonb_build_array(pg_temp.pay('1.00')))$q$,'42501','requestor import');
SELECT pg_temp.fails($q$SELECT public.frt_opex_analytics(pg_temp.ws(),'WASS','2026-12-01','2026-12-31')$q$,'42501','requestor date range');
SELECT pg_temp.be(6);
SELECT pg_temp.fails($q$SELECT public.frt_register_page(pg_temp.ws(),'WASS')$q$,'42501','non-member register');

-- Approval ends the requestor's right to delete; Finance keeps it until money moves.
SELECT pg_temp.be(3);
SELECT public.frt_request_action(pg_temp.ws(),(SELECT v::uuid FROM t WHERE k='own2'),'approve','{}');
SELECT pg_temp.be(1);
DO $$ BEGIN ASSERT pg_temp.row((SELECT v FROM t WHERE k='own2'))->>'delete_block'='APPROVED','approved block'; END $$;
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''changed mind'')',(SELECT v FROM t WHERE k='own2')),'42501','requestor delete after approval');
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''  '')',(SELECT v FROM t WHERE k='own')),'22023','blank reason');
RESET ROLE;
INSERT INTO public.frt_attachments(workspace_id,fund_request_id,uploaded_by,object_path,file_name,mime_type,file_size)
 SELECT pg_temp.ws(),v::uuid,'0a000000-0000-4000-8000-000000000012','ws/own/file.pdf','file.pdf','application/pdf',10 FROM t WHERE k='own';
INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES
 ('frt-attachments','ws/own/file.pdf','0a000000-0000-4000-8000-000000000012'),('frt-attachments','ws/other/file.pdf','0a000000-0000-4000-8000-000000000012');
SET LOCAL ROLE authenticated; SELECT pg_temp.be(1);
DO $$ DECLARE n integer; x jsonb; BEGIN
 ASSERT (pg_temp.row((SELECT v FROM t WHERE k='own'))->>'attachment_count')::integer=1,'attachment count';
 DELETE FROM storage.objects; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=0,'no file may be removed before deletion';
 x:=public.frt_delete_request(pg_temp.ws(),(SELECT v::uuid FROM t WHERE k='own'),'Wrong amount');
 ASSERT x->>'ok'='true' AND x->'objectPaths'='["ws/own/file.pdf"]'::jsonb,'delete receipt';
 DELETE FROM storage.objects; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=1,'only the deleted request''s file may be removed';
 ASSERT pg_temp.row((SELECT v FROM t WHERE k='own')) IS NULL,'deleted row still listed';
END $$;
SELECT pg_temp.fails('SELECT * FROM private.frt_deletion_log','42501','direct log read');
RESET ROLE;
DO $$ DECLARE d private.frt_deletion_log; BEGIN
 SELECT * INTO STRICT d FROM private.frt_deletion_log WHERE request_id=(SELECT v::uuid FROM t WHERE k='own');
 ASSERT d.reason='Wrong amount' AND d.total_amount=100 AND d.deleted_by_role='REQUESTOR' AND NOT d.was_archived,'deletion evidence';
 ASSERT d.audit_history->0->>'action'='REQUEST_CREATED','audit history must be preserved';
 ASSERT NOT EXISTS(SELECT 1 FROM public.frt_request_items WHERE fund_request_id=d.request_id),'items must cascade';
END $$;

-- A purchase order funded by the request blocks deletion.
INSERT INTO inventory.purchase_orders SELECT pg_temp.ws(),gen_random_uuid(),jsonb_build_object('fund_request_id',v) FROM t WHERE k='own2';
SET LOCAL ROLE authenticated; SELECT pg_temp.be(3);
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''linked'')',(SELECT v FROM t WHERE k='own2')),'23514','delete of a purchase-order request');
RESET ROLE; DELETE FROM inventory.purchase_orders; SET LOCAL ROLE authenticated;

-- Archive, recover and permanent delete: each Finance role and Admin.
DO $$ DECLARE n integer; id text; x jsonb; before jsonb; BEGIN
 FOREACH n IN ARRAY ARRAY[3,4,5] LOOP
  PERFORM pg_temp.be(n); id:=pg_temp.file((300+n)||'.00');
  PERFORM public.frt_archive_request(pg_temp.ws(),id::uuid);
  ASSERT pg_temp.row(id) IS NULL,'archived row still active';
  SELECT e INTO x FROM jsonb_array_elements(public.frt_archive_page(pg_temp.ws(),'WASS')) e WHERE e->>'request_id'=id;
  ASSERT x->>'amount'=(300+n)||'.00' AND x->>'archived_by' IS NOT NULL AND x->'delete_block'='null'::jsonb,'archive row';
  PERFORM public.frt_restore_request(pg_temp.ws(),id::uuid);
  ASSERT pg_temp.row(id) IS NOT NULL,'recover failed';
  PERFORM public.frt_archive_request(pg_temp.ws(),id::uuid);
  before:=public.frt_opex_analytics(pg_temp.ws(),'WASS');
  PERFORM public.frt_delete_request(pg_temp.ws(),id::uuid,'Permanent removal');
  ASSERT (before->>'requested_total')::numeric-(public.frt_opex_analytics(pg_temp.ws(),'WASS')->>'requested_total')::numeric=300+n,
   'archived requests count in OPEX and deleted ones do not';
 END LOOP;
END $$;
-- A requestor cannot remove their own archived request.
SELECT pg_temp.be(1); INSERT INTO t SELECT 'arch',pg_temp.file('410.00');
SELECT pg_temp.be(4); SELECT public.frt_archive_request(pg_temp.ws(),(SELECT v::uuid FROM t WHERE k='arch'));
SELECT pg_temp.be(1);
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''mine'')',(SELECT v FROM t WHERE k='arch')),'42501','requestor permanent delete');

-- Once money is released nobody can delete, active or archived.
SELECT pg_temp.be(3);
SELECT public.frt_record_bank_execution(pg_temp.ws(),(SELECT v::uuid FROM t WHERE k='own2'),jsonb_build_object('executedAt',clock_timestamp(),'confirmationDetails','QA transfer'));
DO $$ DECLARE x jsonb:=pg_temp.row((SELECT v FROM t WHERE k='own2')); BEGIN
 ASSERT x->>'delete_block'='FUNDS_RELEASED' AND x->>'deadline_at' IS NOT NULL AND x->>'approval_stage'='released','released row';
END $$;
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''released'')',(SELECT v FROM t WHERE k='own2')),'23514','delete after release');
SELECT public.frt_archive_request(pg_temp.ws(),(SELECT v::uuid FROM t WHERE k='own2'));
SELECT pg_temp.be(5);
SELECT pg_temp.fails(format('SELECT public.frt_delete_request(pg_temp.ws(),%L,''released'')',(SELECT v FROM t WHERE k='own2')),'23514','permanent delete after release');

-- Bulk import: all or nothing, every bad row reported, retries never file twice.
SELECT pg_temp.be(4);
DO $$ DECLARE before integer; key uuid:=gen_random_uuid(); x jsonb; BEGIN
 before:=(public.frt_register_page(pg_temp.ws(),'WASS')->>'matching')::integer;
 x:=public.frt_bulk_import_requests(pg_temp.ws(),key,jsonb_build_array(pg_temp.pay('501.00'),pg_temp.pay('502.00','{"company":"NOPE"}'),
  pg_temp.pay('503.00','{"recipientAccount":""}'),pg_temp.pay('501.00'),pg_temp.pay('504.00','{"dateNeeded":"2026-02-31"}')));
 ASSERT x->>'ok'='false' AND jsonb_array_length(x->'errors')=3 AND x->'duplicates'='[4]'::jsonb,'import errors: '||x::text;
 ASSERT (public.frt_register_page(pg_temp.ws(),'WASS')->>'matching')::integer=before,'rejected import must file nothing';
 x:=public.frt_bulk_import_requests(pg_temp.ws(),key,jsonb_build_array(pg_temp.pay('501.00','{"onBehalfOf":"Import Person"}'),pg_temp.pay('501.00')),true);
 ASSERT x->>'ok'='true' AND (x->>'imported')::integer=2,'import failed: '||x::text;
 x:=public.frt_bulk_import_requests(pg_temp.ws(),key,jsonb_build_array(pg_temp.pay('501.00'),pg_temp.pay('501.00')),true);
 ASSERT x->>'replayed'='true','retry must replay';
 ASSERT (public.frt_register_page(pg_temp.ws(),'WASS')->>'matching')::integer=before+2,'retry filed twice';
 ASSERT (public.frt_register_page(pg_temp.ws(),'WASS','import person')->>'matching')::integer=1,'search by On Behalf Of';
 ASSERT (public.frt_register_page(pg_temp.ws(),'WASS','',1)->>'matching')::integer=before+2
  AND jsonb_array_length(public.frt_register_page(pg_temp.ws(),'WASS','',1)->'rows')=1,'page limit';
END $$;

-- Editing keeps or changes On Behalf Of through the existing edit rules.
DO $$ DECLARE id uuid; s jsonb; BEGIN PERFORM pg_temp.be(1); id:=pg_temp.file('610.00','{"onBehalfOf":"First"}')::uuid;
 s:=public.frt_edit_request_snapshot(pg_temp.ws(),id,'WASS');
 s:=public.frt_revise_request(pg_temp.ws(),id,'WASS',(s->>'revision')::timestamptz,jsonb_build_object('dateNeeded','2026-12-21','department','Engineering',
  'fundSource','CASH ON HAND','description','Changed','recipientName','','recipientBank','','recipientAccount','','checkNo','','orderIntakeNo','',
  'items',jsonb_build_array(jsonb_build_object('id',s->'items'->0->>'id','category','Freight In','amount','610.00')),'onBehalfOf','Second'));
 ASSERT pg_temp.row(id::text)->>'on_behalf_of'='Second','edit On Behalf Of';
END $$;

-- Register agrees with the existing safe list on every shared field.
DO $$ DECLARE n integer; a jsonb; b jsonb; BEGIN
 FOREACH n IN ARRAY ARRAY[1,3,5] LOOP PERFORM pg_temp.be(n);
  SELECT jsonb_agg(e-'can_edit_own') INTO a FROM jsonb_array_elements(public.frt_board_list_safe(pg_temp.ws(),'WASS','')) e;
  SELECT jsonb_agg(e-ARRAY['can_edit_own','amount','requestor_name','on_behalf_of','is_own','attachment_count','deadline_at','delete_block','can_archive']) INTO b
   FROM jsonb_array_elements(public.frt_register_page(pg_temp.ws(),'WASS')->'rows') e;
  ASSERT jsonb_array_length(a)>=3,'comparison needs rows';
  ASSERT a IS NOT DISTINCT FROM b,'register and safe list differ';
 END LOOP;
END $$;

-- OPEX: filed-date range, department totals for Finance only.
SELECT pg_temp.be(4);
DO $$ DECLARE x jsonb; BEGIN
 PERFORM pg_temp.file('900.00','{"requestDate":"2026-03-05","department":"HR/Admin"}');
 x:=public.frt_opex_analytics(pg_temp.ws(),'WASS','2026-03-01','2026-03-31');
 ASSERT x->>'requested_total'='900.00' AND jsonb_array_length(x->'monthly_trend')=1 AND x->'departments'->0->>'department'='HR/Admin','range: '||x::text;
 PERFORM pg_temp.be(1); x:=public.frt_opex_analytics(pg_temp.ws(),'WASS');
 ASSERT x->'departments'='null'::jsonb AND jsonb_array_length(x->'monthly_trend')=6,'requestor OPEX';
 PERFORM pg_temp.be(4); x:=public.frt_register_page(pg_temp.ws(),'WASS');
 ASSERT (x->'totals'->>'archived_count')::integer=2 AND x->'totals'->>'requested' IS NOT NULL,'totals';
END $$;
RESET ROLE;
ROLLBACK;
