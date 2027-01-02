-- 01D5 typed import foundations. DISPOSABLE ONLY; tested creator first.
BEGIN;
DO $guard$
DECLARE d record; p record;
BEGIN
 FOR d IN SELECT * FROM (VALUES
 ('public.wm_spreadsheet_review_create_once_v2(uuid,uuid,uuid,text,text,text,jsonb)','bbdc354605520b95a78e2ae854ec40d3','{postgres=X/postgres,authenticated=X/postgres}',true),
 ('private.wm_spreadsheet_review_native_create_v2(uuid,uuid,uuid,text,text,text,jsonb,jsonb,text)','f771aa8ee485fb7e795091338b3a31e2','{postgres=X/postgres}',false),
 ('private.wm_spreadsheet_hierarchy_create_core_v2(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb,text)','e5bd0e279f0445e61da15fe5af7f0d3a','{postgres=X/postgres}',false),
 ('private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)','56204b3195e62c0ad5d40317d3341b58','{postgres=X/postgres}',false),
 ('public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)','42aaba0e36faec4b46ef94c03896a22a','{postgres=X/postgres,authenticated=X/postgres}',true),
 ('public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)','3d097286b1bb836b4205a3d0ef9e5ad7','{postgres=X/postgres,authenticated=X/postgres}',true),
 ('private.wm_board_typed_cell_v1(uuid,uuid,uuid,text,text)','9239c66ba684aca0173c882c728ae0e2','{postgres=X/postgres}',true)
 ) q(sig,body,acl,definer) LOOP
 SELECT prosrc,proowner,proacl,prosecdef INTO p FROM pg_proc WHERE oid=to_regprocedure(d.sig);
 IF NOT FOUND OR (CASE WHEN d.sig='private.wm_board_typed_cell_v1(uuid,uuid,uuid,text,text)' THEN md5(replace(p.prosrc,chr(13)||chr(10),chr(10))) ELSE md5(p.prosrc) END) IS DISTINCT FROM d.body OR pg_get_userbyid(p.proowner)<>'postgres'
 OR p.proacl::text IS DISTINCT FROM d.acl OR p.prosecdef IS DISTINCT FROM d.definer
 THEN RAISE EXCEPTION 'Exact shared typed scope prerequisite differs: %',d.sig; END IF;
 END LOOP;
END $guard$;
-- Proof of validated flat batches. No duplicated row IDs: original batch_key
-- FK and immutable createdItemIds are the only physical row identity source.
CREATE TABLE private.wm_spreadsheet_review_flat_batches_v2(
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL,
 first_ordinal integer NOT NULL CHECK(first_ordinal BETWEEN 0 AND 7999), batch_size integer NOT NULL CHECK(batch_size BETWEEN 1 AND 200),
 batch_key text NOT NULL, input_digest text NOT NULL, revision_after timestamptz NOT NULL,
 PRIMARY KEY(actor_id,workspace_id,request_id,first_ordinal), UNIQUE(actor_id,workspace_id,request_id,batch_key),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_review_plans_v2(actor_id,workspace_id,request_id),
 FOREIGN KEY(actor_id,workspace_id,request_id,batch_key) REFERENCES private.wm_spreadsheet_board_batches(actor_id,workspace_id,request_id,batch_key)
);
CREATE TABLE private.wm_spreadsheet_review_ready_v2(
 actor_id uuid NOT NULL,workspace_id uuid NOT NULL,request_id uuid NOT NULL,
 row_count integer NOT NULL CHECK(row_count BETWEEN 1 AND 8000),batch_count integer NOT NULL CHECK(batch_count BETWEEN 1 AND 8000),
 ready_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,workspace_id,request_id),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_review_plans_v2(actor_id,workspace_id,request_id)
);
ALTER TABLE private.wm_spreadsheet_review_flat_batches_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_spreadsheet_review_ready_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_spreadsheet_review_flat_batches_v2,private.wm_spreadsheet_review_ready_v2 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.wm_spreadsheet_review_actor_v2(w uuid,r uuid,b uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_attachment_scope(w,r,b);
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.wm_spreadsheet_review_plans_v2 p WHERE p.actor_id=a AND p.workspace_id=w AND p.request_id=r AND p.board_id=b)
 THEN RAISE EXCEPTION 'Unified reviewed import denied' USING ERRCODE='42501'; END IF;
 RETURN a;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_actor_v2(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Exact flat scalar row proof. Whole-board locks once per bounded batch, same
-- order as already qualified hierarchy writer. No special value in native mapping.
CREATE FUNCTION public.wm_spreadsheet_review_flat_batch_once_v2(
 p_workspace_id uuid,p_request_id uuid,p_board_id uuid,p_expected_updated_at timestamptz,p_payload jsonb,p_sources jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_actor_v2(p_workspace_id,p_request_id,p_board_id);
 plan private.wm_spreadsheet_review_plans_v2%ROWTYPE; prior private.wm_spreadsheet_review_flat_batches_v2%ROWTYPE;
 expected private.wm_spreadsheet_review_rows_v2%ROWTYPE; first_ord integer;n integer;i integer; completed integer; all_rows integer;
 group_id uuid; expected_maps jsonb; label text; key_digest text; input_hash text; result jsonb; revision timestamptz;
BEGIN
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(a,p_workspace_id,p_request_id);
 SELECT * INTO STRICT plan FROM private.wm_spreadsheet_review_plans_v2 p WHERE p.actor_id=a AND p.workspace_id=p_workspace_id AND p.request_id=p_request_id;
 IF plan.receipt->'hierarchy' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Use exact hierarchy batch writer' USING ERRCODE='22023'; END IF;
 IF p_expected_updated_at IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR p_payload->>'contract' IS DISTINCT FROM 'm143-v2' OR p_payload->'matches'->>'behavior' IS DISTINCT FROM 'add-new'
 OR jsonb_typeof(p_payload->'attachmentRowStart') IS DISTINCT FROM 'number' OR coalesce(p_payload->>'attachmentRowStart','') !~ '^[0-9]{1,4}$'
 OR jsonb_typeof(p_payload->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'rows') NOT BETWEEN 1 AND 200
 OR jsonb_typeof(p_sources) IS DISTINCT FROM 'array' OR jsonb_array_length(p_sources)<>jsonb_array_length(p_payload->'rows')
 OR p_payload->'newColumns' IS DISTINCT FROM '[]'::jsonb OR octet_length(p_payload::text)>262144
 THEN RAISE EXCEPTION 'Invalid reviewed flat batch' USING ERRCODE='22023'; END IF;
 first_ord:=(p_payload->>'attachmentRowStart')::integer;n:=jsonb_array_length(p_payload->'rows');
 key_digest:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array(p_expected_updated_at,p_payload));
 input_hash:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array(p_expected_updated_at,p_payload,p_sources));
 SELECT * INTO prior FROM private.wm_spreadsheet_review_flat_batches_v2 f WHERE f.actor_id=a AND f.workspace_id=p_workspace_id AND f.request_id=p_request_id AND f.first_ordinal=first_ord;
 IF FOUND THEN
 IF prior.input_digest IS DISTINCT FROM input_hash OR prior.batch_key IS DISTINCT FROM key_digest THEN RAISE EXCEPTION 'Reviewed flat receipt differs' USING ERRCODE='PT409'; END IF;
 SELECT receipt INTO STRICT result FROM private.wm_spreadsheet_board_batches x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.batch_key=key_digest;
 RETURN result; END IF;
 IF EXISTS(SELECT 1 FROM private.wm_spreadsheet_review_ready_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id)
 THEN RAISE EXCEPTION 'Reviewed rows already complete' USING ERRCODE='PT409'; END IF;
 SELECT coalesce(sum(f.batch_size),0) INTO completed FROM private.wm_spreadsheet_review_flat_batches_v2 f WHERE f.actor_id=a AND f.workspace_id=p_workspace_id AND f.request_id=p_request_id;
 SELECT count(*) INTO all_rows FROM private.wm_spreadsheet_review_rows_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id;
 IF first_ord<>completed OR completed+n>all_rows OR (SELECT count(*) FROM private.wm_spreadsheet_board_batches x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id)
 <> (SELECT count(*) FROM private.wm_spreadsheet_review_flat_batches_v2 f WHERE f.actor_id=a AND f.workspace_id=p_workspace_id AND f.request_id=p_request_id)
 THEN RAISE EXCEPTION 'Reviewed flat row sequence differs' USING ERRCODE='PT409'; END IF;
 SELECT f.revision_after INTO revision FROM private.wm_spreadsheet_review_flat_batches_v2 f WHERE f.actor_id=a AND f.workspace_id=p_workspace_id AND f.request_id=p_request_id ORDER BY f.first_ordinal DESC LIMIT 1;
 IF revision IS NULL THEN revision:=(plan.receipt->>'updatedAt')::timestamptz; END IF;
 IF revision IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Reviewed Board revision differs' USING ERRCODE='PT409'; END IF;
 group_id:=(plan.receipt->'groups'->0->>'groupId')::uuid;
 IF p_payload->'group' IS DISTINCT FROM jsonb_build_object('action','existing','groupId',group_id)
 THEN RAISE EXCEPTION 'Reviewed flat group changed' USING ERRCODE='PT409'; END IF;
 FOR i IN 0..n-1 LOOP
  SELECT * INTO expected FROM private.wm_spreadsheet_review_rows_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.ordinal=first_ord+i;
  IF NOT FOUND OR p_sources->i IS DISTINCT FROM jsonb_build_object('ordinal',expected.ordinal,'sourceRow',expected.source_row)
  OR private.wm_spreadsheet_hierarchy_digest_v1(p_payload->'rows'->i) IS DISTINCT FROM expected.payload_digest
  OR jsonb_typeof(p_payload->'rows'->i->'values') IS DISTINCT FROM 'object'
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload->'rows'->i) q WHERE q NOT IN ('title','values'))
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload->'rows'->i->'values') q WHERE NOT EXISTS(
   SELECT 1 FROM private.wm_spreadsheet_review_columns_v2 c WHERE c.actor_id=a AND c.workspace_id=p_workspace_id AND c.request_id=p_request_id
   AND c.name=q AND c.data_type NOT IN ('files','doc','connect','formula')))
  THEN RAISE EXCEPTION 'Reviewed flat row payload or identity differs' USING ERRCODE='PT409'; END IF;
 END LOOP;
 PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 IF NOT pg_try_advisory_xact_lock(hashtextextended(p_board_id::text,0)) THEN RAISE EXCEPTION 'Board import busy' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id AND updated_at=p_expected_updated_at FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'Board revision changed' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE board_id=p_board_id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_columns WHERE board_id=p_board_id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_items WHERE board_id=p_board_id AND archived_at IS NULL ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id WHERE x.board_id=p_board_id AND x.archived_at IS NULL ORDER BY v.item_id,v.column_id FOR UPDATE OF v NOWAIT;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR SHARE NOWAIT;
 IF private.wm_spreadsheet_review_actor_v2(p_workspace_id,p_request_id,p_board_id) IS DISTINCT FROM a
 OR (SELECT count(*) FROM public.work_board_groups g WHERE g.board_id=p_board_id)<>1
 OR NOT EXISTS(SELECT 1 FROM public.work_board_groups g WHERE g.id=group_id AND g.board_id=p_board_id AND g.position=0 AND g.title=plan.receipt->'groups'->0->>'name' AND NOT private.wm_r143c_hidden_v1(g.id))
 OR (SELECT count(*) FROM public.work_board_items x WHERE x.board_id=p_board_id)<>completed
 OR (SELECT count(*) FROM public.work_board_columns x WHERE x.board_id=p_board_id)<>jsonb_array_length(plan.receipt->'columns')
 OR EXISTS(SELECT 1 FROM private.wm_spreadsheet_review_columns_v2 c WHERE c.actor_id=a AND c.workspace_id=p_workspace_id AND c.request_id=p_request_id
  AND NOT EXISTS(SELECT 1 FROM public.work_board_columns x WHERE x.id=c.column_id AND x.board_id=p_board_id AND x.position=c.position AND x.name=c.name AND x.data_type=c.data_type
    AND x.column_key=c.column_key AND x.system_key IS NULL AND x.visible AND private.wm_spreadsheet_hierarchy_digest_v1(x.config)=c.config_digest))
 THEN RAISE EXCEPTION 'Reviewed flat native schema or groups changed' USING ERRCODE='PT409'; END IF;
 SELECT s.primary_label INTO label FROM public.wm_board_ui_settings s WHERE s.board_id=p_board_id AND s.revision=1 FOR SHARE NOWAIT;
 IF label IS NULL THEN RAISE EXCEPTION 'Reviewed primary label changed' USING ERRCODE='PT409'; END IF;
 SELECT jsonb_build_array(jsonb_build_object('source',label,'action','item'))||coalesce(jsonb_agg(jsonb_build_object('source',c.name,'action','existing','columnId',c.column_id) ORDER BY c.position),'[]') INTO expected_maps
 FROM private.wm_spreadsheet_review_columns_v2 c WHERE c.actor_id=a AND c.workspace_id=p_workspace_id AND c.request_id=p_request_id AND c.data_type NOT IN ('files','doc','connect','formula');
 IF p_payload->'mappings' IS DISTINCT FROM expected_maps THEN RAISE EXCEPTION 'Reviewed scalar mappings differ' USING ERRCODE='PT409'; END IF;
 result:=public.wm_spreadsheet_board_batch_once(p_request_id,p_workspace_id,p_board_id,p_expected_updated_at,p_payload);
 IF jsonb_typeof(result->'createdItemIds') IS DISTINCT FROM 'array' OR jsonb_array_length(result->'createdItemIds')<>n
 OR (result->>'attachmentRowStart')::integer<>first_ord OR (result->>'created')::integer<>n
 THEN RAISE EXCEPTION 'Original identified receipt differs' USING ERRCODE='PT409'; END IF;
 SELECT updated_at INTO STRICT revision FROM public.work_boards WHERE id=p_board_id;
 INSERT INTO private.wm_spreadsheet_review_flat_batches_v2 VALUES(a,p_workspace_id,p_request_id,first_ord,n,key_digest,input_hash,revision);
 RETURN result;
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Reviewed flat batch busy' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_review_flat_batch_once_v2(uuid,uuid,uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_review_flat_batch_once_v2(uuid,uuid,uuid,timestamptz,jsonb,jsonb) TO authenticated;

-- Once-only signed readiness. Heavy reconciliation only on this explicit gate,
-- not each special cell. Batch receipts remain authoritative; no new row IDs.
CREATE FUNCTION public.wm_spreadsheet_review_complete_rows_v2(p_workspace_id uuid,p_request_id uuid,p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_actor_v2(p_workspace_id,p_request_id,p_board_id);
 plan private.wm_spreadsheet_review_plans_v2%ROWTYPE; ready private.wm_spreadsheet_review_ready_v2%ROWTYPE;
 actual jsonb; n integer; batches integer; h private.wm_spreadsheet_hierarchy_plans_v1%ROWTYPE;
BEGIN
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(a,p_workspace_id,p_request_id);
 SELECT * INTO STRICT plan FROM private.wm_spreadsheet_review_plans_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id;
 SELECT count(*) INTO batches FROM private.wm_spreadsheet_board_batches x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id;
 SELECT * INTO ready FROM private.wm_spreadsheet_review_ready_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id;
 IF FOUND THEN
 IF ready.batch_count<>batches THEN RAISE EXCEPTION 'Original row receipts changed' USING ERRCODE='PT409'; END IF;
 RETURN jsonb_build_object('contract','wm-spreadsheet-review-rows-ready-v2','rowCount',ready.row_count,'batchCount',ready.batch_count); END IF;
 -- Hold the same native policy and Board/item/group locks through one readiness
 -- snapshot. NOWAIT avoids waiting against ordinary item-first CAS.
 PERFORM private.wm_status_policy_lock_v1(p_board_id,false);
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.work_board_groups WHERE board_id=p_board_id ORDER BY id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.work_board_items WHERE board_id=p_board_id ORDER BY id FOR SHARE NOWAIT;
 PERFORM 1 FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.board_id=p_board_id ORDER BY s.id FOR SHARE OF s NOWAIT;
 IF private.wm_spreadsheet_review_actor_v2(p_workspace_id,p_request_id,p_board_id) IS DISTINCT FROM a THEN RAISE EXCEPTION 'Reviewed row scope changed' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO n FROM private.wm_spreadsheet_review_rows_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id;
 actual:=public.wm_spreadsheet_attachment_rows_v1(p_workspace_id,p_request_id,p_board_id)->'rows';
 IF jsonb_array_length(actual)<>n OR (SELECT count(*) FROM public.work_board_items x WHERE x.board_id=p_board_id)<>n
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(actual) q WHERE NOT EXISTS(
 SELECT 1 FROM public.work_board_items i WHERE i.id=(q->>'itemId')::uuid AND i.board_id=p_board_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)))
 THEN RAISE EXCEPTION 'Reviewed parent identities incomplete' USING ERRCODE='PT409'; END IF;
 SELECT * INTO h FROM private.wm_spreadsheet_hierarchy_plans_v1 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id;
 IF plan.receipt->'hierarchy' IS DISTINCT FROM 'null'::jsonb THEN
  IF h.board_id IS DISTINCT FROM p_board_id OR h.parent_count<>n
  OR (SELECT count(*) FROM private.wm_spreadsheet_hierarchy_parent_batches_v1 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id)<>batches
  OR EXISTS(SELECT 1 FROM private.wm_spreadsheet_hierarchy_rows_v1 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.resolved_id IS NULL)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(actual) q WHERE NOT EXISTS(SELECT 1 FROM private.wm_spreadsheet_hierarchy_rows_v1 x
    JOIN private.wm_spreadsheet_review_rows_v2 y ON y.actor_id=x.actor_id AND y.workspace_id=x.workspace_id AND y.request_id=x.request_id AND y.ordinal=x.ordinal AND y.source_row=x.source_row AND y.payload_digest=x.payload_digest
    WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.kind='parent' AND x.ordinal=(q->>'ordinal')::integer AND x.resolved_id=(q->>'itemId')::uuid))
  OR (SELECT count(*) FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.board_id=p_board_id)<>h.child_count
  OR EXISTS(SELECT 1 FROM private.wm_spreadsheet_hierarchy_rows_v1 x JOIN private.wm_spreadsheet_hierarchy_rows_v1 p ON p.actor_id=x.actor_id AND p.workspace_id=x.workspace_id AND p.request_id=x.request_id AND p.source_id=x.parent_source_id
   WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.kind='child' AND NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 s WHERE s.id=x.resolved_id AND s.parent_id=p.resolved_id AND s.archived_at IS NULL))
  THEN RAISE EXCEPTION 'Reviewed hierarchy rows incomplete' USING ERRCODE='PT409'; END IF;
 ELSE
  IF h.board_id IS NOT NULL OR (SELECT coalesce(sum(f.batch_size),0) FROM private.wm_spreadsheet_review_flat_batches_v2 f WHERE f.actor_id=a AND f.workspace_id=p_workspace_id AND f.request_id=p_request_id)<>n
  OR (SELECT count(*) FROM private.wm_spreadsheet_review_flat_batches_v2 f WHERE f.actor_id=a AND f.workspace_id=p_workspace_id AND f.request_id=p_request_id)<>batches
  THEN RAISE EXCEPTION 'Reviewed flat proof incomplete' USING ERRCODE='PT409'; END IF;
 END IF;
 INSERT INTO private.wm_spreadsheet_review_ready_v2(actor_id,workspace_id,request_id,row_count,batch_count) VALUES(a,p_workspace_id,p_request_id,n,batches);
 RETURN jsonb_build_object('contract','wm-spreadsheet-review-rows-ready-v2','rowCount',n,'batchCount',batches);
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Reviewed row completion busy' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_review_complete_rows_v2(uuid,uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_review_complete_rows_v2(uuid,uuid,uuid) TO authenticated;

CREATE FUNCTION private.wm_spreadsheet_review_column_scope_v2(w uuid,r uuid,b uuid,c uuid,t text) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_actor_v2(w,r,b); ready integer;
BEGIN
 SELECT p.batch_count INTO ready FROM private.wm_spreadsheet_review_ready_v2 p WHERE p.actor_id=a AND p.workspace_id=w AND p.request_id=r;
 IF ready IS NULL THEN RAISE EXCEPTION 'Reviewed rows not complete' USING ERRCODE='PT409'; END IF;
 -- Once ready, immutable original reviewed parent receipts remain authoritative.
 -- Ordinary later Board additions cannot expand the reviewed ordinal/column scope.
 IF t NOT IN ('formula','connect','doc','files') OR NOT EXISTS(SELECT 1 FROM private.wm_spreadsheet_review_columns_v2 x
 JOIN public.work_board_columns y ON y.id=x.column_id AND y.board_id=b AND y.position=x.position AND y.name=x.name AND y.data_type=x.data_type AND y.column_key=x.column_key AND y.system_key IS NULL AND y.visible
 WHERE x.actor_id=a AND x.workspace_id=w AND x.request_id=r AND x.column_id=c AND x.data_type=t AND left(x.column_key,7)='custom_')
 OR private.wm_board_typed_cell_v1(b,NULL,c,t,'edit') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Exact reviewed native typed column unavailable' USING ERRCODE='42501'; END IF;
 RETURN a;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_column_scope_v2(uuid,uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.wm_spreadsheet_review_cell_scope_v2(w uuid,r uuid,b uuid,ordinal integer,item_id uuid,column_id uuid,expected_type text,reviewed_payload jsonb) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_column_scope_v2(w,r,b,column_id,expected_type); mapped uuid; first_ord integer; ids jsonb;
BEGIN
 IF ordinal IS NULL OR ordinal NOT BETWEEN 0 AND 7999 OR expected_type NOT IN ('doc','files','connect')
 OR reviewed_payload IS NULL OR octet_length(reviewed_payload::text)>262144
 THEN RAISE EXCEPTION 'Invalid reviewed typed cell' USING ERRCODE='22023'; END IF;
 -- Indexed predecessor lookup on the exact reviewed scope, no scanning
 -- all batches. Physical IDs come from the original native receipt.
 SELECT f.first_ordinal,x.receipt->'createdItemIds' INTO first_ord,ids
 FROM private.wm_spreadsheet_review_flat_batches_v2 f JOIN private.wm_spreadsheet_board_batches x
 ON x.actor_id=f.actor_id AND x.workspace_id=f.workspace_id AND x.request_id=f.request_id AND x.batch_key=f.batch_key
 WHERE f.actor_id=a AND f.workspace_id=w AND f.request_id=r AND f.first_ordinal<=wm_spreadsheet_review_cell_scope_v2.ordinal
 ORDER BY f.first_ordinal DESC LIMIT 1;
 IF NOT FOUND THEN
  SELECT h.ordinal,h.receipt->'createdItemIds' INTO first_ord,ids FROM private.wm_spreadsheet_hierarchy_parent_batches_v1 h
  WHERE h.actor_id=a AND h.workspace_id=w AND h.request_id=r AND h.ordinal<=wm_spreadsheet_review_cell_scope_v2.ordinal
  ORDER BY h.ordinal DESC LIMIT 1;
 END IF;
 IF first_ord IS NOT NULL AND jsonb_typeof(ids)='array' AND ordinal-first_ord BETWEEN 0 AND jsonb_array_length(ids)-1 THEN
  mapped:=(ids->>(ordinal-first_ord))::uuid;
 END IF;
 IF mapped IS DISTINCT FROM item_id OR private.wm_board_typed_cell_v1(b,item_id,column_id,expected_type,'edit') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM private.wm_spreadsheet_review_cells_v2 x JOIN private.wm_spreadsheet_review_columns_v2 c ON c.actor_id=x.actor_id AND c.workspace_id=x.workspace_id AND c.request_id=x.request_id AND c.position=x.position
 WHERE x.actor_id=a AND x.workspace_id=w AND x.request_id=r AND x.ordinal=wm_spreadsheet_review_cell_scope_v2.ordinal AND c.column_id=wm_spreadsheet_review_cell_scope_v2.column_id AND x.action='explicit' AND x.payload_digest=private.wm_spreadsheet_hierarchy_digest_v1(reviewed_payload))
 THEN RAISE EXCEPTION 'Reviewed typed cell identity or payload denied' USING ERRCODE='42501'; END IF;
 RETURN a;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_cell_scope_v2(uuid,uuid,uuid,integer,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.wm_spreadsheet_review_cell_check_v2(p_workspace_id uuid,p_request_id uuid,p_board_id uuid,p_ordinal integer,p_item_id uuid,p_column_id uuid,p_expected_type text,p_reviewed_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_cell_scope_v2(p_workspace_id,p_request_id,p_board_id,p_ordinal,p_item_id,p_column_id,p_expected_type,p_reviewed_payload); physical integer;
BEGIN
 SELECT x.source_row INTO STRICT physical FROM private.wm_spreadsheet_review_rows_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.ordinal=p_ordinal;
 RETURN jsonb_build_object('contract','wm-spreadsheet-review-cell-check-v2','sourceRow',physical,'ordinal',p_ordinal,'itemId',p_item_id,'columnId',p_column_id);
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_review_cell_check_v2(uuid,uuid,uuid,integer,uuid,uuid,text,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_review_cell_check_v2(uuid,uuid,uuid,integer,uuid,uuid,text,jsonb) TO authenticated;
COMMIT;
