-- CP-WS-TEAMS-DEPARTMENTS-14
-- Teams and departments are one list. A person can be in several teams, has one
-- main team (the department TimeTracker, overtime approvals and reports use) and
-- one job title. Teams have owners, a picture and join requests. Safe to run twice.
BEGIN;
SET LOCAL lock_timeout='10s';

-- ---------------------------------------------------------------------------
-- 1. Every team is one row of the department list.
-- ---------------------------------------------------------------------------
ALTER TABLE private.apsyntra_org_teams ADD COLUMN IF NOT EXISTS department_id uuid;
ALTER TABLE private.apsyntra_org_teams ADD COLUMN IF NOT EXISTS picture text;
ALTER TABLE private.apsyntra_org_team_members ADD COLUMN IF NOT EXISTS is_owner boolean NOT NULL DEFAULT false;
DO $constraints$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='apsyntra_org_teams_department_fkey') THEN
  ALTER TABLE private.apsyntra_org_teams ADD CONSTRAINT apsyntra_org_teams_department_fkey
   FOREIGN KEY (workspace_id,department_id) REFERENCES private.tt_department_catalog(workspace_id,id) ON DELETE CASCADE;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='apsyntra_org_teams_picture_check') THEN
  ALTER TABLE private.apsyntra_org_teams ADD CONSTRAINT apsyntra_org_teams_picture_check
   CHECK (picture IS NULL OR (length(picture)<=60000 AND picture ~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$'));
 END IF;
END $constraints$;
CREATE UNIQUE INDEX IF NOT EXISTS apsyntra_org_teams_department ON private.apsyntra_org_teams(department_id) WHERE department_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS private.apsyntra_team_requests_v1 (
 workspace_id uuid NOT NULL,
 team_id uuid NOT NULL,
 user_id uuid NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (team_id,user_id),
 FOREIGN KEY (workspace_id,team_id) REFERENCES private.apsyntra_org_teams(workspace_id,id) ON DELETE CASCADE,
 FOREIGN KEY (workspace_id,user_id) REFERENCES public.workspace_members(workspace_id,user_id) ON DELETE CASCADE
);
ALTER TABLE private.apsyntra_team_requests_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_team_requests_v1 FROM PUBLIC,anon,authenticated;

-- A department added, renamed or deleted anywhere is the same team here.
CREATE OR REPLACE FUNCTION private.apsyntra_team_from_department_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF TG_OP='INSERT' THEN
  UPDATE private.apsyntra_org_teams t SET department_id=NEW.id,name=NEW.name
  WHERE t.workspace_id=NEW.workspace_id AND t.department_id IS NULL AND lower(t.name)=lower(btrim(NEW.name));
  IF NOT FOUND THEN
   INSERT INTO private.apsyntra_org_teams(workspace_id,name,department_id) VALUES(NEW.workspace_id,btrim(NEW.name),NEW.id);
  END IF;
 ELSE
  UPDATE private.apsyntra_org_teams t SET name=btrim(NEW.name) WHERE t.department_id=NEW.id;
 END IF;
 RETURN NULL;
END $function$;

-- Everyone is a member of their main team. Changing it moves the person, unless the
-- Teams window asks to keep the earlier team as an extra one.
CREATE OR REPLACE FUNCTION private.apsyntra_team_from_main_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE target uuid;
BEGIN
 IF TG_OP<>'DELETE' THEN
  SELECT t.id INTO target FROM private.apsyntra_org_teams t JOIN private.tt_department_catalog c ON c.id=t.department_id
  WHERE t.workspace_id=NEW.workspace_id AND lower(btrim(c.name))=lower(btrim(NEW.department));
  -- A rename changes people first and the list second: the team stays the same.
  IF target IS NULL THEN RETURN NULL; END IF;
  INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id)
  SELECT NEW.workspace_id,target,NEW.user_id
  WHERE EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=NEW.workspace_id AND m.user_id=NEW.user_id)
  ON CONFLICT DO NOTHING;
  DELETE FROM private.apsyntra_team_requests_v1 r WHERE r.team_id=target AND r.user_id=NEW.user_id;
 END IF;
 IF TG_OP<>'INSERT' AND coalesce(current_setting('apsyntra.team_keep',true),'')<>'on' THEN
  DELETE FROM private.apsyntra_org_team_members m USING private.apsyntra_org_teams t,private.tt_department_catalog c
  WHERE m.workspace_id=OLD.workspace_id AND m.user_id=OLD.user_id AND t.id=m.team_id AND c.id=t.department_id
   AND lower(btrim(c.name))=lower(btrim(OLD.department)) AND t.id IS DISTINCT FROM target;
 END IF;
 RETURN NULL;
END $function$;

-- Someone who comes back to the workspace is in their main team again.
CREATE OR REPLACE FUNCTION private.apsyntra_team_from_member_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id)
 SELECT NEW.workspace_id,t.id,NEW.user_id
 FROM private.tt_employee_departments d
 JOIN private.tt_department_catalog c ON c.workspace_id=d.workspace_id AND lower(btrim(c.name))=lower(btrim(d.department))
 JOIN private.apsyntra_org_teams t ON t.department_id=c.id
 WHERE d.workspace_id=NEW.workspace_id AND d.user_id=NEW.user_id
 ON CONFLICT DO NOTHING;
 RETURN NULL;
END $function$;

-- Bring today's teams in line. The two lists used different names for the same teams.
DO $unify$
DECLARE dept record; old_name text; hit uuid;
BEGIN
 FOR dept IN SELECT c.* FROM private.tt_department_catalog c
  WHERE NOT EXISTS(SELECT 1 FROM private.apsyntra_org_teams t WHERE t.department_id=c.id) ORDER BY c.workspace_id,c.position,c.name LOOP
  hit:=NULL;
  SELECT t.id INTO hit FROM private.apsyntra_org_teams t
  WHERE t.workspace_id=dept.workspace_id AND t.department_id IS NULL AND lower(t.name)=lower(btrim(dept.name));
  IF hit IS NULL THEN
   SELECT x.o INTO old_name FROM (VALUES
    ('finance','Finance & Accounting'),('hr/admin','Human Resources (HR)'),('ojt','On-The-Job Training (Intern)'),
    ('general administration','General Administrator (CEO)'),('engineering','Engineering (iFAB)')) x(o,n)
   WHERE lower(x.n)=lower(btrim(dept.name));
   SELECT t.id INTO hit FROM private.apsyntra_org_teams t
   WHERE t.workspace_id=dept.workspace_id AND t.department_id IS NULL AND lower(t.name)=old_name;
   -- One "Engineering" team becomes iFAB and RND: each person follows their department.
   IF hit IS NOT NULL AND old_name='engineering' THEN
    DELETE FROM private.apsyntra_org_team_members m WHERE m.team_id=hit AND NOT EXISTS(SELECT 1 FROM private.tt_employee_departments d
     WHERE d.workspace_id=m.workspace_id AND d.user_id=m.user_id AND lower(btrim(d.department))=lower(btrim(dept.name)));
   END IF;
  END IF;
  IF hit IS NULL THEN
   INSERT INTO private.apsyntra_org_teams(workspace_id,name,department_id) VALUES(dept.workspace_id,btrim(dept.name),dept.id);
  ELSE
   UPDATE private.apsyntra_org_teams SET department_id=dept.id,name=btrim(dept.name) WHERE id=hit;
  END IF;
 END LOOP;
 INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id)
 SELECT d.workspace_id,t.id,d.user_id FROM private.tt_employee_departments d
 JOIN private.tt_department_catalog c ON c.workspace_id=d.workspace_id AND lower(btrim(c.name))=lower(btrim(d.department))
 JOIN private.apsyntra_org_teams t ON t.department_id=c.id
 JOIN public.workspace_members m ON m.workspace_id=d.workspace_id AND m.user_id=d.user_id
 ON CONFLICT DO NOTHING;
END $unify$;

DROP TRIGGER IF EXISTS apsyntra_team_link ON private.tt_department_catalog;
CREATE TRIGGER apsyntra_team_link AFTER INSERT OR UPDATE OF name ON private.tt_department_catalog
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_team_from_department_v1();
DROP TRIGGER IF EXISTS apsyntra_team_main ON private.tt_employee_departments;
CREATE TRIGGER apsyntra_team_main AFTER INSERT OR DELETE OR UPDATE OF department ON private.tt_employee_departments
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_team_from_main_v1();
DROP TRIGGER IF EXISTS apsyntra_team_member ON public.workspace_members;
CREATE TRIGGER apsyntra_team_member AFTER INSERT ON public.workspace_members
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_team_from_member_v1();

-- The earlier console wrote teams without their department.
DO $retire$
BEGIN
 IF to_regprocedure('public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint)') IS NOT NULL THEN
  REVOKE ALL ON FUNCTION public.apsyntra_org_teams_change(uuid,text,uuid,uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated;
 END IF;
END $retire$;

-- ---------------------------------------------------------------------------
-- 2. Reading teams: every active member of the workspace.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.apsyntra_team_can_edit_v1(p_actor uuid,p_workspace uuid,p_team uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT private.apsyntra_workspace_teams_manager(p_actor,p_workspace) OR EXISTS(
  SELECT 1 FROM private.apsyntra_org_team_members m WHERE m.workspace_id=p_workspace AND m.team_id=p_team AND m.user_id=p_actor AND m.is_owner)
$function$;

CREATE OR REPLACE FUNCTION public.apsyntra_teams_v2(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); manager boolean;
BEGIN
 manager:=private.apsyntra_workspace_teams_manager(actor,p_workspace_id) IS TRUE;
 RETURN (WITH people AS (
   SELECT p.id,coalesce(nullif(btrim(p.display_name),''),'Employee') AS name,coalesce(p.email,'') AS email,p.avatar_path,
    (SELECT j.job_title FROM private.apsyntra_employee_job_titles j WHERE j.workspace_id=p_workspace_id AND j.user_id=p.id) AS title,
    (SELECT d.department FROM private.tt_employee_departments d WHERE d.workspace_id=p_workspace_id AND d.user_id=p.id) AS department
   FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
   WHERE m.workspace_id=p_workspace_id AND m.active IS TRUE AND p.status='active'
  ),teams AS (
   SELECT t.id,c.name,c.kind,c.position,t.picture,private.apsyntra_team_can_edit_v1(actor,p_workspace_id,t.id) AS can_edit
   FROM private.apsyntra_org_teams t JOIN private.tt_department_catalog c ON c.id=t.department_id WHERE t.workspace_id=p_workspace_id
  )
  SELECT jsonb_build_object('contract','apsyntra-teams-v2','workspaceId',p_workspace_id,'actorId',actor,'canManage',manager,
   'teams',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'kind',t.kind,'picture',t.picture,'canEdit',t.can_edit,
     'requested',EXISTS(SELECT 1 FROM private.apsyntra_team_requests_v1 r WHERE r.team_id=t.id AND r.user_id=actor))
     ORDER BY t.position,lower(t.name)) FROM teams t),'[]'::jsonb),
   'members',coalesce((SELECT jsonb_agg(jsonb_build_object('teamId',m.team_id,'userId',m.user_id,'owner',m.is_owner,
     'main',coalesce(lower(btrim(p.department))=lower(btrim(t.name)),false)) ORDER BY m.team_id,m.user_id)
     FROM private.apsyntra_org_team_members m JOIN teams t ON t.id=m.team_id JOIN people p ON p.id=m.user_id WHERE m.workspace_id=p_workspace_id),'[]'::jsonb),
   'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'email',p.email,'avatarPath',p.avatar_path,'jobTitle',p.title)
     ORDER BY lower(p.name),p.id) FROM people p),'[]'::jsonb),
   'requests',coalesce((SELECT jsonb_agg(jsonb_build_object('teamId',r.team_id,'userId',r.user_id,'at',r.requested_at) ORDER BY r.requested_at,r.user_id)
     FROM private.apsyntra_team_requests_v1 r JOIN teams t ON t.id=r.team_id AND t.can_edit JOIN people p ON p.id=r.user_id),'[]'::jsonb)));
END $function$;

-- Boards that everyone in the team is on, as far as the reader may see them.
CREATE OR REPLACE FUNCTION public.apsyntra_team_boards_v1(p_workspace_id uuid,p_team_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); team uuid[]; rows jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_org_teams t WHERE t.workspace_id=p_workspace_id AND t.id=p_team_id AND t.department_id IS NOT NULL) THEN
  RAISE EXCEPTION 'This team no longer exists' USING ERRCODE='P0002'; END IF;
 SELECT coalesce(array_agg(m.user_id),'{}'::uuid[]) INTO team FROM private.apsyntra_org_team_members m
 JOIN public.workspace_members w ON w.workspace_id=m.workspace_id AND w.user_id=m.user_id AND w.active IS TRUE
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active' WHERE m.workspace_id=p_workspace_id AND m.team_id=p_team_id;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'type',b.type,'memberCount',b.total,
   'members',(SELECT coalesce(jsonb_agg(x.user_id),'[]'::jsonb) FROM (SELECT m.user_id FROM public.work_board_members m WHERE m.board_id=b.id
     ORDER BY m.user_id=ANY(team) DESC,m.user_id LIMIT 3) x)) ORDER BY lower(b.name),b.id),'[]'::jsonb) INTO rows
 FROM (SELECT b.id,b.name,coalesce(to_jsonb(b)->>'board_type','main') AS type,
    (SELECT count(*) FROM public.work_board_members m WHERE m.board_id=b.id) AS total
   FROM public.work_boards b WHERE b.workspace_id=p_workspace_id AND b.archived_at IS NULL AND b.trashed_at IS NULL AND b.status='active'
    AND cardinality(team)>0 AND private.wm_board_shared_rules_v1(b.id)
    AND (SELECT count(*) FROM public.work_board_members m WHERE m.board_id=b.id AND m.user_id=ANY(team))=cardinality(team)
    AND public.work_board_access(b.id,'view') ORDER BY lower(b.name),b.id LIMIT 300) b;
 RETURN jsonb_build_object('contract','apsyntra-team-boards-v1','workspaceId',p_workspace_id,'teamId',p_team_id,'boards',rows);
END $function$;

-- ---------------------------------------------------------------------------
-- 3. Changing teams. Admins do everything; a team's owners manage their own team.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.apsyntra_team_set_main_v1(p_workspace uuid,p_user uuid,p_team uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE department_name text;
BEGIN
 SELECT c.name INTO department_name FROM private.apsyntra_org_teams t JOIN private.tt_department_catalog c ON c.id=t.department_id
 WHERE t.workspace_id=p_workspace AND t.id=p_team;
 IF department_name IS NULL THEN RAISE EXCEPTION 'This team no longer exists' USING ERRCODE='P0002'; END IF;
 IF private.tt_ojt_eligible_shared(p_workspace,p_user) AND NOT EXISTS(SELECT 1 FROM private.apsyntra_org_teams t
   JOIN private.tt_department_catalog c ON c.id=t.department_id WHERE t.id=p_team AND c.kind='internship') THEN
  RAISE EXCEPTION 'The shared OJT login must keep the OJT team as its main team' USING ERRCODE='22023'; END IF;
 PERFORM set_config('apsyntra.team_keep','on',true);
 PERFORM public.apsyntra_workspace_employee_set_v1(p_workspace,p_user,department_name,NULL);
 PERFORM set_config('apsyntra.team_keep','',true);
END $function$;

CREATE OR REPLACE FUNCTION public.apsyntra_team_change_v2(p_workspace_id uuid,p_action text,p_team_id uuid DEFAULT NULL,
 p_user_ids uuid[] DEFAULT NULL,p_name text DEFAULT NULL,p_picture text DEFAULT NULL,p_expected_count integer DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 manager boolean; editor boolean; target uuid:=p_team_id; dept uuid; dept_name text; person uuid; other uuid; is_main boolean;
 rev bigint; done integer; people uuid[]:=coalesce(p_user_ids,'{}'::uuid[]);
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('create','rename','delete','picture','add','remove','owner_on','owner_off','main','request','cancel','approve','decline')
  OR (p_action='create')<>(p_team_id IS NULL) OR (p_action IN ('create','rename'))<>(p_name IS NOT NULL)
  OR cardinality(people)>200 OR array_position(people,NULL) IS NOT NULL
  OR cardinality(people)<>(SELECT count(DISTINCT x) FROM unnest(people) x)
  OR (p_action IN ('remove','owner_on','owner_off','main','approve','decline') AND cardinality(people)<>1)
  OR (p_action='add' AND cardinality(people)<1) OR (p_action IN ('rename','delete','picture','request','cancel') AND cardinality(people)<>0) THEN
  RAISE EXCEPTION 'Invalid team change' USING ERRCODE='22023'; END IF;
 PERFORM private.tt_department_catalog_init(p_workspace_id);
 INSERT INTO private.apsyntra_org_teams_revision(workspace_id) VALUES(p_workspace_id) ON CONFLICT DO NOTHING;
 PERFORM 1 FROM private.apsyntra_org_teams_revision WHERE workspace_id=p_workspace_id FOR UPDATE;
 manager:=private.apsyntra_workspace_teams_manager(actor,p_workspace_id) IS TRUE;
 IF target IS NOT NULL THEN
  SELECT c.id,c.name INTO dept,dept_name FROM private.apsyntra_org_teams t JOIN private.tt_department_catalog c ON c.id=t.department_id
  WHERE t.workspace_id=p_workspace_id AND t.id=target;
  IF dept IS NULL THEN RAISE EXCEPTION 'This team no longer exists' USING ERRCODE='P0002'; END IF;
 END IF;
 editor:=manager OR (target IS NOT NULL AND private.apsyntra_team_can_edit_v1(actor,p_workspace_id,target));
 IF p_action IN ('create','rename','delete','main') AND NOT manager THEN
  RAISE EXCEPTION 'Only an Admin can do this' USING ERRCODE='42501'; END IF;
 IF p_action IN ('picture','add','owner_on','owner_off','approve','decline') AND NOT editor
  OR p_action='remove' AND NOT editor AND people[1]<>actor THEN
  RAISE EXCEPTION 'Only an Admin or an owner of this team can do this' USING ERRCODE='42501'; END IF;
 IF p_action IN ('create','add','main','approve') AND (SELECT count(*) FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
   WHERE m.workspace_id=p_workspace_id AND m.active IS TRUE AND m.user_id=ANY(people))<>cardinality(people) THEN
  RAISE EXCEPTION 'Only active people of this workspace can be in a team' USING ERRCODE='22023'; END IF;

 IF p_action IN ('create','rename','delete') THEN
  IF p_action='delete' THEN
   SELECT count(*) INTO done FROM private.apsyntra_org_team_members m WHERE m.team_id=target;
   IF p_expected_count IS NOT NULL AND p_expected_count<>done THEN
    RAISE EXCEPTION 'The people in this team changed. Look again and confirm.' USING ERRCODE='40001'; END IF;
   -- People with another team get that one as their main team.
   FOR person,other IN SELECT d.user_id,(SELECT m.team_id FROM private.apsyntra_org_team_members m
     WHERE m.workspace_id=p_workspace_id AND m.user_id=d.user_id AND m.team_id<>target ORDER BY m.added_at,m.team_id LIMIT 1)
    FROM private.tt_employee_departments d WHERE d.workspace_id=p_workspace_id AND lower(btrim(d.department))=lower(btrim(dept_name)) LOOP
    IF other IS NOT NULL AND EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
      WHERE m.workspace_id=p_workspace_id AND m.user_id=person AND m.active IS TRUE) THEN
     PERFORM private.apsyntra_team_set_main_v1(p_workspace_id,person,other); END IF;
   END LOOP;
  END IF;
  PERFORM public.apsyntra_workspace_department_mutate_v1(p_workspace_id,CASE p_action WHEN 'create' THEN 'add' ELSE p_action END,dept,p_name,
   (SELECT s.revision FROM private.tt_department_catalog_state s WHERE s.workspace_id=p_workspace_id),
   (SELECT count(*)::integer FROM private.tt_employee_departments d WHERE d.workspace_id=p_workspace_id AND d.department=dept_name));
  IF p_action='create' THEN
   SELECT t.id INTO target FROM private.apsyntra_org_teams t JOIN private.tt_department_catalog c ON c.id=t.department_id
   WHERE t.workspace_id=p_workspace_id AND lower(c.name)=lower(regexp_replace(btrim(p_name),'\s+',' ','g'));
   IF p_picture IS NOT NULL THEN UPDATE private.apsyntra_org_teams SET picture=p_picture WHERE id=target; END IF;
  END IF;
 ELSIF p_action='picture' THEN
  UPDATE private.apsyntra_org_teams SET picture=p_picture WHERE id=target;
 ELSIF p_action='request' THEN
  IF EXISTS(SELECT 1 FROM private.apsyntra_org_team_members m WHERE m.team_id=target AND m.user_id=actor) THEN
   RAISE EXCEPTION 'You are already in this team' USING ERRCODE='22023'; END IF;
  INSERT INTO private.apsyntra_team_requests_v1(workspace_id,team_id,user_id) VALUES(p_workspace_id,target,actor) ON CONFLICT DO NOTHING;
 ELSIF p_action='cancel' THEN
  DELETE FROM private.apsyntra_team_requests_v1 WHERE team_id=target AND user_id=actor;
 ELSIF p_action IN ('approve','decline') THEN
  DELETE FROM private.apsyntra_team_requests_v1 WHERE team_id=target AND user_id=people[1];
  IF NOT FOUND THEN RAISE EXCEPTION 'This request was already answered' USING ERRCODE='P0002'; END IF;
 ELSIF p_action IN ('owner_on','owner_off') THEN
  UPDATE private.apsyntra_org_team_members SET is_owner=(p_action='owner_on') WHERE team_id=target AND user_id=people[1];
  IF NOT FOUND THEN RAISE EXCEPTION 'This person is not in the team' USING ERRCODE='P0002'; END IF;
 ELSIF p_action='main' THEN
  PERFORM private.apsyntra_team_set_main_v1(p_workspace_id,people[1],target);
 ELSIF p_action='remove' THEN
  SELECT EXISTS(SELECT 1 FROM private.tt_employee_departments d WHERE d.workspace_id=p_workspace_id AND d.user_id=people[1]
   AND lower(btrim(d.department))=lower(btrim(dept_name))) INTO is_main;
  IF is_main THEN
   IF NOT manager THEN RAISE EXCEPTION 'This is their main team. Ask an Admin to choose another main team first.' USING ERRCODE='42501'; END IF;
   SELECT m.team_id INTO other FROM private.apsyntra_org_team_members m WHERE m.workspace_id=p_workspace_id AND m.user_id=people[1] AND m.team_id<>target
   ORDER BY m.added_at,m.team_id LIMIT 1;
   IF other IS NULL THEN RAISE EXCEPTION 'This is their only team. Add them to another team first: TimeTracker needs one.' USING ERRCODE='22023'; END IF;
   PERFORM private.apsyntra_team_set_main_v1(p_workspace_id,people[1],other);
  END IF;
  DELETE FROM private.apsyntra_org_team_members WHERE team_id=target AND user_id=people[1];
 END IF;

 IF p_action IN ('create','add','approve') AND cardinality(people)>0 THEN
  INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id)
  SELECT p_workspace_id,target,x FROM unnest(people) x ON CONFLICT DO NOTHING;
  DELETE FROM private.apsyntra_team_requests_v1 r WHERE r.team_id=target AND r.user_id=ANY(people);
  -- Someone without a main team gets this one, when an Admin adds them.
  IF manager THEN
   FOREACH person IN ARRAY people LOOP
    IF NOT EXISTS(SELECT 1 FROM private.tt_employee_departments d WHERE d.workspace_id=p_workspace_id AND d.user_id=person) THEN
     PERFORM private.apsyntra_team_set_main_v1(p_workspace_id,person,target); END IF;
   END LOOP;
  END IF;
 END IF;

 FOREACH person IN ARRAY CASE WHEN cardinality(people)=0 THEN ARRAY[NULL::uuid] ELSE people END LOOP
  UPDATE private.apsyntra_org_teams_revision SET revision=revision+1 WHERE workspace_id=p_workspace_id RETURNING revision INTO rev;
  INSERT INTO private.apsyntra_org_teams_audit(workspace_id,revision,actor_id,action,team_id,user_id) VALUES(p_workspace_id,rev,actor,p_action,target,person);
 END LOOP;
 RETURN public.apsyntra_teams_v2(p_workspace_id)||jsonb_build_object('changed',jsonb_build_object('action',p_action,'teamId',target));
END $function$;

-- ---------------------------------------------------------------------------
-- 4. The card shown for a person: who they are and how to reach them.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apsyntra_person_card_v1(p_workspace_id uuid,p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); card jsonb;
BEGIN
 SELECT jsonb_build_object('contract','apsyntra-person-card-v1','workspaceId',p_workspace_id,'id',p.id,
  'name',coalesce(nullif(btrim(p.display_name),''),'Employee'),'avatarPath',p.avatar_path,'email',coalesce(p.email,''),
  'role',private.apsyntra_workspace_role_of(p.id,p_workspace_id),
  'jobTitle',(SELECT j.job_title FROM private.apsyntra_employee_job_titles j WHERE j.workspace_id=p_workspace_id AND j.user_id=p.id),
  'team',main.department,
  'teams',coalesce((SELECT jsonb_agg(t.name ORDER BY t.name) FROM private.apsyntra_org_team_members m JOIN private.apsyntra_org_teams t ON t.id=m.team_id
    WHERE m.workspace_id=p_workspace_id AND m.user_id=p.id AND lower(btrim(t.name)) IS DISTINCT FROM lower(btrim(main.department))),'[]'::jsonb),
  'phone',d.phone,'mobile',d.mobile) INTO card
 FROM public.profiles p JOIN public.workspace_members m ON m.user_id=p.id AND m.workspace_id=p_workspace_id AND m.active IS TRUE
 LEFT JOIN private.apsyntra_personal_profile_details d ON d.user_id=p.id
 LEFT JOIN private.tt_employee_departments main ON main.workspace_id=p_workspace_id AND main.user_id=p.id
 WHERE p.id=p_user_id AND p.status='active';
 IF card IS NULL THEN RAISE EXCEPTION 'This person is not in this workspace' USING ERRCODE='P0002'; END IF;
 RETURN card;
END $function$;

-- ---------------------------------------------------------------------------
-- 5. Extra teams in the workspace list, and teams in the @ list of updates.
-- ---------------------------------------------------------------------------
DO $patch$
DECLARE src text; old_text text; fn regprocedure;
BEGIN
 fn:=to_regprocedure('public.apsyntra_workspace_people_v1(uuid)');
 IF fn IS NOT NULL THEN
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('apsyntra_org_team_members' in src)=0 THEN
   old_text:='''teams'', ''[]''::jsonb,';
   IF position(old_text in src)=0 THEN RAISE EXCEPTION 'apsyntra_workspace_people_v1 is not the version this change was written for'; END IF;
   EXECUTE replace(src,old_text,'''teams'', coalesce((SELECT jsonb_agg(t.name ORDER BY t.name) FROM private.apsyntra_org_team_members tm JOIN private.apsyntra_org_teams t ON t.id = tm.team_id WHERE tm.workspace_id = p_workspace_id AND tm.user_id = p.id AND NOT EXISTS (SELECT 1 FROM private.tt_employee_departments d WHERE d.workspace_id = p_workspace_id AND d.user_id = p.id AND lower(btrim(d.department)) = lower(btrim(t.name)))), ''[]''::jsonb),');
  END IF;
 END IF;
 fn:=to_regprocedure('public.wm_board_mention_directory_v2(uuid,uuid)');
 IF fn IS NOT NULL THEN
  src:=replace(pg_get_functiondef(fn),E'\r','');
  IF position('apsyntra_org_team_members' in src)=0 THEN
   old_text:='''people'',people,''itemMembers'',members,';
   IF position(old_text in src)=0 THEN RAISE EXCEPTION 'wm_board_mention_directory_v2 is not the version this change was written for'; END IF;
   EXECUTE replace(src,old_text,old_text||'''teams'',coalesce((SELECT jsonb_agg(jsonb_build_object(''id'',q.id,''label'',q.name,''members'',q.members) ORDER BY lower(q.name),q.id) FROM (SELECT t.id,t.name,jsonb_agg(tm.user_id ORDER BY tm.user_id) AS members FROM private.apsyntra_org_teams t JOIN public.work_boards b ON b.id=p_board_id AND b.workspace_id=t.workspace_id JOIN private.apsyntra_org_team_members tm ON tm.team_id=t.id JOIN public.work_board_members bm ON bm.board_id=p_board_id AND bm.user_id=tm.user_id GROUP BY t.id,t.name) q),''[]''::jsonb),');
  END IF;
 END IF;
END $patch$;

REVOKE ALL ON FUNCTION private.apsyntra_team_from_department_v1(),private.apsyntra_team_from_main_v1(),private.apsyntra_team_from_member_v1(),
 private.apsyntra_team_can_edit_v1(uuid,uuid,uuid),private.apsyntra_team_set_main_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.apsyntra_teams_v2(uuid),public.apsyntra_team_boards_v1(uuid,uuid),
 public.apsyntra_team_change_v2(uuid,text,uuid,uuid[],text,text,integer),public.apsyntra_person_card_v1(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_teams_v2(uuid),public.apsyntra_team_boards_v1(uuid,uuid),
 public.apsyntra_team_change_v2(uuid,text,uuid,uuid[],text,text,integer),public.apsyntra_person_card_v1(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
