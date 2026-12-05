-- CP-FT-ANALYTICS-01: disposable stub acceptance.
-- Run ONLY against an empty throwaway PostgreSQL 15+/16 database, never Supabase:
--   createdb analytics_check && psql -v ON_ERROR_STOP=1 -d analytics_check \
--     -f sql/tests/cp-ft-analytics-01-disposable-acceptance.sql
\set ON_ERROR_STOP 1
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA auth; CREATE SCHEMA private;
GRANT USAGE ON SCHEMA auth, private, public TO authenticated, anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE FUNCTION private.fueltrans_current_role(p uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.ftrole',true),'') $$;
GRANT EXECUTE ON FUNCTION private.fueltrans_current_role(uuid) TO authenticated;
CREATE TABLE public.fueltrans_memberships(workspace_id uuid, user_id uuid, display_name text, email text, role text);
CREATE TABLE public.fueltrans_tickets(workspace_id uuid, id text, status text, archived boolean DEFAULT false, assigned_l1 uuid, assigned_l2 uuid, deleted_at timestamptz);
CREATE TABLE public.fueltrans_ticket_events_v2(id bigint GENERATED ALWAYS AS IDENTITY, workspace_id uuid, ticket_id text, actor_user_id uuid, event_type text, before_state jsonb, after_state jsonb, recorded_at timestamptz DEFAULT clock_timestamp());
CREATE TABLE public.fueltrans_audit_events(id bigint GENERATED ALWAYS AS IDENTITY, workspace_id uuid NOT NULL, actor_user_id uuid, target_user_id uuid,
 event_type text NOT NULL, action text, user_name text, details jsonb NOT NULL DEFAULT '{}', occurred_at timestamptz NOT NULL DEFAULT now());
\set ws '11111111-1111-4111-8111-111111111111'
\set l1 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
\set l2 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
\set cc 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
\set ad 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
\set gone 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
INSERT INTO public.workspaces VALUES (:'ws'),('22222222-2222-4222-8222-222222222222');
INSERT INTO public.fueltrans_memberships VALUES
 (:'ws',:'l1','Lia One','l1@example.test','global_l1_support'),(:'ws',:'l2','Leo Two',null,'local_l2_support'),
 (:'ws',:'cc','Cara Call','cc@example.test','call_center_specialist'),(:'ws',:'ad','Ada Admin',null,'admin');
-- T1: L1 claims, resolves. T2: L1 claims, escalates, L2 claims, resolves. T3: call centre resolves directly.
-- T4: L1 claims and still works it. T5: escalated, L2 holds it. T6: open, unassigned. Old event outside the period.
INSERT INTO public.fueltrans_ticket_events_v2(workspace_id,ticket_id,actor_user_id,event_type,before_state,after_state,recorded_at) VALUES
 (:'ws','T1',:'l1','ticket.assignment_changed','{"status":"Open","assigned_l1":null}',('{"status":"Under L1 Review","assigned_l1":"'||:'l1'||'"}')::jsonb,'2026-12-01 01:00Z'),
 (:'ws','T1',:'l1','ticket.status_changed',('{"status":"Under L1 Review","assigned_l1":"'||:'l1'||'"}')::jsonb,('{"status":"Resolved","assigned_l1":"'||:'l1'||'"}')::jsonb,'2026-12-01 02:00Z'),
 (:'ws','T2',:'l1','ticket.assignment_changed','{"status":"Open","assigned_l1":null}',('{"status":"Under L1 Review","assigned_l1":"'||:'l1'||'"}')::jsonb,'2026-12-02 01:00Z'),
 (:'ws','T2',:'l1','ticket.status_changed',('{"status":"Under L1 Review","assigned_l1":"'||:'l1'||'"}')::jsonb,('{"status":"Escalated to L2","assigned_l1":"'||:'l1'||'"}')::jsonb,'2026-12-02 02:00Z'),
 (:'ws','T2',:'l2','ticket.assignment_changed','{"status":"Escalated to L2","assigned_l2":null}',('{"status":"Under L2 Review","assigned_l2":"'||:'l2'||'"}')::jsonb,'2026-12-02 03:00Z'),
 (:'ws','T2',:'l2','ticket.status_changed',('{"status":"Under L2 Review","assigned_l2":"'||:'l2'||'"}')::jsonb,('{"status":"Resolved","assigned_l2":"'||:'l2'||'"}')::jsonb,'2026-12-02 04:00Z'),
 (:'ws','T3',:'cc','ticket.status_changed','{"status":"Open"}','{"status":"Resolved"}','2026-12-03 01:00Z'),
 (:'ws','T4',:'l1','ticket.assignment_changed','{"status":"Open","assigned_l1":null}',('{"status":"Under L1 Review","assigned_l1":"'||:'l1'||'"}')::jsonb,'2026-12-04 01:00Z'),
 (:'ws','T9',:'gone','ticket.status_changed','{"status":"Open"}','{"status":"Resolved"}','2026-01-01 01:00Z'),
 ('22222222-2222-4222-8222-222222222222','X1',:'l1','ticket.status_changed','{"status":"Open"}','{"status":"Resolved"}','2026-12-03 01:00Z');
INSERT INTO public.fueltrans_tickets(workspace_id,id,status,assigned_l1,assigned_l2) VALUES
 (:'ws','T1','Resolved',:'l1',null),(:'ws','T2','Resolved',:'l1',:'l2'),(:'ws','T3','Resolved',null,null),
 (:'ws','T4','Under L1 Review',:'l1',null),(:'ws','T5','Under L2 Review',:'l1',:'l2'),(:'ws','T6','Open',null,null);
INSERT INTO public.fueltrans_tickets(workspace_id,id,status,assigned_l1,deleted_at) VALUES (:'ws','T7','Open',:'l1',now());

\i supabase/migrations/20261205110000_cp_ft_analytics_01_analytics_audit.sql

CREATE FUNCTION public.expect_denied(statement text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE statement; RAISE EXCEPTION 'expected denial, but it succeeded: %', statement USING ERRCODE='P0099';
EXCEPTION WHEN SQLSTATE 'P0099' THEN RAISE; WHEN OTHERS THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.expect_denied(text) TO authenticated, anon;

SET test.uid=:'l1'; SET test.ftrole='global_l1_support'; SET ROLE authenticated;
DO $$ DECLARE r jsonb := public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111'); g jsonb; p jsonb; BEGIN
 ASSERT r->>'contract'='fueltrans-technician-analytics-v1';
 SELECT x INTO g FROM jsonb_array_elements(r->'groups') x WHERE x->>'group'='L1 Engineer';
 ASSERT (g->>'claims')::int=3 AND (g->>'claimsL1')::int=3 AND (g->>'resolutions')::int=1 AND (g->>'escalations')::int=1 AND (g->>'active')::int=1, 'L1: '||g::text;
 SELECT x INTO g FROM jsonb_array_elements(r->'groups') x WHERE x->>'group'='L2 Engineer';
 ASSERT (g->>'claimsL2')::int=1 AND (g->>'resolutions')::int=1 AND (g->>'active')::int=1, 'L2: '||g::text;
 SELECT x INTO g FROM jsonb_array_elements(r->'groups') x WHERE x->>'group'='Call Center Agent';
 ASSERT (g->>'resolutions')::int=1 AND (g->>'claims')::int=0, 'CC: '||g::text;
 SELECT x INTO g FROM jsonb_array_elements(r->'groups') x WHERE x->>'group'='Former member';
 ASSERT (g->>'resolutions')::int=1, 'unknown actors are kept as former members';
 ASSERT (r->>'activeL1')::int=1 AND (r->>'activeL2')::int=1 AND (r->>'unassignedActive')::int=1, 'workload: '||r::text;
 SELECT x INTO p FROM jsonb_array_elements(r->'people') x WHERE x->>'name'='Leo Two';
 ASSERT p->>'group'='L2 Engineer';
 ASSERT NOT (r::text LIKE '%X1%'), 'other workspace excluded';
END $$;
DO $$ DECLARE r jsonb := public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111','2026-12-02 00:00Z','2026-12-03 00:00Z'); BEGIN
 ASSERT (SELECT sum((x->>'resolutions')::int) FROM jsonb_array_elements(r->'groups') x)=1, 'period filter: '||r::text;
END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111','2026-12-03','2026-12-02')$q$);
-- Rates: internal roles read, admins write.
DO $$ DECLARE r jsonb := public.fueltrans_downtime_rates_v1('11111111-1111-4111-8111-111111111111'); BEGIN
 ASSERT (r->>'revision')::int=0 AND r->'rates'='{}'::jsonb AND NOT (r->>'canEdit')::boolean; END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_downtime_rates_save_v1('11111111-1111-4111-8111-111111111111','{"POS":500}',0)$q$);
RESET ROLE; SET test.uid=:'ad'; SET test.ftrole='admin'; SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r := public.fueltrans_downtime_rates_save_v1('11111111-1111-4111-8111-111111111111','{"POS":1500,"Wet Stock":800.5}',0);
 ASSERT (r->>'revision')::int=1;
 r := public.fueltrans_downtime_rates_save_v1('11111111-1111-4111-8111-111111111111','{"POS":1600}',1);
 ASSERT (r->'rates'->>'POS')::numeric=1600;
 ASSERT (public.fueltrans_downtime_rates_v1('11111111-1111-4111-8111-111111111111')->>'canEdit')::boolean;
END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_downtime_rates_save_v1('11111111-1111-4111-8111-111111111111','{"POS":1}',1)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_downtime_rates_save_v1('11111111-1111-4111-8111-111111111111','{"POS":-5}',2)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_downtime_rates_save_v1('11111111-1111-4111-8111-111111111111','{"POS":"x"}',2)$q$);
-- Client companies, viewers, no membership and anon: no staff analytics.
RESET ROLE; SET test.ftrole='unioil'; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111')$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_downtime_rates_v1('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE; SET test.ftrole='viewer'; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE; SET test.ftrole=''; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111')$q$);
SELECT public.expect_denied($q$SELECT count(*) FROM private.fueltrans_analytics_settings$q$);
RESET ROLE; SET ROLE anon;
SELECT public.expect_denied($q$SELECT public.fueltrans_technician_analytics_v1('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE;
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.fueltrans_audit_events WHERE event_type='downtime_rates_updated')=2, 'rate changes audited'; END $$;
SELECT 'CP-FT-ANALYTICS-01 disposable acceptance: PASS' AS result;
