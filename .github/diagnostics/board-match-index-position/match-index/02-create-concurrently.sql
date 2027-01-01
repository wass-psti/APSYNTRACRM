-- One statement, outside a transaction. Never drop the old index here.
CREATE INDEX CONCURRENTLY work_board_item_values_match_digest_idx ON public.work_board_item_values USING btree (column_id, md5(lower(btrim(COALESCE((value #>> '{}'::text[]), ''::text)))), item_id);
