\set ON_ERROR_STOP on
-- Disposable PostgreSQL only. Signed claims and active sessions are synthetic.
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE TABLE public.tt_timeout_test_actors(
 actor_id uuid PRIMARY KEY, session_id uuid NOT NULL, role text,
 department text, enabled boolean DEFAULT true);
INSERT INTO public.tt_timeout_test_actors(actor_id,session_id,role,department,enabled)
 SELECT md5('actor'||i)::uuid,md5('session'||i)::uuid,
 CASE i WHEN 1 THEN 'System Admin' WHEN 2 THEN 'HR' ELSE 'Employee' END,
 CASE WHEN i % 2 = 0 THEN 'HR' ELSE 'Operations' END,i<>12
 FROM generate_series(1,12) i;
INSERT INTO public.workspaces VALUES ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
INSERT INTO public.work_boards(id,workspace_id,name,description,status)
 VALUES ('46bf4ee7-368a-4c35-842c-8593ea1f6ac3','11111111-1111-1111-1111-111111111111','TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1]','active');
INSERT INTO public.profiles(id,display_name,status) SELECT actor_id,'Test Employee '||role,CASE WHEN enabled THEN 'active' ELSE 'inactive' END FROM public.tt_timeout_test_actors;
INSERT INTO public.workspace_members SELECT '11111111-1111-1111-1111-111111111111',actor_id,enabled FROM public.tt_timeout_test_actors;
INSERT INTO private.harness_roles SELECT actor_id,role FROM public.tt_timeout_test_actors;
INSERT INTO auth.sessions SELECT session_id,actor_id,NULL FROM public.tt_timeout_test_actors;
INSERT INTO private.tt_employee_departments SELECT '11111111-1111-1111-1111-111111111111',actor_id,department FROM public.tt_timeout_test_actors;
INSERT INTO private.tt_ot_approval_authority VALUES
 ('11111111-1111-1111-1111-111111111111',md5('actor1')::uuid,true,'all',NULL,true),
 ('11111111-1111-1111-1111-111111111111',md5('actor2')::uuid,true,'department','HR',false),
 ('11111111-1111-1111-1111-111111111111',md5('actor3')::uuid,true,'department','Operations',false);
CREATE OR REPLACE FUNCTION public.has_module_access(p_module text,p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM public.workspace_members w WHERE w.user_id=p_user AND w.active AND w.workspace_id=public.current_workspace_id(p_user))
$$;
CREATE TABLE public.tt_timeout_seed AS
 SELECT md5('record'||a.actor_id||d)::uuid AS id, a.actor_id,
 date '2025-01-01'+d AS day,
 ((date '2025-01-01'+d)::timestamp+interval '8 hours') AT TIME ZONE 'Asia/Manila' AS start_at
 FROM public.tt_timeout_test_actors a CROSS JOIN generate_series(0,419) d;
-- 5,040 ordinary records, malformed timestamp, wrong owner and missing timestamp;
-- repeated same-day records and duplicate IDs exercise existing exact-credit behavior.
INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value)
 SELECT '11111111-1111-1111-1111-111111111111','time-tracker','timetracker.attendance.v1','shared','*',
 jsonb_build_object('records',jsonb_agg(jsonb_build_object('id',id::text,'ownerId','cloud:'||actor_id::text,
  'clockIn',jsonb_build_object('timestamp',start_at),'clockOut',jsonb_build_object('timestamp',start_at+interval '12 hours')) ORDER BY id)
  || '[{"id":"bad","ownerId":"cloud:invalid","clockIn":{"timestamp":"not a timestamp"}},{"id":"missing"},{"id":"bad-record","clockIn":{"timestamp":"invalid"}}]'::jsonb
 )::text FROM public.tt_timeout_seed;
UPDATE public.module_state_entries e SET value=jsonb_set(value::jsonb,'{records}',
 (value::jsonb->'records')||(
 SELECT jsonb_build_array(
  jsonb_build_object('id',id::text,'ownerId','cloud:'||actor_id::text,'clockIn',jsonb_build_object('timestamp',start_at),
   'clockOut',jsonb_build_object('timestamp',start_at+interval '12 hours')),
  jsonb_build_object('id',md5('second-record'||id)::uuid::text,'ownerId','cloud:'||actor_id::text,
   'clockIn',jsonb_build_object('timestamp',start_at+interval '1 hour'),'clockOut',jsonb_build_object('timestamp',start_at+interval '12 hours')),
  jsonb_build_object('id','bad-owner-clock','ownerId','cloud:'||actor_id::text,'clockIn',jsonb_build_object('timestamp','invalid'))
 ) FROM public.tt_timeout_seed WHERE extract(day from day)=28 AND actor_id=md5('actor1')::uuid ORDER BY day LIMIT 1
 ))::text;
INSERT INTO public.timetracker_ot_requests(id,workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,submitted_at,submission_source,
 ot_policy,decided_by,decided_at,attendance_record_id,attendance_clock_in_at,interval_start_at,interval_end_at)
 SELECT md5('request'||id)::uuid,'11111111-1111-1111-1111-111111111111',actor_id,day,120,'Synthetic OT',
 CASE extract(day from day)::integer%4 WHEN 0 THEN 'Approved' WHEN 1 THEN 'Rejected' WHEN 2 THEN 'Withdrawn' ELSE 'Submitted' END,
 actor_id,start_at+make_interval(secs=>('x'||substr(md5(actor_id::text),1,4))::bit(16)::int),CASE WHEN extract(day from day)::integer%3=0 THEN 'manual_admin' ELSE 'employee' END,
 'duration-v1',md5('actor1')::uuid,start_at+interval '13 hours',id,start_at,start_at+interval '10 hours',start_at+interval '12 hours'
 FROM public.tt_timeout_seed WHERE extract(day from day)::integer%7=0;
-- second allocation for the same attendance and an approved row with no matching record
INSERT INTO public.timetracker_ot_requests(id,workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,submitted_at,submission_source,
 ot_policy,decided_by,decided_at,attendance_record_id,attendance_clock_in_at,interval_start_at,interval_end_at)
 SELECT md5('allocation'||id)::uuid,workspace_id,owner_id,ot_date,60,reason,'Approved',submitted_by,submitted_at+interval '1 minute',
 'manual_admin','duration-v1',decided_by,decided_at,attendance_record_id,attendance_clock_in_at,interval_end_at,interval_end_at+interval '1 hour'
 FROM public.timetracker_ot_requests WHERE status='Approved' LIMIT 10;
INSERT INTO public.timetracker_ot_requests(workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,submitted_at)
 VALUES ('11111111-1111-1111-1111-111111111111',md5('actor1')::uuid,'2040-01-01',120,'No attendance','Approved',md5('actor1')::uuid,'2040-01-01T03:00:00Z');
REVOKE ALL ON FUNCTION public.timetracker_ot_snapshot(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_snapshot(uuid) TO authenticated;
-- Keep original function at another name to compare actual outputs using the same signed context.
ALTER FUNCTION public.timetracker_ot_snapshot(uuid) RENAME TO timetracker_ot_snapshot_original;
-- Prove the exact legacy repository hash remains replayable without skipping the guard.
\ir cp-tt-log-timeout-01a-legacy-baseline.sql
REVOKE ALL ON FUNCTION public.timetracker_ot_snapshot(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_snapshot(uuid) TO authenticated;
\ir ../candidates/cp-tt-log-timeout-01a.sql
ALTER FUNCTION public.timetracker_ot_snapshot(uuid) RENAME TO timetracker_ot_snapshot_replayed;
-- Now reproduce the exact live baseline and apply the same guarded candidate.
\ir cp-tt-log-timeout-01a-baseline.sql
REVOKE ALL ON FUNCTION public.timetracker_ot_snapshot(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_snapshot(uuid) TO authenticated;
\ir ../candidates/cp-tt-log-timeout-01a.sql

-- Retain the exact pre-M2 helper body for isolated before/after benchmarking.
DO $capture_original$
DECLARE helper_def text;
BEGIN
 helper_def:=pg_catalog.pg_get_functiondef(
  'private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)'::regprocedure);
 helper_def:=pg_catalog.replace(helper_def,
  'FUNCTION private.tt_duration_ot_completed_credit(',
  'FUNCTION private.tt_duration_ot_completed_credit_original(');
 IF pg_catalog.strpos(helper_def,'tt_duration_ot_completed_credit_original')=0 THEN
  RAISE EXCEPTION 'Could not capture the original M2 credit helper';
 END IF;
 EXECUTE helper_def;
END;
$capture_original$;

-- Capture exact pre-M2 attendance-credit results before applying the single-scan helper.
CREATE TEMP TABLE tt_m2_attendance_groups AS
WITH source AS MATERIALIZED (
 SELECT value::jsonb AS state FROM public.module_state_entries
 WHERE workspace_id='11111111-1111-1111-1111-111111111111'
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1'
  AND scope='shared' AND owner_key='*'
),
parsed AS MATERIALIZED (
 SELECT a.elem,a.ord,a.elem->>'ownerId' AS owner_key,
  CASE WHEN pg_catalog.pg_input_is_valid(a.elem#>>'{clockIn,timestamp}','timestamp with time zone')
   THEN ((a.elem#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date END AS day
 FROM source s CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
  CASE WHEN pg_catalog.jsonb_typeof(s.state->'records')='array'
   THEN s.state->'records' ELSE '[]'::jsonb END
 ) WITH ORDINALITY a(elem,ord)
)
SELECT owner_key,day,pg_catalog.jsonb_build_object(
 'records',pg_catalog.jsonb_agg(elem ORDER BY ord)
) AS state
FROM parsed WHERE day IS NOT NULL
GROUP BY owner_key,day;

CREATE TEMP TABLE tt_m2_timing(label text PRIMARY KEY,elapsed_ms numeric NOT NULL);
SELECT clock_timestamp() AS started_at \gset m2_baseline_
CREATE TEMP TABLE tt_m2_credit_baseline AS
SELECT r.id,private.tt_duration_ot_completed_credit(
 a.state,r.owner_id,r.ot_date,r.attendance_record_id,r.attendance_clock_in_at,
 private.tt_ot_paid_minutes(r.duration_minutes),r.decided_at
) AS credit
FROM public.timetracker_ot_requests r
LEFT JOIN tt_m2_attendance_groups a
 ON a.owner_key='cloud:'||r.owner_id::text AND a.day=r.ot_date
WHERE r.workspace_id='11111111-1111-1111-1111-111111111111'
 AND r.status='Approved'
 AND r.ot_policy IN ('duration-v1','manual-duration-v1');
INSERT INTO tt_m2_timing(label,elapsed_ms)
SELECT 'baseline',extract(epoch FROM clock_timestamp()-:'m2_baseline_started_at'::timestamptz)*1000;

-- Apply M2 to the same candidate snapshot and helper used by signed acceptance.
\ir ../../supabase/migrations/20261229150000_cp_crm_db_cpu_m2_ot_snapshot_performance.sql

SELECT clock_timestamp() AS started_at \gset m2_current_
CREATE TEMP TABLE tt_m2_credit_current AS
SELECT r.id,private.tt_duration_ot_completed_credit(
 a.state,r.owner_id,r.ot_date,r.attendance_record_id,r.attendance_clock_in_at,
 private.tt_ot_paid_minutes(r.duration_minutes),r.decided_at
) AS credit
FROM public.timetracker_ot_requests r
LEFT JOIN tt_m2_attendance_groups a
 ON a.owner_key='cloud:'||r.owner_id::text AND a.day=r.ot_date
WHERE r.workspace_id='11111111-1111-1111-1111-111111111111'
 AND r.status='Approved'
 AND r.ot_policy IN ('duration-v1','manual-duration-v1');
INSERT INTO tt_m2_timing(label,elapsed_ms)
SELECT 'current',extract(epoch FROM clock_timestamp()-:'m2_current_started_at'::timestamptz)*1000;

-- Compare the isolated helper across the same approved request population.
-- Alternate execution order to reduce cache-warmup bias.
DO $m2_helper_benchmark$
DECLARE
 old_ms numeric:=0; new_ms numeric:=0; t timestamptz;
 old_checksum bigint; new_checksum bigint; i integer;
BEGIN
 FOR i IN 1..5 LOOP
  IF i%2=1 THEN
   t:=clock_timestamp();
   SELECT COALESCE(sum(length(private.tt_duration_ot_completed_credit_original(
    a.state,r.owner_id,r.ot_date,r.attendance_record_id,r.attendance_clock_in_at,
    private.tt_ot_paid_minutes(r.duration_minutes),r.decided_at)::text)),0)
   INTO old_checksum
   FROM public.timetracker_ot_requests r
   LEFT JOIN tt_m2_attendance_groups a
    ON a.owner_key='cloud:'||r.owner_id::text AND a.day=r.ot_date
   WHERE r.workspace_id='11111111-1111-1111-1111-111111111111'
    AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
   old_ms:=old_ms+extract(epoch from clock_timestamp()-t)*1000;
   t:=clock_timestamp();
   SELECT COALESCE(sum(length(private.tt_duration_ot_completed_credit(
    a.state,r.owner_id,r.ot_date,r.attendance_record_id,r.attendance_clock_in_at,
    private.tt_ot_paid_minutes(r.duration_minutes),r.decided_at)::text)),0)
   INTO new_checksum
   FROM public.timetracker_ot_requests r
   LEFT JOIN tt_m2_attendance_groups a
    ON a.owner_key='cloud:'||r.owner_id::text AND a.day=r.ot_date
   WHERE r.workspace_id='11111111-1111-1111-1111-111111111111'
    AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
   new_ms:=new_ms+extract(epoch from clock_timestamp()-t)*1000;
  ELSE
   t:=clock_timestamp();
   SELECT COALESCE(sum(length(private.tt_duration_ot_completed_credit(
    a.state,r.owner_id,r.ot_date,r.attendance_record_id,r.attendance_clock_in_at,
    private.tt_ot_paid_minutes(r.duration_minutes),r.decided_at)::text)),0)
   INTO new_checksum
   FROM public.timetracker_ot_requests r
   LEFT JOIN tt_m2_attendance_groups a
    ON a.owner_key='cloud:'||r.owner_id::text AND a.day=r.ot_date
   WHERE r.workspace_id='11111111-1111-1111-1111-111111111111'
    AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
   new_ms:=new_ms+extract(epoch from clock_timestamp()-t)*1000;
   t:=clock_timestamp();
   SELECT COALESCE(sum(length(private.tt_duration_ot_completed_credit_original(
    a.state,r.owner_id,r.ot_date,r.attendance_record_id,r.attendance_clock_in_at,
    private.tt_ot_paid_minutes(r.duration_minutes),r.decided_at)::text)),0)
   INTO old_checksum
   FROM public.timetracker_ot_requests r
   LEFT JOIN tt_m2_attendance_groups a
    ON a.owner_key='cloud:'||r.owner_id::text AND a.day=r.ot_date
   WHERE r.workspace_id='11111111-1111-1111-1111-111111111111'
    AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
   old_ms:=old_ms+extract(epoch from clock_timestamp()-t)*1000;
  END IF;
  IF old_checksum IS DISTINCT FROM new_checksum THEN
   RAISE EXCEPTION 'M2 helper benchmark output checksum mismatch';
  END IF;
 END LOOP;
 RAISE NOTICE 'M2 helper average: original %ms / single-scan %ms',round(old_ms/5,3),round(new_ms/5,3);
 IF new_ms>=old_ms*0.95 THEN
  RAISE EXCEPTION 'M2 helper did not improve isolated runtime by 5%%: original %ms / single-scan %ms',old_ms,new_ms;
 END IF;
END;
$m2_helper_benchmark$;

DO $m2_credit_parity$
DECLARE mismatches integer; baseline_ms numeric; current_ms numeric;
BEGIN
 SELECT count(*) INTO mismatches
 FROM tt_m2_credit_baseline b
 FULL JOIN tt_m2_credit_current c USING(id)
 WHERE b.id IS NULL OR c.id IS NULL OR b.credit IS DISTINCT FROM c.credit;
 IF mismatches<>0 THEN
  RAISE EXCEPTION 'M2 attendance-credit parity failed for % approved requests',mismatches;
 END IF;
 SELECT elapsed_ms INTO baseline_ms FROM tt_m2_timing WHERE label='baseline';
 SELECT elapsed_ms INTO current_ms FROM tt_m2_timing WHERE label='current';
 IF current_ms>=baseline_ms*0.95 THEN
  RAISE EXCEPTION 'M2 single-scan helper did not improve lookup time by 5%%: baseline %ms current %ms',baseline_ms,current_ms;
 END IF;
 RAISE NOTICE 'M2 helper timing: baseline %ms / single-scan %ms',round(baseline_ms,2),round(current_ms,2);

 IF pg_catalog.cardinality(pg_catalog.string_to_array(
   pg_catalog.pg_get_functiondef(
    'private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)'::regprocedure),
   'tt_duration_ot_matching_records'))<>2 THEN
  RAISE EXCEPTION 'M2 attendance-credit helper is not a single scan';
 END IF;
 RAISE NOTICE 'M2 helper parity passed for % approved duration requests',(
  SELECT count(*) FROM tt_m2_credit_baseline);
END;
$m2_credit_parity$;

GRANT SELECT ON public.tt_timeout_test_actors TO authenticated;
SET ROLE authenticated;
SET statement_timeout='60s';
DO $test$
DECLARE a record; old_result jsonb; new_result jsonb; replayed_result jsonb; t timestamptz; baseline_ms numeric; candidate_ms numeric; replayed_ms numeric; replayed_total numeric; candidate_total numeric; i integer;
 board constant uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
BEGIN
 PERFORM set_config('harness.ws','11111111-1111-1111-1111-111111111111',false);
 FOR a IN SELECT * FROM public.tt_timeout_test_actors WHERE enabled AND actor_id IN (md5('actor1')::uuid,md5('actor2')::uuid,md5('actor3')::uuid,md5('actor4')::uuid)
 LOOP
  PERFORM set_config('harness.uid',a.actor_id::text,false); PERFORM set_config('harness.session',a.session_id::text,false);
  t:=clock_timestamp(); old_result:=public.timetracker_ot_snapshot_original(board); baseline_ms:=extract(epoch from clock_timestamp()-t)*1000;
  t:=clock_timestamp(); replayed_result:=public.timetracker_ot_snapshot_replayed(board); replayed_ms:=extract(epoch from clock_timestamp()-t)*1000;
  t:=clock_timestamp(); new_result:=public.timetracker_ot_snapshot(board); candidate_ms:=extract(epoch from clock_timestamp()-t)*1000;
  IF replayed_result IS DISTINCT FROM new_result THEN RAISE EXCEPTION 'Historical replay and M2 live correction differ'; END IF;
  IF old_result IS DISTINCT FROM new_result THEN
   RAISE EXCEPTION 'Snapshot output changed for %: metadata=% row-values=%',a.role,
    (old_result-'rows') IS NOT DISTINCT FROM (new_result-'rows'),
    (SELECT jsonb_agg(x ORDER BY x->>'id') FROM jsonb_array_elements(old_result->'rows') x)
      IS NOT DISTINCT FROM (SELECT jsonb_agg(x ORDER BY x->>'id') FROM jsonb_array_elements(new_result->'rows') x);
  END IF;
  IF a.role='System Admin' THEN
   IF (SELECT count(*) FROM jsonb_array_elements(new_result->'rows') x WHERE x->>'status'='Approved'
    AND jsonb_typeof(x->'attendanceCredit')='object') < 10 THEN RAISE EXCEPTION 'Approved attendance credit coverage missing'; END IF;
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(new_result->'rows') x WHERE x->>'status'='Approved' AND x->>'attendanceFound'='true'
    AND jsonb_typeof(x->'attendanceCredit')='null') THEN RAISE EXCEPTION 'Duplicate attendance credit rejection not covered'; END IF;
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(new_result->'rows') x WHERE x->>'status'='Approved'
    AND x->>'durationMinutes'='60' AND x#>>'{attendanceCredit,payableMinutes}'='0') THEN
    RAISE EXCEPTION 'Cumulative exact-credit allocation not covered'; END IF;
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(new_result->'rows') x WHERE x->>'status'='Approved'
    AND x->>'attendanceFound'='false') THEN RAISE EXCEPTION 'Missing attendance coverage not exercised'; END IF;
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(new_result->'rows') x WHERE x->>'status'='Rejected') THEN RAISE EXCEPTION 'Rejected OT not covered'; END IF;
  END IF;
  RAISE NOTICE 'M2 timing sample for %: baseline %ms / replayed %ms / M2 %ms',a.role,round(baseline_ms,2),round(replayed_ms,2),round(candidate_ms,2);
  IF NOT (candidate_ms < baseline_ms * 0.5 AND candidate_ms < 3000) THEN
   RAISE EXCEPTION 'Latency regression for %: baseline %. candidate %.',a.role,baseline_ms,candidate_ms;
  END IF;
  replayed_total:=0; candidate_total:=0;
  FOR i IN 1..3 LOOP
   IF i%2=1 THEN
    t:=clock_timestamp(); PERFORM public.timetracker_ot_snapshot_replayed(board);
    replayed_total:=replayed_total+extract(epoch from clock_timestamp()-t)*1000;
    t:=clock_timestamp(); PERFORM public.timetracker_ot_snapshot(board);
    candidate_total:=candidate_total+extract(epoch from clock_timestamp()-t)*1000;
   ELSE
    t:=clock_timestamp(); PERFORM public.timetracker_ot_snapshot(board);
    candidate_total:=candidate_total+extract(epoch from clock_timestamp()-t)*1000;
    t:=clock_timestamp(); PERFORM public.timetracker_ot_snapshot_replayed(board);
    replayed_total:=replayed_total+extract(epoch from clock_timestamp()-t)*1000;
   END IF;
  END LOOP;
  RAISE NOTICE 'M2 interleaved snapshot timing for %: replayed %ms / M2 %ms',a.role,round(replayed_total/3,2),round(candidate_total/3,2);
  IF candidate_total > replayed_total * 1.05 THEN
   RAISE EXCEPTION 'M2 snapshot latency regression exceeded 5%% for %: replayed %. M2 %.',a.role,replayed_total,candidate_total;
  END IF;
  RAISE NOTICE 'Signed snapshot % rows: baseline %ms / replayed %ms / M2 %ms; JSON identical',jsonb_array_length(new_result->'rows'),round(baseline_ms,2),round(replayed_ms,2),round(candidate_ms,2);
 END LOOP;
 IF has_function_privilege('anon','public.timetracker_ot_snapshot(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous execute permitted'; END IF;
 PERFORM set_config('harness.session','',false);
 BEGIN PERFORM public.timetracker_ot_snapshot(board); RAISE EXCEPTION 'Missing session accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('harness.uid',md5('actor12')::uuid::text,false);
 PERFORM set_config('harness.session',md5('session12')::uuid::text,false);
 BEGIN PERFORM public.timetracker_ot_snapshot(board); RAISE EXCEPTION 'Inactive actor accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('harness.uid',md5('actor1')::uuid::text,false);
 PERFORM set_config('harness.session',md5('session1')::uuid::text,false);
 PERFORM set_config('harness.ws','22222222-2222-2222-2222-222222222222',false);
 BEGIN PERFORM public.timetracker_ot_snapshot(board); RAISE EXCEPTION 'Foreign workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'Signed authorization, active membership, workspace, and anonymous rejection preserved';
END $test$;
RESET ROLE;
