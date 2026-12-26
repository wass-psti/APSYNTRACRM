-- M10E: extend ordinary Board Updates to 46,000 Unicode code points with a fixed
-- highlight palette. Existing access grants, search paths, node/depth/file bounds,
-- signed write identities, and scheduler semantics remain unchanged.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
DO $guard$
DECLARE row record; routine regprocedure; source text; updated text;
BEGIN
 FOR row IN SELECT * FROM (VALUES
 ('public.wm_board_item_update_post_files_v1(uuid,uuid,text,jsonb,uuid,jsonb)','a6b3fc5adea6c4569b8d0808c7f77892','a441d17300fbc7fe869868f6eb2835e7'),
 ('private.wm_board_schedule_body_v1(text,jsonb)','1aec2e95cd3369648af8787dce404d2f','5ebefa0ac1ba3b17fe89e6561ba3cf65'),
 ('public.wm_board_update_manage_v1(uuid,uuid,bigint,text,timestamp with time zone,text,jsonb,boolean)','09a70c4025ed0b5d458103fcaafed86c','f8894ffc91e1fc6ac66c835028cf8c4f'),
 ('public.wm_board_update_post_mentions_v1(uuid,uuid,uuid,text,jsonb,jsonb,uuid[])','8e465b237feadbcf44c41eb68f1524c1','99f87ae1339eca4a5b8956cf7cbc3da6'),
 ('public.wm_board_update_reply_post_v1(uuid,uuid,bigint,uuid,text)','ee4bc2a8032488b7ed978eb09f6a717f','1583a6138c6e33e4672ff35541df9d5b'),
 ('public.wm_board_update_reply_rich_v1(uuid,uuid,bigint,uuid,text,jsonb,jsonb,uuid[],uuid[])','c2b1881b086a61b67b99ad30f7a44a77','039a05c0c69400b81ab734d9315adc1c'),
 ('private.wm_board_update_rich_body_v1(jsonb)','893323236ee87843249df7ca92223983','12d1054db4c246ec995300f90156fedc'),
 ('private.wm_board_update_rich_node_v1(jsonb,integer)','90191dae79f1272d4f38b2096c97fde9','87e932a68fe9cd59b9367a075653a249'),
 ('public.wm_r142_item_update_post_v1(uuid,uuid,text)','4c0eae73709121dc95024cfd501ff0e6','47e168b79dffe971745ef2fc9c693de9')
 ) AS v(signature,old_hash,new_hash) LOOP
  routine:=to_regprocedure(row.signature);
  IF routine IS NULL THEN RAISE EXCEPTION 'Missing M10E routine: %',row.signature; END IF;
  source:=pg_get_functiondef(routine);
  IF md5(source)<>row.old_hash THEN RAISE EXCEPTION 'M10E routine drift: %',row.signature; END IF;
  IF row.signature LIKE '%rich_node_v1%' THEN
   updated:=replace(replace(source,'jsonb_array_length(p_node->''marks'')>8','jsonb_array_length(p_node->''marks'')>9'),'    ELSIF mark_type=''textSize'' THEN',$palette$    ELSIF mark_type='highlight' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['color']) OR jsonb_typeof(mark->'attrs'->'color') IS DISTINCT FROM 'string' OR mark->'attrs'->>'color' NOT IN ('#000000','#ffffff','#11dd80','#00c875','#00a359','#207245','#ff642e','#ff7575','#f65f7c','#f74875','#df2f4a','#ff3e59','#fb275d','#ff007f','#ff5ac4','#f279f2','#9d50dd','#893dc5','#784bd1','#595ad4','#597bfc','#579bfc','#2ea2e9','#00cff4','#00a9ff','#0085ff','#0071d9','#2a5699','#575c96','#5d6387','#757575','#9699a6','#d8d8d8','#ffcb00','#fcb800','#e4901c','#fdab3d','#cab641') THEN RAISE EXCEPTION 'Invalid highlight color' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='textSize' THEN$palette$);
  ELSE
   updated:=replace(regexp_replace(source,'(?<![0-9])5000(?![0-9])','46000','g'),'octet_length(p_content::text)>90000','octet_length(p_content::text)>300000');
  END IF;
  IF md5(updated)<>row.new_hash THEN RAISE EXCEPTION 'Unexpected M10E transform: %',row.signature; END IF;
  EXECUTE updated;
  IF md5(pg_get_functiondef(routine))<>row.new_hash THEN RAISE EXCEPTION 'Unexpected M10E installation: %',row.signature; END IF;
 END LOOP;
 IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.work_board_item_updates'::regclass AND conname='work_board_item_updates_body_check')
 IS DISTINCT FROM 'CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 5000)))' THEN RAISE EXCEPTION 'Update body constraint drift'; END IF;
 IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='private.wm_board_update_replies_v1'::regclass AND conname='wm_board_update_replies_v1_body_check')
 IS DISTINCT FROM 'CHECK ((((char_length(body) >= 1) AND (char_length(body) <= 5000)) AND (body ~ ''[^[:space:]]''::text)))' THEN RAISE EXCEPTION 'Reply body constraint drift'; END IF;
END $guard$;
ALTER TABLE public.work_board_item_updates DROP CONSTRAINT work_board_item_updates_body_check,
 ADD CONSTRAINT work_board_item_updates_body_check CHECK (char_length(btrim(body)) BETWEEN 1 AND 46000);
ALTER TABLE private.wm_board_update_replies_v1 DROP CONSTRAINT wm_board_update_replies_v1_body_check,
 ADD CONSTRAINT wm_board_update_replies_v1_body_check CHECK (char_length(body) BETWEEN 1 AND 46000 AND body ~ '[^[:space:]]');
NOTIFY pgrst,'reload schema';
COMMIT;
