-- CP-BOARD-IMPORT-PARITY-01D.5B DRAFT, unactivated.
-- Unified reviewed Doc-specific value receipt; requires shared scope v2.
-- No alteration of ordinary creation/schema writers or existing column keys.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid='public.wm_spreadsheet_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text)'::regprocedure)) <> '89009eed97c27fe619e21486e74b2fb0'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid='public.wm_add_board_column_at(uuid,text,text,jsonb,integer)'::regprocedure)) <> 'bef94b56f26370199ca8abc6eeb5f42a'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid='public.wm_set_board_cell(uuid,uuid,jsonb)'::regprocedure)) <> '3e5de0f2f70ed485269574b059ef3470'
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('private.wm_board_doc_cell_v1()')
  AND md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))='2323e760b3dc5f96b1de8ce7dfca6291' AND pg_get_userbyid(p.proowner)='postgres'
  AND p.prosecdef AND p.provolatile='v' AND p.proacl::text='{postgres=X/postgres}'
  AND p.proconfig=ARRAY['search_path=""'])
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.wm_board_doc_read_v1(uuid,uuid,uuid)')
  AND md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))='40251bdcf9766d5232705e2eb2df5224' AND pg_get_userbyid(p.proowner)='postgres'
  AND p.prosecdef AND p.provolatile='s' AND p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}'
  AND p.proconfig=ARRAY['search_path=""'])
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.wm_board_doc_save_v1(uuid,uuid,uuid,uuid,integer,text,jsonb,jsonb)')
  AND md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))='eb613b438c2d7dd8dc417da9e5e5c4fd' AND pg_get_userbyid(p.proowner)='postgres'
  AND p.prosecdef AND p.provolatile='v' AND p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}'
  AND p.proconfig=ARRAY['search_path=""'])
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('private.wm_board_typed_cell_v1(uuid,uuid,uuid,text,text)')
  AND md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))='9239c66ba684aca0173c882c728ae0e2' AND pg_get_userbyid(p.proowner)='postgres'
  AND p.prosecdef AND p.provolatile='s' AND p.proacl::text='{postgres=X/postgres}'
  AND p.proconfig=ARRAY['search_path=""'])
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('private.wm_spreadsheet_review_cell_scope_v2(uuid,uuid,uuid,integer,uuid,uuid,text,jsonb)')
  AND md5(p.prosrc)='0da4b8eb9597b0686df97957ced7b03c' AND pg_get_userbyid(p.proowner)='postgres'
  AND NOT p.prosecdef AND p.proacl::text='{postgres=X/postgres}')
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.wm_spreadsheet_review_cell_check_v2(uuid,uuid,uuid,integer,uuid,uuid,text,jsonb)')
  AND md5(p.prosrc)='ff98c3bac2bd47fd9dc3f88ba0dd497a' AND pg_get_userbyid(p.proowner)='postgres'
  AND p.prosecdef AND p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}')
 OR to_regclass('private.wm_spreadsheet_review_cells_v2') IS NULL
 THEN RAISE EXCEPTION 'Doc import base contract differs; review exact deployed functions first'; END IF;
END $guard$;

-- Exactly one receipt for one verified source-row/column destination.
CREATE TABLE private.wm_spreadsheet_doc_receipts_v1 (
 actor_id uuid NOT NULL,workspace_id uuid NOT NULL,request_id uuid NOT NULL,
 row_ordinal integer NOT NULL CHECK(row_ordinal BETWEEN 0 AND 7999),
 source_row integer NOT NULL CHECK(source_row>0),column_id uuid NOT NULL,item_id uuid NOT NULL,
 input_digest text NOT NULL,receipt jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,workspace_id,request_id,row_ordinal,column_id),
 FOREIGN KEY(actor_id,workspace_id,request_id,column_id)
 REFERENCES private.wm_spreadsheet_review_columns_v2(actor_id,workspace_id,request_id,column_id)
);
ALTER TABLE private.wm_spreadsheet_doc_receipts_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_spreadsheet_doc_receipts_v1 FROM PUBLIC,anon,authenticated,service_role;

-- Only the native attachmentImage.fileKey changes; no text, formatting,
-- mentions, link attributes or other JSON content is replaced.
CREATE FUNCTION private.wm_spreadsheet_doc_remap_v1(p_node jsonb,p_keys jsonb,p_depth integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE children jsonb; key text;
BEGIN
 IF p_depth>40 OR jsonb_typeof(p_node) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Unsupported document structure' USING ERRCODE='22023'; END IF;
 IF p_node->>'type'='attachmentImage' THEN
  key:=p_node#>>'{attrs,fileKey}';
  IF key IS NULL OR NOT p_keys ? key THEN RAISE EXCEPTION 'Unmapped document image' USING ERRCODE='22023'; END IF;
  p_node:=jsonb_set(p_node,'{attrs,fileKey}',p_keys->key,false);
 END IF;
 IF p_node ? 'content' THEN
  IF jsonb_typeof(p_node->'content') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Unsupported document structure' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(private.wm_spreadsheet_doc_remap_v1(n,p_keys,p_depth+1) ORDER BY ord),'[]'::jsonb)
  INTO children FROM jsonb_array_elements(p_node->'content') WITH ORDINALITY x(n,ord);
  p_node:=jsonb_set(p_node,'{content}',children,false);
 END IF;
 RETURN p_node;
END $$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_doc_remap_v1(jsonb,jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;

-- Doc snapshots follow native editor/server bounds, not the ordinary
-- spreadsheet row digest limit. This helper accepts only an authoritative
-- native Doc row, with no caller-controlled content/hash input to its RPC.
CREATE FUNCTION private.wm_spreadsheet_doc_snapshot_digest_v2(p_doc private.wm_board_docs_v1)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE snapshot jsonb;
BEGIN
 IF p_doc.id IS NULL OR jsonb_typeof(p_doc.content) IS DISTINCT FROM 'object'
 OR p_doc.content->>'type' IS DISTINCT FROM 'doc' OR octet_length(p_doc.content::text)>1048576
 OR jsonb_typeof(p_doc.images) IS DISTINCT FROM 'object'
 OR (SELECT count(*) FROM jsonb_object_keys(p_doc.images))>60
 OR octet_length(p_doc.images::text)>16000 THEN
  RAISE EXCEPTION 'Invalid or oversized native Doc snapshot' USING ERRCODE='22023'; END IF;
 snapshot:=jsonb_build_object('boardId',p_doc.board_id,'itemId',p_doc.item_id,'columnId',p_doc.column_id,
  'docId',p_doc.id,'title',p_doc.title,'revision',p_doc.revision,'content',p_doc.content,'images',p_doc.images);
 RETURN encode(sha256(convert_to(snapshot::text,'UTF8')),'hex');
END $$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_doc_snapshot_digest_v2(private.wm_board_docs_v1) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_doc_source_digest_v2(
 p_workspace_id uuid,p_board_id uuid,p_item_id uuid,p_column_id uuid,p_doc_id uuid,p_revision integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); d private.wm_board_docs_v1%ROWTYPE;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
 OR p_board_id IS NULL OR p_item_id IS NULL OR p_column_id IS NULL OR p_doc_id IS NULL
 OR private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
  AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
  RAISE EXCEPTION 'Source Doc is no longer accessible' USING ERRCODE='42501'; END IF;
 SELECT x.* INTO d FROM private.wm_board_docs_v1 x JOIN public.work_board_item_values v ON v.value->>'doc'=x.id::text
 WHERE x.id=p_doc_id AND x.board_id=p_board_id AND x.item_id=p_item_id AND x.column_id=p_column_id
 AND v.item_id=p_item_id AND v.column_id=p_column_id;
 IF d.id IS NULL OR p_revision IS DISTINCT FROM d.revision THEN
  RAISE EXCEPTION 'Reviewed source Doc changed' USING ERRCODE='PT409'; END IF;
 RETURN jsonb_build_object('contract','wm-spreadsheet-doc-source-digest-v2','boardId',p_board_id,'itemId',p_item_id,
  'columnId',p_column_id,'docId',d.id,'title',d.title,'revision',d.revision,'snapshotDigest',private.wm_spreadsheet_doc_snapshot_digest_v2(d));
END $$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_doc_source_digest_v2(uuid,uuid,uuid,uuid,uuid,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_doc_source_digest_v2(uuid,uuid,uuid,uuid,uuid,integer) TO authenticated;

CREATE FUNCTION public.wm_spreadsheet_doc_copy_once_v2(
 p_workspace_id uuid,p_request_id uuid,p_board_id uuid,p_row_ordinal integer,p_source_row integer,
 p_item_id uuid,p_column_id uuid,p_source_digest text,p_expected_updated_at timestamptz,
 p_doc_id uuid,p_source jsonb,p_media jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
 prior private.wm_spreadsheet_doc_receipts_v1%ROWTYPE; board public.work_boards%ROWTYPE;
 source_doc private.wm_board_docs_v1%ROWTYPE; actual_doc private.wm_board_docs_v1%ROWTYPE;
 sb uuid; si uuid; sc uuid; sd uuid; src_revision integer; src_record jsonb; reviewed_payload jsonb;
 source_path text; target_path text; source_key text; target_key text; path_board uuid; path_item uuid;
 entry jsonb; keys jsonb:='{}'::jsonb; target_images jsonb:='{}'::jsonb; rewritten jsonb;
 source_object storage.objects%ROWTYPE; dest_object storage.objects%ROWTYPE;
 digest text; result jsonb; native_result jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
 OR p_request_id IS NULL OR p_board_id IS NULL OR p_item_id IS NULL OR p_column_id IS NULL
 OR private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Signed Doc import scope denied' USING ERRCODE='42501'; END IF;
 IF p_doc_id IS NULL OR p_expected_updated_at IS NULL OR p_row_ordinal IS NULL OR p_row_ordinal NOT BETWEEN 0 AND 7999
 OR p_source_row IS NULL OR p_source_row<1 OR p_source_digest IS NULL OR p_source_digest !~ '^[0-9a-f]{64}$'
 OR jsonb_typeof(p_source) IS DISTINCT FROM 'object' OR jsonb_typeof(p_source->'content') IS DISTINCT FROM 'object'
 OR p_source#>>'{content,type}' IS DISTINCT FROM 'doc' OR octet_length(p_source::text)>1100000
 OR jsonb_typeof(p_source->'images') IS DISTINCT FROM 'object'
 OR jsonb_typeof(p_media) IS DISTINCT FROM 'array' OR jsonb_array_length(p_media)>60 OR octet_length(p_media::text)>60000 THEN
  RAISE EXCEPTION 'Invalid reviewed Doc manifest' USING ERRCODE='22023'; END IF;
 sb:=(p_source->>'boardId')::uuid; si:=(p_source->>'itemId')::uuid; sc:=(p_source->>'columnId')::uuid;
 sd:=(p_source->>'docId')::uuid; src_revision:=(p_source->>'revision')::integer;
 IF sb IS NULL OR si IS NULL OR sc IS NULL OR sd IS NULL OR sb=p_board_id OR sd=p_doc_id OR src_revision IS NULL OR src_revision<1
 OR private.wm_board_typed_cell_v1(sb,si,sc,'doc','view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=sb AND b.workspace_id=p_workspace_id AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
  RAISE EXCEPTION 'Source Doc is no longer accessible' USING ERRCODE='42501'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0)) THEN
  RAISE EXCEPTION 'Doc import busy; reconcile before continuing' USING ERRCODE='PT409'; END IF;
 -- Native Doc save and ordinary CAS lock item before Board. NOWAIT prevents
 -- contention against group/Board lifecycle, source editing and Storage removal.
 PERFORM 1 FROM public.work_board_items i WHERE i.id IN (si,p_item_id) ORDER BY i.id FOR UPDATE NOWAIT;
 -- Same existing shared policy lock as native writes; settings/schema holds
 -- exclusive access and the canonical helper fails closed with PT409.
 PERFORM private.wm_status_policy_lock_v1(x.bid,false) FROM (SELECT DISTINCT bid FROM unnest(ARRAY[sb,p_board_id]) x(bid) ORDER BY bid) x;
 PERFORM 1 FROM public.work_boards b WHERE b.id IN (sb,p_board_id) ORDER BY b.id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_columns c WHERE c.id IN (sc,p_column_id) ORDER BY c.id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_item_values v WHERE (v.item_id=si AND v.column_id=sc) OR (v.item_id=p_item_id AND v.column_id=p_column_id)
 ORDER BY v.item_id,v.column_id FOR UPDATE NOWAIT;
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
 OR private.wm_board_typed_cell_v1(sb,si,sc,'doc','view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=sb AND b.workspace_id=p_workspace_id AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL)
 OR private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Signed Doc import access changed' USING ERRCODE='42501'; END IF;
 SELECT * INTO board FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL;
 IF board.id IS NULL OR NOT EXISTS(
  SELECT 1 FROM private.wm_spreadsheet_review_plans_v2 p
  JOIN private.wm_spreadsheet_review_rows_v2 r USING(actor_id,workspace_id,request_id)
  WHERE p.actor_id=actor AND p.workspace_id=p_workspace_id AND p.request_id=p_request_id
   AND p.board_id=p_board_id AND p.input_digest=p_source_digest
   AND r.ordinal=p_row_ordinal AND r.source_row=p_source_row)
 THEN RAISE EXCEPTION 'Original unified Doc review differs' USING ERRCODE='PT409'; END IF;
 src_record:=public.wm_board_doc_read_v1(sb,si,sc)->'doc';
 SELECT * INTO source_doc FROM private.wm_board_docs_v1 d WHERE d.id=sd AND d.board_id=sb AND d.item_id=si AND d.column_id=sc FOR SHARE NOWAIT;
 IF source_doc.id IS NULL OR src_record->>'id' IS DISTINCT FROM sd::text OR source_doc.revision<>src_revision
 OR source_doc.title IS DISTINCT FROM p_source->>'title' OR source_doc.content IS DISTINCT FROM p_source->'content'
 OR source_doc.images IS DISTINCT FROM p_source->'images' THEN
  RAISE EXCEPTION 'Reviewed source Doc changed' USING ERRCODE='PT409'; END IF;
 -- The source payload contains immutable original identities and exact server
 -- snapshot digest, plus reviewed source image byte proofs (not target paths).
 reviewed_payload:=jsonb_build_object('contract','wm-spreadsheet-doc-source-v2',
  'source',jsonb_build_object('boardId',sb,'itemId',si,'columnId',sc,'docId',sd,'title',source_doc.title,'revision',source_doc.revision),
  'snapshotDigest',private.wm_spreadsheet_doc_snapshot_digest_v2(source_doc),
  'images',coalesce((SELECT jsonb_agg(value-'targetKey' ORDER BY value->>'sourceKey') FROM jsonb_array_elements(p_media)),'[]'::jsonb));
 IF private.wm_spreadsheet_review_cell_scope_v2(p_workspace_id,p_request_id,p_board_id,p_row_ordinal,p_item_id,p_column_id,'doc',reviewed_payload) IS DISTINCT FROM actor
 THEN RAISE EXCEPTION 'Unified Doc cell scope denied' USING ERRCODE='42501'; END IF;
 IF jsonb_array_length(p_media)<>(SELECT count(*) FROM jsonb_object_keys(source_doc.images)) THEN
  RAISE EXCEPTION 'Incomplete reviewed image manifest' USING ERRCODE='22023'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(p_media) ORDER BY value->>'sourceKey' LOOP
  source_key:=entry->>'sourceKey';target_key:=entry->>'targetKey';source_path:=source_doc.images->>source_key;
  IF source_path IS NULL OR source_key IS NULL OR source_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
   OR target_key IS NULL OR target_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
   OR source_doc.images ? target_key OR keys ? source_key OR target_images ? target_key
   OR source_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/doc-[0-9a-f-]{36}-[0-9a-f-]{36}$'
   OR right(source_path,36)<>source_key OR entry->>'sha256' IS NULL OR entry->>'sha256' !~ '^[0-9a-f]{64}$'
   OR coalesce(entry->>'sizeBytes','') !~ '^[0-9]{1,8}$' OR (entry->>'sizeBytes')::bigint NOT BETWEEN 1 AND 20971520
   OR coalesce(entry->>'mimeType','') NOT IN ('image/png','image/jpeg','image/webp','image/gif') THEN
   RAISE EXCEPTION 'Invalid reviewed image identity' USING ERRCODE='22023'; END IF;
  path_board:=split_part(source_path,'/',1)::uuid;path_item:=split_part(source_path,'/',2)::uuid;
  IF public.work_board_access(path_board,'view') IS DISTINCT FROM true
   OR NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=path_board AND b.workspace_id=p_workspace_id AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL)
   OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=path_item AND i.board_id=path_board) THEN
   RAISE EXCEPTION 'Source image access denied' USING ERRCODE='42501'; END IF;
  target_path:=p_board_id::text||'/'||p_item_id::text||'/doc-'||p_column_id::text||'-'||target_key;
  SELECT * INTO source_object FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=source_path FOR SHARE NOWAIT;
  SELECT * INTO dest_object FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=target_path FOR SHARE NOWAIT;
  -- Storage metadata is not a byte hash. The signed client must read back
  -- both actual objects and verify exact bytes before invoking this receipt.
  IF source_object.id IS NULL OR dest_object.id IS NULL OR source_object.id=dest_object.id
   OR dest_object.owner_id IS DISTINCT FROM actor::text
   OR source_object.metadata->>'size' IS DISTINCT FROM entry->>'sizeBytes' OR dest_object.metadata->>'size' IS DISTINCT FROM entry->>'sizeBytes' THEN
   RAISE EXCEPTION 'Reviewed image objects differ or are unavailable' USING ERRCODE='PT409'; END IF;
  keys:=keys||jsonb_build_object(source_key,target_key);
  target_images:=target_images||jsonb_build_object(target_key,target_path);
 END LOOP;
 -- Exact native attachment nodes; no orphan manifest entries or duplicates.
 IF EXISTS(WITH RECURSIVE nodes(n,depth) AS (
  SELECT source_doc.content,0 UNION ALL SELECT x.value,d.depth+1 FROM nodes d
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(d.n->'content')='array' THEN d.n->'content' ELSE '[]'::jsonb END) x
  WHERE d.depth<41)
  SELECT 1 FROM (SELECT n#>>'{attrs,fileKey}' k,count(*) c FROM nodes WHERE n->>'type'='attachmentImage' GROUP BY 1) q
  WHERE q.k IS NULL OR q.c<>1 OR NOT keys ? q.k)
 OR (SELECT count(*) FROM jsonb_object_keys(keys))<>(WITH RECURSIVE nodes(n,depth) AS (
  SELECT source_doc.content,0 UNION ALL SELECT x.value,d.depth+1 FROM nodes d
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(d.n->'content')='array' THEN d.n->'content' ELSE '[]'::jsonb END) x
  WHERE d.depth<41) SELECT count(*) FROM nodes WHERE n->>'type'='attachmentImage') THEN
  RAISE EXCEPTION 'Source Doc image references do not match its manifest' USING ERRCODE='22023'; END IF;
 rewritten:=private.wm_spreadsheet_doc_remap_v1(source_doc.content,keys,0);
 digest:=encode(sha256(convert_to(jsonb_build_array(p_source_digest,p_expected_updated_at,p_source_row,p_doc_id,p_source,p_media)::text,'UTF8')),'hex');
 SELECT * INTO prior FROM private.wm_spreadsheet_doc_receipts_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.row_ordinal=p_row_ordinal AND r.column_id=p_column_id FOR UPDATE;
 SELECT * INTO actual_doc FROM private.wm_board_docs_v1 d WHERE d.id=p_doc_id FOR UPDATE NOWAIT;
 IF prior.receipt IS NOT NULL THEN
  IF prior.input_digest IS DISTINCT FROM digest OR prior.item_id<>p_item_id OR actual_doc.id IS NULL OR actual_doc.revision<>1
   OR actual_doc.board_id<>p_board_id OR actual_doc.item_id<>p_item_id OR actual_doc.column_id<>p_column_id
   OR actual_doc.title IS DISTINCT FROM source_doc.title OR actual_doc.content IS DISTINCT FROM rewritten OR actual_doc.images IS DISTINCT FROM target_images
   OR NOT EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id AND v.value=jsonb_build_object('doc',p_doc_id,'title',source_doc.title)) THEN
   RAISE EXCEPTION 'Doc receipt conflicts with current destination' USING ERRCODE='PT409'; END IF;
  RETURN prior.receipt;
 END IF;
 IF board.updated_at IS DISTINCT FROM p_expected_updated_at OR actual_doc.id IS NOT NULL
 OR EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id AND v.value IS NOT NULL AND v.value<>'null'::jsonb) THEN
  RAISE EXCEPTION 'Board or destination Doc changed; reconcile before writing' USING ERRCODE='PT409'; END IF;
 native_result:=public.wm_board_doc_save_v1(p_board_id,p_item_id,p_column_id,p_doc_id,0,source_doc.title,rewritten,target_images);
 IF native_result->>'docId' IS DISTINCT FROM p_doc_id::text OR native_result->>'revision' IS DISTINCT FROM '1'
 OR NOT EXISTS(SELECT 1 FROM private.wm_board_docs_v1 d WHERE d.id=p_doc_id AND d.board_id=p_board_id AND d.item_id=p_item_id AND d.column_id=p_column_id AND d.revision=1 AND d.content=rewritten AND d.images=target_images AND d.title=source_doc.title)
 OR NOT EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id AND v.value=jsonb_build_object('doc',p_doc_id,'title',source_doc.title)) THEN
  RAISE EXCEPTION 'Native Doc save receipt differs' USING ERRCODE='PT409'; END IF;
 result:=jsonb_build_object('contract','wm-spreadsheet-doc-copy-v2','boardId',p_board_id,'requestId',p_request_id,'ordinal',p_row_ordinal,'sourceRow',p_source_row,
 'itemId',p_item_id,'columnId',p_column_id,'docId',p_doc_id,'revision',1,'title',source_doc.title,'images',target_images,
 'updatedAt',(SELECT b.updated_at FROM public.work_boards b WHERE b.id=p_board_id));
 INSERT INTO private.wm_spreadsheet_doc_receipts_v1(actor_id,workspace_id,request_id,row_ordinal,source_row,column_id,item_id,input_digest,receipt)
 VALUES(actor,p_workspace_id,p_request_id,p_row_ordinal,p_source_row,p_column_id,p_item_id,digest,result);
 RETURN result;
EXCEPTION WHEN lock_not_available OR serialization_failure THEN
 RAISE EXCEPTION 'Doc import busy; reconcile before continuing' USING ERRCODE='PT409';
END $$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_doc_copy_once_v2(uuid,uuid,uuid,integer,integer,uuid,uuid,text,timestamptz,uuid,jsonb,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_doc_copy_once_v2(uuid,uuid,uuid,integer,integer,uuid,uuid,text,timestamptz,uuid,jsonb,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
