-- Proposed prepare only; no production execution.
DO $guard$
DECLARE old_index regclass:=to_regclass('public.work_board_item_values_match_text_idx');
 new_index regclass:=to_regclass('public.work_board_item_values_match_digest_idx');
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_collation WHERE oid='default'::regcollation AND collisdeterministic) THEN RAISE EXCEPTION 'Deterministic default collation required for exact digest comparison'; END IF;
 IF old_index IS NULL OR NOT EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=old_index AND i.indrelid='public.work_board_item_values'::regclass AND i.indisvalid AND i.indisready AND i.indislive AND NOT i.indisunique AND pg_get_indexdef(i.indexrelid)=$olddef$CREATE INDEX work_board_item_values_match_text_idx ON public.work_board_item_values USING btree (column_id, lower(btrim(COALESCE((value #>> '{}'::text[]), ''::text))), item_id)$olddef$) THEN
  RAISE EXCEPTION 'Exact existing match index required';
 END IF;
 IF new_index IS NOT NULL THEN RAISE EXCEPTION 'Digest index already exists; inspect before any action'; END IF;
END $guard$;
