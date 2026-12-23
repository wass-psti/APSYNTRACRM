-- CP-INV-CRM-03A: exact per-item stock totals for a bounded master-data page.
BEGIN;
CREATE FUNCTION public.inventory_stock_overview_v1(p_workspace_id uuid,p_item_ids uuid[],p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rows jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_item_ids IS NULL OR cardinality(p_item_ids)>100 OR array_position(p_item_ids,NULL::uuid) IS NOT NULL
    OR (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI')) THEN
    RAISE EXCEPTION 'Invalid stock overview scope' USING ERRCODE='22023';
  END IF;
  WITH scoped AS (
    SELECT i.id,i.company_code FROM inventory.items i WHERE i.workspace_id=p_workspace_id
      AND i.id=ANY(p_item_ids) AND (p_company_code IS NULL OR i.company_code=p_company_code)
  ), balances AS (
    SELECT b.item_id,sum(b.on_hand) AS on_hand,sum(b.reserved) AS reserved
      FROM inventory.stock_balances b JOIN scoped s ON s.id=b.item_id AND s.company_code=b.company_code
      WHERE b.workspace_id=p_workspace_id GROUP BY b.item_id
  ), outbound AS (
    SELECT t.source_item AS item_id,sum(t.quantity-t.received) AS pending
      FROM inventory.transfers t JOIN scoped s ON s.id=t.source_item AND s.company_code=t.source_company
      WHERE t.workspace_id=p_workspace_id AND t.status IN ('in_transit','partially_received') GROUP BY t.source_item
  ), inbound AS (
    SELECT t.destination_item AS item_id,sum(t.quantity-t.received) AS pending
      FROM inventory.transfers t JOIN scoped s ON s.id=t.destination_item AND s.company_code=t.destination_company
      WHERE t.workspace_id=p_workspace_id AND t.status IN ('in_transit','partially_received') GROUP BY t.destination_item
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('item_id',s.id,'company_code',s.company_code,
    'on_hand',round(coalesce(b.on_hand,0),3)::text,'reserved',round(coalesce(b.reserved,0),3)::text,
    'available',round(coalesce(b.on_hand,0)-coalesce(b.reserved,0),3)::text,
    'outbound_in_transit',round(coalesce(o.pending,0),3)::text,'inbound_in_transit',round(coalesce(n.pending,0),3)::text)
    ORDER BY s.id),'[]'::jsonb) INTO rows
    FROM scoped s LEFT JOIN balances b ON b.item_id=s.id LEFT JOIN outbound o ON o.item_id=s.id LEFT JOIN inbound n ON n.item_id=s.id;
  RETURN jsonb_build_object('contract','inventory-stock-overview-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'records',rows);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_stock_overview_v1(uuid,uuid[],text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_stock_overview_v1(uuid,uuid[],text) TO authenticated;
COMMIT;
