-- CP-CRM-TEAMS-03A: DISPOSABLE ACCEPTANCE CANDIDATE ONLY.
-- Not a Supabase migration. Do not deploy until integrated frontend, isolated
-- acceptance, existing authority review and production activation are approved.
-- Organizational membership is NOT a workspace role, team owner privilege,
-- system administrator grant, or board/module access grant.
BEGIN;

CREATE TABLE private.apsyntra_org_teams (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE (workspace_id,id)
);
CREATE UNIQUE INDEX apsyntra_org_teams_name ON private.apsyntra_org_teams(workspace_id,lower(name));

CREATE TABLE private.apsyntra_org_team_members (
 workspace_id uuid NOT NULL,
 team_id uuid NOT NULL,
 user_id uuid NOT NULL,
 added_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (team_id,user_id),
 FOREIGN KEY (workspace_id,team_id)
   REFERENCES private.apsyntra_org_teams(workspace_id,id) ON DELETE CASCADE,
 FOREIGN KEY (workspace_id,user_id)
   REFERENCES public.workspace_members(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX apsyntra_org_members_person ON private.apsyntra_org_team_members(workspace_id,user_id);

CREATE TABLE private.apsyntra_org_teams_revision (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

-- Successful organizational mutations are recorded independently of team lifecycle.
CREATE TABLE private.apsyntra_org_teams_audit (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 revision bigint NOT NULL CHECK (revision > 0),
 actor_id uuid NOT NULL,
 action text NOT NULL,
 team_id uuid NOT NULL,
 user_id uuid,
 destination_team_id uuid,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (workspace_id,revision)
);

-- These are new private feature tables only; existing policies and grants are untouched.
ALTER TABLE private.apsyntra_org_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_org_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_org_teams_revision ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_org_teams_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_org_teams, private.apsyntra_org_team_members,
 private.apsyntra_org_teams_revision, private.apsyntra_org_teams_audit FROM PUBLIC,anon,authenticated;

-- Reuse the already established signed CRM administrator scope. No team
-- membership is consulted when determining the actor's authority.
CREATE FUNCTION private.apsyntra_org_teams_actor(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path=''
AS $$
DECLARE actor uuid := auth.uid();
BEGIN
 IF actor IS NULL OR private.ws01_signed_actor_session() IS NULL
   OR p_workspace_id IS NULL
   OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
   OR public.apsyntra_role_is_admin() IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Existing signed CRM administrator scope required' USING ERRCODE='42501';
 END IF;
 RETURN actor;
END;
$$;
REVOKE ALL ON FUNCTION private.apsyntra_org_teams_actor(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.apsyntra_org_teams_snapshot(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE actor uuid := private.apsyntra_org_teams_actor(p_workspace_id);
BEGIN
 RETURN (
  WITH people AS (
   SELECT p.id,coalesce(p.display_name,'') AS name,coalesce(p.email,'') AS email
   FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id
   WHERE wm.workspace_id=p_workspace_id AND wm.active IS TRUE AND p.status='active'
  ), memberships AS (
   SELECT m.team_id,p.id,p.name,p.email
   FROM private.apsyntra_org_team_members m JOIN people p ON p.id=m.user_id
   WHERE m.workspace_id=p_workspace_id
  )
  SELECT jsonb_build_object(
   'contract','apsyntra-organizational-teams-v1','workspaceId',p_workspace_id,'actorId',actor,
   'revision',coalesce((SELECT revision FROM private.apsyntra_org_teams_revision
                        WHERE workspace_id=p_workspace_id),0),
   'teams',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,
       'memberCount',(SELECT count(*) FROM memberships m WHERE m.team_id=t.id))
       ORDER BY t.name,t.id) FROM private.apsyntra_org_teams t
       WHERE t.workspace_id=p_workspace_id),'[]'::jsonb),
   'members',coalesce((SELECT jsonb_agg(jsonb_build_object('teamId',m.team_id,
       'userId',m.id,'name',m.name,'email',m.email) ORDER BY m.team_id,m.name,m.id)
       FROM memberships m),'[]'::jsonb),
   'directory',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',p.id,
       'name',p.name,'email',p.email) ORDER BY p.name,p.id) FROM people p),'[]'::jsonb)
  )
 );
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_org_teams_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_org_teams_snapshot(uuid) TO authenticated;

CREATE FUNCTION public.apsyntra_org_teams_change(
 p_workspace_id uuid,p_action text,p_team_id uuid,p_user_id uuid,
 p_destination_team_id uuid,p_name text,p_expected_revision bigint
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 actor uuid := private.apsyntra_org_teams_actor(p_workspace_id);
 current_revision bigint;
 result_team uuid := p_team_id;
 clean_name text := btrim(p_name);
BEGIN
 IF p_action IS NULL OR p_action NOT IN
  ('create','rename','delete','add_member','remove_member','move_member','add_other_team')
  OR p_expected_revision IS NULL OR p_expected_revision < 0
 THEN RAISE EXCEPTION 'Invalid organizational Teams action or revision' USING ERRCODE='22023'; END IF;
 -- Reject irrelevant identifiers before writing any state or audit metadata.
 IF (p_action='create') <> (p_team_id IS NULL)
  OR (p_action IN ('create','rename')) <> (p_name IS NOT NULL)
  OR (p_action IN ('add_member','remove_member','move_member','add_other_team')) <> (p_user_id IS NOT NULL)
  OR (p_action IN ('move_member','add_other_team')) <> (p_destination_team_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Invalid organizational Teams action arguments' USING ERRCODE='22023'; END IF;

 INSERT INTO private.apsyntra_org_teams_revision(workspace_id) VALUES(p_workspace_id)
 ON CONFLICT DO NOTHING;
 SELECT revision INTO current_revision FROM private.apsyntra_org_teams_revision
 WHERE workspace_id=p_workspace_id FOR UPDATE;
 IF current_revision IS DISTINCT FROM p_expected_revision
 THEN RAISE EXCEPTION 'Stale organizational Teams revision' USING ERRCODE='PT409'; END IF;

 IF p_action IN ('create','rename') AND
   (clean_name IS NULL OR length(clean_name) NOT BETWEEN 1 AND 100)
 THEN RAISE EXCEPTION 'Invalid team name' USING ERRCODE='22023'; END IF;
 IF p_action <> 'create' AND NOT EXISTS(
  SELECT 1 FROM private.apsyntra_org_teams WHERE workspace_id=p_workspace_id AND id=p_team_id
 ) THEN RAISE EXCEPTION 'Team not found in current workspace' USING ERRCODE='42501'; END IF;

 IF p_action IN ('add_member','move_member','add_other_team') THEN
  IF NOT EXISTS(SELECT 1 FROM public.workspace_members wm
   JOIN public.profiles p ON p.id=wm.user_id
   WHERE wm.workspace_id=p_workspace_id AND wm.user_id=p_user_id
     AND wm.active IS TRUE AND p.status='active')
  THEN RAISE EXCEPTION 'Active workspace person required' USING ERRCODE='42501'; END IF;
 END IF;
 IF p_action IN ('move_member','add_other_team') THEN
  IF p_destination_team_id IS NULL OR p_destination_team_id=p_team_id OR NOT EXISTS(
    SELECT 1 FROM private.apsyntra_org_teams WHERE workspace_id=p_workspace_id AND id=p_destination_team_id
  ) THEN RAISE EXCEPTION 'Destination team not available' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS(SELECT 1 FROM private.apsyntra_org_team_members
    WHERE workspace_id=p_workspace_id AND team_id=p_team_id AND user_id=p_user_id)
  THEN RAISE EXCEPTION 'Source membership not found' USING ERRCODE='PT409'; END IF;
 END IF;

 CASE p_action
 WHEN 'create' THEN
  INSERT INTO private.apsyntra_org_teams(workspace_id,name)
  VALUES(p_workspace_id,clean_name) RETURNING id INTO result_team;
 WHEN 'rename' THEN
  UPDATE private.apsyntra_org_teams SET name=clean_name WHERE workspace_id=p_workspace_id AND id=p_team_id;
 WHEN 'delete' THEN
  DELETE FROM private.apsyntra_org_teams WHERE workspace_id=p_workspace_id AND id=p_team_id;
 WHEN 'remove_member' THEN
  DELETE FROM private.apsyntra_org_team_members
   WHERE workspace_id=p_workspace_id AND team_id=p_team_id AND user_id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found' USING ERRCODE='PT409'; END IF;
 ELSE
  INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id)
  VALUES(p_workspace_id,CASE WHEN p_action='add_member' THEN p_team_id ELSE p_destination_team_id END,p_user_id);
  IF p_action='move_member' THEN
   DELETE FROM private.apsyntra_org_team_members
    WHERE workspace_id=p_workspace_id AND team_id=p_team_id AND user_id=p_user_id;
  END IF;
 END CASE;

 UPDATE private.apsyntra_org_teams_revision SET revision=revision+1
 WHERE workspace_id=p_workspace_id RETURNING revision INTO current_revision;
 INSERT INTO private.apsyntra_org_teams_audit(workspace_id,revision,actor_id,action,team_id,user_id,destination_team_id)
 VALUES(p_workspace_id,current_revision,actor,p_action,result_team,p_user_id,p_destination_team_id);
 RETURN jsonb_build_object('contract','apsyntra-organizational-teams-change-v1',
  'workspaceId',p_workspace_id,'actorId',actor,'state','committed','action',p_action,
  'teamId',result_team,'revision',current_revision);
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'Team name or membership already exists' USING ERRCODE='PT409';
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint)
 TO authenticated;
COMMIT;
