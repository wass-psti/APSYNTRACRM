-- V14A supplemental read-only preflight. No production mutation, no function invocation.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='3s';
SET LOCAL search_path=pg_catalog,public;
WITH ledger AS (SELECT version,name FROM supabase_migrations.schema_migrations),
expected(signature,body_md5,authenticated_expected) AS (VALUES
('private.wm_board_config_session_active()','a56f98bfe3c2ac0e74f76eb3f504323f',false),
('private.wm_board_is_protected(uuid)','bc4f112cc3dc2afc398743c48bdd315e',false),
('public.work_board_access(uuid,text)','79aa1b9eb09cbb6809e051319be859e4',true),
('public.work_board_log(uuid,text,text,text,text,jsonb)','335066dd8d09e2f7d0a70b2e810313b5',false),
('private.wm_group_ops_board_v1(uuid,text)','f0c994647569c103a417c0cc99cc6ae5',false),
('private.wm_group_ops_compatible_v1(uuid,uuid)','24d89fbc4daefa11a519923a0b22b1dd',false),
('private.wm_group_ops_dependencies_v1(uuid,boolean)','6328f83a2bf59d48822bacca9f815355',false),
('public.wm_group_destinations_v1(uuid,uuid)','29599282a9357b658294a4825242df1e',true),
('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)','1c1221b9f5955887a3f3762e42ff9576',true)
),
routine_checks AS (
 SELECT e.*,p.oid IS NOT NULL AS present,md5(replace(p.prosrc,E'\r\n',E'\n')) AS actual_md5,
 p.prosecdef AS security_definer,p.proconfig AS config,pg_get_function_result(p.oid) AS result_type,
 pg_get_userbyid(p.proowner) AS owner,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
), targets AS (
 SELECT c.oid,n.nspname||'.'||c.relname AS name,c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS rls_forced,pg_get_userbyid(c.relowner) AS owner
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname||'.'||c.relname IN ('public.work_boards','public.profiles','public.workspace_members','public.work_board_groups','public.work_board_items','public.work_board_columns','public.work_board_members','public.work_board_item_values','public.work_board_item_updates','public.work_board_import_extended_refs','public.work_board_item_files','public.wm_board_group_view_state','private.wm_board_subitems_v1','private.wm_column_descriptions','private.wm_item_id_registry','public.work_board_events')
), fks AS (
 SELECT k.conrelid::regclass::text AS referencing_table,k.confrelid::regclass::text AS referenced_table,k.conname AS name,pg_get_constraintdef(k.oid) AS definition,k.convalidated AS validated
 FROM pg_constraint k WHERE k.contype='f' AND (k.confrelid IN(SELECT oid FROM targets) OR k.conrelid IN(SELECT oid FROM targets))
), triggers AS (
 SELECT t.tgrelid::regclass::text AS relation,t.tgname AS name,t.tgenabled AS enabled,t.tgfoid::regprocedure::text AS function_signature,md5(pg_get_triggerdef(t.oid)) AS definition_md5,md5(replace(p.prosrc,E'\r\n',E'\n')) AS function_body_md5
 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE NOT t.tgisinternal AND t.tgrelid IN(SELECT oid FROM targets)
), collisions AS (
 SELECT n.nspname||'.'||p.proname AS name,pg_get_function_identity_arguments(p.oid) AS args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname||'.'||p.proname IN ('private.wm_r142_ordinary_board_v1','public.wm_r142_group_appearance_v1','public.wm_r142_item_updates_read_v1','public.wm_r142_item_update_post_v1','private.wm_subitem_scope_v1','public.wm_board_subitems_read_v1','public.wm_board_subitems_mutate_v1','private.wm_r142_subitems_contract_v1','private.wm_r142_group_limit_reason_v1','private.wm_r142_update_scope_guard_v1','private.wm_r142_reference_scope_guard_v1','public.wm_board_column_description','public.wm_board_column_descriptions_read')
)
SELECT jsonb_build_object(
 'probe','R142-V14A-dependency-reconciliation-readonly',
 'read_only',current_setting('transaction_read_only')='on',
 'captured_at_utc',statement_timestamp(),
 'ledger_count',(SELECT count(*) FROM ledger),
 'ledger_latest',(SELECT max(version) FROM ledger),
 'ledger_versions',(SELECT jsonb_agg(version ORDER BY version) FROM ledger),
 'new_migrations',(SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY version),'[]'::jsonb) FROM ledger l WHERE version>'20261213101123'),
 'candidate_registration_matches',(SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY version),'[]'::jsonb) FROM ledger l WHERE version IN ('20261215180000','20261215181000','20261215182000','20261215183000','20261213010000','20261213015000','20261213020000','20261202033600','20261202054500') OR name ~* '(r142|column_description|group_operations_expansion)'),
 'routine_checks',(SELECT jsonb_agg(to_jsonb(r) ORDER BY signature) FROM routine_checks r),
 'new_routine_name_collisions',(SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY name,args),'[]'::jsonb) FROM collisions c),
 'subitems_table_present',to_regclass('private.wm_board_subitems_v1') IS NOT NULL,
 'description_table_present',to_regclass('private.wm_column_descriptions') IS NOT NULL,
 'tables',(SELECT jsonb_agg(jsonb_build_object('name',t.name,'rls_enabled',t.rls_enabled,'rls_forced',t.rls_forced,'owner',t.owner,'columns',(SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,'default_md5',md5(pg_get_expr(d.adbin,d.adrelid))) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped)) ORDER BY t.name) FROM targets t),
 'foreign_keys',(SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY referencing_table,name),'[]'::jsonb) FROM fks f),
 'triggers',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY relation,name),'[]'::jsonb) FROM triggers t),
 'existing_update_scope_mismatch_count',(SELECT count(*) FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.board_id<>u.board_id),
 'existing_reference_scope_mismatch_count',(SELECT count(*) FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE i.board_id<>r.board_id OR c.board_id<>r.board_id)
) AS r142_v14a_preflight;
COMMIT;
