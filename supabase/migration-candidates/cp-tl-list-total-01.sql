-- CP-TL-LIST-TOTAL-01: additive signed projection only.
-- Preserve every source record, existing RLS, ownership, sorting, approval,
-- and financial write contract. Materialize only private derived current totals.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';

CREATE FUNCTION private.tl03_repository_commercial_total(p_document_type text,p_content jsonb)
RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' SET extra_float_digits=1
AS $amount$
DECLARE
 currency text;
 vat_code text;
 discount_method text;
 discount_input numeric:=0;
 subtotal numeric:=0;
 -- The existing PDF/preview uses ordered IEEE-754 arithmetic. Compare its
 -- cent display to the exact numeric ledger formula before presenting a total.
 subtotal_display double precision:=0;
 discount_display double precision;
 taxable_display double precision;
 total_display double precision;
 total_exact numeric;
 discount numeric;
 taxable numeric;
 vat_rate numeric;
 priced_items integer;
 valid_items boolean;
BEGIN
 -- Totals are calculated from the complete current saved revision, never
 -- from the repository's abbreviated line summaries or any browser input.
 IF p_document_type IS NULL OR p_document_type NOT IN ('quotation','esi')
  OR pg_catalog.jsonb_typeof(p_content) IS DISTINCT FROM 'object'
  OR p_content->>'documentType' IS DISTINCT FROM p_document_type THEN
  RETURN NULL;
 END IF;
 currency:=p_content->>'currency';
 vat_code:=p_content->>'vatType';
 IF currency IS NULL OR currency NOT IN ('PHP','USD','EUR','GBP','JPY','CNY','SGD','AUD','SAR')
  OR vat_code IS NULL OR vat_code NOT IN ('12','15_tkm','15_ksa','zero','exempt')
  OR pg_catalog.jsonb_typeof(p_content->'items') IS DISTINCT FROM 'array' THEN
  RETURN NULL;
 END IF;
 IF pg_catalog.jsonb_array_length(p_content->'items') NOT BETWEEN 1 AND 250 THEN
  RETURN NULL;
 END IF;
 discount_method:=p_content->>'discountType';
 IF p_content ? 'discountType' AND (discount_method IS NULL OR discount_method NOT IN ('percentage','fixed')) THEN
  RETURN NULL;
 END IF;
 IF p_content ? 'discountValue' THEN
  IF pg_catalog.jsonb_typeof(p_content->'discountValue') IS DISTINCT FROM 'number' THEN RETURN NULL; END IF;
  discount_input:=(p_content->>'discountValue')::numeric;
  IF discount_input NOT BETWEEN 0 AND 1000000000000 OR (discount_input>0 AND discount_method IS NULL) THEN RETURN NULL; END IF;
 END IF;
 -- One bounded aggregate over the saved line array, with ordered
 -- float summation mirroring the existing preview's ordered reduce.
 WITH lines AS (
  SELECT item,ord,item->>'kind' AS kind,
   CASE WHEN pg_catalog.jsonb_typeof(item->'quantity')='number' THEN (item->>'quantity')::numeric END quantity,
   CASE WHEN pg_catalog.jsonb_typeof(item->'unitPrice')='number' THEN (item->>'unitPrice')::numeric END price
  FROM pg_catalog.jsonb_array_elements(p_content->'items') WITH ORDINALITY AS a(item,ord)
 ), checked AS MATERIALIZED (
  SELECT *,coalesce(pg_catalog.jsonb_typeof(item)='object' AND
   (kind='note' OR (kind='item' AND quantity BETWEEN 0 AND 1000000000 AND price BETWEEN 0 AND 1000000000)),false) AS valid
  FROM lines
 )
 SELECT pg_catalog.count(*) FILTER(WHERE kind='item'),
  pg_catalog.bool_and(valid),
  coalesce(pg_catalog.sum(quantity*price) FILTER(WHERE kind='item' AND valid),0),
  coalesce(pg_catalog.sum(quantity::double precision*price::double precision ORDER BY ord) FILTER(WHERE kind='item' AND valid),0)
 INTO priced_items,valid_items,subtotal,subtotal_display
 FROM checked;
 IF valid_items IS DISTINCT FROM true OR priced_items<1 THEN RETURN NULL; END IF;
 -- The established tl03_quotation_route / tl03_analytics_summary formula:
 -- sum(quantity*unitPrice), capped discount, VAT on taxable total.
 -- Preserve the native currency (no exchange-rate conversion). Exact decimal
 -- cents, rounded once at the end as in quotation routing, are serialized as
 -- text so the browser cannot lose large-decimal precision through Number.
 discount:=CASE discount_method WHEN 'percentage' THEN subtotal*least(discount_input,100)/100 ELSE discount_input END;
 taxable:=greatest(0,subtotal-least(subtotal,discount));
 vat_rate:=CASE vat_code WHEN '12' THEN 0.12::numeric WHEN '15_tkm' THEN 0.15::numeric WHEN '15_ksa' THEN 0.15::numeric ELSE 0::numeric END;
 total_exact:=pg_catalog.round(taxable+taxable*vat_rate,2);
 discount_display:=CASE discount_method WHEN 'percentage' THEN subtotal_display*least(discount_input::double precision,100)/100 ELSE discount_input::double precision END;
 taxable_display:=greatest(0::double precision,subtotal_display-least(subtotal_display,discount_display));
 total_display:=taxable_display+taxable_display*vat_rate::double precision;
 -- The exact legacy printable value is not changed. If its display cents
 -- disagree with exact decimal accounting, report unavailable rather than
 -- inventing or silently choosing a conflicting amount.
 IF pg_catalog.round(total_display::text::numeric,2) IS DISTINCT FROM total_exact THEN RETURN NULL; END IF;
 RETURN pg_catalog.jsonb_build_object('currency',currency,'amount',total_exact::text);
EXCEPTION WHEN numeric_value_out_of_range THEN
 -- A legacy extreme decimal must not make the complete repository unreadable.
 RETURN NULL;
END $amount$;
-- Pure calculation is owner-only. The table carries one current derived
-- value (including unavailable NULL) per supported, non-deleted document.
-- No generated column or source-table rewrite: the existing visibility guard
-- compares full NEW and OLD JSON and must never see an added source field.
REVOKE ALL ON FUNCTION private.tl03_repository_commercial_total(text,jsonb) FROM PUBLIC,anon,authenticated;

CREATE TABLE private.tl03_document_commercial_totals(
 document_id uuid PRIMARY KEY REFERENCES public.tradelink_documents(id) ON DELETE CASCADE,
 document_revision bigint NOT NULL CHECK(document_revision>=1),
 commercial_total jsonb CHECK(commercial_total IS NULL OR pg_catalog.jsonb_typeof(commercial_total)='object')
);
ALTER TABLE private.tl03_document_commercial_totals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.tl03_document_commercial_totals FROM PUBLIC,anon,authenticated;
-- The existing public list/read wrappers are SECURITY INVOKER. This narrow
-- read-only policy inherits the source document's RLS and current workspace,
-- hides deleted/manager-hidden records, and pins the exact current revision.
-- The new private table is not an exposed API schema.
GRANT SELECT ON TABLE private.tl03_document_commercial_totals TO authenticated;
CREATE POLICY tl03_document_commercial_totals_read
 ON private.tl03_document_commercial_totals FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.tradelink_documents d
  WHERE d.id=tl03_document_commercial_totals.document_id
   AND d.revision=tl03_document_commercial_totals.document_revision
   AND d.workspace_id=public.current_workspace_id(auth.uid())
   AND d.deleted_at IS NULL
   AND (d.hidden_at IS NULL OR private.tl03_can_manage(d.board_id) IS TRUE))
 );

CREATE FUNCTION private.tl03_refresh_document_commercial_total()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $refresh$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.document_type,NEW.revision,NEW.content,NEW.deleted_at)
   IS NOT DISTINCT FROM (OLD.document_type,OLD.revision,OLD.content,OLD.deleted_at) THEN
   RETURN NEW;
  END IF;
 END IF;
 IF NEW.document_type NOT IN ('quotation','esi') OR NEW.deleted_at IS NOT NULL THEN
  DELETE FROM private.tl03_document_commercial_totals WHERE document_id=NEW.id;
  RETURN NEW;
 END IF;
 -- A workflow-only revision with identical saved pricing can carry the
 -- already-derived amount forward; never reuse a mismatched old revision.
 IF TG_OP='UPDATE' THEN
  IF OLD.deleted_at IS NULL AND NEW.document_type=OLD.document_type
   AND NEW.content IS NOT DISTINCT FROM OLD.content THEN
   UPDATE private.tl03_document_commercial_totals
     SET document_revision=NEW.revision
    WHERE document_id=NEW.id AND document_revision=OLD.revision;
   IF FOUND THEN RETURN NEW; END IF;
  END IF;
 END IF;
 INSERT INTO private.tl03_document_commercial_totals(document_id,document_revision,commercial_total)
 VALUES(NEW.id,NEW.revision,private.tl03_repository_commercial_total(NEW.document_type,NEW.content))
 ON CONFLICT(document_id) DO UPDATE
  SET document_revision=EXCLUDED.document_revision,commercial_total=EXCLUDED.commercial_total;
 RETURN NEW;
END $refresh$;
REVOKE ALL ON FUNCTION private.tl03_refresh_document_commercial_total() FROM PUBLIC,anon,authenticated;
DO $service_grants$
BEGIN
 IF pg_catalog.to_regrole('service_role') IS NOT NULL THEN
  EXECUTE 'REVOKE ALL ON TABLE private.tl03_document_commercial_totals FROM service_role';
  EXECUTE 'REVOKE ALL ON FUNCTION private.tl03_repository_commercial_total(text,jsonb) FROM service_role';
  EXECUTE 'REVOKE ALL ON FUNCTION private.tl03_refresh_document_commercial_total() FROM service_role';
 END IF;
END $service_grants$;

-- CREATE TRIGGER acquires a short SHARE ROW EXCLUSIVE lock on the source
-- table, bounded by lock_timeout. Source rows are never updated. The trigger
-- and deterministic backfill publish together; concurrent source writes
-- after commit always maintain the corresponding current derived revision.
CREATE TRIGGER tl03_document_commercial_total_refresh
 AFTER INSERT OR UPDATE OF document_type,revision,content,deleted_at ON public.tradelink_documents
 FOR EACH ROW EXECUTE FUNCTION private.tl03_refresh_document_commercial_total();
INSERT INTO private.tl03_document_commercial_totals(document_id,document_revision,commercial_total)
 SELECT d.id,d.revision,private.tl03_repository_commercial_total(d.document_type,d.content)
 FROM public.tradelink_documents d WHERE d.document_type IN ('quotation','esi') AND d.deleted_at IS NULL
 ORDER BY d.id;

DO $backfill$
BEGIN
 IF EXISTS(SELECT 1 FROM public.tradelink_documents d
   LEFT JOIN private.tl03_document_commercial_totals c ON c.document_id=d.id
   WHERE d.document_type IN ('quotation','esi') AND d.deleted_at IS NULL
    AND (c.document_id IS NULL OR c.document_revision<>d.revision))
  OR EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals c
   JOIN public.tradelink_documents d ON d.id=c.document_id
   WHERE d.document_type NOT IN ('quotation','esi') OR d.deleted_at IS NOT NULL OR c.document_revision<>d.revision)
  OR pg_catalog.has_table_privilege('anon','private.tl03_document_commercial_totals','SELECT')
  OR pg_catalog.has_table_privilege('authenticated','private.tl03_document_commercial_totals','INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'TradeLink derived projection backfill or privilege verification failed'; END IF;
END $backfill$;

-- Narrow source transformation of existing signed functions, precisely
-- preserving all installed environment-specific access and projection logic.
DO $projection$
DECLARE
 entry record;
 signature regprocedure;
 before_def text;
 after_def text;
 before_acl aclitem[];
 before_config text[];
 before_owner oid;
 before_definer boolean;
 after_acl aclitem[];
 after_config text[];
 after_owner oid;
 after_definer boolean;
 wrapper_before text;
BEGIN
 wrapper_before:=pg_catalog.pg_get_functiondef('public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure);
 FOR entry IN SELECT * FROM (VALUES
  ('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)', $old$'clientName',r.content->>'customerName',$old$, $new$'clientName',r.content->>'customerName',
   'commercialTotal',CASE WHEN r.rn<=p_limit THEN (SELECT c.commercial_total FROM private.tl03_document_commercial_totals c WHERE c.document_id=r.id AND c.document_revision=r.revision) ELSE NULL END,$new$, true),
  ('public.tl03_documents_list(uuid,integer)', $old$'documentId',s.id,'boardItemId',s.board_item_id,$old$, $new$'documentId',s.id,'boardItemId',s.board_item_id,
  'commercialTotal',(SELECT c.commercial_total FROM private.tl03_document_commercial_totals c WHERE c.document_id=s.id AND c.document_revision=s.revision),$new$, false),
  ('public.tl03_document_read(uuid,uuid)', $old$pg_catalog.to_jsonb(d)$old$, $new$pg_catalog.to_jsonb(d) || pg_catalog.jsonb_build_object('commercialTotal',(SELECT c.commercial_total FROM private.tl03_document_commercial_totals c WHERE c.document_id=d.id AND c.document_revision=d.revision))$new$, false)
 ) AS changes(signature_text,old_text,new_text,expected_definer)
 LOOP
  signature:=pg_catalog.to_regprocedure(entry.signature_text);
  IF signature IS NULL THEN RAISE EXCEPTION 'TradeLink signed projection prerequisite missing: %',entry.signature_text; END IF;
  SELECT pg_catalog.pg_get_functiondef(p.oid),p.proacl,p.proconfig,p.proowner,p.prosecdef
   INTO before_def,before_acl,before_config,before_owner,before_definer
   FROM pg_catalog.pg_proc p WHERE p.oid=signature;
  IF before_definer IS DISTINCT FROM entry.expected_definer
   OR pg_catalog.has_function_privilege('authenticated',signature,'EXECUTE') IS DISTINCT FROM true
   OR pg_catalog.has_function_privilege('anon',signature,'EXECUTE') IS DISTINCT FROM false
   OR pg_catalog.strpos(before_def,entry.old_text)=0
   OR pg_catalog.length(before_def)-pg_catalog.length(pg_catalog.replace(before_def,entry.old_text,''))<>pg_catalog.length(entry.old_text)
   OR pg_catalog.strpos(before_def,'commercialTotal')>0 THEN
   RAISE EXCEPTION 'TradeLink signed projection drift: %',entry.signature_text;
  END IF;
  after_def:=pg_catalog.replace(before_def,entry.old_text,entry.new_text);
  EXECUTE after_def;
  SELECT p.proacl,p.proconfig,p.proowner,p.prosecdef
   INTO after_acl,after_config,after_owner,after_definer FROM pg_catalog.pg_proc p WHERE p.oid=signature;
  IF after_acl IS DISTINCT FROM before_acl OR after_config IS DISTINCT FROM before_config
   OR after_owner IS DISTINCT FROM before_owner OR after_definer IS DISTINCT FROM before_definer
   OR pg_catalog.pg_get_functiondef(signature) IS DISTINCT FROM after_def THEN
   RAISE EXCEPTION 'TradeLink signed projection metadata changed: %',entry.signature_text;
  END IF;
 END LOOP;
 IF pg_catalog.pg_get_functiondef('public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure) IS DISTINCT FROM wrapper_before THEN
  RAISE EXCEPTION 'TradeLink public query delegation changed unexpectedly';
 END IF;
END $projection$;
COMMIT;
