-- Revision 142 read-only production preflight. Read-only, no RPC mutations or authentication simulation.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
WITH expected(signature, expected_md5, allow_authenticated) AS (
    VALUES
        ('private.wm_group_ops_board_v1(uuid,text)', 'f0c994647569c103a417c0cc99cc6ae5', false),
        ('private.wm_group_ops_compatible_v1(uuid,uuid)', '24d89fbc4daefa11a519923a0b22b1dd', false),
        ('private.wm_group_ops_dependencies_v1(uuid,boolean)', '6328f83a2bf59d48822bacca9f815355', false),
        ('public.wm_group_destinations_v1(uuid,uuid)', '29599282a9357b658294a4825242df1e', true),
        ('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)', '1c1221b9f5955887a3f3762e42ff9576', true)
), checks AS (
    SELECT e.signature,
           COALESCE(md5(replace(p.prosrc, E'\r\n', E'\n')) = e.expected_md5, false) AS body_matches_r141,
           COALESCE(p.prosecdef AND EXISTS (
               SELECT 1 FROM unnest(p.proconfig) cfg(setting)
               WHERE cfg.setting IN ('search_path=""', 'search_path=')
           ), false) AS security_config_correct,
           COALESCE(has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.allow_authenticated
             AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
             AND NOT EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                             WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'), false) AS grants_correct
    FROM expected e LEFT JOIN pg_proc p ON p.oid = to_regprocedure(e.signature)
), ordinary AS (
    SELECT b.id FROM public.work_boards b WHERE b.status='active' AND private.wm_board_is_protected(b.id) IS FALSE
  AND b.archived_at IS NULL AND b.trashed_at IS NULL
  AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
  AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99')
  AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs')
), groups AS (
    SELECT g.id FROM public.work_board_groups g JOIN ordinary b ON b.id = g.board_id
), item_scope AS (
    SELECT i.id, i.group_id, i.archived_at FROM public.work_board_items i JOIN groups g ON g.id = i.group_id
), large_groups AS (
    SELECT group_id FROM item_scope GROUP BY group_id HAVING count(*) > 200
)
SELECT
    (SELECT count(*) FROM checks WHERE body_matches_r141 AND security_config_correct AND grants_correct) AS matching_r141_functions,
    (SELECT jsonb_agg(to_jsonb(c) ORDER BY signature) FROM checks c) AS function_checks,
    (SELECT count(*) FROM ordinary) AS structurally_eligible_boards,
    (SELECT count(*) FROM public.work_boards WHERE status='active' AND private.wm_board_is_protected(id)) AS active_registry_or_marker_protected_boards,
    (SELECT count(*) FROM groups) AS groups_on_ordinary_boards,
    (SELECT count(*) FROM large_groups) AS groups_over_200_items,
    (SELECT count(DISTINCT i.group_id) FROM item_scope i JOIN public.work_board_item_updates u ON u.item_id=i.id) AS groups_with_updates,
    (SELECT count(DISTINCT i.group_id) FROM item_scope i JOIN public.work_board_item_files f ON f.item_id=i.id) AS groups_with_files,
    (SELECT count(DISTINCT i.group_id) FROM item_scope i JOIN public.work_board_import_extended_refs r ON r.item_id=i.id) AS groups_with_extended_refs,
    (SELECT count(DISTINCT i.group_id) FROM item_scope i WHERE i.archived_at IS NOT NULL) AS groups_with_archived_items,
    (SELECT count(DISTINCT c.board_id) FROM public.work_board_columns c JOIN ordinary b ON b.id=c.board_id WHERE c.config->'item_id_v1'='true'::jsonb) AS boards_with_generated_item_ids,
    (SELECT count(*) FROM (SELECT c.board_id, lower(c.name) FROM public.work_board_columns c JOIN ordinary b ON b.id=c.board_id GROUP BY c.board_id,lower(c.name) HAVING count(*)>1) q) AS ambiguous_column_name_sets,
    (SELECT count(*) FROM (SELECT group_id FROM item_scope GROUP BY group_id HAVING count(*) BETWEEN 201 AND 500) q) AS groups_between_201_and_500_items,
    (SELECT count(*) FROM (SELECT group_id FROM item_scope GROUP BY group_id HAVING count(*)>500) q) AS groups_over_500_items,
    (SELECT count(*) FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE u.board_id IS DISTINCT FROM i.board_id) AS update_scope_mismatches,
    (SELECT count(*) FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE r.board_id IS DISTINCT FROM i.board_id OR r.board_id IS DISTINCT FROM c.board_id) AS reference_scope_mismatches,
    (SELECT count(*) FROM public.work_board_import_extended_refs r JOIN public.work_board_item_values v ON v.item_id=r.item_id AND v.column_id=r.column_id) AS overlapping_reference_value_rows,
    (SELECT count(*) FROM supabase_migrations.schema_migrations) AS registered_migration_count,
    (SELECT max(version) FROM supabase_migrations.schema_migrations) AS latest_registered_version,
    to_regprocedure('public.wm_r142_item_update_post_v1(uuid,uuid,text)') IS NOT NULL AS r142_update_post_installed,
    to_regprocedure('public.wm_r142_group_appearance_v1(uuid,uuid,timestamptz,text,text)') IS NOT NULL AS r142_appearance_installed,
    to_regclass('private.wm_board_subitems_v1') IS NOT NULL AS optional_subitems_installed,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('table',a.attrelid::regclass::text,'column',a.attname,'type',format_type(a.atttypid,a.atttypmod)) ORDER BY a.attrelid,a.attnum),'[]'::jsonb) FROM pg_attribute a WHERE a.attrelid IN ('public.work_board_item_updates'::regclass,'public.work_board_import_extended_refs'::regclass) AND a.attnum>0 AND NOT a.attisdropped) AS dependent_table_columns,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('name',conname,'table',conrelid::regclass::text,'target',confrelid::regclass::text,'definition',pg_get_constraintdef(oid)) ORDER BY conname),'[]'::jsonb) FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.work_board_item_updates'::regclass,'public.work_board_import_extended_refs'::regclass)) AS inbound_child_dependencies;
COMMIT;
