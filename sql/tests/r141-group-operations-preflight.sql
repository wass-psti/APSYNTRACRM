-- READ-ONLY. Run in staging SQL Editor before reviewing Revision 141 candidate.
SELECT
 to_regprocedure('private.wm_board_config_session_active()') IS NOT NULL AS signed_session_helper,
 to_regprocedure('private.wm_board_is_protected(uuid)') IS NOT NULL AS protected_board_helper,
 to_regprocedure('public.work_board_access(uuid,text)') IS NOT NULL AS board_access_helper,
 to_regprocedure('public.work_board_log(uuid,text,text,text,text,jsonb)') IS NOT NULL AS board_audit_helper,
 to_regclass('public.work_board_groups') IS NOT NULL AS groups_table,
 to_regclass('public.work_board_items') IS NOT NULL AS items_table,
 to_regclass('public.work_board_item_values') IS NOT NULL AS values_table,
 to_regclass('public.work_board_item_updates') IS NOT NULL AS updates_table,
 to_regclass('public.work_board_item_files') IS NOT NULL AS files_table,
 to_regclass('public.work_board_import_extended_refs') IS NOT NULL AS extended_refs_table,
 to_regclass('public.wm_board_group_view_state') IS NOT NULL AS group_view_table,
 EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='work_board_groups' AND column_name='accent_color') AS group_accent_column,
 to_regclass('private.wm_board_subitems_v1') IS NOT NULL AS optional_subitems_installed,
 to_regprocedure('public.wm_group_destinations_v1(uuid,uuid)') IS NOT NULL AS group_picker_rpc_already_installed,
 to_regprocedure('public.wm_group_operation_v1(uuid,uuid,timestamp with time zone,text,uuid)') IS NOT NULL AS group_mutation_rpc_already_installed;
-- Review every incoming foreign key in staging. No record contents are read.
SELECT n.nspname AS source_schema,c.relname AS source_table,k.conname AS constraint_name,
 pg_get_constraintdef(k.oid) AS definition
FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE k.contype='f' AND k.confrelid IN (to_regclass('public.work_board_groups'),to_regclass('public.work_board_items'))
ORDER BY 1,2,3;
