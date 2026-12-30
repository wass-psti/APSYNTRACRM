-- CP-BOARD-LABELS-RECOVERY-01 disposable acceptance (PostgreSQL 16). Never run on production.
-- Run with scripts/cp-board-labels-recovery-01-disposable.sh, which loads the column config
-- normalizers from their own migrations, this file's setup, and the migration (twice).
\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.refused(q text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN false; EXCEPTION WHEN sqlstate '55000' THEN RETURN true; END $$;
INSERT INTO public.work_boards VALUES ('00000000-0000-4000-8000-000000000001');
INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,config)
SELECT ('00000000-0000-4000-8000-00000000001'||n)::uuid,'00000000-0000-4000-8000-000000000001','custom:'||t,t,t,public.work_board_normalize_column_config(t,c::jsonb)
FROM (VALUES (1,'status','{"labels":[{"id":"done","name":"Done","color":"#00c875"},{"id":"stuck","name":"Stuck","color":"#e2445c"},{"id":"spare","name":"Spare","color":"#579bfc"}]}'),
 (2,'number','{}'),(3,'date','{}'),(4,'dropdown','{"options":[{"id":"a","label":"A","color":"#037f4c"}]}'),(5,'text','{}')) v(n,t,c);
-- "stuck" is used only by a cell of the deleted group.
INSERT INTO public.work_board_item_values VALUES ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000011','"stuck"');
INSERT INTO private.wm_r143_group_recovery_v2 VALUES ('00000000-0000-4000-8000-000000000001');
CREATE FUNCTION pg_temp.labels(j text) RETURNS text LANGUAGE sql AS $$
 SELECT format('UPDATE public.work_board_columns SET config=public.work_board_normalize_column_config(''status'',%L::jsonb) WHERE data_type=''status''',j) $$;
DO $$ BEGIN
 -- Add, rename, recolour and reorder.
 EXECUTE pg_temp.labels('{"labels":[{"id":"stuck","name":"Blocked","color":"#bb3354"},{"id":"done","name":"Done","color":"#00c875"},{"id":"spare","name":"Spare","color":"#579bfc"},{"id":"new","name":"New label","color":"#2166c5"}]}');
 ASSERT (SELECT config#>>'{labels,3,name}' FROM public.work_board_columns WHERE data_type='status')='New label';
 -- Delete an unused label; refuse one that a recoverable cell uses.
 EXECUTE pg_temp.labels('{"labels":[{"id":"stuck","name":"Blocked","color":"#bb3354"},{"id":"done","name":"Done","color":"#00c875"}]}');
 ASSERT pg_temp.refused(pg_temp.labels('{"labels":[{"id":"done","name":"Done","color":"#00c875"}]}')),'a used label stays';
 -- Validation rules, type changes, protected columns and deletion stay guarded.
 ASSERT pg_temp.refused(pg_temp.labels('{"labels":[{"id":"stuck","name":"Blocked","color":"#bb3354"},{"id":"done","name":"Done","color":"#00c875"}],"validation":{"required":true}}')),'validation stays';
 ASSERT pg_temp.refused('UPDATE public.work_board_columns SET data_type=''text'',config=''{}'' WHERE data_type=''status'''),'type stays';
 ASSERT pg_temp.refused('UPDATE public.work_board_columns SET required=true WHERE data_type=''status'''),'other fields stay';
 ASSERT pg_temp.refused('DELETE FROM public.work_board_columns WHERE data_type=''status'''),'no delete';
 -- Display settings of Number and Date; Text config is still guarded.
 UPDATE public.work_board_columns SET config=public.work_board_normalize_column_config('number','{"function":"average","decimals":"2"}') WHERE data_type='number';
 UPDATE public.work_board_columns SET config=public.work_board_normalize_column_config('date','{"include_time":true}') WHERE data_type='date';
 ASSERT pg_temp.refused('UPDATE public.work_board_columns SET config=''{"x":1}'' WHERE data_type=''text'''),'text stays';
 -- The Dropdown rule is unchanged: additive only.
 UPDATE public.work_board_columns SET config=public.work_board_normalize_column_config('dropdown','{"options":[{"id":"a","label":"A","color":"#037f4c"},{"id":"b","label":"B","color":"#9cd326"}]}') WHERE data_type='dropdown';
 ASSERT pg_temp.refused('UPDATE public.work_board_columns SET config=public.work_board_normalize_column_config(''dropdown'',''{"options":[{"id":"b","label":"B","color":"#9cd326"}]}'') WHERE data_type=''dropdown'''),'dropdown removal stays';
 -- Without a recoverable group nothing is guarded.
 DELETE FROM private.wm_r143_group_recovery_v2;
 EXECUTE pg_temp.labels('{"labels":[{"id":"done","name":"Done","color":"#00c875"}]}');
 ASSERT NOT has_function_privilege('authenticated','private.wm_board_column_recovery_safe_v1(public.work_board_columns,public.work_board_columns)','execute');
 RAISE NOTICE 'CP_BOARD_LABELS_RECOVERY_01_PASS';
END $$;
