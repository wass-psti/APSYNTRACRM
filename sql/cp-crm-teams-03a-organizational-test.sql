\set ON_ERROR_STOP on
-- Standalone disposable PostgreSQL fixture. No production URL, secrets or data.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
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
 $$ SELECT current_setting('fixture.admin',true)='yes' AND EXISTS(
 SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
 WHERE m.user_id=auth.uid() AND m.workspace_id=public.current_workspace_id(auth.uid())
 AND m.active AND p.status='active') $$;
INSERT INTO public.workspaces VALUES
 ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO public.profiles VALUES
 ('20000000-0000-4000-8000-000000000001','Fixture admin','admin@example.test','active'),
 ('20000000-0000-4000-8000-000000000002','Fixture employee','employee@example.test','active'),
 ('20000000-0000-4000-8000-000000000003','Outside employee','outside@example.test','active');
INSERT INTO public.workspace_members VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',true),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',true),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003',true);
\ir cp-crm-teams-03a-organizational-CANDIDATE-NOT-APPLIED.sql
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SET fixture.workspace='10000000-0000-4000-8000-000000000001';
SET fixture.signed='yes';
SET fixture.admin='yes';
DO $$
DECLARE
 w uuid:='10000000-0000-4000-8000-000000000001';
 other_w uuid:='10000000-0000-4000-8000-000000000002';
 person uuid:='20000000-0000-4000-8000-000000000002';
 outsider uuid:='20000000-0000-4000-8000-000000000003';
 a uuid;b uuid;s jsonb;
BEGIN
 s:=public.apsyntra_org_teams_snapshot(w);
 IF s->>'revision'<>'0' OR jsonb_array_length(s->'teams')<>0
  OR jsonb_array_length(s->'directory')<>2 THEN RAISE EXCEPTION 'initial snapshot mismatch'; END IF;
 BEGIN
  PERFORM public.apsyntra_org_teams_change(w,'create',null,outsider,null,'Invalid audit target',0);
  RAISE EXCEPTION 'irrelevant audit target accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 a:=(public.apsyntra_org_teams_change(w,'create',null,null,null,' Alpha ',0)->>'teamId')::uuid;
 b:=(public.apsyntra_org_teams_change(w,'create',null,null,null,'Beta',1)->>'teamId')::uuid;
 PERFORM public.apsyntra_org_teams_change(w,'rename',a,null,null,'Alpha renamed',2);
 PERFORM public.apsyntra_org_teams_change(w,'add_member',a,person,null,null,3);
 PERFORM public.apsyntra_org_teams_change(w,'add_other_team',a,person,b,null,4);
 s:=public.apsyntra_org_teams_snapshot(w);
 IF s->>'revision'<>'5' OR jsonb_array_length(s->'members')<>2
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s->'teams') t WHERE t->>'id'=a::text AND t->>'name'='Alpha renamed')
 THEN RAISE EXCEPTION 'membership/rename readback mismatch'; END IF;
 BEGIN
  PERFORM public.apsyntra_org_teams_change(w,'add_member',a,person,null,null,5);
  RAISE EXCEPTION 'duplicate accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_org_teams_change(w,'rename',a,null,null,'Stale',4);
  RAISE EXCEPTION 'stale revision accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_org_teams_change(w,'add_member',a,outsider,null,null,5);
  RAISE EXCEPTION 'foreign member accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_org_teams_snapshot(other_w);
  RAISE EXCEPTION 'foreign workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_org_teams_change(w,'grant_admin',a,person,null,null,5);
  RAISE EXCEPTION 'authority operation accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM public.apsyntra_org_teams_change(w,'remove_member',b,person,null,null,5);
 PERFORM public.apsyntra_org_teams_change(w,'move_member',a,person,b,null,6);
 s:=public.apsyntra_org_teams_snapshot(w);
 IF s->>'revision'<>'7' OR jsonb_array_length(s->'members')<>1
 OR s->'members'->0->>'teamId'<>b::text THEN RAISE EXCEPTION 'move not atomic'; END IF;
 PERFORM public.apsyntra_org_teams_change(w,'delete',b,null,null,null,7);
 s:=public.apsyntra_org_teams_snapshot(w);
 IF s->>'revision'<>'8' OR jsonb_array_length(s->'members')<>0
 OR jsonb_array_length(s->'teams')<>1 THEN RAISE EXCEPTION 'delete readback mismatch'; END IF;
 PERFORM set_config('fixture.admin','no',true);
 BEGIN
  PERFORM public.apsyntra_org_teams_snapshot(w);
  RAISE EXCEPTION 'ordinary actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.admin','yes',true);
 PERFORM set_config('fixture.signed','no',true);
 BEGIN
  PERFORM public.apsyntra_org_teams_change(w,'create',null,null,null,'Unsigned',8);
  RAISE EXCEPTION 'unsigned actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;
RESET ROLE;
DO $$
BEGIN
 IF has_table_privilege('authenticated','private.apsyntra_org_team_members','INSERT')
 OR has_function_privilege('anon','public.apsyntra_org_teams_snapshot(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'unexpected feature table or anonymous RPC access'; END IF;
 IF (SELECT count(*) FROM public.workspace_members)<>3 THEN RAISE EXCEPTION 'workspace membership modified'; END IF;
 IF (SELECT count(*) FROM private.apsyntra_org_teams)<>1
 OR (SELECT revision FROM private.apsyntra_org_teams_revision)<>8
 OR (SELECT count(*) FROM private.apsyntra_org_teams_audit)<>8
 THEN RAISE EXCEPTION 'persisted state or audit mismatch'; END IF;
END;
$$;
SELECT 'CP_CRM_TEAMS_03A_DISPOSABLE_PASS' AS acceptance;
