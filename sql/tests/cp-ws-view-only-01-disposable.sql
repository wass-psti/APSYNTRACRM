-- Run by scripts/cp-ws-view-only-01-disposable.sh on a throwaway cluster only.
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';u record;teams boolean;roles boolean;
BEGIN
 FOR u IN SELECT * FROM public.fixture_people LOOP
  teams:=private.apsyntra_workspace_teams_manager(u.id,w);roles:=private.apsyntra_workspace_role_manager(u.id,w);
  IF teams IS DISTINCT FROM u.may_edit THEN RAISE EXCEPTION 'teams manager wrong for %: %',u.who,teams;END IF;
  IF roles AND NOT teams THEN RAISE EXCEPTION 'role manager without teams access: %',u.who;END IF;
 END LOOP;
 IF private.apsyntra_workspace_teams_manager(NULL,w) OR private.apsyntra_workspace_teams_manager((SELECT id FROM public.fixture_people WHERE who='admin'),gen_random_uuid())
  THEN RAISE EXCEPTION 'no actor or another workspace must be refused';END IF;
 IF has_function_privilege('authenticated','private.apsyntra_workspace_teams_manager(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'helper must stay private';END IF;
END $$;
SELECT 'CP_WS_VIEW_ONLY_01_PASS';
