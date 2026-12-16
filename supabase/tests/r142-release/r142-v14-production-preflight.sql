-- R142 V14: read-only production catalog inventory. No application rows or SQL bodies.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
WITH ledger AS (
 SELECT version, name FROM supabase_migrations.schema_migrations
), prereq(signature, expected_md5) AS (
 VALUES ('private.wm_board_config_session_active()', 'a56f98bfe3c2ac0e74f76eb3f504323f'),
 ('private.wm_board_is_protected(uuid)', 'bc4f112cc3dc2afc398743c48bdd315e'),
 ('public.work_board_access(uuid,text)', '79aa1b9eb09cbb6809e051319be859e4'),
 ('public.wm_board_log(uuid,text,text,text,text,jsonb)', NULL),
 ('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)', '22b43794c7722798d63bd22a178f62bf'),
 ('public.wm_board_column_descriptions_read(uuid,timestamptz)', '88c8822e0407810b989c12cd6b3837d2')
), routines AS (
 SELECT n.nspname AS schema_name,p.proname AS name, p.oid,
 pg_get_function_identity_arguments(p.oid) AS args,
 md5(replace(p.prosrc, E'\r\n', E'\n')) AS body_lf_md5,
 md5(pg_get_functiondef(p.oid)) AS definition_md5,
 pg_get_function_result(p.oid) AS result_type,p.prosecdef AS security_definer,p.provolatile AS volatility,p.proconfig AS config,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE p.prokind='f' AND n.nspname IN ('private','public') AND (
 p.proname LIKE 'wm\_%' ESCAPE '\' OR p.proname LIKE 'work\_board\_%' ESCAPE '\'
 OR p.proname LIKE 'apsyntra\_bootstrap\_%' ESCAPE '\')
), rels AS (
 SELECT c.oid,n.nspname AS schema_name,c.relname AS name,c.relkind AS kind,c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS rls_forced,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS anon_any_table_privilege,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS authenticated_any_table_privilege,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull) ORDER BY a.attnum),'[]'::jsonb) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns,
 (SELECT coalesce(jsonb_agg(pg_get_constraintdef(k.oid) ORDER BY k.conname),'[]'::jsonb) FROM pg_constraint k WHERE k.conrelid=c.oid) AS constraints,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('name',i.relname,'definition_md5',md5(pg_get_indexdef(i.oid)),'valid',x.indisvalid) ORDER BY i.relname),'[]'::jsonb) FROM pg_index x JOIN pg_class i ON i.oid=x.indexrelid WHERE x.indrelid=c.oid) AS indexes,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('name',p.polname,'command',p.polcmd,'permissive',p.polpermissive,'using_md5',md5(pg_get_expr(p.polqual,p.polrelid)),'check_md5',md5(pg_get_expr(p.polwithcheck,p.polrelid))) ORDER BY p.polname),'[]'::jsonb) FROM pg_policy p WHERE p.polrelid=c.oid) AS policies
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('private','public') AND c.relkind IN ('r','p') AND (c.relname LIKE 'wm\_%' ESCAPE '\' OR c.relname LIKE 'work\_board\_%' ESCAPE '\')
)
SELECT jsonb_build_object(
 'probe','R142-V14-production-preflight-readonly',
 'read_only',current_setting('transaction_read_only')='on',
 'postgres_version',current_setting('server_version'),
 'captured_at_utc',to_char(statement_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
 'ledger_count',(SELECT count(*) FROM ledger),
 'ledger_latest_version',(SELECT max(version) FROM ledger),
 'ledger_versions',(SELECT coalesce(jsonb_agg(version ORDER BY version),'[]'::jsonb) FROM ledger),
 'candidate_version_or_name_matches',(SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY version),'[]'::jsonb) FROM ledger l WHERE version IN ('20261213010000','20261213015000','20261213020000','20261202033600','20261202054500') OR name ~* '(r142|column_description|group_operations_expansion)'),
 'prerequisites',(SELECT jsonb_agg(jsonb_build_object('signature',q.signature,'expected_md5',q.expected_md5,'present',r.oid IS NOT NULL,'body_lf_md5',r.body_lf_md5,'security_definer',r.security_definer,'anon_execute',r.anon_execute,'public_execute',r.public_execute,'authenticated_execute',r.authenticated_execute,'config',r.config) ORDER BY q.signature) FROM prereq q LEFT JOIN routines r ON r.oid=to_regprocedure(q.signature)),
 'description_table_present',to_regclass('private.wm_column_descriptions') IS NOT NULL,
 'routines',(SELECT coalesce(jsonb_agg(to_jsonb(r)-'oid' ORDER BY schema_name,name,args),'[]'::jsonb) FROM routines r),
 'tables',(SELECT coalesce(jsonb_agg(to_jsonb(t)-'oid' ORDER BY schema_name,name),'[]'::jsonb) FROM rels t)
) AS r142_v14_preflight;
COMMIT;
