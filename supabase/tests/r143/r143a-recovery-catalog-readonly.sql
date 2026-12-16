-- R143A: run only on disposable local DB used by the browser. No changes.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SET LOCAL lock_timeout='3s';
SET LOCAL search_path=pg_catalog,public;
SELECT jsonb_build_object(
 'probe','R143A-recovery-catalog-readonly',
 'read_only',true,
 'routines',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'signature',p.oid::regprocedure::text,'arguments',pg_get_function_arguments(p.oid),
   'result',pg_get_function_result(p.oid),'security_definer',p.prosecdef,
   'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
   'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
   'body_md5',md5(p.prosrc)) ORDER BY p.oid::regprocedure::text)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','private') AND p.proname IN (
 'wm_board_recovery_history','wm_board_group_cas','wm_group_operation_v1',
 'wm_get_board_shell','wm_get_board_items_page','wm_list_boards','wm_board_bulk_mutate',
 'wm_board_config_session_active','wm_board_is_protected','wm_auth_access_context','work_board_access',
 'wm_add_board_item','wm_archive_board_item','wm_set_board_item_archived') ),'[]'::jsonb),
 'group_columns',coalesce((SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull) ORDER BY a.attnum)
 FROM pg_attribute a WHERE a.attrelid=to_regclass('public.work_board_groups') AND a.attnum>0 AND NOT a.attisdropped),'[]'::jsonb),
 'recovery_registration',coalesce((SELECT jsonb_agg(jsonb_build_object('version',version,'name',name) ORDER BY version)
 FROM supabase_migrations.schema_migrations WHERE name ~* '(recovery_history|archive_history|group_operations|group_lifecycle|board_bulk02|board.*trash)' ),'[]'::jsonb)
) AS r143a_recovery_catalog;
COMMIT;
