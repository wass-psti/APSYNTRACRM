-- Disposable PostgreSQL only: validates owner-scoped refueling and receipts.
\set ON_ERROR_STOP on

-- Create two requests owned by the regular User.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 r jsonb;
 rid_one uuid;
 rid_two uuid;
 denied boolean;
BEGIN
 RAISE NOTICE 'USER_ROLE_DIAGNOSTIC user=% role=% access=%',auth.uid(),
  public.module_role_for('fueltrack-plus',auth.uid()),public.has_module_access('fueltrack-plus',auth.uid());
 PERFORM public.fueltrack_v3_guard(b,false,true);
 IF NOT public.work_board_access(b,'view')
  OR public.work_board_access(b,'edit') THEN
  RAISE EXCEPTION 'USER_BOARD_VIEW_ONLY_FIXTURE_INVALID';
 END IF;

 r:=public.fueltrack_v3_submit(
  b,'88888888-8888-4888-8888-888888888881','vehicle',
  '{"plate":"GBA 8424","owner":"User Tester","origin":"Office","destination":"Depot","purpose":"Owner refueling acceptance one"}'::jsonb
 );
 rid_one:=(r->>'id')::uuid;
 PERFORM set_config('ft3.user_refuel_one',rid_one::text,false);

 r:=public.fueltrack_v3_submit(
  b,'88888888-8888-4888-8888-888888888882','vehicle',
  '{"plate":"GAN 8289","owner":"User Tester","origin":"Office","destination":"Depot","purpose":"Owner refueling acceptance two"}'::jsonb
 );
 rid_two:=(r->>'id')::uuid;
 PERFORM set_config('ft3.user_refuel_two',rid_two::text,false);
 RAISE NOTICE 'USER_ROLE_AFTER_SUBMITS user=% role=% access=%',auth.uid(),
  public.module_role_for('fueltrack-plus',auth.uid()),public.has_module_access('fueltrack-plus',auth.uid());

 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_mark_refueled(b,rid_one,1);
 EXCEPTION WHEN serialization_failure THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_PREMATURE_REFUEL_ALLOWED'; END IF;

 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_receipt_prepare(b,rid_one);
 EXCEPTION WHEN insufficient_privilege THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_PREMATURE_RECEIPT_PREPARE_ALLOWED'; END IF;
END;
$$;
RESET ROLE;

-- Admin creates a peer-owned request and approves all three requests.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 r jsonb;
 peer_id uuid;
 user_one uuid:=current_setting('ft3.user_refuel_one')::uuid;
 user_two uuid:=current_setting('ft3.user_refuel_two')::uuid;
BEGIN
 r:=public.fueltrack_v3_submit(
  b,'88888888-8888-4888-8888-888888888883','vehicle',
  '{"plate":"GBA 8424","owner":"Admin Tester","origin":"Office","destination":"Depot","purpose":"Admin peer refueling acceptance"}'::jsonb
 );
 peer_id:=(r->>'id')::uuid;
 PERFORM set_config('ft3.admin_peer_request',peer_id::text,false);
 PERFORM set_config('ft3.admin_peer_item',(r->>'boardItemId'),false);

 r:=public.fueltrack_v3_decide(b,user_one,1,'approved');
 IF r->>'state'<>'approved' OR (r->>'revision')::bigint<>2 THEN
  RAISE EXCEPTION 'USER_ONE_APPROVAL_FAILED';
 END IF;

 r:=public.fueltrack_v3_decide(b,user_two,1,'approved');
 IF r->>'state'<>'approved' OR (r->>'revision')::bigint<>2 THEN
  RAISE EXCEPTION 'USER_TWO_APPROVAL_FAILED';
 END IF;

 r:=public.fueltrack_v3_decide(b,peer_id,1,'approved');
 IF r->>'state'<>'approved' OR (r->>'revision')::bigint<>2 THEN
  RAISE EXCEPTION 'ADMIN_PEER_APPROVAL_FAILED';
 END IF;
END;
$$;
RESET ROLE;

-- A regular User can refuel and complete only their own approved requests.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 user_one uuid:=current_setting('ft3.user_refuel_one')::uuid;
 user_two uuid:=current_setting('ft3.user_refuel_two')::uuid;
 peer_id uuid:=current_setting('ft3.admin_peer_request')::uuid;
 r jsonb;
 rr jsonb;
 item_id uuid;
 path text;
 denied boolean;
BEGIN
 r:=public.fueltrack_v3_mark_refueled(b,user_one,2);
 IF r->>'state'<>'refueling_done' OR (r->>'revision')::bigint<>3 THEN
  RAISE EXCEPTION 'USER_OWN_REFUEL_FAILED';
 END IF;

 rr:=public.fueltrack_v3_receipt_prepare(b,user_one);
 item_id:=(rr->>'boardItemId')::uuid;
 IF rr->>'status'<>'VERIFIED_RECEIPT_PREPARE' OR item_id IS NULL THEN
  RAISE EXCEPTION 'USER_OWN_RECEIPT_PREPARE_FAILED';
 END IF;

 path:=b::text||'/'||item_id::text||
  '/f0000000-0000-4000-8000-000000000201.jpg';
 IF NOT public.fueltrack_v3_receipt_storage_upload_allowed(
  path,'{"mimetype":"image/jpeg","size":512}'::jsonb
 ) THEN
  RAISE EXCEPTION 'USER_OWN_RECEIPT_UPLOAD_NOT_AUTHORIZED';
 END IF;

 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('work-board-files',path,auth.uid()::text,
  '{"mimetype":"image/jpeg","size":512}'::jsonb);

 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_register_board_item_file(
   b,item_id,path,'owner-one.jpg','image/jpeg',512
  );
 EXCEPTION WHEN insufficient_privilege THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'INTERNAL_FILE_HELPER_EXPOSED_TO_USER'; END IF;

 rr:=public.fueltrack_v3_attach_receipt(
  b,user_one,path,'owner-one.jpg','image/jpeg',512
 );
 IF rr->>'status'<>'VERIFIED_RECEIPT' OR rr->>'idempotent'<>'false' THEN
  RAISE EXCEPTION 'USER_OWN_RECEIPT_ATTACH_FAILED';
 END IF;

 rr:=public.fueltrack_v3_attach_receipt(
  b,user_one,path,'owner-one.jpg','image/jpeg',512
 );
 IF rr->>'idempotent'<>'true' THEN
  RAISE EXCEPTION 'USER_OWN_RECEIPT_REPLAY_FAILED';
 END IF;

 IF public.fueltrack_v3_receipt_storage_upload_allowed(
  path,'{"mimetype":"image/jpeg","size":512}'::jsonb
 ) THEN
  RAISE EXCEPTION 'DUPLICATE_USER_RECEIPT_UPLOAD_ALLOWED';
 END IF;

 rr:=public.fueltrack_v3_receipt_read(b,user_one);
 IF rr->>'status'<>'VERIFIED_RECEIPT' OR rr->>'storagePath'<>path THEN
  RAISE EXCEPTION 'USER_OWN_RECEIPT_READ_FAILED';
 END IF;

 r:=public.fueltrack_v3_complete(b,user_one,3,500,10,'OWN-REFUEL-001');
 IF r->>'state'<>'completed' OR (r->>'revision')::bigint<>4 THEN
  RAISE EXCEPTION 'USER_OWN_COMPLETION_FAILED';
 END IF;

 -- The same user can complete first and attach the receipt afterwards.
 r:=public.fueltrack_v3_mark_refueled(b,user_two,2);
 IF r->>'state'<>'refueling_done' OR (r->>'revision')::bigint<>3 THEN
  RAISE EXCEPTION 'USER_SECOND_OWN_REFUEL_FAILED';
 END IF;

 r:=public.fueltrack_v3_complete(b,user_two,3,600,12,'OWN-REFUEL-002');
 IF r->>'state'<>'completed' OR (r->>'revision')::bigint<>4 THEN
  RAISE EXCEPTION 'USER_SECOND_OWN_COMPLETION_FAILED';
 END IF;

 rr:=public.fueltrack_v3_receipt_prepare(b,user_two);
 item_id:=(rr->>'boardItemId')::uuid;
 path:=b::text||'/'||item_id::text||
  '/f0000000-0000-4000-8000-000000000202.jpg';
 IF NOT public.fueltrack_v3_receipt_storage_upload_allowed(
  path,'{"mimetype":"image/jpeg","size":512}'::jsonb
 ) THEN
  RAISE EXCEPTION 'USER_COMPLETED_RECEIPT_UPLOAD_NOT_AUTHORIZED';
 END IF;

 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('work-board-files',path,auth.uid()::text,
  '{"mimetype":"image/jpeg","size":512}'::jsonb);

 rr:=public.fueltrack_v3_attach_receipt(
  b,user_two,path,'owner-two.jpg','image/jpeg',512
 );
 IF rr->>'status'<>'VERIFIED_RECEIPT' THEN
  RAISE EXCEPTION 'USER_COMPLETED_RECEIPT_ATTACH_FAILED';
 END IF;

 rr:=public.fueltrack_v3_receipt_read(b,user_two);
 IF rr->>'status'<>'VERIFIED_RECEIPT' OR rr->>'storagePath'<>path THEN
  RAISE EXCEPTION 'USER_COMPLETED_RECEIPT_READ_FAILED';
 END IF;

 -- An approved request owned by Admin is not actionable by this User.
 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_mark_refueled(b,peer_id,2);
 EXCEPTION WHEN serialization_failure THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_MARKED_PEER_REQUEST'; END IF;
END;
$$;
RESET ROLE;

-- Admin still has workspace-wide refueling and receipt operations.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 peer_id uuid:=current_setting('ft3.admin_peer_request')::uuid;
 rr jsonb;
 r jsonb;
 item_id uuid;
 path text;
BEGIN
 r:=public.fueltrack_v3_mark_refueled(b,peer_id,2);
 IF r->>'state'<>'refueling_done' OR (r->>'revision')::bigint<>3 THEN
  RAISE EXCEPTION 'ADMIN_PEER_REFUEL_REGRESSION';
 END IF;
END;
$$;
RESET ROLE;

-- User cannot prepare, complete, upload or read the Admin-owned request.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 peer_id uuid:=current_setting('ft3.admin_peer_request')::uuid;
 item_id uuid:=current_setting('ft3.admin_peer_item')::uuid;
 path text;
 denied boolean;
BEGIN
 path:=b::text||'/'||item_id::text||
  '/f0000000-0000-4000-8000-000000000203.jpg';

 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_receipt_prepare(b,peer_id);
 EXCEPTION WHEN insufficient_privilege THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_PREPARED_PEER_RECEIPT'; END IF;

 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_complete(b,peer_id,3,700,14,'PEER-INV');
 EXCEPTION WHEN serialization_failure THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_COMPLETED_PEER_REQUEST'; END IF;

 IF public.fueltrack_v3_receipt_storage_upload_allowed(
  path,'{"mimetype":"image/jpeg","size":512}'::jsonb
 ) THEN
  RAISE EXCEPTION 'USER_PEER_RECEIPT_UPLOAD_ALLOWED';
 END IF;

 denied:=false;
 BEGIN
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
  VALUES('work-board-files',path,auth.uid()::text,
   '{"mimetype":"image/jpeg","size":512}'::jsonb);
 EXCEPTION WHEN insufficient_privilege THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_UPLOADED_PEER_RECEIPT'; END IF;

 denied:=false;
 BEGIN
  PERFORM public.fueltrack_v3_receipt_read(b,peer_id);
 EXCEPTION WHEN insufficient_privilege THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_READ_PEER_RECEIPT'; END IF;
END;
$$;
RESET ROLE;

-- Admin can still attach and complete the peer-owned request.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 peer_id uuid:=current_setting('ft3.admin_peer_request')::uuid;
 rr jsonb;
 r jsonb;
 item_id uuid;
 path text;
BEGIN
 rr:=public.fueltrack_v3_receipt_prepare(b,peer_id);
 item_id:=(rr->>'boardItemId')::uuid;
 path:=b::text||'/'||item_id::text||
  '/f0000000-0000-4000-8000-000000000203.jpg';

 IF NOT public.fueltrack_v3_receipt_storage_upload_allowed(
  path,'{"mimetype":"image/jpeg","size":512}'::jsonb
 ) THEN
  RAISE EXCEPTION 'ADMIN_PEER_RECEIPT_UPLOAD_REGRESSION';
 END IF;

 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('work-board-files',path,auth.uid()::text,
  '{"mimetype":"image/jpeg","size":512}'::jsonb);

 rr:=public.fueltrack_v3_attach_receipt(
  b,peer_id,path,'admin-peer.jpg','image/jpeg',512
 );
 IF rr->>'status'<>'VERIFIED_RECEIPT' THEN
  RAISE EXCEPTION 'ADMIN_PEER_RECEIPT_ATTACH_REGRESSION';
 END IF;

 r:=public.fueltrack_v3_complete(b,peer_id,3,700,14,'PEER-INV');
 IF r->>'state'<>'completed' OR (r->>'revision')::bigint<>4 THEN
  RAISE EXCEPTION 'ADMIN_PEER_COMPLETION_REGRESSION';
 END IF;
END;
$$;
RESET ROLE;

-- A User remains unable to read an Admin-owned receipt after registration.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $$
DECLARE
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 peer_id uuid:=current_setting('ft3.admin_peer_request')::uuid;
 denied boolean:=false;
BEGIN
 BEGIN
  PERFORM public.fueltrack_v3_receipt_read(b,peer_id);
 EXCEPTION WHEN insufficient_privilege THEN
  denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'USER_READ_REGISTERED_PEER_RECEIPT'; END IF;
END;
$$;
RESET ROLE;

SELECT 'FT3_USER_OWN_REFUELING_ACCEPTANCE_PASS' AS result;
