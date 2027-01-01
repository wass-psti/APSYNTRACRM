-- One statement outside transaction ONLY after independently verified valid digest index and exact patched writer pair.
DROP INDEX CONCURRENTLY public.work_board_item_values_match_text_idx;
