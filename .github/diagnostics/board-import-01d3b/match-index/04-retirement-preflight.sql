-- Run before retiring old index, outside any production change until approved.
DO $retire$
DECLARE actual text[];
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass('public.work_board_item_values_match_digest_idx') AND i.indrelid='public.work_board_item_values'::regclass AND i.indisvalid AND i.indisready AND i.indislive AND NOT i.indisunique AND pg_get_indexdef(i.indexrelid)=$newdef$CREATE INDEX work_board_item_values_match_digest_idx ON public.work_board_item_values USING btree (column_id, md5(lower(btrim(COALESCE((value #>> '{}'::text[]), ''::text)))), item_id)$newdef$) THEN
  RAISE EXCEPTION 'Exact valid digest index required';
 END IF;
 SELECT array_agg(md5(p.prosrc) ORDER BY x.ord) INTO actual FROM unnest(ARRAY['public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure,'public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)'::regprocedure]) WITH ORDINALITY x(oid,ord) JOIN pg_proc p ON p.oid=x.oid;
 IF actual IS DISTINCT FROM ARRAY['ef1ad2ff47b9fd7ec115825188942630','74504262bb1f76e70a285730e27895ce'] AND actual IS DISTINCT FROM ARRAY['1b2b0598847fe518cdd284ed892bdc41','a9b588308537d0974d04291c9b203268'] AND actual IS DISTINCT FROM ARRAY['ef1ad2ff47b9fd7ec115825188942630','0070bbb243cf5ea9a4cdeaac098bd544'] AND actual IS DISTINCT FROM ARRAY['1b2b0598847fe518cdd284ed892bdc41','0820a9b59cd8437ac2329ddf2edc11e0'] THEN RAISE EXCEPTION 'Patched matching writer pair required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass('public.work_board_item_values_match_text_idx') AND i.indrelid='public.work_board_item_values'::regclass AND i.indisvalid AND i.indisready AND i.indislive AND pg_get_indexdef(i.indexrelid)=$olddef$CREATE INDEX work_board_item_values_match_text_idx ON public.work_board_item_values USING btree (column_id, lower(btrim(COALESCE((value #>> '{}'::text[]), ''::text))), item_id)$olddef$) THEN RAISE EXCEPTION 'Exact old index required'; END IF;
END $retire$;
