-- CP-CRM-TEAMS-07: OJT intern identities in organizational Teams.
--
-- OJT interns sign in through ONE shared Auth account (TimeTracker shared
-- login) and pick their name from the TimeTracker intern roster
-- (private.tt_ojt_interns). They are not workspace members, so the existing
-- Teams membership table (user_id -> workspace_members) cannot hold them.
--
-- This migration lets the organizational Teams directory list every active
-- intern of an enabled shared OJT login and assign individual interns to
-- teams (e.g. an "OJT" team). The intern roster stays the single source of
-- truth: no intern copies, no new Auth users, no roles or board access.
-- Team membership remains organizational only, exactly like registered users.
--
-- Shares the existing Teams revision counter and append-only audit, and the
-- existing signed CRM administrator gate (private.apsyntra_org_teams_actor).
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

CREATE TABLE private.apsyntra_org_team_ojt_members (
 workspace_id uuid NOT NULL,
 team_id uuid NOT NULL,
 intern_id uuid NOT NULL REFERENCES private.tt_ojt_interns(id) ON DELETE CASCADE,
 added_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (team_id,intern_id),
 FOREIGN KEY (workspace_id,team_id)
   REFERENCES private.apsyntra_org_teams(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX apsyntra_org_ojt_members_intern ON private.apsyntra_org_team_ojt_members(workspace_id,intern_id);
ALTER TABLE private.apsyntra_org_team_ojt_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_org_team_ojt_members FROM PUBLIC,anon,authenticated;

-- Audit rows for intern changes carry the intern ID instead of a user ID.
ALTER TABLE private.apsyntra_org_teams_audit ADD COLUMN ojt_intern_id uuid;

-- Active intern identities of enabled shared OJT logins in one workspace.
-- Reusable by any application that reads the organizational directory.
CREATE FUNCTION private.apsyntra_org_ojt_identities(p_workspace_id uuid)
RETURNS TABLE(intern_id uuid,name text,shared_user_id uuid,shared_email text)
LANGUAGE sql STABLE SET search_path=''
AS $$
 SELECT i.id,i.display_name,s.shared_user_id,coalesce(p.email,'')
 FROM private.tt_ojt_interns i
 JOIN private.tt_ojt_shared_accounts s
   ON s.workspace_id=i.workspace_id AND s.board_id=i.board_id AND s.shared_user_id=i.shared_user_id
 JOIN public.profiles p ON p.id=s.shared_user_id
 JOIN public.workspace_members wm ON wm.workspace_id=s.workspace_id AND wm.user_id=s.shared_user_id
 WHERE i.workspace_id=p_workspace_id AND i.active IS TRUE AND s.enabled IS TRUE
   AND wm.active IS TRUE AND p.status='active';
$$;
REVOKE ALL ON FUNCTION private.apsyntra_org_ojt_identities(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.apsyntra_org_teams_ojt_snapshot(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE actor uuid := private.apsyntra_org_teams_actor(p_workspace_id);
BEGIN
 RETURN (
  WITH ids AS (SELECT * FROM private.apsyntra_org_ojt_identities(p_workspace_id))
  SELECT jsonb_build_object(
   'contract','apsyntra-organizational-teams-ojt-v1','workspaceId',p_workspace_id,'actorId',actor,
   'revision',coalesce((SELECT revision FROM private.apsyntra_org_teams_revision
                        WHERE workspace_id=p_workspace_id),0),
   'identities',coalesce((SELECT jsonb_agg(jsonb_build_object('internId',i.intern_id,'name',i.name,
       'sharedUserId',i.shared_user_id,'sharedEmail',i.shared_email) ORDER BY lower(i.name),i.intern_id)
       FROM ids i),'[]'::jsonb),
   'members',coalesce((SELECT jsonb_agg(jsonb_build_object('teamId',m.team_id,'internId',m.intern_id)
       ORDER BY m.team_id,m.intern_id)
       FROM private.apsyntra_org_team_ojt_members m JOIN ids i ON i.intern_id=m.intern_id
       WHERE m.workspace_id=p_workspace_id),'[]'::jsonb)
  )
 );
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_org_teams_ojt_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_org_teams_ojt_snapshot(uuid) TO authenticated;

-- add_ojt / remove_ojt: one intern. add_all_ojt: every active intern not yet
-- in the team (p_intern_id must be NULL). Same optimistic revision contract.
CREATE FUNCTION public.apsyntra_org_teams_ojt_change(
 p_workspace_id uuid,p_action text,p_team_id uuid,p_intern_id uuid,p_expected_revision bigint
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 actor uuid := private.apsyntra_org_teams_actor(p_workspace_id);
 current_revision bigint;
 added integer := 0;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('add_ojt','remove_ojt','add_all_ojt')
  OR p_team_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision < 0
  OR (p_action='add_all_ojt') <> (p_intern_id IS NULL)
 THEN RAISE EXCEPTION 'Invalid organizational Teams OJT action arguments' USING ERRCODE='22023'; END IF;

 INSERT INTO private.apsyntra_org_teams_revision(workspace_id) VALUES(p_workspace_id)
 ON CONFLICT DO NOTHING;
 SELECT revision INTO current_revision FROM private.apsyntra_org_teams_revision
 WHERE workspace_id=p_workspace_id FOR UPDATE;
 IF current_revision IS DISTINCT FROM p_expected_revision
 THEN RAISE EXCEPTION 'Stale organizational Teams revision' USING ERRCODE='PT409'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_org_teams WHERE workspace_id=p_workspace_id AND id=p_team_id)
 THEN RAISE EXCEPTION 'Team not found in current workspace' USING ERRCODE='42501'; END IF;

 IF p_action='add_ojt' THEN
  IF NOT EXISTS(SELECT 1 FROM private.apsyntra_org_ojt_identities(p_workspace_id) i WHERE i.intern_id=p_intern_id)
  THEN RAISE EXCEPTION 'Active OJT intern of an enabled shared login required' USING ERRCODE='42501'; END IF;
  INSERT INTO private.apsyntra_org_team_ojt_members(workspace_id,team_id,intern_id)
  VALUES(p_workspace_id,p_team_id,p_intern_id);
  added := 1;
 ELSIF p_action='remove_ojt' THEN
  DELETE FROM private.apsyntra_org_team_ojt_members
   WHERE workspace_id=p_workspace_id AND team_id=p_team_id AND intern_id=p_intern_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'OJT membership not found' USING ERRCODE='PT409'; END IF;
 ELSE
  INSERT INTO private.apsyntra_org_team_ojt_members(workspace_id,team_id,intern_id)
  SELECT p_workspace_id,p_team_id,i.intern_id FROM private.apsyntra_org_ojt_identities(p_workspace_id) i
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  IF added = 0 THEN RAISE EXCEPTION 'Every active OJT intern is already in this team' USING ERRCODE='PT409'; END IF;
 END IF;

 UPDATE private.apsyntra_org_teams_revision SET revision=revision+1
 WHERE workspace_id=p_workspace_id RETURNING revision INTO current_revision;
 INSERT INTO private.apsyntra_org_teams_audit(workspace_id,revision,actor_id,action,team_id,ojt_intern_id)
 VALUES(p_workspace_id,current_revision,actor,p_action,p_team_id,p_intern_id);
 RETURN jsonb_build_object('contract','apsyntra-organizational-teams-ojt-change-v1',
  'workspaceId',p_workspace_id,'actorId',actor,'state','committed','action',p_action,
  'teamId',p_team_id,'internId',p_intern_id,'added',added,'revision',current_revision);
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'This intern is already in the team' USING ERRCODE='PT409';
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_org_teams_ojt_change(uuid,text,uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_org_teams_ojt_change(uuid,text,uuid,uuid,bigint) TO authenticated;
COMMIT;
