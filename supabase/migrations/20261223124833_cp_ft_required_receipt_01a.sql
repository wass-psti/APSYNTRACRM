-- CP-FT-REQUIRED-RECEIPT-01A
-- Require a persisted receipt image before completion for every non-bootstrap
-- actor, including FuelTrack Admin and ordinary CRM administrators.
-- Existing roles, RLS, grants, records and already-completed transactions stay unchanged.

CREATE OR REPLACE FUNCTION public.fueltrack_v3_complete(
 p_board_id uuid,p_request_id uuid,p_expected_revision bigint,
 p_actual_amount numeric,p_fuel_liters numeric,p_receipt_number text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_user uuid:=auth.uid();
 v_admin boolean;
 r public.fueltrack_v3_requests%rowtype;
BEGIN
 v_ws:=public.fueltrack_v3_guard(p_board_id,false,true);
 v_admin:=public.module_role_for('fueltrack-plus',v_user)='Admin';

 IF p_actual_amount IS NULL OR p_actual_amount<=0 OR p_actual_amount>9999999999
  OR p_fuel_liters IS NULL OR p_fuel_liters<=0 OR p_fuel_liters>999999
  OR char_length(coalesce(p_receipt_number,''))>120 THEN
  RAISE EXCEPTION 'Invalid refueling receipt' USING ERRCODE='22023';
 END IF;

 -- Lock the exact actionable revision before inspecting its persisted receipt.
 -- The existing scoped role, workflow and CAS checks remain unchanged.
 SELECT * INTO r FROM public.fueltrack_v3_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND board_id=p_board_id
  AND state='refueling_done' AND revision=p_expected_revision
  AND (v_admin OR requested_by=v_user)
 FOR UPDATE;

 IF NOT FOUND THEN
  RAISE EXCEPTION 'Request changed or access denied' USING ERRCODE='40001';
 END IF;

 -- Only the existing immutable signed bootstrap identity is exempt.
 -- A receipt number, arbitrary Board attachment, or unregistered upload is
 -- insufficient. The receipt, Board file and private Storage object must
 -- resolve to the same request and item, with validated image metadata.
 IF public.apsyntra_role_is_bootstrap() IS NOT TRUE AND NOT EXISTS (
  SELECT 1
  FROM public.fueltrack_v3_receipts x
  JOIN public.work_board_item_files f ON f.id=x.file_id
   AND f.board_id=r.board_id AND f.item_id=r.board_item_id
   AND f.storage_path=x.storage_path AND f.created_by=x.uploader_id
  JOIN storage.objects o ON o.bucket_id='work-board-files'
   AND o.name=x.storage_path AND o.owner_id=x.uploader_id::text
  WHERE x.request_id=r.id AND x.board_id=r.board_id
   AND x.board_item_id=r.board_item_id
   AND f.mime_type IN ('image/jpeg','image/png','image/webp')
   AND f.size_bytes BETWEEN 1 AND 5242880
   AND x.storage_path LIKE r.board_id::text||'/'||r.board_item_id::text||'/%'
   AND ((f.mime_type='image/jpeg' AND x.storage_path ~* '\.(jpg|jpeg)$')
     OR (f.mime_type='image/png' AND x.storage_path ~* '\.png$')
     OR (f.mime_type='image/webp' AND x.storage_path ~* '\.webp$'))
   AND o.metadata->>'mimetype'=f.mime_type
   AND CASE WHEN coalesce(o.metadata->>'size','') ~ '^[0-9]{1,12}$'
     THEN (o.metadata->>'size')::bigint=f.size_bytes ELSE false END
 ) THEN
  RAISE EXCEPTION 'Upload a valid Receipt / Photo before completing refueling.'
   USING ERRCODE='22023';
 END IF;

 UPDATE public.fueltrack_v3_requests
 SET state='completed',revision=revision+1,
  completed_by=v_user,completed_at=now(),updated_at=now(),
  actual_amount=p_actual_amount,fuel_liters=p_fuel_liters,
  receipt_number=nullif(btrim(coalesce(p_receipt_number,'')),'')
 WHERE id=p_request_id AND workspace_id=v_ws AND board_id=p_board_id
  AND state='refueling_done' AND revision=p_expected_revision
  AND (v_admin OR requested_by=v_user)
 RETURNING * INTO r;

 IF NOT FOUND THEN
  RAISE EXCEPTION 'Request changed or access denied' USING ERRCODE='40001';
 END IF;

 INSERT INTO public.fueltrack_v3_audit_events
  (workspace_id,board_id,request_id,revision,actor_id,operation,from_state,to_state)
 VALUES(v_ws,p_board_id,r.id,r.revision,v_user,'complete','refueling_done','completed');

 PERFORM public.append_module_activity(
  'fueltrack-plus','ft3-'||r.id::text||'-'||r.revision,
  'review','Fuel request completed','Refueling receipt recorded',r.id::text,
  jsonb_build_object('state',r.state,'revision',r.revision,
   'amount',r.actual_amount,'liters',r.fuel_liters)
 );

 RETURN jsonb_build_object('id',r.id,'state',r.state,'revision',r.revision);
END;
$function$;

COMMENT ON FUNCTION public.fueltrack_v3_complete(uuid,uuid,bigint,numeric,numeric,text) IS
 'Complete an authorized refueling_done request at its current revision; a valid registered private receipt is required except for the verified immutable bootstrap identity.';
