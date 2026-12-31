-- Read-only post-deployment catalog checks; no user data is changed.
SELECT
 to_regprocedure('public.apsyntra_board_creator_presence_v1(uuid)') IS NOT NULL AS presence_rpc_exists,
 position('apsyntra_crm_effective_role' IN pg_get_functiondef('public.apsyntra_board_creator_presence_v1(uuid)'::regprocedure)) > 0 AS authoritative_role_projection,
 position('work_board_access' IN pg_get_functiondef('public.apsyntra_board_creator_presence_v1(uuid)'::regprocedure)) > 0 AS board_access_guard_preserved,
 has_function_privilege('authenticated','public.apsyntra_board_creator_presence_v1(uuid)','EXECUTE') AS authenticated_can_read,
 NOT has_function_privilege('anon','public.apsyntra_board_creator_presence_v1(uuid)','EXECUTE') AS anonymous_blocked;
