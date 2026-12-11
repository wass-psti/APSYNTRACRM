\set ON_ERROR_STOP on
BEGIN;
DO $test$
DECLARE p jsonb; r jsonb; currency text; aps boolean; amount numeric; expected text; n int:=0;
BEGIN
 FOREACH aps IN ARRAY ARRAY[false,true] LOOP
  FOREACH amount IN ARRAY ARRAY[0::numeric,999999.99,1000000,1000000.01,999999999999999999::numeric] LOOP
   p:=jsonb_build_object('documentType','quotation','currency','PHP','items',jsonb_build_array(
    jsonb_build_object('kind','item','quantity',CASE WHEN amount>1000000000 THEN 1000000000 ELSE 1 END,
    'unitPrice',CASE WHEN amount>1000000000 THEN amount/1000000000 ELSE amount END)));
   r:=private.tl03_quotation_route(p,aps);
   expected:=CASE WHEN amount>=1000000 THEN 'quotation-local-high-v1'
    WHEN aps THEN 'quotation-local-gm-exempt-v1' ELSE 'quotation-local-heads-v1' END;
   IF r->>'policy' IS DISTINCT FROM expected OR (r->>'phpTotalCentavos')::numeric IS DISTINCT FROM amount*100
    OR jsonb_array_length(r->'requiredRoles')<>(CASE WHEN amount>=1000000 THEN 4 WHEN aps THEN 0 ELSE 3 END)
   THEN RAISE EXCEPTION 'Local matrix failure % % %',amount,aps,r; END IF;
   n:=n+1;
  END LOOP;
  FOREACH currency IN ARRAY ARRAY['USD','EUR','GBP','JPY','CNY','SGD','AUD','SAR'] LOOP
   r:=private.tl03_quotation_route(jsonb_build_object('documentType','quotation','currency',currency,'exchangeRate',999999),aps);
   IF r->>'policy'<>'quotation-foreign-gm-v1' OR r->'requiredRoles'<>'["gm"]'::jsonb OR r->'phpTotalCentavos'<>'null'::jsonb THEN
    RAISE EXCEPTION 'Foreign matrix failure'; END IF;
   n:=n+1;
  END LOOP;
 END LOOP;
 p:='{"documentType":"quotation","currency":"PHP","items":[{"kind":"item","quantity":1,"unitPrice":1000000},{"kind":"note"}],"discountType":"percentage","discountValue":10,"vatType":"12"}';
 r:=private.tl03_quotation_route(p,false);
 IF (r->>'phpTotalCentavos')::numeric<>100800000 OR r->>'policy'<>'quotation-local-high-v1' THEN RAISE EXCEPTION 'Discount/VAT mismatch'; END IF;
 n:=n+1;
 p:='{"documentType":"quotation","currency":"PHP","items":[{"kind":"item","quantity":1,"unitPrice":999999.995}]}';
 IF private.tl03_quotation_route(p,false)->>'policy'<>'quotation-local-high-v1' THEN RAISE EXCEPTION 'Centavo boundary mismatch'; END IF;
 n:=n+1;
 IF private.tl03_quotation_route('{"documentType":"po"}',false) IS NOT NULL THEN RAISE EXCEPTION 'Scope mismatch'; END IF;
 n:=n+1;
 BEGIN PERFORM private.tl03_quotation_route('{"documentType":"quotation","currency":"ZZZ"}',false);
  RAISE EXCEPTION 'Expected invalid currency'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 n:=n+1;
 BEGIN PERFORM private.tl03_quotation_route('{"documentType":"quotation","currency":"PHP","items":[{"kind":"item","quantity":-1,"unitPrice":1}]}',false);
  RAISE EXCEPTION 'Expected invalid amount'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 n:=n+1;
 IF private.tl03_quotation_plan_complete(gen_random_uuid(),1) THEN RAISE EXCEPTION 'Unknown plan falsely complete'; END IF;
 n:=n+1;
 IF has_function_privilege('authenticated','private.tl03_record_quotation_assignment(uuid,uuid,bigint,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Unintegrated helper exposed'; END IF;
 n:=n+1;
 RAISE NOTICE 'PASS % quotation route and candidate contract assertions',n;
END $test$;
ROLLBACK;
