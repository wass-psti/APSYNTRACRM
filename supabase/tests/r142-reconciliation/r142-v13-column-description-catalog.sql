-- R142 V13 preflight: catalog-only, no application RPC execution or customer data.
-- Run in the intended production project SQL Editor only. Never register or apply migrations here.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
SET LOCAL search_path = pg_catalog;
WITH expected(signature,expected_md5) AS (
 VALUES
 ('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)','22b43794c7722798d63bd22a178f62bf'),
 ('public.wm_board_column_descriptions_read(uuid,timestamptz)','88c8822e0407810b989c12cd6b3837d2'),
 ('private.wm_board_config_session_active()',NULL),
 ('private.wm_board_is_protected(uuid)',NULL),
 ('public.work_board_access(uuid,text)',NULL)
), routines AS (
 SELECT e.signature, p.oid IS NOT NULL AS present,
   pg_get_function_identity_arguments(p.oid) AS identity_arguments,
   pg_get_function_result(p.oid) AS result_type,
   p.prosecdef AS security_definer,p.provolatile AS volatility,p.proconfig AS config,
   md5(replace(p.prosrc,E'\r\n',E'\n')) AS body_lf_md5,e.expected_md5,
   CASE WHEN e.expected_md5 IS NOT NULL AND p.oid IS NOT NULL THEN md5(replace(p.prosrc,E'\r\n',E'\n'))=e.expected_md5 END AS body_matches_candidate,
   has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
   has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
   CASE WHEN p.oid IS NOT NULL THEN EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') END AS public_execute
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
), relation_details AS (
 SELECT c.oid IS NOT NULL AS present,c.relkind AS kind,c.relrowsecurity AS rls_enabled,
   c.relforcerowsecurity AS rls_forced,
   has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS authenticated_any_table_privilege,
   has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS anon_any_table_privilege,
   (SELECT coalesce(jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull) ORDER BY a.attnum),'[]'::jsonb) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns,
   (SELECT coalesce(jsonb_agg(pg_get_constraintdef(k.oid,true) ORDER BY k.conname),'[]'::jsonb) FROM pg_constraint k WHERE k.conrelid=c.oid) AS constraints
 FROM (SELECT to_regclass('private.wm_column_descriptions') AS oid) t LEFT JOIN pg_class c ON c.oid=t.oid
), matching_versions AS (
 SELECT version,name FROM supabase_migrations.schema_migrations
 WHERE version IN ('20261202033600','20261202054500') OR coalesce(name,'') ILIKE '%column%description%'
), overloads AS (
 SELECT n.nspname AS schema_name,p.proname AS function_name,pg_get_function_identity_arguments(p.oid) AS arguments
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('wm_board_column_description','wm_board_column_descriptions_read')
)
SELECT jsonb_build_object(
 'probe','R142-V13-column-description-catalog-readonly',
 'ledger_count',(SELECT count(*) FROM supabase_migrations.schema_migrations),
 'ledger_latest_version',(SELECT max(version) FROM supabase_migrations.schema_migrations),
 'matching_migrations',(SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY version),'[]'::jsonb) FROM matching_versions m),
 'column_description_table',(SELECT to_jsonb(r) FROM relation_details r),
 'routines',(SELECT jsonb_agg(to_jsonb(r) ORDER BY signature) FROM routines r),
 'public_overloads',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY function_name,arguments),'[]'::jsonb) FROM overloads o)
) AS r142_v13_catalog;
COMMIT;
