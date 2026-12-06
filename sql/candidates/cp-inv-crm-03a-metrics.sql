-- CP-INV-CRM-03A disposable candidate; apply after movement and document candidates.
BEGIN;
CREATE FUNCTION public.inventory_metrics_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; summary jsonb; recent jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI') THEN
    RAISE EXCEPTION 'Invalid metrics company' USING ERRCODE='22023';
  END IF;
  -- Count SKUs rather than adding quantities of incompatible units.
  WITH quantities AS (
    SELECT i.id,i.company_code,i.minimum_quantity,
      coalesce(sum(b.on_hand),0) AS on_hand,coalesce(sum(b.reserved),0) AS reserved
    FROM inventory.items i LEFT JOIN inventory.stock_balances b
      ON b.workspace_id=i.workspace_id AND b.company_code=i.company_code AND b.item_id=i.id
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND (p_company_code IS NULL OR i.company_code=p_company_code)
    GROUP BY i.id,i.company_code,i.minimum_quantity
  )
  SELECT jsonb_build_object('activeItems',count(*),'inStock',count(*) FILTER(WHERE on_hand>0),
    'outOfStock',count(*) FILTER(WHERE on_hand=0),
    'lowStock',count(*) FILTER(WHERE on_hand>0 AND on_hand-reserved<=minimum_quantity),
    'reservedItems',count(*) FILTER(WHERE reserved>0)) INTO summary FROM quantities;
  SELECT coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('id',m.id::text,'delta',m.delta::text,
    'before_quantity',m.before_quantity::text,'after_quantity',m.after_quantity::text) ORDER BY m.id DESC),'[]'::jsonb)
    INTO recent FROM (SELECT * FROM inventory.stock_movements x WHERE x.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR x.company_code=p_company_code) ORDER BY x.id DESC LIMIT 10) m;
  RETURN jsonb_build_object('contract','inventory-metrics-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'summary',summary,'recent',recent,
    'openTransfers',(SELECT count(*) FROM inventory.transfers t WHERE t.workspace_id=p_workspace_id
      AND t.status NOT IN ('received','cancelled') AND (p_company_code IS NULL OR p_company_code IN(t.source_company,t.destination_company))),
    'openRequisitions',(SELECT count(*) FROM inventory.requisitions r WHERE r.workspace_id=p_workspace_id
      AND r.status NOT IN ('returned','cancelled') AND (p_company_code IS NULL OR r.company_code=p_company_code)));
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_metrics_v1(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_metrics_v1(uuid,text) TO authenticated;
COMMIT;
