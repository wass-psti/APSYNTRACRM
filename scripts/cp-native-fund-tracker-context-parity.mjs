// From the repository root, run only against a new disposable database:
// node scripts/cp-native-fund-tracker-context-parity.mjs | psql -X -v ON_ERROR_STOP=1 "$DISPOSABLE_DATABASE_URL"
// This loads exact repository function definitions with synthetic tables and JWT claims.
// It is not a full migration replay or signed production acceptance.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('.');
const source = (path) => readFileSync(resolve(root, path), 'utf8');
const migration = (name) => source('supabase/migrations/' + name + '.sql');

function definition(sql, name) {
  const start = sql.search(new RegExp('CREATE (?:OR REPLACE )?FUNCTION ' + name.replace('.', '\\.') + '\\('));
  if (start < 0) throw new Error('Missing function: ' + name);
  const body = sql.slice(start).match(/\bAS\s+(\$\w*\$)[\s\S]*?\1\s*;/i);
  if (!body) throw new Error('Cannot extract function: ' + name);
  return sql.slice(start, start + body.index + body[0].length);
}

const roles = migration('20261031012212_cp_frt_sec08_crm_platform_role_activation');
const workspace = migration('20261110155627_cp_ws01_atomic_signed_workspace_selection_activation');
const session = migration('20261103024034_cp_board_config01_protected_columns_views_v2');
const legacy = migration('20261119033532_cp_crm_conn02f_native_context_compatibility');
const candidate = source('supabase/migration-candidates/cp-native-fund-tracker-context-01b.sql');
const board = source('sql/tests/cp-native-fund-tracker-context-01b-parity-setup.sql');

console.log(`
-- Run only in an empty disposable database. Everything is rolled back.
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY, user_id uuid NOT NULL, not_after timestamptz);
CREATE TABLE public.profiles(id uuid PRIMARY KEY, status text, platform_role text);
CREATE TABLE public.workspace_members(workspace_id uuid, user_id uuid, active boolean, created_at timestamptz);
CREATE TABLE public.module_role_assignments(user_id uuid, module_id text, role text, enabled boolean);
CREATE TABLE public.apsyntra_crm_platform_roles(workspace_id uuid, user_id uuid, role text);
CREATE TABLE private.ws01_lifecycle_flags(id boolean, selection_enabled boolean);
CREATE TABLE private.ws01_session_choices(session_id uuid, actor_id uuid, workspace_id uuid);
-- Platform bootstrap and GoTrue claim ingress are fixture boundaries. The signed
-- session, workspace and app role/entitlement decisions below use checked-in SQL.
CREATE FUNCTION public.is_platform_admin(p_user uuid) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT EXISTS (SELECT FROM public.profiles WHERE id=p_user AND platform_role='admin_general_manager' AND status='active') $$;
${definition(session, 'private.wm_board_config_session_active')}
${definition(workspace, 'public.current_workspace_id')}
${['apsyntra_crm_role_rank', 'apsyntra_crm_module_role_rank', 'apsyntra_crm_effective_role', 'apsyntra_crm_explicit_role', 'module_role_for', 'has_module_access'].map(name => definition(roles, 'public.' + name)).join('\n')}
${definition(legacy, 'private.native_application_board_context')}
${definition(legacy, 'public.native_application_board_context')}
${board}
${candidate}
DO $parity$
DECLARE
  actor uuid := '11111111-1111-4111-8111-111111111111';
  main uuid := '00000000-0000-4000-8000-000000000001';
  foreign_scope uuid := '99999999-9999-4999-8999-999999999999';
  sid uuid := '22222222-2222-4222-8222-222222222222';
  module text := 'fund-released-tracker';
  expected_role text;
  scenario text;
  prior jsonb;
  candidate jsonb;
  old_allowed boolean;
  new_allowed boolean;
BEGIN
  INSERT INTO public.profiles VALUES (actor,'active','employee');
  INSERT INTO public.workspace_members VALUES
    (main,actor,true,now()-interval '1 day'), (foreign_scope,actor,true,now());
  INSERT INTO private.ws01_lifecycle_flags VALUES (true,true);
  INSERT INTO auth.sessions VALUES (sid,actor,NULL);
  INSERT INTO public.module_role_assignments VALUES (actor,module,'REQUESTOR',true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',sid)::text,true);
  FOREACH expected_role IN ARRAY ARRAY['REQUESTOR','FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'] LOOP
    UPDATE public.module_role_assignments SET role=expected_role;
    EXECUTE 'SET LOCAL ROLE authenticated';
    prior := public.native_application_board_context(module);
    candidate := public.native_fund_tracker_context();
    EXECUTE 'RESET ROLE';
    IF candidate->>'role' IS DISTINCT FROM expected_role OR
       (prior-'board'-'groups'-'columns'-'contract') IS DISTINCT FROM (candidate-'contract')
    THEN RAISE EXCEPTION 'Role parity failed: %',expected_role; END IF;
  END LOOP;
  UPDATE public.module_role_assignments SET role='FINANCE_APPROVER';
  FOREACH scenario IN ARRAY ARRAY['missing JWT','revoked session','expired session','workspace switch',
                                  'inactive profile','inactive membership','disabled assignment','CRM ceiling'] LOOP
    BEGIN
      CASE scenario
        WHEN 'missing JWT' THEN PERFORM set_config('request.jwt.claims','{}',true);
        WHEN 'revoked session' THEN DELETE FROM auth.sessions WHERE id=sid;
        WHEN 'expired session' THEN UPDATE auth.sessions SET not_after=now()-interval '1 second' WHERE id=sid;
        WHEN 'workspace switch' THEN INSERT INTO private.ws01_session_choices VALUES(sid,actor,foreign_scope);
        WHEN 'inactive profile' THEN UPDATE public.profiles SET status='inactive';
        WHEN 'inactive membership' THEN UPDATE public.workspace_members SET active=false WHERE workspace_id=main;
        WHEN 'disabled assignment' THEN UPDATE public.module_role_assignments SET enabled=false;
        WHEN 'CRM ceiling' THEN INSERT INTO public.apsyntra_crm_platform_roles VALUES(main,actor,'employee');
      END CASE;
      old_allowed := true;
      new_allowed := true;
      EXECUTE 'SET LOCAL ROLE authenticated';
      BEGIN PERFORM public.native_application_board_context(module);
      EXCEPTION WHEN insufficient_privilege OR no_data_found THEN old_allowed := false; END;
      BEGIN PERFORM public.native_fund_tracker_context();
      EXCEPTION WHEN insufficient_privilege THEN new_allowed := false; END;
      EXECUTE 'RESET ROLE';
      IF old_allowed OR new_allowed THEN
        RAISE EXCEPTION 'Unexpected access for %: old %, new %',scenario,old_allowed,new_allowed;
      END IF;
      RAISE SQLSTATE 'Q1000';
    EXCEPTION WHEN SQLSTATE 'Q1000' THEN NULL; -- Undo each scenario before the next.
    END;
  END LOOP;
  DROP TABLE public.work_boards;
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    PERFORM public.native_application_board_context(module);
    RAISE EXCEPTION 'Legacy resolver unexpectedly works without the board relation';
  EXCEPTION WHEN undefined_table THEN NULL; END;
  IF public.native_fund_tracker_context()->>'role' IS DISTINCT FROM 'FINANCE_APPROVER'
  THEN RAISE EXCEPTION 'Scope changed when board relation was removed'; END IF;
  EXECUTE 'RESET ROLE';
END
$parity$;
SELECT '4 signed roles match; 8 denials match; native scope works without the board relation' AS result;
ROLLBACK;
`);
