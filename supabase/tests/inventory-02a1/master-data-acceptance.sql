-- Disposable full-replay database only. This file never runs on production.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
DO $$
BEGIN
  ASSERT current_setting('server_version_num')::int BETWEEN 170000 AND 179999, 'PostgreSQL 17 required';
  ASSERT (SELECT count(*) FROM inventory.items)=0, 'Expected empty Inventory schema';
  ASSERT NOT has_schema_privilege('authenticated','inventory','USAGE'), 'Unexpected direct Inventory schema access';
  ASSERT NOT has_table_privilege('authenticated','inventory.items','SELECT'), 'Unexpected direct table access';
  ASSERT NOT has_function_privilege('anon','public.inventory_snapshot_v1(uuid,text,uuid,integer,boolean)','EXECUTE'), 'Anonymous RPC exposure';
  ASSERT has_function_privilege('authenticated','public.inventory_snapshot_v1(uuid,text,uuid,integer,boolean)','EXECUTE'), 'Signed RPC unavailable';
END $$;

-- Synthetic employee, with no Inventory-specific role assignment.
INSERT INTO auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
VALUES ('20000000-0000-4000-8000-000000000001','authenticated','authenticated','inventory-employee@example.invalid','',now(),'{"provider":"email","providers":["email"]}','{"display_name":"Inventory replay employee"}',now(),now(),false,false);
INSERT INTO public.profiles(id,email,platform_role,status)
VALUES ('20000000-0000-4000-8000-000000000001','inventory-employee@example.invalid','employee','active')
ON CONFLICT(id) DO UPDATE SET platform_role='employee',status='active';
INSERT INTO public.workspace_members(workspace_id,user_id,active)
VALUES ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',true)
ON CONFLICT DO NOTHING;
UPDATE public.workspace_members SET active=true
WHERE workspace_id='00000000-0000-4000-8000-000000000001' AND user_id='20000000-0000-4000-8000-000000000001';
UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES
 ('20000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 day'),
 ('20000000-0000-4000-8000-000000000012','20000000-0000-4000-8000-000000000001',now(),now(),now()+interval '1 day');
INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES
 ('20000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000012','20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001')
ON CONFLICT(session_id) DO UPDATE SET workspace_id=excluded.workspace_id;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);

DO $$
DECLARE
 w uuid := '00000000-0000-4000-8000-000000000001';
 cat uuid := '20000000-0000-4000-8000-000000000021';
 subcat uuid := '20000000-0000-4000-8000-000000000022';
 unitid uuid := '20000000-0000-4000-8000-000000000023';
 supplier uuid := '20000000-0000-4000-8000-000000000024';
 loc uuid := '20000000-0000-4000-8000-000000000031';
 room uuid := '20000000-0000-4000-8000-000000000032';
 shelf uuid := '20000000-0000-4000-8000-000000000033';
 binid uuid := '20000000-0000-4000-8000-000000000034';
 psti uuid := '20000000-0000-4000-8000-000000000035';
 item uuid := '20000000-0000-4000-8000-000000000101';
 race uuid := '20000000-0000-4000-8000-000000000102';
 otheritem uuid := '20000000-0000-4000-8000-000000000103';
 rejected uuid := '20000000-0000-4000-8000-000000000199';
 payload jsonb; result jsonb; cursor_id uuid;
BEGIN
 ASSERT public.current_workspace_id(auth.uid())=w, 'Expected actual signed workspace authority';
 ASSERT private.wm_board_config_session_active(), 'Expected actual active session';
 result:=public.inventory_snapshot_v1(w);
 ASSERT result->>'contract'='inventory-snapshot-v1';
 ASSERT (result->>'actorId')::uuid=auth.uid();
 ASSERT jsonb_array_length(result->'companies')=2;
 ASSERT (SELECT array_agg(x->>'code' ORDER BY x->>'code') FROM jsonb_array_elements(result->'companies') x)=ARRAY['PSTI','WASS'];
 ASSERT (result->>'activeItemCount')::int=0 AND NOT (result->>'transactionMetricsAvailable')::boolean;
 PERFORM public.inventory_save_reference_v1(w,'category',cat,NULL,'{"name":"Synthetic components"}');
 PERFORM public.inventory_save_reference_v1(w,'category',subcat,NULL,jsonb_build_object('name','Synthetic sensors','parent_id',cat));
 PERFORM public.inventory_save_reference_v1(w,'unit',unitid,NULL,'{"name":"Piece"}');
 PERFORM public.inventory_save_reference_v1(w,'supplier',supplier,NULL,'{"name":"Synthetic supplier"}');
 PERFORM public.inventory_save_reference_v1(w,'location',loc,NULL,'{"name":"Warehouse","depth":1,"company_code":"WASS"}');
 PERFORM public.inventory_save_reference_v1(w,'location',room,NULL,jsonb_build_object('name','Room','depth',2,'company_code','WASS','parent_id',loc));
 PERFORM public.inventory_save_reference_v1(w,'location',shelf,NULL,jsonb_build_object('name','Shelf','depth',3,'company_code','WASS','parent_id',room));
 PERFORM public.inventory_save_reference_v1(w,'location',binid,NULL,jsonb_build_object('name','Bin','depth',4,'company_code','WASS','parent_id',shelf));
 PERFORM public.inventory_save_reference_v1(w,'location',psti,NULL,'{"name":"Warehouse","depth":1,"company_code":"PSTI"}');
 result:=public.inventory_save_reference_v1(w,'category',subcat,1,jsonb_build_object('name','Sensors revised','parent_id',cat));
 ASSERT (result->'record'->>'version')::int=2;
 result:=public.inventory_save_reference_v1(w,'unit',unitid,1,'{"name":"Each"}'); ASSERT (result->'record'->>'version')::int=2;
 result:=public.inventory_save_reference_v1(w,'supplier',supplier,1,'{"name":"Supplier revised","contact_email":"fixture@example.invalid"}'); ASSERT (result->'record'->>'version')::int=2;
 result:=public.inventory_save_reference_v1(w,'location',binid,1,jsonb_build_object('name','Bin revised','depth',4,'company_code','WASS','parent_id',shelf)); ASSERT (result->'record'->>'version')::int=2;
 BEGIN
   PERFORM public.inventory_save_reference_v1(w,'category',rejected,NULL,'{"name":" synthetic components "}');
   RAISE EXCEPTION 'Duplicate root category accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_reference_v1(w,'location',rejected,NULL,jsonb_build_object('name','Invalid','depth',2,'company_code','PSTI','parent_id',loc));
   RAISE EXCEPTION 'Cross-company parent accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_reference_v1(w,'location',rejected,NULL,jsonb_build_object('name','Invalid','depth',4,'company_code','WASS','parent_id',loc));
   RAISE EXCEPTION 'Invalid location depth accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 payload:=jsonb_build_object('company_code','WASS','sku','QA-001','name','Fixture item','category_id',subcat,'unit_id',unitid,
   'supplier_id',supplier,'default_location_id',binid,'minimum_quantity',2.5,'unit_cost',17.25,'selling_price',21.5,'barcode','QA-BAR-001','qr','QA-QR-001');
 result:=public.inventory_save_item_v1(w,item,NULL,payload);
 ASSERT (result->'record'->>'version')::int=1 AND jsonb_array_length(result->'record'->'identifiers')=2;
 PERFORM public.inventory_save_item_v1(w,race,NULL,payload||'{"sku":"QA-002","barcode":"QA-BAR-002","qr":"QA-QR-002"}');
 PERFORM public.inventory_save_item_v1(w,otheritem,NULL,payload||jsonb_build_object('company_code','PSTI','default_location_id',psti));
 BEGIN
   PERFORM public.inventory_save_item_v1(w,rejected,NULL,payload||'{"sku":" qa-001 "}') ;
   RAISE EXCEPTION 'Duplicate SKU accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,rejected,NULL,payload||'{"sku":"QA-003","barcode":"qa-bar-001","qr":"QA-QR-003"}');
   RAISE EXCEPTION 'Duplicate identifier accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,rejected,NULL,payload||jsonb_build_object('sku','QA-003','default_location_id',psti));
   RAISE EXCEPTION 'Cross-company item location accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,rejected,NULL,payload||'{"company_code":"WAO","sku":"QA-003","default_location_id":null}');
   RAISE EXCEPTION 'Unapproved company accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,rejected,NULL,payload||'{"sku":"QA-003","quantity":7}');
   RAISE EXCEPTION 'Stock write accepted in master command';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,rejected,NULL,payload||'{"sku":"QA-003","unit_cost":-1}');
   RAISE EXCEPTION 'Negative cost accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 result:=public.inventory_save_item_v1(w,item,1,payload||'{"name":"Updated fixture item","barcode":"QA-BAR-001-REVISED"}');
 ASSERT (result->'record'->>'version')::int=2 AND result->'record'->>'name'='Updated fixture item';
 BEGIN
   PERFORM public.inventory_save_item_v1(w,item,1,payload);
   RAISE EXCEPTION 'Stale version accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,item,2,payload||'{"name":"Must not persist","barcode":"QA-BAR-002"}');
   RAISE EXCEPTION 'Conflicting identifier edit accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 result:=public.inventory_snapshot_v1(w,'WASS',NULL,1,false);
 ASSERT (result->>'activeItemCount')::int=2 AND jsonb_array_length(result->'items')=1;
 ASSERT result->'items'->0->>'name'='Updated fixture item' AND (result->'items'->0->>'version')::int=2;
 cursor_id:=(result->>'nextCursor')::uuid; ASSERT cursor_id=item;
 result:=public.inventory_snapshot_v1(w,'WASS',cursor_id,1,false);
 ASSERT jsonb_array_length(result->'items')=1 AND (result->'items'->0->>'id')::uuid=race AND result->'nextCursor'='null'::jsonb;
 result:=public.inventory_archive_item_v1(w,item,2);
 ASSERT (result->'record'->>'version')::int=3 AND result->'record'->>'archived_at' IS NOT NULL;
 result:=public.inventory_snapshot_v1(w);
 ASSERT (result->>'activeItemCount')::int=2 AND jsonb_array_length(result->'items')=2;
 result:=public.inventory_snapshot_v1(w,NULL,NULL,50,true);
 ASSERT jsonb_array_length(result->'items')=3;
 ASSERT jsonb_array_length(result->'categories')=2 AND jsonb_array_length(result->'units')=1 AND jsonb_array_length(result->'suppliers')=1 AND jsonb_array_length(result->'locations')=5;
 BEGIN
   PERFORM public.inventory_save_item_v1(w,item,3,payload);
   RAISE EXCEPTION 'Archived item edited';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
   PERFORM public.inventory_snapshot_v1('20000000-0000-4000-8000-000000000099');
   RAISE EXCEPTION 'Wrong workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000012"}',true);
DO $$
DECLARE r jsonb;
BEGIN
 r:=public.inventory_snapshot_v1('00000000-0000-4000-8000-000000000001');
 ASSERT (r->>'activeItemCount')::int=2 AND jsonb_array_length(r->'items')=2, 'Second session readback failed';
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000019"}',true);
DO $$
BEGIN
 BEGIN
   PERFORM public.inventory_snapshot_v1('00000000-0000-4000-8000-000000000001');
   RAISE EXCEPTION 'Nonexistent session accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
COMMIT;
SELECT 'CP_INV_02A1_MASTER_DATA_SQL_PASS' AS result;
