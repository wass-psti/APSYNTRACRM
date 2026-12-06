\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
-- This fixture is isolated and rolled back. No production board permissions are changed.
DO $$
DECLARE b uuid:='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51'; w uuid:='00000000-0000-4000-8000-000000000001';
  a uuid:='20000000-0000-4000-8000-000000000001'; g uuid:='51000000-0000-4000-8000-000000000001';
  supplier_col uuid; approval_col uuid; src uuid:='51000000-0000-4000-8000-000000000002';
BEGIN
  INSERT INTO public.work_boards(id,workspace_id,name,status,created_by,updated_by)
    VALUES(b,w,'Supplier PO Procurement','active',a,a) ON CONFLICT(id) DO NOTHING;
  ASSERT EXISTS(SELECT 1 FROM public.work_boards WHERE id=b AND workspace_id=w AND name='Supplier PO Procurement' AND status='active');
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(b,a,'viewer') ON CONFLICT(board_id,user_id) DO UPDATE SET role='viewer';
  INSERT INTO public.work_board_groups(id,board_id,title) VALUES(g,b,'Inventory purchasing fixture');
  INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(src,b,g,'Synthetic supplier PO',a,a);
  SELECT id INTO supplier_col FROM public.work_board_columns WHERE board_id=b AND name='Supplier Name' ORDER BY id LIMIT 1;
  IF supplier_col IS NULL THEN
    supplier_col:=gen_random_uuid();
    INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,created_by,updated_by)
      VALUES(supplier_col,b,'qa_inv_supplier','Supplier Name','text',a,a);
  END IF;
  SELECT id INTO approval_col FROM public.work_board_columns WHERE board_id=b AND name='Approval Status' ORDER BY id LIMIT 1;
  IF approval_col IS NULL THEN
    approval_col:=gen_random_uuid();
    INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,created_by,updated_by)
      VALUES(approval_col,b,'qa_inv_approval','Approval Status','text',a,a);
  END IF;
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(src,supplier_col,to_jsonb('Supplier revised'::text),a);
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; supplier uuid:='20000000-0000-4000-8000-000000000024';
  src uuid:='51000000-0000-4000-8000-000000000002'; p uuid:='51000000-0000-4000-8000-000000000003'; r jsonb; data jsonb;
BEGIN
  r:=public.inventory_purchase_sources_v1(w,supplier);
  ASSERT (r->>'sourceAvailable')::boolean;
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE (x->>'id')::uuid=src AND NOT (x->>'approved')::boolean);
  data:=jsonb_build_object('company_code','WASS','supplier_id',supplier,'supplier_po_id',src,'order_number','QA-LINKED',
    'currency','PHP','order_date','2026-12-06','expected_date','2026-12-10',
    'lines',jsonb_build_array(jsonb_build_object('item_id','20000000-0000-4000-8000-000000000102',
      'location_id','20000000-0000-4000-8000-000000000034','quantity','1','unit_price','10')));
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'create',NULL,data);
  ASSERT (r->'record'->>'source_linked')::boolean AND NOT (r->'record' ? 'supplier_po_id');
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),gen_random_uuid(),'create',NULL,data||'{"order_number":"QA-LINKED-DUP"}');
    RAISE EXCEPTION 'Duplicate supplier PO fulfillment accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'submit',1);
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'confirm',2);
    RAISE EXCEPTION 'Unapproved supplier PO accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
RESET ROLE;
INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by)
SELECT '51000000-0000-4000-8000-000000000002',id,to_jsonb('✅ Approved'::text),'20000000-0000-4000-8000-000000000001'
FROM public.work_board_columns WHERE board_id='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51' AND name='Approval Status' ORDER BY id LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; p uuid:='51000000-0000-4000-8000-000000000003'; r jsonb;
BEGIN
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'confirm',2);
  ASSERT r->'record'->>'status'='confirmed';
  r:=public.inventory_purchase_sources_v1(w,'20000000-0000-4000-8000-000000000024');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->>'id'='51000000-0000-4000-8000-000000000002'
    AND (x->>'approved')::boolean AND (x->>'linked')::boolean);
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'cancel',3);
END $$;
RESET ROLE;
DELETE FROM public.work_board_members WHERE board_id='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51' AND user_id='20000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$
DECLARE r jsonb;
BEGIN
  r:=public.inventory_purchase_sources_v1('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000024');
  ASSERT NOT (r->>'sourceAvailable')::boolean AND jsonb_array_length(r->'records')=0;
  ASSERT NOT (public.inventory_purchases_v1('00000000-0000-4000-8000-000000000001','WASS')->'records'->0 ? 'supplier_po_id');
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'CP_INV_04A_SOURCE_SQL_PASS';
