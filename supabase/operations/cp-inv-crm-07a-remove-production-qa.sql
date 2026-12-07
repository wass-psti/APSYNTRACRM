-- CP-INV-CRM-07A: remove the verified production-only QA dataset.
-- Run this file as one transaction. It intentionally changes data only.
-- The script refuses to run if the live dataset differs from the certified 163-row baseline.
-- WASS/PSTI company registrations and the shared workspace are preserved.

LOCK TABLE
  inventory.categories,
  inventory.document_batch_lines,
  inventory.document_batches,
  inventory.item_identifiers,
  inventory.items,
  inventory.locations,
  inventory.purchase_lines,
  inventory.purchase_orders,
  inventory.purchase_receipt_cost_snapshots,
  inventory.purchase_receipt_lines,
  inventory.purchase_receipts,
  inventory.replenishment_policies,
  inventory.requisitions,
  inventory.stock_balances,
  inventory.stock_movements,
  inventory.stocktakes,
  inventory.suppliers,
  inventory.transaction_commands,
  inventory.transfers,
  inventory.units
IN SHARE ROW EXCLUSIVE MODE NOWAIT;

DO $cleanup$
DECLARE
  v_workspace CONSTANT uuid := '00000000-0000-4000-8000-000000000001';
  v_table text;
  v_expected bigint;
  v_actual bigint;
  v_deleted bigint;
  v_expected_skus text[] := ARRAY[
    'QA-03A-PSTI-01',
    'QA-03A-PSTI-02',
    'QA-03A-WASS-01',
    'QA-03A-WASS-02',
    'QA-04A-PSTI-01',
    'QA-04A-PSTI-02',
    'QA-04A-WASS-01',
    'QA-04A-WASS-02'
  ]::text[];
  v_skus text[];
  v_items uuid[];
  v_locations uuid[];
  v_transfers uuid[];
  v_requisitions uuid[];
  v_batches uuid[];
  v_purchase_orders uuid[];
  v_category uuid;
  v_unit uuid;
  v_supplier uuid;
  v_workspace_count bigint;
  v_company_count bigint;
  v_company_codes text[];
  v_qa_commands bigint;
  v_movement_commands bigint;
  v_transfer_commands bigint;
  v_requisition_commands bigint;
  v_purchase_commands bigint;
  v_batch_commands bigint;
BEGIN
  -- Exact row counts are a safety boundary: a newly-created operational record
  -- aborts this cleanup instead of being swept into the QA deletion.
  FOR v_table, v_expected IN
    SELECT expected.table_name, expected.row_count
    FROM (VALUES
      ('categories', 1::bigint),
      ('document_batch_lines', 6::bigint),
      ('document_batches', 3::bigint),
      ('item_identifiers', 0::bigint),
      ('items', 8::bigint),
      ('locations', 2::bigint),
      ('purchase_lines', 5::bigint),
      ('purchase_orders', 3::bigint),
      ('purchase_receipt_cost_snapshots', 0::bigint),
      ('purchase_receipt_lines', 5::bigint),
      ('purchase_receipts', 3::bigint),
      ('replenishment_policies', 0::bigint),
      ('requisitions', 2::bigint),
      ('stock_balances', 8::bigint),
      ('stock_movements', 33::bigint),
      ('stocktakes', 0::bigint),
      ('suppliers', 1::bigint),
      ('transaction_commands', 78::bigint),
      ('transfers', 4::bigint),
      ('units', 1::bigint)
    ) AS expected(table_name, row_count)
  LOOP
    EXECUTE format('SELECT count(*) FROM inventory.%I', v_table) INTO v_actual;
    IF v_actual <> v_expected THEN
      RAISE EXCEPTION 'CP-INV-CRM-07A aborted: inventory.% expected % rows, found %',
        v_table, v_expected, v_actual;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_workspace_count
  FROM public.workspaces
  WHERE id = v_workspace;
  IF v_workspace_count <> 1 THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: expected the existing shared workspace';
  END IF;

  SELECT count(*), array_agg(code ORDER BY code)
    INTO v_company_count, v_company_codes
  FROM public.frt_companies
  WHERE workspace_id = v_workspace AND code IN ('PSTI', 'WASS');
  IF v_company_count <> 2 OR v_company_codes IS DISTINCT FROM ARRAY['PSTI','WASS']::text[] THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: WASS/PSTI company registry does not match baseline';
  END IF;

  SELECT array_agg(sku ORDER BY sku), array_agg(id ORDER BY sku)
    INTO v_skus, v_items
  FROM inventory.items
  WHERE workspace_id = v_workspace;
  IF v_skus IS DISTINCT FROM v_expected_skus OR cardinality(v_items) <> 8 THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: exact eight-item QA SKU set does not match';
  END IF;

  IF EXISTS (
    SELECT 1 FROM inventory.items
    WHERE id = ANY(v_items)
      AND (archived_at IS NULL OR company_code NOT IN ('WASS','PSTI')
        OR description NOT ILIKE '%acceptance%')
  ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: an item is not an archived acceptance-only fixture';
  END IF;

  SELECT id INTO v_category
  FROM inventory.categories
  WHERE workspace_id = v_workspace AND name = 'QA-03A ACCEPTANCE ONLY Category';
  SELECT id INTO v_unit
  FROM inventory.units
  WHERE workspace_id = v_workspace AND name = 'QA-03A ACCEPTANCE ONLY Unit';
  SELECT id INTO v_supplier
  FROM inventory.suppliers
  WHERE workspace_id = v_workspace AND name = 'QA-03A ACCEPTANCE ONLY Supplier (verified)';
  SELECT array_agg(id ORDER BY company_code) INTO v_locations
  FROM inventory.locations
  WHERE workspace_id = v_workspace
    AND name IN (
      'QA-03A ACCEPTANCE ONLY PSTI Warehouse',
      'QA-03A ACCEPTANCE ONLY WASS Warehouse'
    );

  IF v_category IS NULL OR v_unit IS NULL OR v_supplier IS NULL
    OR cardinality(v_locations) <> 2 THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA reference directory identities do not match';
  END IF;

  IF EXISTS (
    SELECT 1 FROM inventory.categories
    WHERE id = v_category AND parent_id IS NOT NULL
  ) OR EXISTS (
    SELECT 1 FROM inventory.categories WHERE parent_id = v_category
  ) OR EXISTS (
    SELECT 1 FROM inventory.locations
    WHERE id = ANY(v_locations) AND parent_id IS NOT NULL
  ) OR EXISTS (
    SELECT 1 FROM inventory.locations WHERE parent_id = ANY(v_locations)
  ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA category or location has an unexpected hierarchy';
  END IF;

  IF EXISTS (
    SELECT 1 FROM inventory.items
    WHERE id = ANY(v_items)
      AND (category_id IS DISTINCT FROM v_category
        OR unit_id IS DISTINCT FROM v_unit
        OR supplier_id IS DISTINCT FROM v_supplier
        OR default_location_id <> ALL(v_locations))
  ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: an item references a non-QA reference record';
  END IF;

  IF (SELECT count(*) FROM inventory.stock_balances WHERE item_id = ANY(v_items)) <> 8
    OR EXISTS (
      SELECT 1 FROM inventory.stock_balances
      WHERE item_id = ANY(v_items) AND (on_hand <> 0 OR reserved <> 0)
    ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA stock balances are not exactly eight zero balances';
  END IF;

  SELECT array_agg(id ORDER BY id) INTO v_transfers
  FROM inventory.transfers
  WHERE workspace_id = v_workspace
    AND (source_item = ANY(v_items) OR destination_item = ANY(v_items));
  IF cardinality(v_transfers) <> 4 OR EXISTS (
    SELECT 1 FROM inventory.transfers
    WHERE id = ANY(v_transfers) AND (status <> 'received' OR received <> quantity)
  ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA transfer set is incomplete or unsettled';
  END IF;

  SELECT array_agg(id ORDER BY id) INTO v_requisitions
  FROM inventory.requisitions
  WHERE workspace_id = v_workspace AND item_id = ANY(v_items);
  IF cardinality(v_requisitions) <> 2 OR EXISTS (
    SELECT 1 FROM inventory.requisitions
    WHERE id = ANY(v_requisitions)
      AND (status <> 'returned' OR issued <> quantity OR returned <> issued)
  ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA requisition set is incomplete or unsettled';
  END IF;

  SELECT array_agg(DISTINCT batch_id ORDER BY batch_id) INTO v_batches
  FROM inventory.document_batch_lines
  WHERE workspace_id = v_workspace
    AND (transfer_id = ANY(v_transfers) OR requisition_id = ANY(v_requisitions));
  IF cardinality(v_batches) <> 3
    OR (SELECT count(*) FROM inventory.document_batch_lines WHERE batch_id = ANY(v_batches)) <> 6
    OR EXISTS (
      SELECT 1 FROM inventory.document_batch_lines
      WHERE batch_id = ANY(v_batches)
        AND NOT (
          (transfer_id IS NOT NULL AND transfer_id = ANY(v_transfers))
          OR (requisition_id IS NOT NULL AND requisition_id = ANY(v_requisitions))
        )
    ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA document batch dependencies do not match';
  END IF;

  SELECT array_agg(id ORDER BY order_number) INTO v_purchase_orders
  FROM inventory.purchase_orders
  WHERE workspace_id = v_workspace
    AND order_number IN ('QA-04A-PO-001','QA-04A-PO-002','QA-04A-PO-003')
    AND supplier_id = v_supplier;
  IF cardinality(v_purchase_orders) <> 3
    OR (SELECT count(*) FROM inventory.purchase_lines WHERE order_id = ANY(v_purchase_orders)) <> 5
    OR (SELECT count(*) FROM inventory.purchase_receipts WHERE order_id = ANY(v_purchase_orders)) <> 3
    OR (SELECT count(*) FROM inventory.purchase_receipt_lines WHERE order_id = ANY(v_purchase_orders)) <> 5
    OR EXISTS (
      SELECT 1 FROM inventory.purchase_orders
      WHERE id = ANY(v_purchase_orders)
        AND (supplier_name NOT ILIKE 'QA-%'
          OR status NOT IN ('received','closed_partial','cancelled'))
    ) THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: QA purchase and receipt dependency set does not match';
  END IF;

  -- All 78 commands are tied to the QA item/document set, including commands
  -- whose payload contains no literal QA label.
  WITH
    qa_items AS (SELECT unnest(v_items) AS id),
    qa_transfers AS (SELECT unnest(v_transfers) AS id),
    qa_requisitions AS (SELECT unnest(v_requisitions) AS id),
    qa_orders AS (SELECT unnest(v_purchase_orders) AS id),
    qa_batches AS (SELECT unnest(v_batches) AS id)
  SELECT
    count(*) FILTER (WHERE CASE c.payload->>'operation'
      WHEN 'movement' THEN c.payload->>'item' IN (SELECT id::text FROM qa_items)
      WHEN 'transfer' THEN c.payload->>'id' IN (SELECT id::text FROM qa_transfers)
      WHEN 'requisition' THEN c.payload->>'id' IN (SELECT id::text FROM qa_requisitions)
      WHEN 'purchase' THEN c.payload->>'id' IN (SELECT id::text FROM qa_orders)
      WHEN 'batch' THEN c.payload->>'id' IN (SELECT id::text FROM qa_batches)
      ELSE false END),
    count(*) FILTER (WHERE c.payload->>'operation' = 'movement'),
    count(*) FILTER (WHERE c.payload->>'operation' = 'transfer'),
    count(*) FILTER (WHERE c.payload->>'operation' = 'requisition'),
    count(*) FILTER (WHERE c.payload->>'operation' = 'purchase'),
    count(*) FILTER (WHERE c.payload->>'operation' = 'batch')
  INTO
    v_qa_commands,
    v_movement_commands,
    v_transfer_commands,
    v_requisition_commands,
    v_purchase_commands,
    v_batch_commands
  FROM inventory.transaction_commands c
  WHERE c.workspace_id = v_workspace;

  IF v_qa_commands <> 78
    OR v_movement_commands <> 12
    OR v_transfer_commands <> 22
    OR v_requisition_commands <> 10
    OR v_purchase_commands <> 12
    OR v_batch_commands <> 22 THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: transaction command ownership does not match 78 QA commands';
  END IF;

  -- Delete leaf records first. Every affected row count is checked.
  DELETE FROM inventory.stocktakes WHERE workspace_id = v_workspace AND item_id = ANY(v_items);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 0 THEN RAISE EXCEPTION 'Unexpected QA stocktake count: %', v_deleted; END IF;

  DELETE FROM inventory.item_identifiers WHERE workspace_id = v_workspace AND item_id = ANY(v_items);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 0 THEN RAISE EXCEPTION 'Unexpected QA item identifier count: %', v_deleted; END IF;

  DELETE FROM inventory.replenishment_policies WHERE workspace_id = v_workspace AND item_id = ANY(v_items);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 0 THEN RAISE EXCEPTION 'Unexpected QA replenishment policy count: %', v_deleted; END IF;

  DELETE FROM inventory.purchase_receipt_cost_snapshots
  WHERE workspace_id = v_workspace AND order_id = ANY(v_purchase_orders);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 0 THEN RAISE EXCEPTION 'Unexpected QA receipt cost snapshot count: %', v_deleted; END IF;

  DELETE FROM inventory.purchase_receipt_lines
  WHERE workspace_id = v_workspace AND order_id = ANY(v_purchase_orders);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 5 THEN RAISE EXCEPTION 'Expected 5 QA receipt lines, deleted %', v_deleted; END IF;

  DELETE FROM inventory.purchase_receipts
  WHERE workspace_id = v_workspace AND order_id = ANY(v_purchase_orders);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 3 THEN RAISE EXCEPTION 'Expected 3 QA receipts, deleted %', v_deleted; END IF;

  DELETE FROM inventory.purchase_lines
  WHERE workspace_id = v_workspace AND order_id = ANY(v_purchase_orders);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 5 THEN RAISE EXCEPTION 'Expected 5 QA purchase lines, deleted %', v_deleted; END IF;

  DELETE FROM inventory.purchase_orders
  WHERE workspace_id = v_workspace AND id = ANY(v_purchase_orders);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 3 THEN RAISE EXCEPTION 'Expected 3 QA purchase orders, deleted %', v_deleted; END IF;

  DELETE FROM inventory.document_batch_lines
  WHERE workspace_id = v_workspace AND batch_id = ANY(v_batches);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 6 THEN RAISE EXCEPTION 'Expected 6 QA batch lines, deleted %', v_deleted; END IF;

  DELETE FROM inventory.document_batches
  WHERE workspace_id = v_workspace AND id = ANY(v_batches);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 3 THEN RAISE EXCEPTION 'Expected 3 QA document batches, deleted %', v_deleted; END IF;

  DELETE FROM inventory.transfers
  WHERE workspace_id = v_workspace AND id = ANY(v_transfers);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 4 THEN RAISE EXCEPTION 'Expected 4 QA transfers, deleted %', v_deleted; END IF;

  DELETE FROM inventory.requisitions
  WHERE workspace_id = v_workspace AND id = ANY(v_requisitions);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 2 THEN RAISE EXCEPTION 'Expected 2 QA requisitions, deleted %', v_deleted; END IF;

  DELETE FROM inventory.stock_movements
  WHERE workspace_id = v_workspace AND item_id = ANY(v_items);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 33 THEN RAISE EXCEPTION 'Expected 33 QA stock movements, deleted %', v_deleted; END IF;

  DELETE FROM inventory.stock_balances
  WHERE workspace_id = v_workspace AND item_id = ANY(v_items);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 8 THEN RAISE EXCEPTION 'Expected 8 QA stock balances, deleted %', v_deleted; END IF;

  DELETE FROM inventory.transaction_commands WHERE workspace_id = v_workspace;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 78 THEN RAISE EXCEPTION 'Expected 78 QA transaction commands, deleted %', v_deleted; END IF;

  DELETE FROM inventory.items WHERE workspace_id = v_workspace AND id = ANY(v_items);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 8 THEN RAISE EXCEPTION 'Expected 8 QA items, deleted %', v_deleted; END IF;

  DELETE FROM inventory.locations WHERE workspace_id = v_workspace AND id = ANY(v_locations);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 2 THEN RAISE EXCEPTION 'Expected 2 QA locations, deleted %', v_deleted; END IF;

  DELETE FROM inventory.suppliers WHERE workspace_id = v_workspace AND id = v_supplier;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 1 THEN RAISE EXCEPTION 'Expected 1 QA supplier, deleted %', v_deleted; END IF;

  DELETE FROM inventory.categories WHERE workspace_id = v_workspace AND id = v_category;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 1 THEN RAISE EXCEPTION 'Expected 1 QA category, deleted %', v_deleted; END IF;

  DELETE FROM inventory.units WHERE workspace_id = v_workspace AND id = v_unit;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 1 THEN RAISE EXCEPTION 'Expected 1 QA unit, deleted %', v_deleted; END IF;

  -- Verify the complete Inventory schema is empty before the caller commits.
  FOR v_table IN
    SELECT expected.table_name
    FROM (VALUES
      ('categories'),('document_batch_lines'),('document_batches'),('item_identifiers'),
      ('items'),('locations'),('purchase_lines'),('purchase_orders'),
      ('purchase_receipt_cost_snapshots'),('purchase_receipt_lines'),('purchase_receipts'),
      ('replenishment_policies'),('requisitions'),('stock_balances'),('stock_movements'),
      ('stocktakes'),('suppliers'),('transaction_commands'),('transfers'),('units')
    ) AS expected(table_name)
  LOOP
    EXECUTE format('SELECT count(*) FROM inventory.%I', v_table) INTO v_actual;
    IF v_actual <> 0 THEN
      RAISE EXCEPTION 'CP-INV-CRM-07A aborted: inventory.% still contains % rows',
        v_table, v_actual;
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM public.workspaces WHERE id = v_workspace) <> 1
    OR (SELECT count(*) FROM public.frt_companies
        WHERE workspace_id = v_workspace AND code IN ('PSTI','WASS')) <> 2 THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A aborted: workspace or WASS/PSTI company registry changed';
  END IF;

  RAISE NOTICE 'CP_INV_CRM_07A_CLEANUP_PASS: 163 QA-only rows removed; shared workspace and both companies preserved';
END;
$cleanup$;
