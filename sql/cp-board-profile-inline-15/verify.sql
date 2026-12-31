-- Read-only post-apply deployment verification (no personal data).
SELECT
 to_regclass('private.apsyntra_board_profile_headline_v1') IS NOT NULL AS table_installed,
 to_regprocedure('public.apsyntra_own_board_profile_headline_set_v1(uuid,bigint,text)') IS NOT NULL AS setter_installed,
 (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('private.apsyntra_board_profile_headline_v1')) AS rls_enabled,
 has_function_privilege('authenticated','public.apsyntra_own_board_profile_headline_set_v1(uuid,bigint,text)','EXECUTE') AS signed_write,
 NOT has_function_privilege('anon','public.apsyntra_own_board_profile_headline_set_v1(uuid,bigint,text)','EXECUTE') AS anon_denied,
 NOT has_table_privilege('authenticated','private.apsyntra_board_profile_headline_v1','SELECT') AS direct_read_denied,
 NOT has_table_privilege('authenticated','private.apsyntra_board_profile_headline_v1','UPDATE') AS direct_write_denied,
 position('headlineRevision' in pg_get_functiondef('public.apsyntra_board_creator_presence_v1(uuid)'::regprocedure))>0 AS projection_installed;
