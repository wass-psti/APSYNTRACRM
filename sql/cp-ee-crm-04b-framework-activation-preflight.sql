-- Review-only activation preflight. No production modification.
-- These definitions were independently compared against live source on 2026-12-05 PHT.
DO $preflight$
DECLARE item record;
BEGIN
 FOR item IN SELECT * FROM (VALUES
 ('public.employee_evaluation_save(jsonb)','26a8b4e9743d557a2f2b0d50d9439d4d'),
 ('public.employee_evaluation_save_v3(jsonb)','df68e8562991f9cdb1739309fd0245c9'),
 ('public.employee_evaluation_score_v3(text,text,jsonb,boolean)','4d83d5aac6916fcd4aa50b888e2da346'),
 ('public.employee_evaluation_catalog_v3(text,text)','326098bf4b0fc0436db5fd543ab2f8b3'),
 ('public.employee_evaluation_review_transition(uuid,text,text,bigint)','0dba32d8f84cc3ccecec8dc12b60a4b3'),
 ('public.employee_evaluation_management_snapshot()','c9367314beaaa0636f5600f61cede95d')
 ) AS expected(signature,fingerprint) LOOP
  IF md5(pg_get_functiondef(to_regprocedure(item.signature))) IS DISTINCT FROM item.fingerprint THEN
   RAISE EXCEPTION 'Activation baseline differs: %',item.signature;
  END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_settings WHERE evaluation_window IS DISTINCT FROM 'Closed') THEN
  RAISE EXCEPTION 'Evaluation period must be closed for activation';
 END IF;
 IF to_regprocedure('public.employee_evaluation_catalog_versioned(text,text,text)') IS NOT NULL THEN
  RAISE EXCEPTION 'Activation already exists; re-review';
 END IF;
END;
$preflight$;
