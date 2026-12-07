\set ON_ERROR_STOP on
-- Disposable fixture for CP-TT-LATE-POLICY-01. No production data.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;
CREATE SCHEMA auth; CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;
SET TIME ZONE 'UTC';
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT nullif(current_setting('fixture.actor',true),'')::uuid $f$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.work_boards(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text DEFAULT 'active');
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean DEFAULT true,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.timetracker_ot_requests(workspace_id uuid,owner_id uuid,ot_date date,status text);
CREATE TABLE private.tt_employee_departments(workspace_id uuid,user_id uuid,department text,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE private.fixture_roles(user_id uuid PRIMARY KEY,role text);
CREATE FUNCTION public.timetracker_ot_require_scope(p uuid) RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT '10000000-0000-4000-8000-000000000001'::uuid $f$;
CREATE FUNCTION private.tt_role_in_workspace(u uuid,w uuid) RETURNS text LANGUAGE sql STABLE AS $f$ SELECT role FROM private.fixture_roles WHERE user_id=u $f$;
CREATE TABLE private.tt_auto_clockout_sessions(workspace_id uuid,board_id uuid,record_id uuid,employee_id uuid,
 clock_in_at timestamptz NOT NULL,threshold_at timestamptz NOT NULL,status text DEFAULT 'MONITORING',
 PRIMARY KEY(board_id,record_id),CHECK(threshold_at>=clock_in_at));
CREATE FUNCTION private.tt_attendance_credited_ms(p_in timestamptz,p_out timestamptz)
RETURNS bigint LANGUAGE plpgsql IMMUTABLE SET search_path=''
AS $credit$
DECLARE d date; lunch_start timestamptz; lunch_end timestamptz;
 overlap_start timestamptz; overlap_end timestamptz;
 total_ms numeric; break_ms numeric:=0;
BEGIN
 IF p_in IS NULL OR p_out IS NULL OR p_out<=p_in THEN RETURN 0; END IF;
 IF p_out>p_in+INTERVAL '370 days' THEN
  RAISE EXCEPTION 'Attendance duration exceeds supported policy window' USING ERRCODE='22023';
 END IF;
 FOR d IN SELECT (p_in AT TIME ZONE 'Asia/Manila')::date+n
  FROM pg_catalog.generate_series(
   0,(p_out AT TIME ZONE 'Asia/Manila')::date-
     (p_in AT TIME ZONE 'Asia/Manila')::date) n LOOP
  lunch_start:=(d::timestamp+INTERVAL '12 hours') AT TIME ZONE 'Asia/Manila';
  lunch_end:=lunch_start+INTERVAL '1 hour';
  overlap_start:=GREATEST(p_in,lunch_start);
  overlap_end:=LEAST(p_out,lunch_end);
  IF overlap_end>overlap_start THEN
   break_ms:=break_ms+EXTRACT(epoch FROM overlap_end-overlap_start)*1000;
  END IF;
 END LOOP;
 total_ms:=EXTRACT(epoch FROM p_out-p_in)*1000-break_ms;
 RETURN GREATEST(0,pg_catalog.floor(total_ms))::bigint;
END $credit$;
CREATE OR REPLACE FUNCTION private.tt_auto_clockout_threshold(p_clock_in timestamptz)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
SET search_path=''
AS $function$
DECLARE
  v_low_ms integer:=0;
  v_high_ms integer:=172800000; -- 48 hours, safely above nine credited hours.
  v_mid_ms integer;
BEGIN
  IF p_clock_in IS NULL THEN
    RAISE EXCEPTION 'Clock-In timestamp is required' USING ERRCODE='22023';
  END IF;
  IF private.tt_attendance_credited_ms(
       p_clock_in,p_clock_in+(v_high_ms*INTERVAL '1 millisecond'))<32400000 THEN
    RAISE EXCEPTION 'Nine-hour attendance threshold is outside the supported window'
      USING ERRCODE='22023';
  END IF;
  WHILE v_low_ms<v_high_ms LOOP
    v_mid_ms:=v_low_ms+((v_high_ms-v_low_ms)/2);
    IF private.tt_attendance_credited_ms(
         p_clock_in,p_clock_in+(v_mid_ms*INTERVAL '1 millisecond'))>=32400000 THEN
      v_high_ms:=v_mid_ms;
    ELSE
      v_low_ms:=v_mid_ms+1;
    END IF;
  END LOOP;
  RETURN p_clock_in+(v_low_ms*INTERVAL '1 millisecond');
END;
$function$;

-- Stand-in with the deployed scheduler's threshold expression (twice, as in production).
CREATE FUNCTION private.tt_process_auto_clockouts() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE v_session private.tt_auto_clockout_sessions%ROWTYPE; v_clock_in timestamptz; v_threshold timestamptz; out jsonb:='[]';
BEGIN
 FOR v_session IN SELECT * FROM private.tt_auto_clockout_sessions ORDER BY record_id LOOP
  v_clock_in:=v_session.clock_in_at;
  IF v_clock_in IS NULL THEN v_threshold:=private.tt_auto_clockout_threshold(v_clock_in); END IF;
  v_threshold:=private.tt_auto_clockout_threshold(v_clock_in);
  out:=out||jsonb_build_array(v_threshold);
 END LOOP;
 RETURN out;
END $f$;
INSERT INTO public.workspaces VALUES('10000000-0000-4000-8000-000000000001');
INSERT INTO public.work_boards VALUES('30000000-0000-4000-8000-000000000001');
INSERT INTO public.profiles(id) SELECT ('20000000-0000-4000-8000-00000000000'||n)::uuid FROM generate_series(1,6) n;
INSERT INTO public.workspace_members(workspace_id,user_id) SELECT '10000000-0000-4000-8000-000000000001',id FROM public.profiles;
INSERT INTO private.fixture_roles VALUES
 ('20000000-0000-4000-8000-000000000001','System Admin'),('20000000-0000-4000-8000-000000000002','Employee'),
 ('20000000-0000-4000-8000-000000000003','Employee'),('20000000-0000-4000-8000-000000000004','Employee'),
 ('20000000-0000-4000-8000-000000000005','HR'),('20000000-0000-4000-8000-000000000006','Employee');
INSERT INTO private.tt_employee_departments VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','Sales and Marketing'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','Engineering');
INSERT INTO public.timetracker_ot_requests VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006','2026-12-06','Approved'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','2026-12-06','Pending');
\ir ../supabase/migrations/20261207120000_cp_tt_late_policy_01.sql
-- Flexible override for user 4 through the signed setter.
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000002';
DO $$ BEGIN
 PERFORM public.timetracker_late_policy_set('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','flexible');
 RAISE EXCEPTION 'employee changed a late rule';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
SET fixture.actor='20000000-0000-4000-8000-000000000005';
DO $$ DECLARE r jsonb; BEGIN
 r:=public.timetracker_late_policy_set('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','flexible');
 IF r->>'rule'<>'flexible' THEN RAISE EXCEPTION 'set receipt %',r; END IF;
 BEGIN PERFORM public.timetracker_late_policy_set('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','sometimes');
  RAISE EXCEPTION 'invalid rule accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;
-- (user, clock-in UTC, expected auto clock-out UTC). PHT = UTC+8.
CREATE TEMP TABLE cases(n int,u int,cin timestamptz,expect timestamptz,label text);
INSERT INTO cases VALUES
 (1,2,'2026-12-06 23:30Z','2026-12-07 09:30Z','standard 07:30 on time -> 17:30'),
 (2,2,'2026-12-07 00:00Z','2026-12-07 10:00Z','standard 08:00 on time -> 18:00'),
 (3,2,'2026-12-07 00:00:59Z','2026-12-07 10:00:59Z','standard 08:00:59 still on time -> 9h'),
 (4,2,'2026-12-07 00:30Z','2026-12-07 10:00Z','standard 08:30 late -> 18:00'),
 (5,3,'2026-12-07 01:45Z','2026-12-07 11:45Z','sales 09:45 on time -> 19:45'),
 (6,3,'2026-12-07 02:15Z','2026-12-07 10:00Z','sales 10:15 late -> 18:00'),
 (7,4,'2026-12-07 03:00Z','2026-12-07 13:00Z','flexible 11:00 -> 21:00'),
 (8,6,'2026-12-07 01:30Z','2026-12-07 11:30Z','previous-day OT 09:30 on time -> 19:30'),
 (9,6,'2026-12-07 02:30Z','2026-12-07 10:00Z','previous-day OT 10:30 late -> 18:00'),
 (10,2,'2026-12-07 10:30Z','2026-12-07 19:30Z','standard 18:30 late keeps 9h (no lunch)'),
 (11,2,'2026-12-07 01:30Z','2026-12-07 10:00Z','pending OT does not extend late time');
INSERT INTO private.tt_auto_clockout_sessions(workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at)
SELECT '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
 ('40000000-0000-4000-8000-0000000000'||lpad(n::text,2,'0'))::uuid,('20000000-0000-4000-8000-00000000000'||u)::uuid,
 cin,private.tt_auto_clockout_threshold(cin) FROM cases;
DO $$ DECLARE c record; got timestamptz; sched jsonb; BEGIN
 FOR c IN SELECT * FROM cases ORDER BY n LOOP
  SELECT threshold_at INTO got FROM private.tt_auto_clockout_sessions
   WHERE record_id=('40000000-0000-4000-8000-0000000000'||lpad(c.n::text,2,'0'))::uuid;
  IF got<>c.expect THEN RAISE EXCEPTION 'trigger case % (%): got %, expected %',c.n,c.label,got,c.expect; END IF;
 END LOOP;
 -- Re-writing the 9-hour value (as the reconciler does) re-applies the rule; idempotent.
 UPDATE private.tt_auto_clockout_sessions SET threshold_at=private.tt_auto_clockout_threshold(clock_in_at);
 IF (SELECT threshold_at FROM private.tt_auto_clockout_sessions WHERE record_id='40000000-0000-4000-8000-000000000004')<>'2026-12-07 10:00Z'
 THEN RAISE EXCEPTION 'update not re-capped'; END IF;
 -- Patched scheduler computes the same late-aware cutoff.
 sched:=private.tt_process_auto_clockouts();
 FOR c IN SELECT * FROM cases ORDER BY n LOOP
  IF (sched->>(c.n-1))::timestamptz<>c.expect THEN RAISE EXCEPTION 'scheduler case % (%): got %',c.n,c.label,sched->>(c.n-1); END IF;
 END LOOP;
 IF pg_catalog.strpos(pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure),'tt_late_aware_threshold')=0
 THEN RAISE EXCEPTION 'scheduler not patched'; END IF;
END $$;
-- Snapshot: managers see all, employees only themselves; follow-department reset.
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000002';
DO $$ DECLARE s jsonb:=public.timetracker_late_policy_snapshot('30000000-0000-4000-8000-000000000001'); BEGIN
 IF jsonb_array_length(s->'employees')<>1 OR (s->>'canManage')::boolean OR jsonb_array_length(s->'otDays')<>0 THEN RAISE EXCEPTION 'employee snapshot %',s; END IF;
END $$;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
DO $$ DECLARE s jsonb:=public.timetracker_late_policy_snapshot('30000000-0000-4000-8000-000000000001'); BEGIN
 IF jsonb_array_length(s->'employees')<>6 OR NOT (s->>'canManage')::boolean OR jsonb_array_length(s->'otDays')<>1
  OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s->'employees') e WHERE e->>'userId'='20000000-0000-4000-8000-000000000003' AND e->>'rule'='extended' AND e->'override'='null'::jsonb)
  OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s->'employees') e WHERE e->>'userId'='20000000-0000-4000-8000-000000000004' AND e->>'override'='flexible')
 THEN RAISE EXCEPTION 'admin snapshot %',s; END IF;
 PERFORM public.timetracker_late_policy_set('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004',null);
END $$;
RESET ROLE;
DO $$ BEGIN
 IF private.tt_late_rule('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004')<>'standard' THEN RAISE EXCEPTION 'reset failed'; END IF;
 IF (SELECT count(*) FROM private.tt_late_policy_audit)<>2 THEN RAISE EXCEPTION 'audit count'; END IF;
 IF has_table_privilege('authenticated','private.tt_late_policies','SELECT') THEN RAISE EXCEPTION 'direct access'; END IF;
END $$;
SELECT 'CP-TT-LATE-POLICY-01: PASS';
