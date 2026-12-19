-- CP-FUELTRACK-USER-OWN-REFUELING-01A
-- Allow a regular FuelTrack User to finish only requests they submitted.
-- Admin keeps the existing workspace-wide refueling and receipt workflow.
-- No role assignments, generic Board permissions, table grants or RLS policies
-- are changed by this migration.

CREATE OR REPLACE FUNCTION public.fueltrack_v3_mark_refueled(
 p_board_id uuid,p_request_id uuid,p_expected_revision bigint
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

 UPDATE public.fueltrack_v3_requests
 SET state='refueling_done',revision=revision+1,
  refueled_by=v_user,refueled_at=now(),updated_at=now()
 WHERE id=p_request_id AND workspace_id=v_ws AND board_id=p_board_id
  AND state='approved' AND revision=p_expected_revision
  AND (v_admin OR requested_by=v_user)
 RETURNING * INTO r;

 IF NOT FOUND THEN
  RAISE EXCEPTION 'Request changed or access denied' USING ERRCODE='40001';
 END IF;

 INSERT INTO public.fueltrack_v3_audit_events
  (workspace_id,board_id,request_id,revision,actor_id,operation,from_state,to_state)
 VALUES(v_ws,p_board_id,r.id,r.revision,v_user,'refuel','approved','refueling_done');

 PERFORM public.append_module_activity(
  'fueltrack-plus','ft3-'||r.id::text||'-'||r.revision,
  'review','Refueling marked done','Physical refueling confirmed',r.id::text,
  jsonb_build_object('state',r.state,'revision',r.revision)
 );

 RETURN jsonb_build_object('id',r.id,'state',r.state,'revision',r.revision);
END;
$function$;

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

CREATE OR REPLACE FUNCTION public.fueltrack_v3_receipt_prepare(
 p_board_id uuid,p_request_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_user uuid:=auth.uid();
 v_admin boolean;
 v_item uuid;
 v_state text;
 v_prior uuid;
BEGIN
 v_ws:=public.fueltrack_v3_guard(p_board_id,false,true);
 v_admin:=public.module_role_for('fueltrack-plus',v_user)='Admin';

 SELECT r.board_item_id,r.state INTO v_item,v_state
 FROM public.fueltrack_v3_requests r
 WHERE r.id=p_request_id AND r.workspace_id=v_ws AND r.board_id=p_board_id
  AND (v_admin OR r.requested_by=v_user);

 IF NOT FOUND OR v_state NOT IN ('refueling_done','completed') THEN
  RAISE EXCEPTION 'Receipt upload unavailable' USING ERRCODE='42501';
 END IF;

 PERFORM public.fueltrack_v3_assert_link(p_board_id,p_request_id,v_item);

 SELECT file_id INTO v_prior
 FROM public.fueltrack_v3_receipts WHERE request_id=p_request_id;

 IF v_prior IS NOT NULL THEN
  RAISE EXCEPTION 'Receipt already registered' USING ERRCODE='23505';
 END IF;

 RETURN jsonb_build_object(
  'status','VERIFIED_RECEIPT_PREPARE','requestId',p_request_id,
  'boardId',p_board_id,'boardItemId',v_item,'workspaceId',v_ws,
  'bucket','work-board-files'
 );
END;
$function$;

-- Internal receipt-to-Board registration. The helper remains unavailable to
-- authenticated callers; it is invoked only by the signed receipt RPC above.
CREATE OR REPLACE FUNCTION public.fueltrack_v3_register_board_item_file(
 p_board_id uuid,p_item_id uuid,p_storage_path text,p_file_name text,
 p_mime_type text,p_size_bytes bigint
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_user uuid:=auth.uid();
 v_admin boolean;
 v_file uuid;
 v_existing public.work_board_item_files%rowtype;
 v_object storage.objects%rowtype;
BEGIN
 v_ws:=public.fueltrack_v3_guard(p_board_id,false,true);
 v_admin:=public.module_role_for('fueltrack-plus',v_user)='Admin';

 IF p_mime_type NOT IN ('image/jpeg','image/png','image/webp')
  OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 1 AND 5242880
  OR pg_catalog.char_length(pg_catalog.btrim(coalesce(p_file_name,''))) NOT BETWEEN 1 AND 180
  OR p_file_name !~* '^[a-zA-Z0-9][a-zA-Z0-9._ -]*\.(jpg|jpeg|png|webp)$'
  OR p_storage_path IS NULL
  OR p_storage_path !~* ('^'||p_board_id::text||'/'||p_item_id::text||
   '/[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(jpg|jpeg|png|webp)$')
 THEN
  RAISE EXCEPTION 'Invalid FuelTrack receipt attachment' USING ERRCODE='22023';
 END IF;

 IF NOT EXISTS(
  SELECT 1 FROM public.fueltrack_v3_requests r
  WHERE r.workspace_id=v_ws AND r.board_id=p_board_id
   AND r.board_item_id=p_item_id
   AND r.state IN ('refueling_done','completed')
   AND (v_admin OR r.requested_by=v_user)
 ) THEN
  RAISE EXCEPTION 'Receipt request unavailable' USING ERRCODE='42501';
 END IF;

 SELECT * INTO v_object
 FROM storage.objects o
 WHERE o.bucket_id='work-board-files' AND o.name=p_storage_path
  AND o.owner_id=v_user::text;

 IF NOT FOUND
  OR coalesce(v_object.metadata->>'mimetype','')<>p_mime_type
  OR coalesce(v_object.metadata->>'size','') !~ '^[0-9]{1,12}$'
  OR (v_object.metadata->>'size')::bigint<>p_size_bytes THEN
  RAISE EXCEPTION 'Uploaded receipt object missing or mismatched' USING ERRCODE='42501';
 END IF;

 SELECT * INTO v_existing
 FROM public.work_board_item_files WHERE storage_path=p_storage_path;

 IF v_existing.id IS NOT NULL THEN
  IF v_existing.board_id=p_board_id AND v_existing.item_id=p_item_id
   AND v_existing.created_by=v_user THEN
   RETURN v_existing.id;
  END IF;
  RAISE EXCEPTION 'Storage object is already registered to another attachment'
   USING ERRCODE='23505';
 END IF;

 INSERT INTO public.work_board_item_files(
  board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by
 ) VALUES(
  p_board_id,p_item_id,p_storage_path,pg_catalog.btrim(p_file_name),
  p_mime_type,p_size_bytes,v_user
 ) RETURNING id INTO v_file;

 UPDATE public.work_boards
 SET updated_at=pg_catalog.now(),updated_by=v_user
 WHERE id=p_board_id AND workspace_id=v_ws;

 PERFORM public.work_board_log(
  p_board_id,'item.file_added','File attached','item',p_item_id::text,
  pg_catalog.jsonb_build_object(
   'file_id',v_file,'file_name',pg_catalog.btrim(p_file_name),
   'source','fueltrack-v3'
  )
 );

 RETURN v_file;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fueltrack_v3_attach_receipt(
 p_board_id uuid,p_request_id uuid,p_storage_path text,
 p_file_name text,p_mime_type text,p_size_bytes bigint
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_user uuid:=auth.uid();
 v_admin boolean;
 v_item uuid;
 v_file uuid;
 v_prior public.fueltrack_v3_receipts%rowtype;
 v_type text;
 v_object storage.objects%rowtype;
BEGIN
 v_ws:=public.fueltrack_v3_guard(p_board_id,false,true);
 v_admin:=public.module_role_for('fueltrack-plus',v_user)='Admin';

 IF p_mime_type NOT IN ('image/jpeg','image/png','image/webp')
  OR p_size_bytes IS NULL OR p_size_bytes<1 OR p_size_bytes>5242880
  OR nullif(pg_catalog.btrim(coalesce(p_file_name,'')),'') IS NULL
  OR pg_catalog.char_length(p_file_name)>180
  OR p_file_name !~* '^[a-zA-Z0-9][a-zA-Z0-9._ -]*\.(jpg|jpeg|png|webp)$' THEN
  RAISE EXCEPTION 'Invalid receipt image' USING ERRCODE='22023';
 END IF;

 v_type:=CASE
  WHEN p_file_name ~* '\.(jpg|jpeg)$' THEN 'image/jpeg'
  WHEN p_file_name ~* '\.png$' THEN 'image/png'
  ELSE 'image/webp'
 END;

 IF v_type<>p_mime_type THEN
  RAISE EXCEPTION 'Receipt MIME/extension mismatch' USING ERRCODE='22023';
 END IF;

 SELECT r.board_item_id INTO v_item
 FROM public.fueltrack_v3_requests r
 WHERE r.id=p_request_id AND r.workspace_id=v_ws AND r.board_id=p_board_id
  AND r.state IN ('refueling_done','completed')
  AND (v_admin OR r.requested_by=v_user)
 FOR UPDATE;

 IF v_item IS NULL THEN
  RAISE EXCEPTION 'Receipt request unavailable' USING ERRCODE='42501';
 END IF;

 PERFORM public.fueltrack_v3_assert_link(p_board_id,p_request_id,v_item);

 IF p_storage_path IS NULL OR p_storage_path !~* (
  '^'||p_board_id::text||'/'||v_item::text||
  '/[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(jpg|jpeg|png|webp)$'
 ) THEN
  RAISE EXCEPTION 'Invalid receipt Storage location' USING ERRCODE='22023';
 END IF;

 IF (p_mime_type='image/jpeg' AND p_storage_path !~* '\.(jpg|jpeg)$')
  OR (p_mime_type='image/png' AND p_storage_path !~* '\.png$')
  OR (p_mime_type='image/webp' AND p_storage_path !~* '\.webp$') THEN
  RAISE EXCEPTION 'Receipt path extension does not match MIME type' USING ERRCODE='22023';
 END IF;

 SELECT * INTO v_prior
 FROM public.fueltrack_v3_receipts WHERE request_id=p_request_id;

 IF v_prior.id IS NOT NULL THEN
  IF v_prior.storage_path=p_storage_path AND v_prior.uploader_id=v_user THEN
   RETURN pg_catalog.jsonb_build_object(
    'status','VERIFIED_RECEIPT','requestId',p_request_id,
    'boardItemId',v_item,'fileId',v_prior.file_id,
    'storagePath',v_prior.storage_path,'idempotent',true
   );
  END IF;
  RAISE EXCEPTION 'Receipt already registered' USING ERRCODE='23505';
 END IF;

 SELECT * INTO v_object
 FROM storage.objects o
 WHERE o.bucket_id='work-board-files' AND o.name=p_storage_path
  AND o.owner_id=v_user::text;

 IF NOT FOUND
  OR coalesce(v_object.metadata->>'mimetype','')<>p_mime_type
  OR coalesce(v_object.metadata->>'size','') !~ '^[0-9]{1,12}$'
  OR (v_object.metadata->>'size')::bigint<>p_size_bytes THEN
  RAISE EXCEPTION 'Receipt Storage object missing or mismatched' USING ERRCODE='42501';
 END IF;

 v_file:=public.fueltrack_v3_register_board_item_file(
  p_board_id,v_item,p_storage_path,p_file_name,p_mime_type,p_size_bytes
 );

 INSERT INTO public.fueltrack_v3_receipts(
  request_id,board_id,board_item_id,file_id,storage_path,uploader_id
 ) VALUES(p_request_id,p_board_id,v_item,v_file,p_storage_path,v_user);

 RETURN pg_catalog.jsonb_build_object(
  'status','VERIFIED_RECEIPT','requestId',p_request_id,
  'boardItemId',v_item,'fileId',v_file,'storagePath',p_storage_path,
  'idempotent',false
 );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fueltrack_v3_receipt_storage_upload_allowed(
 p_name text,p_metadata jsonb
) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_user uuid:=auth.uid();
 v_role text;
 v_workspace uuid;
 v_item uuid;
 v_mime text;
 v_size_text text;
 v_size bigint;
BEGIN
 IF v_user IS NULL OR p_name IS NULL OR p_metadata IS NULL
  OR pg_catalog.jsonb_typeof(p_metadata)<>'object'
  OR p_name !~* (
   '^7af78b3f-67bf-4600-9aa1-9006d19d486e/'||
   '[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}/'||
   '[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(jpg|jpeg|png|webp)$'
  ) THEN
  RETURN FALSE;
 END IF;

 v_role:=public.module_role_for('fueltrack-plus',v_user);
 IF public.has_module_access('fueltrack-plus',v_user) IS DISTINCT FROM TRUE
  OR (v_role IS DISTINCT FROM 'Admin' AND v_role IS DISTINCT FROM 'User') THEN
  RETURN FALSE;
 END IF;

 v_workspace:=public.current_workspace_id(v_user);
 IF v_workspace IS NULL THEN RETURN FALSE; END IF;

 v_item:=pg_catalog.split_part(p_name,'/',2)::uuid;
 v_mime:=p_metadata->>'mimetype';
 v_size_text:=p_metadata->>'size';

 IF v_mime NOT IN ('image/jpeg','image/png','image/webp')
  OR v_size_text !~ '^[0-9]{1,12}$' THEN
  RETURN FALSE;
 END IF;

 v_size:=v_size_text::bigint;
 IF v_size NOT BETWEEN 1 AND 5242880 THEN RETURN FALSE; END IF;

 IF (v_mime='image/jpeg' AND p_name !~* '\.(jpg|jpeg)$')
  OR (v_mime='image/png' AND p_name !~* '\.png$')
  OR (v_mime='image/webp' AND p_name !~* '\.webp$') THEN
  RETURN FALSE;
 END IF;

 RETURN EXISTS(
  SELECT 1 FROM public.fueltrack_v3_requests r
  JOIN public.work_board_items i
   ON i.id=r.board_item_id AND i.board_id=r.board_id AND i.archived_at IS NULL
  JOIN public.work_boards b
   ON b.id=r.board_id AND b.workspace_id=r.workspace_id
   AND b.id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid
   AND b.name='FuelTrack+ v3'
   AND b.description LIKE '[APSYNTRA:MODULE:fueltrack:v1]%'
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
  WHERE r.workspace_id=v_workspace
   AND r.board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid
   AND r.board_item_id=v_item
   AND r.state IN ('refueling_done','completed')
   AND (v_role='Admin' OR r.requested_by=v_user)
   AND NOT EXISTS(
    SELECT 1 FROM public.fueltrack_v3_receipts x
    WHERE x.request_id=r.id AND x.board_id=r.board_id
   )
 );
EXCEPTION WHEN OTHERS THEN
 RETURN FALSE;
END;
$function$;

-- Preserve signed RPC execution for authenticated users while keeping the
-- internal Board-file registration helper unavailable to direct callers.
REVOKE ALL ON FUNCTION public.fueltrack_v3_mark_refueled(uuid,uuid,bigint)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fueltrack_v3_mark_refueled(uuid,uuid,bigint)
 TO authenticated;

REVOKE ALL ON FUNCTION public.fueltrack_v3_complete(uuid,uuid,bigint,numeric,numeric,text)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fueltrack_v3_complete(uuid,uuid,bigint,numeric,numeric,text)
 TO authenticated;

REVOKE ALL ON FUNCTION public.fueltrack_v3_receipt_prepare(uuid,uuid)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fueltrack_v3_receipt_prepare(uuid,uuid)
 TO authenticated;

REVOKE ALL ON FUNCTION public.fueltrack_v3_attach_receipt(uuid,uuid,text,text,text,bigint)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fueltrack_v3_attach_receipt(uuid,uuid,text,text,text,bigint)
 TO authenticated;

REVOKE ALL ON FUNCTION public.fueltrack_v3_register_board_item_file(uuid,uuid,text,text,text,bigint)
 FROM PUBLIC,anon,authenticated;

REVOKE ALL ON FUNCTION public.fueltrack_v3_receipt_storage_upload_allowed(text,jsonb)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fueltrack_v3_receipt_storage_upload_allowed(text,jsonb)
 TO authenticated;

COMMENT ON FUNCTION public.fueltrack_v3_mark_refueled(uuid,uuid,bigint) IS
 'FuelTrack Admins may mark workspace requests refueling_done; regular Users may mark only their own approved requests.';
COMMENT ON FUNCTION public.fueltrack_v3_complete(uuid,uuid,bigint,numeric,numeric,text) IS
 'FuelTrack Admins may complete workspace requests; regular Users may complete only their own refueling_done requests.';
COMMENT ON FUNCTION public.fueltrack_v3_receipt_prepare(uuid,uuid) IS
 'Prepares a private FuelTrack receipt upload for the request owner or a FuelTrack Admin.';
COMMENT ON FUNCTION public.fueltrack_v3_attach_receipt(uuid,uuid,text,text,text,bigint) IS
 'Registers a private FuelTrack receipt for the request owner or a FuelTrack Admin.';
