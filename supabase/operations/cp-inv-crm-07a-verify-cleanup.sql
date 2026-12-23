-- CP-INV-CRM-07A post-cleanup verification. Read-only.
DO $verify$
DECLARE
  v_table text;
  v_actual bigint;
BEGIN
  IF (SELECT count(*) FROM public.workspaces
      WHERE id = '00000000-0000-4000-8000-000000000001') <> 1 THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A verification failed: shared workspace missing';
  END IF;

  IF (SELECT array_agg(code ORDER BY code)
      FROM public.frt_companies
      WHERE workspace_id = '00000000-0000-4000-8000-000000000001'
        AND code IN ('PSTI','WASS')) IS DISTINCT FROM ARRAY['PSTI','WASS']::text[] THEN
    RAISE EXCEPTION 'CP-INV-CRM-07A verification failed: WASS/PSTI company registrations changed';
  END IF;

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
      RAISE EXCEPTION 'CP-INV-CRM-07A verification failed: inventory.% contains % rows',
        v_table, v_actual;
    END IF;
  END LOOP;

  RAISE NOTICE 'CP_INV_CRM_07A_POSTCONDITIONS_PASS';
END;
$verify$;

SELECT 'CP_INV_CRM_07A_POSTCONDITIONS_PASS' AS acceptance_marker;
