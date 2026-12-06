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
-- Exact source contracts, synthetic records, and source-only grants; all rolled back.
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; a uuid:='20000000-0000-4000-8000-000000000001';
  b uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99'; g uuid:='21566a87-b287-4a61-b521-bb233956e09e';
  material uuid:='53000000-0000-4000-8000-000000000001'; rfq uuid:='53000000-0000-4000-8000-000000000002';
  quote uuid:='53000000-0000-4000-8000-000000000003'; client uuid:='53000000-0000-4000-8000-000000000004';
  fund uuid:='53000000-0000-4000-8000-000000000005';
BEGIN
  INSERT INTO public.work_boards(id,workspace_id,name,status,created_by,updated_by)
    VALUES(b,w,'Material Request Hub','active',a,a) ON CONFLICT(id) DO NOTHING;
  INSERT INTO public.work_board_groups(id,board_id,title) VALUES(g,b,'Main group') ON CONFLICT(id) DO NOTHING;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(b,a,'viewer') ON CONFLICT(board_id,user_id) DO UPDATE SET role='viewer';
  INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(material,b,g,'QA context material',a,a);
  INSERT INTO private.mrh_procurement_revisions(rfq_id,revision,workspace_id,item_id,actor_id,operation_id,command,request,snapshot)
    VALUES(rfq,7,w,material,a,gen_random_uuid(),'link_po','{}',
      jsonb_build_object('reference','QA-RFQ-CONTEXT','status','po_linked','supplier_po_id','51000000-0000-4000-8000-000000000002',
      'client_po_id',client,'client_po_kind','native','selection',jsonb_build_object('quote_id',quote,'quote_revision',2),
      'quotes',jsonb_build_array(jsonb_build_object('id',quote,'revision',2,'reference','QA-QUOTE-CONTEXT','supplier','Supplier revised')))));
  INSERT INTO public.order_intake_orders(id,workspace_id,po_number,client_name,po_date,date_received,delivery_date,
    po_amount,vat_exclusive_amount,vat_amount,gross_profit,status,company,industry,fiscal_year)
    VALUES(client,w,'QA-CUSTOMER-CONTEXT','Synthetic customer','2026-12-06','2026-12-06','2026-12-10',
      112,100,12,100,'Pending','WASS','Test',2026);
  INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status) VALUES(w,a,'REQUESTOR',true,'active')
    ON CONFLICT(workspace_id,user_id) DO UPDATE SET role='REQUESTOR',enabled=true,status='active';
  INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
    SELECT fund,w,c.id,a,'QA-FUND-CONTEXT','Synthetic funding reference','IT','WASS Operating Account','2026-12-10','Disposable reference only',100
    FROM public.frt_companies c WHERE c.workspace_id=w AND c.code='WASS';
END $$;
-- Use the ordinary account's existing scoped module-access contract.
INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled)
VALUES('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','order-intake','Viewer',true)
ON CONFLICT(workspace_id,user_id,module_id) DO UPDATE SET role=excluded.role,enabled=true;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub','20000000-0000-4000-8000-000000000001','role','authenticated',
  'session_id','20000000-0000-4000-8000-000000000011','exp',extract(epoch FROM now()+interval '1 hour')::bigint)::text,true);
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
  r:=public.inventory_purchase_context_v1(w,'rfq','WASS',src);
  ASSERT (r->>'sourceAvailable')::boolean AND EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->>'id'='53000000-0000-4000-8000-000000000002' AND x->>'revision'='7');
  r:=public.inventory_purchase_context_v1(w,'client','WASS',NULL,'QA-CUSTOMER-CONTEXT');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->>'id'='53000000-0000-4000-8000-000000000004' AND x->>'record_kind'='native');
  r:=public.inventory_purchase_context_v1(w,'fund','WASS',NULL,'QA-FUND-CONTEXT');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->>'id'='53000000-0000-4000-8000-000000000005');
  ASSERT jsonb_array_length(public.inventory_purchase_context_v1(w,'fund','PSTI',NULL,'QA-FUND-CONTEXT')->'records')=0;
  data:=data||jsonb_build_object('context',jsonb_build_object(
    'rfq_id','53000000-0000-4000-8000-000000000002','rfq_revision','7',
    'client_po_id','53000000-0000-4000-8000-000000000004','client_po_kind','native',
    'fund_request_id','53000000-0000-4000-8000-000000000005'));
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),gen_random_uuid(),'create',NULL,
      jsonb_set(data,'{context,rfq_revision}','"6"'));
    RAISE EXCEPTION 'Stale RFQ accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'create',NULL,data);
  ASSERT (r->'record'->>'rfq_linked')::boolean AND (r->'record'->>'client_linked')::boolean AND (r->'record'->>'fund_linked')::boolean;
  ASSERT NOT (r->'record' ? 'context');
  ASSERT (r->'record'->>'source_linked')::boolean AND NOT (r->'record' ? 'supplier_po_id');
  r:=public.inventory_purchase_context_v1(w,'rfq','WASS',NULL,'',p);
  ASSERT r->'records'->0->>'revision'='7';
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
DO $$ BEGIN
  ASSERT (SELECT context->>'quote_revision' FROM inventory.purchase_orders WHERE id='51000000-0000-4000-8000-000000000003')='2';
  ASSERT (SELECT context->>'quote_id' FROM inventory.purchase_orders WHERE id='51000000-0000-4000-8000-000000000003')='53000000-0000-4000-8000-000000000003';
END $$;
INSERT INTO private.mrh_procurement_revisions(rfq_id,revision,workspace_id,item_id,actor_id,operation_id,command,request,snapshot)
SELECT rfq_id,8,workspace_id,item_id,actor_id,gen_random_uuid(),'reopen','{}',snapshot||'{"status":"open"}'
FROM private.mrh_procurement_revisions WHERE rfq_id='53000000-0000-4000-8000-000000000002' AND revision=7;
INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by)
SELECT '51000000-0000-4000-8000-000000000002',id,to_jsonb('✅ Approved'::text),'20000000-0000-4000-8000-000000000001'
FROM public.work_board_columns WHERE board_id='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51' AND name='Approval Status' ORDER BY id LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; p uuid:='51000000-0000-4000-8000-000000000003'; r jsonb;
BEGIN
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'confirm',2);
  ASSERT r->'record'->>'status'='confirmed';
  ASSERT public.inventory_purchase_context_v1(w,'rfq','WASS',NULL,'',p)->'records'->0->>'revision'='7';
  r:=public.inventory_purchase_sources_v1(w,'20000000-0000-4000-8000-000000000024');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->>'id'='51000000-0000-4000-8000-000000000002'
    AND (x->>'approved')::boolean AND (x->>'linked')::boolean);
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'cancel',3);
END $$;
RESET ROLE;
DELETE FROM public.work_board_members WHERE board_id='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51' AND user_id='20000000-0000-4000-8000-000000000001';
UPDATE public.apsyntra_workspace_module_roles SET enabled=false WHERE workspace_id='00000000-0000-4000-8000-000000000001' AND user_id='20000000-0000-4000-8000-000000000001' AND module_id='order-intake';
UPDATE public.frt_memberships SET enabled=false,status='disabled' WHERE workspace_id='00000000-0000-4000-8000-000000000001' AND user_id='20000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$
DECLARE r jsonb;
BEGIN
  r:=public.inventory_purchase_sources_v1('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000024');
  ASSERT NOT (r->>'sourceAvailable')::boolean AND jsonb_array_length(r->'records')=0;
  ASSERT jsonb_array_length(public.inventory_purchase_context_v1('00000000-0000-4000-8000-000000000001','rfq','WASS',NULL,'','51000000-0000-4000-8000-000000000003')->'records')=0;
  ASSERT jsonb_array_length(public.inventory_purchase_context_v1('00000000-0000-4000-8000-000000000001','client','WASS',NULL,'','51000000-0000-4000-8000-000000000003')->'records')=0;
  ASSERT jsonb_array_length(public.inventory_purchase_context_v1('00000000-0000-4000-8000-000000000001','fund','WASS',NULL,'','51000000-0000-4000-8000-000000000003')->'records')=0;
  ASSERT NOT (public.inventory_purchases_v1('00000000-0000-4000-8000-000000000001','WASS')->'records'->0 ? 'supplier_po_id');
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'CP_INV_04A_SOURCE_SQL_PASS';
