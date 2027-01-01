-- Functional rollback only: restore old exact writer bodies but retain safe digest index. NEVER recreate unbounded old index after large values exist.
-- Diagnostic candidate only. Existing ACL and all unrelated function bodies must remain exact.
BEGIN;
SET LOCAL lock_timeout='1500ms';
SET LOCAL statement_timeout='30s';
DO $migration$
DECLARE orig text[]; expected text[]; target text; fn regprocedure; src text; old_text text; new_text text;
 acl aclitem[]; cfg text[]; owner oid; sec boolean; vol "char"; oldbody text; observed text; pos integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_collation WHERE oid='default'::regcollation AND collisdeterministic) THEN RAISE EXCEPTION 'Deterministic default collation required for exact digest comparison'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass('public.work_board_item_values_match_digest_idx') AND i.indrelid='public.work_board_item_values'::regclass AND i.indisvalid AND i.indisready AND i.indislive AND NOT i.indisunique AND pg_get_indexdef(i.indexrelid)=$newdef$CREATE INDEX work_board_item_values_match_digest_idx ON public.work_board_item_values USING btree (column_id, md5(lower(btrim(COALESCE((value #>> '{}'::text[]), ''::text)))), item_id)$newdef$) THEN
  RAISE EXCEPTION 'Exact valid digest index required';
 END IF;
 SELECT array_agg(md5(p.prosrc) ORDER BY x.ord) INTO orig
 FROM unnest(ARRAY['public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure,'public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)'::regprocedure]) WITH ORDINALITY x(oid,ord)
 JOIN pg_proc p ON p.oid=x.oid;
 IF orig=ARRAY['ef1ad2ff47b9fd7ec115825188942630','74504262bb1f76e70a285730e27895ce'] THEN expected:=ARRAY['bf41271e7874c5e0e4b4e3d5366c45ee','4257a3738814ea5dd824dde13765224d'];
 ELSIF orig=ARRAY['1b2b0598847fe518cdd284ed892bdc41','a9b588308537d0974d04291c9b203268'] THEN expected:=ARRAY['a329831abda92f8ac1974ea433f25088','026470df0d505369b5075210c5d28ac1'];
 ELSIF orig=ARRAY['ef1ad2ff47b9fd7ec115825188942630','0070bbb243cf5ea9a4cdeaac098bd544'] THEN expected:=ARRAY['bf41271e7874c5e0e4b4e3d5366c45ee','f9341dac934b53d09b45576ac3bee54a'];
 ELSIF orig=ARRAY['1b2b0598847fe518cdd284ed892bdc41','0820a9b59cd8437ac2329ddf2edc11e0'] THEN expected:=ARRAY['a329831abda92f8ac1974ea433f25088','ea03c64737bf6f3d57c6d9513c724e3b'];
 ELSE RAISE EXCEPTION 'Exact matching writer pair changed; reconcile source before apply'; END IF;
 FOR pos IN 1..2 LOOP
  IF pos=1 THEN
   fn:='public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure;
   old_text:=$old$      elsif board_match and match_type='number' then
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end);
      else
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and pg_catalog.md5(lower(btrim(coalesce(v.value#>>'{}',''))))=pg_catalog.md5(match_value)
            and lower(btrim(coalesce(v.value#>>'{}','')))=match_value;$old$;
   new_text:=$new$      else
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);$new$;
  ELSE
   fn:='public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)'::regprocedure;
   old_text:=$old$      elsif board_match and match_type='number' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end);
      else
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and pg_catalog.md5(lower(btrim(coalesce(v.value#>>'{}',''))))=pg_catalog.md5(match_value)
            and lower(btrim(coalesce(v.value#>>'{}','')))=match_value;$old$;
   new_text:=$new$      else
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);$new$;
  END IF;
  SELECT pg_get_functiondef(oid),proacl,proconfig,proowner,prosecdef,provolatile,md5(prosrc)
   INTO src,acl,cfg,owner,sec,vol,oldbody FROM pg_proc WHERE oid=fn;
  IF oldbody<>orig[pos] OR (length(src)-length(replace(src,old_text,'')))/length(old_text)<>1 THEN
   RAISE EXCEPTION 'Exact matching writer anchor missing';
  END IF;
  EXECUTE replace(src,old_text,new_text);
  IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=fn AND md5(prosrc)=expected[pos] AND proacl IS NOT DISTINCT FROM acl AND proconfig IS NOT DISTINCT FROM cfg AND proowner=owner AND prosecdef=sec AND provolatile=vol) THEN
   RAISE EXCEPTION 'Matching writer postcondition or grant mismatch';
  END IF;
 END LOOP;
END $migration$;
COMMIT;
