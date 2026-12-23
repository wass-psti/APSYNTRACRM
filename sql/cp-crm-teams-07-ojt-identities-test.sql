\set ON_ERROR_STOP on
-- Standalone disposable PostgreSQL fixture for CP-CRM-TEAMS-07. No production data.
-- Roles are cluster-wide; CI may already have created them for another fixture database.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;
CREATE SCHEMA auth;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,email text,status text);
CREATE TABLE public.workspace_members(workspace_id uuid REFERENCES public.workspaces,
 user_id uuid REFERENCES public.profiles,active boolean,PRIMARY KEY(workspace_id,user_id));
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT nullif(current_setting('fixture.actor',true),'')::uuid $$;
CREATE FUNCTION public.current_workspace_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT nullif(current_setting('fixture.workspace',true),'')::uuid $$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT CASE WHEN current_setting('fixture.signed',true)='yes' THEN auth.uid() END $$;
CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean LANGUAGE sql STABLE AS
 $$ SELECT current_setting('fixture.admin',true)='yes' $$;
-- Minimal shape of the deployed TimeTracker OJT roster (after CP-TT-OJT-03).
CREATE TABLE private.tt_ojt_shared_accounts(workspace_id uuid,board_id uuid,shared_user_id uuid,
 enabled boolean NOT NULL DEFAULT false,PRIMARY KEY(workspace_id,board_id,shared_user_id));
CREATE TABLE private.tt_ojt_interns(id uuid PRIMARY KEY,workspace_id uuid,board_id uuid,shared_user_id uuid,
 display_name text,active boolean NOT NULL DEFAULT true);
INSERT INTO public.workspaces VALUES
 ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO public.profiles VALUES
 ('20000000-0000-4000-8000-000000000001','Fixture admin','admin@example.test','active'),
 ('20000000-0000-4000-8000-000000000009','OJT shared','ojt@example.test','active');
INSERT INTO public.workspace_members VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',true),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000009',true);
INSERT INTO private.tt_ojt_shared_accounts VALUES
 ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000009',true);
INSERT INTO private.tt_ojt_interns VALUES
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000009','Ana Intern',true),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000009','Ben Intern',true),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000009','Cy Inactive',false);
\ir ../supabase/migrations/20261204105716_cp_crm_teams_03a1_organizational_persistence.sql
\ir ../supabase/migrations/20261207100000_cp_crm_teams_07_ojt_identities.sql
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SET fixture.workspace='10000000-0000-4000-8000-000000000001';
SET fixture.signed='yes';
SET fixture.admin='yes';
DO $$
DECLARE
 w uuid:='10000000-0000-4000-8000-000000000001';
 ana uuid:='40000000-0000-4000-8000-000000000001';
 ben uuid:='40000000-0000-4000-8000-000000000002';
 inactive uuid:='40000000-0000-4000-8000-000000000003';
 ojt uuid;other uuid;s jsonb;r jsonb;
BEGIN
 s:=public.apsyntra_org_teams_ojt_snapshot(w);
 IF s->>'contract'<>'apsyntra-organizational-teams-ojt-v1' OR jsonb_array_length(s->'identities')<>2
  OR s->>'revision'<>'0' THEN RAISE EXCEPTION 'initial OJT snapshot mismatch: %',s; END IF;
 ojt:=(public.apsyntra_org_teams_change(w,'create',null,null,null,'OJT',0)->>'teamId')::uuid;
 other:=(public.apsyntra_org_teams_change(w,'create',null,null,null,'Engineering',1)->>'teamId')::uuid;
 r:=public.apsyntra_org_teams_ojt_change(w,'add_ojt',ojt,ana,2);
 IF r->>'revision'<>'3' OR r->>'state'<>'committed' THEN RAISE EXCEPTION 'add_ojt receipt %',r; END IF;
 BEGIN PERFORM public.apsyntra_org_teams_ojt_change(w,'add_ojt',ojt,ana,3);
  RAISE EXCEPTION 'duplicate intern accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.apsyntra_org_teams_ojt_change(w,'add_ojt',ojt,inactive,3);
  RAISE EXCEPTION 'inactive intern accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.apsyntra_org_teams_ojt_change(w,'add_ojt',ojt,ben,2);
  RAISE EXCEPTION 'stale revision accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.apsyntra_org_teams_ojt_change(w,'add_all_ojt',ojt,ben,3);
  RAISE EXCEPTION 'add_all with intern accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.apsyntra_org_teams_ojt_change(w,'add_all_ojt',ojt,null,3);
 IF r->>'added'<>'1' OR r->>'revision'<>'4' THEN RAISE EXCEPTION 'add_all receipt %',r; END IF;
 BEGIN PERFORM public.apsyntra_org_teams_ojt_change(w,'add_all_ojt',ojt,null,4);
  RAISE EXCEPTION 'empty add_all accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.apsyntra_org_teams_ojt_change(w,'add_ojt',other,ana,4);
 s:=public.apsyntra_org_teams_ojt_snapshot(w);
 IF jsonb_array_length(s->'members')<>3 OR s->>'revision'<>'5' THEN RAISE EXCEPTION 'members readback %',s; END IF;
 -- Shared revision: the existing Teams snapshot sees the same counter.
 IF public.apsyntra_org_teams_snapshot(w)->>'revision'<>'5' THEN RAISE EXCEPTION 'revision not shared'; END IF;
 PERFORM public.apsyntra_org_teams_ojt_change(w,'remove_ojt',other,ana,5);
 BEGIN PERFORM public.apsyntra_org_teams_ojt_change(w,'remove_ojt',other,ana,6);
  RAISE EXCEPTION 'missing removal accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 -- Deleting a team removes its intern memberships.
 PERFORM public.apsyntra_org_teams_change(w,'delete',other,null,null,null,6);
 IF jsonb_array_length(public.apsyntra_org_teams_ojt_snapshot(w)->'members')<>2 THEN RAISE EXCEPTION 'cascade mismatch'; END IF;
END $$;
-- A deactivated intern disappears from the directory and from team listings.
RESET ROLE;
UPDATE private.tt_ojt_interns SET active=false WHERE id='40000000-0000-4000-8000-000000000002';
SET ROLE authenticated;
DO $$ DECLARE s jsonb:=public.apsyntra_org_teams_ojt_snapshot('10000000-0000-4000-8000-000000000001'); BEGIN
 IF jsonb_array_length(s->'identities')<>1 OR jsonb_array_length(s->'members')<>1 THEN RAISE EXCEPTION 'inactive intern still listed %',s; END IF;
END $$;
-- Non-administrators and unsigned callers are denied; audit rows record intern IDs.
SET fixture.admin='no';
DO $$ BEGIN
 PERFORM public.apsyntra_org_teams_ojt_snapshot('10000000-0000-4000-8000-000000000001');
 RAISE EXCEPTION 'non-admin snapshot accepted';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
SET fixture.admin='yes';SET fixture.signed='no';
DO $$ BEGIN
 PERFORM public.apsyntra_org_teams_ojt_change('10000000-0000-4000-8000-000000000001','add_all_ojt',gen_random_uuid(),null,7);
 RAISE EXCEPTION 'unsigned change accepted';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM private.apsyntra_org_teams_audit WHERE ojt_intern_id IS NOT NULL OR action='add_all_ojt')<>4
 THEN RAISE EXCEPTION 'OJT audit mismatch'; END IF;
 IF has_table_privilege('authenticated','private.apsyntra_org_team_ojt_members','SELECT')
 THEN RAISE EXCEPTION 'direct table access granted'; END IF;
END $$;
SELECT 'CP-CRM-TEAMS-07 OJT identities: PASS';
