-- Disposable acceptance after fixture and CP-FT-REQUIRED-RECEIPT-01A.
\set ON_ERROR_STOP on
DO $$ BEGIN
 IF (SELECT count(*) FROM public.fueltrack_v3_requests WHERE state='completed')<>
   current_setting('ft3.required_existing_completed')::bigint THEN
  RAISE EXCEPTION 'RECEIPT_GATE_CHANGED_HISTORICAL_RECORDS';
 END IF;
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e'; r jsonb;
BEGIN
 r:=public.fueltrack_v3_submit(b,gen_random_uuid(),'vehicle',
 '{"plate":"GAN 8289","owner":"Receipt Tester","origin":"Office","destination":"Depot","purpose":"Required receipt owner"}');
 PERFORM set_config('ft3.required_owner',r->>'id',false);
 r:=public.fueltrack_v3_submit(b,gen_random_uuid(),'vehicle',
 '{"plate":"GBA 8424","owner":"Receipt Tester","origin":"Office","destination":"Depot","purpose":"Required receipt admin"}');
 PERFORM set_config('ft3.required_admin',r->>'id',false);
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e'; rid uuid:=current_setting('ft3.required_admin')::uuid; r jsonb; denied boolean:=false;
BEGIN
 IF public.apsyntra_role_is_bootstrap() THEN RAISE EXCEPTION 'ORDINARY_ADMIN_IMPROPERLY_EXEMPT';END IF;
 PERFORM public.fueltrack_v3_decide(b,current_setting('ft3.required_owner')::uuid,1,'approved');
 PERFORM public.fueltrack_v3_decide(b,rid,1,'approved');
 PERFORM public.fueltrack_v3_mark_refueled(b,rid,2);
 BEGIN
  PERFORM public.fueltrack_v3_complete(b,rid,3,600,12,'ADMIN-RECEIPT-NUMBER');
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'ADMIN_COMPLETION_WITHOUT_RECEIPT_ALLOWED';END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 rid uuid:=current_setting('ft3.required_owner')::uuid; iid uuid; path text; rr jsonb; denied boolean:=false;
BEGIN
 IF public.apsyntra_role_is_bootstrap() THEN RAISE EXCEPTION 'ORDINARY_USER_IMPROPERLY_EXEMPT';END IF;
 PERFORM public.fueltrack_v3_mark_refueled(b,rid,2);
 BEGIN
  PERFORM public.fueltrack_v3_complete(b,rid,3,500,10,'NUMBER-IS-NOT-A-PHOTO');
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_COMPLETION_WITHOUT_RECEIPT_ALLOWED';END IF;
 rr:=public.fueltrack_v3_receipt_prepare(b,rid);
 iid:=(rr->>'boardItemId')::uuid;
 path:=b::text||'/'||iid::text||'/f0000000-0000-4000-8000-000000000401.png';
 -- A valid upload object without registration must not satisfy the gate.
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('work-board-files',path,auth.uid()::text,'{"mimetype":"image/png","size":128}');
 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_complete(b,rid,3,500,10,NULL);
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'UNREGISTERED_UPLOAD_ACCEPTED';END IF;
 rr:=public.fueltrack_v3_attach_receipt(b,rid,path,'receipt.png','image/png',128);
 IF rr->>'status'<>'VERIFIED_RECEIPT' THEN RAISE EXCEPTION 'RECEIPT_REGISTRATION_FAILED';END IF;
 PERFORM set_config('ft3.required_owner_path',path,false);
END $$;
RESET ROLE;
-- Corrupt only the disposable object metadata and prove a registered receipt
-- with missing/mismatched metadata cannot complete.
UPDATE storage.objects SET metadata='{"mimetype":"image/png","size":129}'
 WHERE name=current_setting('ft3.required_owner_path');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 rid uuid:=current_setting('ft3.required_owner')::uuid; denied boolean:=false;
BEGIN
 BEGIN PERFORM public.fueltrack_v3_complete(b,rid,3,500,10,NULL);
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'MISMATCHED_OBJECT_ACCEPTED';END IF;
END $$;
RESET ROLE;
UPDATE storage.objects SET metadata='{"mimetype":"image/png","size":128}'
 WHERE name=current_setting('ft3.required_owner_path');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 rid uuid:=current_setting('ft3.required_owner')::uuid; denied boolean:=false; r jsonb;
BEGIN
 -- Stale completion must not detach the verified receipt.
 BEGIN PERFORM public.fueltrack_v3_complete(b,rid,2,500,10,NULL);
 EXCEPTION WHEN serialization_failure THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'STALE_COMPLETION_ACCEPTED';END IF;
 r:=public.fueltrack_v3_complete(b,rid,3,500,10,NULL);
 IF r->>'state'<>'completed' OR (r->>'revision')::bigint<>4
 THEN RAISE EXCEPTION 'USER_RECEIPT_COMPLETION_FAILED';END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 rid uuid:=current_setting('ft3.required_admin')::uuid;
 iid uuid; path text; rr jsonb; denied boolean:=false;
BEGIN
 -- The other request's registered receipt cannot satisfy this one.
 BEGIN PERFORM public.fueltrack_v3_complete(b,rid,3,600,12,NULL);
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'UNRELATED_RECEIPT_ACCEPTED';END IF;
 rr:=public.fueltrack_v3_receipt_prepare(b,rid);
 iid:=(rr->>'boardItemId')::uuid;
 path:=b::text||'/'||iid::text||'/f0000000-0000-4000-8000-000000000402.webp';
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('work-board-files',path,auth.uid()::text,'{"mimetype":"image/webp","size":256}');
 PERFORM public.fueltrack_v3_attach_receipt(b,rid,path,'receipt.webp','image/webp',256);
 rr:=public.fueltrack_v3_complete(b,rid,3,600,12,NULL);
 IF rr->>'state'<>'completed' OR (rr->>'revision')::bigint<>4
 THEN RAISE EXCEPTION 'ADMIN_RECEIPT_COMPLETION_FAILED';END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','ffffffff-ffff-4fff-8fff-ffffffffffff',false);
DO $$
DECLARE b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e'; r jsonb; rid uuid;
BEGIN
 IF NOT public.apsyntra_role_is_bootstrap() THEN RAISE EXCEPTION 'BOOTSTRAP_FIXTURE_INVALID';END IF;
 r:=public.fueltrack_v3_submit(b,gen_random_uuid(),'vehicle',
 '{"plate":"GAN 8289","owner":"Bootstrap Tester","origin":"Office","destination":"Depot","purpose":"Bootstrap receipt exemption"}');
 rid:=(r->>'id')::uuid;
 PERFORM set_config('ft3.required_bootstrap',rid::text,false);
 PERFORM public.fueltrack_v3_decide(b,rid,1,'approved');
 PERFORM public.fueltrack_v3_mark_refueled(b,rid,2);
 r:=public.fueltrack_v3_complete(b,rid,3,700,14,NULL);
 IF r->>'state'<>'completed' OR (r->>'revision')::bigint<>4
 THEN RAISE EXCEPTION 'BOOTSTRAP_COMPLETION_WITHOUT_RECEIPT_FAILED';END IF;
END $$;
RESET ROLE;
DO $$
DECLARE ids uuid[]:=ARRAY[current_setting('ft3.required_owner')::uuid,
 current_setting('ft3.required_admin')::uuid,current_setting('ft3.required_bootstrap')::uuid];
BEGIN
 IF (SELECT count(*) FROM public.fueltrack_v3_requests WHERE id=ANY(ids) AND state='completed' AND revision=4)<>3 OR
  (SELECT count(*) FROM public.fueltrack_v3_receipts WHERE request_id=ANY(ids))<>2 OR
  (SELECT count(*) FROM public.fueltrack_v3_audit_events WHERE request_id=ANY(ids) AND operation='complete')<>3
 THEN RAISE EXCEPTION 'RECEIPT_GATE_PERSISTENCE_OR_AUDIT_FAILED';END IF;
END $$;
SELECT 'FT3_REQUIRED_RECEIPT_ACCEPTANCE_PASS' AS result;
