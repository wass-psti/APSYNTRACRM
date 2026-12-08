-- CP-TT-UNIFIED-POLICY-01. Forward only; existing sessions keep their rules.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $preflight$
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('tt-auto-clockout-control',0))
 OR NOT pg_try_advisory_xact_lock(hashtextextended('tt-auto-clockout-worker',0)) THEN
  RAISE EXCEPTION 'Attendance scheduler is busy' USING ERRCODE='55P03';
 END IF;
 IF position('BETWEEN 1 AND 1200' IN pg_get_functiondef(
  'public.timetracker_ot_submit_duration(uuid,date,integer,text)'::regprocedure))=0 THEN
  RAISE EXCEPTION '20-hour OT baseline required';
 END IF;
END $preflight$;

CREATE TABLE private.tt_policy_activation (
 version integer PRIMARY KEY CHECK(version=1), starts_at timestamptz NOT NULL
);
INSERT INTO private.tt_policy_activation VALUES (1,clock_timestamp());

CREATE TABLE private.tt_policy_sessions (
 workspace_id uuid NOT NULL, identity_kind text NOT NULL CHECK(identity_kind IN ('employee','intern')),
 record_id uuid NOT NULL, subject_id uuid NOT NULL,
 rule text NOT NULL CHECK(rule IN ('standard','extended','flexible')),
 actual_start timestamptz NOT NULL, effective_start timestamptz NOT NULL, regular_end timestamptz NOT NULL,
 version integer NOT NULL REFERENCES private.tt_policy_activation(version),
 PRIMARY KEY(workspace_id,identity_kind,record_id)
);
CREATE TABLE private.tt_intern_policy_overrides (
 intern_id uuid PRIMARY KEY REFERENCES private.tt_ojt_interns(id) ON DELETE CASCADE,
 rule text NOT NULL CHECK(rule IN ('standard','extended','flexible'))
);
ALTER TABLE private.tt_policy_activation ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_policy_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_intern_policy_overrides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_policy_activation,private.tt_policy_sessions,private.tt_intern_policy_overrides FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.tt_policy_parameters() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('version',1,'timezone','Asia/Manila','regularMinutes',540,
  'minRequestMinutes',1,'maxRequestMinutes',1200,'otBreakThresholdMinutes',240,'otBreakMinutes',30)
$$;

CREATE FUNCTION private.tt_policy_schedule(p_rule text,p_actual timestamptz,
 OUT effective_start timestamptz, OUT regular_end timestamptz)
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $$
DECLARE
 local_start timestamp := p_actual AT TIME ZONE 'Asia/Manila';
 midnight timestamp := local_start::date;
 local_time time := local_start::time;
 cutoff timestamptz;
BEGIN
 IF NOT isfinite(p_actual) OR p_rule NOT IN ('standard','extended','flexible') THEN
  RAISE EXCEPTION 'Invalid attendance schedule inputs';
 END IF;
 effective_start:=p_actual;
 IF p_rule='standard' AND local_time<=time '08:00' THEN
  effective_start:=(midnight + CASE
   WHEN local_time<=time '06:00' THEN interval '6 hours'
   WHEN local_time<=time '07:00' THEN interval '7 hours'
   ELSE interval '8 hours' END) AT TIME ZONE 'Asia/Manila';
 END IF;
 cutoff:=(midnight + CASE p_rule WHEN 'standard' THEN interval '18 hours'
  WHEN 'extended' THEN interval '20 hours' END) AT TIME ZONE 'Asia/Manila';
 IF cutoff IS NOT NULL AND p_actual<cutoff AND
   local_time>(CASE p_rule WHEN 'standard' THEN time '08:00' ELSE time '10:00' END) THEN
  regular_end:=cutoff;
 ELSE
  regular_end:=private.tt_auto_clockout_threshold(effective_start);
 END IF;
END $$;

CREATE FUNCTION private.tt_policy_credit(p_start timestamptz,p_end timestamptz,p_out timestamptz,p_approved integer)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 WITH eligible AS (
  SELECT private.tt_attendance_credited_ms(p_start,least(p_end,p_out)) AS regular_ms,
   least(greatest(p_approved,0)::bigint*60000,private.tt_attendance_credited_ms(p_end,p_out)) AS gross_ms,
   private.tt_policy_parameters() AS cfg
 ), amounts AS (
  SELECT *,CASE WHEN gross_ms >= (cfg->>'otBreakThresholdMinutes')::bigint*60000
    THEN (cfg->>'otBreakMinutes')::bigint*60000 ELSE 0 END AS break_ms FROM eligible
 )
 SELECT jsonb_build_object('regularMs',regular_ms,'grossOtMs',gross_ms,'breakMs',break_ms,
  'netOtMs',gross_ms-break_ms,'totalMs',regular_ms+gross_ms-break_ms) FROM amounts
$$;

CREATE FUNCTION private.tt_policy_arrival(rule text, actual timestamptz) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT CASE WHEN rule='flexible' THEN 'Flexible'
  WHEN (actual AT TIME ZONE 'Asia/Manila')::time >
   CASE WHEN rule='extended' THEN time '10:00' ELSE time '08:00' END THEN 'Late'
  ELSE 'On time' END
$$;

CREATE FUNCTION private.tt_policy_final_cutoff(actual timestamptz, regular_end timestamptz, minutes integer)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $$
DECLARE deadline timestamptz:=private.tt_attendance_instant_for_credit(regular_end,minutes::bigint*60000);
BEGIN
 IF deadline>actual+interval '48 hours' THEN
  RAISE EXCEPTION 'Cumulative overtime exceeds the supported 48-hour session window' USING ERRCODE='22023';
 END IF;
 RETURN deadline;
END $$;

CREATE FUNCTION private.tt_policy_capture(ws uuid,kind text,person uuid,record uuid,actual timestamptz)
RETURNS private.tt_policy_sessions LANGUAGE plpgsql VOLATILE SET search_path='' AS $$
DECLARE s private.tt_policy_sessions; chosen text; times record;
BEGIN
 SELECT * INTO s FROM private.tt_policy_sessions
 WHERE workspace_id=ws AND identity_kind=kind AND record_id=record FOR UPDATE;
 IF FOUND THEN
  IF s.subject_id<>person THEN RAISE EXCEPTION 'Attendance identity changed'; END IF;
  IF s.actual_start=actual THEN RETURN s; END IF;
  chosen:=s.rule;
 ELSIF actual < (SELECT starts_at FROM private.tt_policy_activation WHERE version=1) THEN
  RETURN NULL;
 ELSIF kind='employee' THEN
  chosen:=CASE private.tt_late_cutoff_minutes(ws,person,actual)
   WHEN 480 THEN 'standard' WHEN 600 THEN 'extended' ELSE 'flexible' END;
 ELSE
  SELECT rule INTO chosen FROM private.tt_intern_policy_overrides WHERE intern_id=person;
  IF chosen IS NULL THEN
   SELECT CASE WHEN EXISTS(SELECT 1 FROM private.apsyntra_org_team_ojt_members m
    JOIN private.apsyntra_org_teams t ON (t.workspace_id,t.id)=(m.workspace_id,m.team_id)
    WHERE m.workspace_id=ws AND m.intern_id=person AND private.tt_department_late_rule(t.name)='extended')
    THEN 'extended' ELSE 'standard' END INTO chosen;
  END IF;
  IF chosen='standard' AND EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r
   WHERE r.workspace_id=ws AND r.intern_id=person AND r.status='Approved'
   AND r.ot_date=(actual AT TIME ZONE 'Asia/Manila')::date-1) THEN chosen:='extended'; END IF;
 END IF;
 SELECT * INTO times FROM private.tt_policy_schedule(chosen,actual);
 INSERT INTO private.tt_policy_sessions AS existing VALUES
  (ws,kind,record,person,chosen,actual,times.effective_start,times.regular_end,1)
 ON CONFLICT(workspace_id,identity_kind,record_id) DO UPDATE
 SET actual_start=excluded.actual_start,effective_start=excluded.effective_start,regular_end=excluded.regular_end
 WHERE existing.subject_id=excluded.subject_id AND existing.rule=excluded.rule
 RETURNING * INTO STRICT s;
 RETURN s;
END $$;

-- Put the authoritative schedule on the existing scheduler row, including corrected clock-ins.
ALTER FUNCTION private.tt_auto_clockout_late_trigger() RENAME TO tt_pre_unified_late_trigger;
-- Trigger function OIDs are bound when the trigger is created.
DROP TRIGGER tt_auto_clockout_late_policy ON private.tt_auto_clockout_sessions;
CREATE FUNCTION private.tt_auto_clockout_late_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.tt_policy_sessions;
BEGIN
 s:=private.tt_policy_capture(NEW.workspace_id,'employee',NEW.employee_id,NEW.record_id,NEW.clock_in_at);
 IF s.version IS NOT NULL THEN NEW.threshold_at:=s.regular_end;
 ELSIF TG_OP='INSERT' OR NEW.threshold_at IS DISTINCT FROM OLD.threshold_at OR NEW.clock_in_at IS DISTINCT FROM OLD.clock_in_at THEN
  NEW.threshold_at:=private.tt_late_aware_threshold(NEW.workspace_id,NEW.employee_id,NEW.clock_in_at,NEW.threshold_at);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tt_auto_clockout_late_policy BEFORE INSERT OR UPDATE OF threshold_at,clock_in_at
 ON private.tt_auto_clockout_sessions FOR EACH ROW EXECUTE FUNCTION private.tt_auto_clockout_late_trigger();

CREATE FUNCTION private.tt_policy_ojt_capture() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM private.tt_policy_capture(NEW.workspace_id,'intern',NEW.intern_id,NEW.id,NEW.clock_in_at);
 RETURN NEW;
END $$;
CREATE TRIGGER tt_policy_capture BEFORE INSERT OR UPDATE OF clock_in_at ON private.tt_ojt_attendance
 FOR EACH ROW EXECUTE FUNCTION private.tt_policy_ojt_capture();

CREATE FUNCTION private.tt_policy_ojt_minutes(a private.tt_ojt_attendance) RETURNS integer
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(sum(r.minutes),0)::integer FROM private.tt_ojt_duration_requests r
 WHERE (r.workspace_id,r.board_id,r.intern_id,r.record_id)=(a.workspace_id,a.board_id,a.intern_id,a.id) AND r.status='Approved'
$$;
ALTER FUNCTION private.tt_ojt_cutoff(private.tt_ojt_attendance) RENAME TO tt_pre_unified_ojt_cutoff;
CREATE FUNCTION private.tt_ojt_cutoff(a private.tt_ojt_attendance) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT private.tt_policy_final_cutoff(a.clock_in_at,s.regular_end,private.tt_policy_ojt_minutes(a)) FROM private.tt_policy_sessions s
  WHERE (s.workspace_id,s.identity_kind,s.record_id,s.subject_id)=(a.workspace_id,'intern',a.id,a.intern_id)),
  private.tt_pre_unified_ojt_cutoff(a))
$$;

-- Keep the legacy single-request guarantee on sessions that use the old cutoff.
CREATE FUNCTION private.tt_policy_guard_intern_request() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.record_id IS NULL THEN RETURN NEW; END IF;
 PERFORM 1 FROM private.tt_ojt_attendance WHERE id=NEW.record_id AND workspace_id=NEW.workspace_id
  AND board_id=NEW.board_id AND intern_id=NEW.intern_id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM private.tt_policy_sessions WHERE workspace_id=NEW.workspace_id
  AND identity_kind='intern' AND record_id=NEW.record_id AND subject_id=NEW.intern_id)
 AND EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests WHERE record_id=NEW.record_id AND id<>NEW.id)
 THEN RAISE EXCEPTION 'Legacy attendance already has an overtime request' USING ERRCODE='23505'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tt_policy_guard_intern_request BEFORE INSERT OR UPDATE OF record_id ON private.tt_ojt_duration_requests
 FOR EACH ROW EXECUTE FUNCTION private.tt_policy_guard_intern_request();

-- All policy reads pass through an existing signed snapshot or a scoped RPC.
CREATE FUNCTION private.tt_policy_ojt_view(a private.tt_ojt_attendance) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('rule',s.rule,'version',s.version,'effectiveStart',s.effective_start,
  'arrival',private.tt_policy_arrival(s.rule,s.actual_start),'approvedMinutes',private.tt_policy_ojt_minutes(a),
  'regularEnd',s.regular_end,'credit',private.tt_policy_credit(s.effective_start,s.regular_end,a.clock_out_at,
  private.tt_policy_ojt_minutes(a))) FROM private.tt_policy_sessions s
 WHERE (s.workspace_id,s.identity_kind,s.record_id,s.subject_id)=(a.workspace_id,'intern',a.id,a.intern_id)
$$;

-- Duration requests may be approved before the intern clocks in. Bind those
-- requests once at first attendance instead of matching every record on that date.
CREATE FUNCTION private.tt_policy_bind_intern_requests() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.tt_policy_sessions WHERE workspace_id=NEW.workspace_id
  AND identity_kind='intern' AND record_id=NEW.id AND subject_id=NEW.intern_id) THEN RETURN NULL; END IF;
 UPDATE private.tt_ojt_duration_requests SET record_id=NEW.id
 WHERE workspace_id=NEW.workspace_id AND board_id=NEW.board_id AND intern_id=NEW.intern_id
 AND record_id IS NULL AND ot_date=(NEW.clock_in_at AT TIME ZONE 'Asia/Manila')::date
 AND status IN ('Submitted','Approved');
 RETURN NULL;
END $$;
ALTER TABLE private.tt_ojt_duration_requests DROP CONSTRAINT tt_ojt_duration_requests_record_id_key;
CREATE INDEX tt_ojt_ot_by_record ON private.tt_ojt_duration_requests(workspace_id,board_id,intern_id,record_id);
CREATE TRIGGER tt_policy_bind_requests AFTER INSERT ON private.tt_ojt_attendance
 FOR EACH ROW EXECUTE FUNCTION private.tt_policy_bind_intern_requests();

CREATE FUNCTION private.tt_policy_employee_record(ws uuid,r jsonb, capture boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path='' AS $$
DECLARE s private.tt_policy_sessions; actual timestamptz; subject uuid; rid uuid;
 mins integer; credit jsonb; details jsonb;
BEGIN
 IF NOT coalesce(pg_input_is_valid(r->>'id','uuid'),false)
 OR left(r->>'ownerId',6) IS DISTINCT FROM 'cloud:'
 OR NOT coalesce(pg_input_is_valid(substr(r->>'ownerId',7),'uuid'),false)
 OR NOT coalesce(pg_input_is_valid(r#>>'{clockIn,timestamp}','timestamptz'),false) THEN RETURN r; END IF;
 subject:=substr(r->>'ownerId',7)::uuid; rid:=(r->>'id')::uuid; actual:=(r#>>'{clockIn,timestamp}')::timestamptz;
 IF capture THEN s:=private.tt_policy_capture(ws,'employee',subject,rid,actual);
 ELSE
  SELECT * INTO s FROM private.tt_policy_sessions WHERE workspace_id=ws AND identity_kind='employee'
   AND record_id=rid AND subject_id=subject AND actual_start=actual;
 END IF;
 IF s.version IS NULL THEN RETURN r-'ttPolicy'; END IF;
 SELECT coalesce(sum(duration_minutes),0)::integer INTO mins FROM public.timetracker_ot_requests
 WHERE workspace_id=ws AND owner_id=subject AND attendance_record_id=rid AND attendance_clock_in_at=actual
 AND status='Approved' AND ot_policy IN ('duration-v1','manual-duration-v1');
 credit:=private.tt_policy_credit(s.effective_start,s.regular_end,(r#>>'{clockOut,timestamp}')::timestamptz,mins);
 details:=jsonb_build_object('version',s.version,'rule',s.rule,'effectiveStart',s.effective_start,
  'arrival',private.tt_policy_arrival(s.rule,s.actual_start),'regularEnd',s.regular_end,'approvedMinutes',mins,'credit',credit);
 r:=r||jsonb_build_object('ttPolicy',details);
 IF credit IS NOT NULL THEN RETURN r||jsonb_build_object('creditedMsOverride',credit->'totalMs'); END IF;
 RETURN r-'creditedMsOverride';
END $$;

CREATE FUNCTION private.tt_policy_attendance_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE state jsonb:=NEW.value::jsonb; previous jsonb:='{}'; records jsonb;
BEGIN
 IF jsonb_typeof(state->'records') IS DISTINCT FROM 'array' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  SELECT coalesce(jsonb_object_agg(r->>'id',r) FILTER(WHERE r->>'id' IS NOT NULL),'{}') INTO previous
  FROM jsonb_array_elements(OLD.value::jsonb->'records') r;
 END IF;
 SELECT coalesce(jsonb_agg(CASE WHEN previous->(r->>'id') IS NOT DISTINCT FROM r THEN r
  ELSE private.tt_policy_employee_record(NEW.workspace_id,r,true) END ORDER BY ord),'[]') INTO records
 FROM jsonb_array_elements(state->'records') WITH ORDINALITY a(r,ord);
 IF records IS DISTINCT FROM state->'records' THEN NEW.value:=jsonb_set(state,'{records}',records)::text; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tt_policy_attendance_write BEFORE INSERT OR UPDATE OF value ON public.module_state_entries
 FOR EACH ROW WHEN (NEW.module_id='time-tracker' AND NEW.state_key='timetracker.attendance.v1'
 AND NEW.scope='shared' AND NEW.owner_key='*') EXECUTE FUNCTION private.tt_policy_attendance_write();

-- Keep the legacy adjustment path intact for sessions without a version-one snapshot.
CREATE FUNCTION private.tt_policy_reconcile(ws uuid,person uuid,r jsonb,request uuid,minutes integer,
 mode text,actor uuid,at_time timestamptz,prior jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SET search_path='' AS $$
DECLARE s private.tt_policy_sessions; approved jsonb:=coalesce(prior,'{}'); gross integer;
 before_out timestamptz:=(r#>>'{clockOut,timestamp}')::timestamptz; after_out timestamptz:=before_out;
 automatic boolean; credit jsonb; markers jsonb;
BEGIN
 SELECT * INTO s FROM private.tt_policy_sessions WHERE workspace_id=ws AND identity_kind='employee'
 AND record_id=(r->>'id')::uuid AND subject_id=person AND actual_start=(r#>>'{clockIn,timestamp}')::timestamptz;
 IF NOT FOUND THEN RETURN private.tt_ot_reconcile_completed_record(r,request,minutes,mode,actor,at_time,prior); END IF;
 IF mode='grant' THEN approved:=approved||jsonb_build_object(request::text,minutes); END IF;
 SELECT coalesce(sum(value::integer),0)::integer INTO gross FROM jsonb_each_text(approved);
 automatic:=r#>>'{clockOut,automatic}'='true' AND r#>>'{clockOut,reason}' IN
  ('nine_hour_threshold_grace_expired','approved_overtime_ended');
 IF automatic THEN
  after_out:=private.tt_policy_final_cutoff(s.actual_start,s.regular_end,gross);
  r:=jsonb_set(r,'{clockOut,timestamp}',to_jsonb(after_out));
  r:=jsonb_set(r,'{clockOut,reason}',to_jsonb(CASE WHEN gross>0 THEN 'approved_overtime_ended' ELSE 'nine_hour_threshold_grace_expired' END));
 END IF;
 credit:=private.tt_policy_credit(s.effective_start,s.regular_end,after_out,gross);
 SELECT jsonb_object_agg(key,jsonb_build_object('requestId',key,'minutes',value,'ledgerVersion',3,
  'previousClockOutAt',s.regular_end,'extendedClockOutAt',after_out)) INTO markers FROM jsonb_each(approved);
 r:=(r-'overtimeAdjustments')||jsonb_build_object('creditedMsOverride',credit->'totalMs');
 IF markers IS NOT NULL THEN r:=r||jsonb_build_object('overtimeAdjustments',markers); END IF;
 RETURN jsonb_build_object('record',r,'action',CASE WHEN mode='grant' THEN 'extended' ELSE 'deducted' END,
  'reason','unified_policy_reconciliation');
END $$;

-- Qualified, one-use patches preserve the deployed RPCs' grants, locks, auditing and scope checks.
CREATE FUNCTION pg_temp.tt_replace(sig regprocedure,old_text text,new_text text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE body text:=replace(pg_get_functiondef(sig),E'\r\n',E'\n');
BEGIN
 IF cardinality(string_to_array(body,old_text))<>2 THEN RAISE EXCEPTION 'Unexpected baseline in %: %',sig,old_text; END IF;
 EXECUTE replace(body,old_text,new_text);
END $$;

CREATE FUNCTION private.tt_policy_worker_cutoff(ws uuid,person uuid,rid uuid,actual timestamptz,shift_end timestamptz,mins integer)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM private.tt_policy_sessions WHERE workspace_id=ws AND identity_kind='employee'
 AND record_id=rid AND subject_id=person AND actual_start=actual)
 THEN private.tt_policy_final_cutoff(actual,shift_end,mins)
 ELSE private.tt_session_ot_cutoff(ws,person,actual,shift_end,mins) END
$$;

SELECT pg_temp.tt_replace('private.tt_process_auto_clockouts()',
 'private.tt_session_ot_cutoff(v_session.workspace_id,v_session.employee_id,v_clock_in',
 'private.tt_policy_worker_cutoff(v_session.workspace_id,v_session.employee_id,v_session.record_id,v_clock_in');
SELECT pg_temp.tt_replace('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)',
 'private.tt_ot_reconcile_completed_record(v_before,','private.tt_policy_reconcile(p_ws,p_owner,v_before,');
SELECT pg_temp.tt_replace('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)',
 'AND v_clock_out->>''reason''=''nine_hour_threshold_grace_expired''',
 'AND (v_clock_out->>''reason''=''nine_hour_threshold_grace_expired'' OR (v_before->''ttPolicy''->>''version''=''1'' AND v_clock_out->>''reason''=''approved_overtime_ended''))');
SELECT pg_temp.tt_replace('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)',
 'v_clock_out:=v_before->''clockOut'';'||chr(10)||'  -- Preserve', $patch$v_clock_out:=v_before->'clockOut';
  IF v_before->'ttPolicy'->>'version'='1' AND v_new_out>v_out AND EXISTS(
   SELECT 1 FROM jsonb_array_elements(v_state->'records') other
   WHERE other->>'ownerId'=v_before->>'ownerId' AND other->>'id'<>v_before->>'id'
   AND (other#>>'{clockIn,timestamp}')::timestamptz<v_new_out
   AND coalesce((other#>>'{clockOut,timestamp}')::timestamptz,'infinity')>v_in
  ) THEN RAISE EXCEPTION 'Overtime overlaps another attendance session' USING ERRCODE='PT409'; END IF;
  -- Preserve$patch$);
SELECT pg_temp.tt_replace('private.tt_process_ojt_auto_clockouts()',
 'a.clock_out_at IS NULL AND a.clock_in_at<=now()-interval ''9 hours''','a.clock_out_at IS NULL');
SELECT pg_temp.tt_replace('private.tt_process_ojt_auto_clockouts()',
 'deadline>private.tt_auto_clockout_threshold(prior.clock_in_at)',
 'private.tt_policy_ojt_minutes(prior)>0 OR deadline>coalesce((SELECT regular_end FROM private.tt_policy_sessions WHERE workspace_id=prior.workspace_id AND identity_kind=''intern'' AND record_id=prior.id),private.tt_auto_clockout_threshold(prior.clock_in_at))');
SELECT pg_temp.tt_replace('private.tt_ojt_reconcile_ot_session(uuid,uuid,uuid,uuid,date,text)',
 'deadline>private.tt_duration_ot_cutoff(a.clock_in_at,private.tt_auto_clockout_threshold(a.clock_in_at),0)',
 'private.tt_policy_ojt_minutes(a)>0 OR deadline>coalesce((SELECT regular_end FROM private.tt_policy_sessions WHERE workspace_id=a.workspace_id AND identity_kind=''intern'' AND record_id=a.id),private.tt_auto_clockout_threshold(a.clock_in_at))');
SELECT pg_temp.tt_replace('public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text)',
 'WHEN p_decision=''Approved'' THEN ''approved_overtime''','WHEN private.tt_policy_ojt_minutes(a)>0 THEN ''approved_overtime''');

SELECT pg_temp.tt_replace('private.tt_auto_clockout_session_threshold(uuid,uuid,uuid,uuid,timestamptz)',
 'RETURN private.tt_late_aware_threshold(p_workspace', $fix$SELECT t.regular_end INTO v_threshold FROM private.tt_policy_sessions s
 CROSS JOIN LATERAL private.tt_policy_schedule(s.rule,p_clock_in) t
 WHERE (s.workspace_id,s.identity_kind,s.record_id,s.subject_id)=(p_workspace,'employee',p_record,p_employee);
 IF FOUND THEN RETURN v_threshold; END IF;
 RETURN private.tt_late_aware_threshold(p_workspace$fix$);

SELECT pg_temp.tt_replace('public.timetracker_shared_read_snapshot(uuid,uuid)',
 '''creditedMsOverride'',r.value->''creditedMsOverride''',
 '''ttPolicy'',r.value->''ttPolicy'',''creditedMsOverride'',r.value->''creditedMsOverride''');

-- Signed reads expose the stored rule and authoritative credit for the selected subject.
DO $reads$
DECLARE sig regprocedure;
BEGIN
 FOREACH sig IN ARRAY ARRAY['public.timetracker_ojt_snapshot(uuid,uuid)'::regprocedure,
  'public.timetracker_ojt_admin_attendance(uuid)'::regprocedure,
  'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure] LOOP
  PERFORM pg_temp.tt_replace(sig,'''clockIn'',a.clock_in_at',
   '''ttPolicy'',private.tt_policy_ojt_view((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id)),''clockIn'',a.clock_in_at');
 END LOOP;
END $reads$;
SELECT pg_temp.tt_replace('public.timetracker_late_policy_snapshot(uuid)',
 '''standardMinutes'',480','''attendancePolicy'',private.tt_policy_parameters(),''standardMinutes'',480');
SELECT pg_temp.tt_replace('private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)',
 'v_actual:=GREATEST(0,(v_credited-v_regular)/60000);',
 $p$IF v_row->'ttPolicy'->>'version'='1' AND jsonb_typeof(v_row#>'{ttPolicy,credit,netOtMs}')='number' THEN
  v_actual:=(v_row#>>'{ttPolicy,credit,netOtMs}')::bigint/60000;
 ELSE
  v_actual:=GREATEST(0,(v_credited-v_regular)/60000);
 END IF;$p$);

-- Apply policy before writing the board projection as well as the canonical document.
SELECT pg_temp.tt_replace('private.tt_process_auto_clockouts()',
 'SELECT COALESCE(pg_catalog.jsonb_agg(',
 'v_record:=private.tt_policy_employee_record(v_session.workspace_id,v_record,false);'||chr(10)||
 '        SELECT COALESCE(pg_catalog.jsonb_agg(');

CREATE FUNCTION public.timetracker_intern_policy_set(p_board_id uuid,p_intern_id uuid,p_rule text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid:=public.timetracker_ot_require_scope(p_board_id); previous text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.tt_role_in_workspace(auth.uid(),ws),'') NOT IN ('System Admin','HR','IT Administrator') THEN
  RAISE EXCEPTION 'TimeTracker policy administrator required' USING ERRCODE='42501';
 END IF;
 IF p_rule IS NOT NULL AND p_rule NOT IN ('standard','extended','flexible') THEN RAISE EXCEPTION 'Invalid late rule'; END IF;
 PERFORM 1 FROM private.tt_ojt_interns WHERE (workspace_id,board_id,id)=(ws,p_board_id,p_intern_id) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Intern unavailable' USING ERRCODE='42501'; END IF;
 SELECT rule INTO previous FROM private.tt_intern_policy_overrides WHERE intern_id=p_intern_id;
 IF previous IS NOT DISTINCT FROM p_rule THEN RETURN; END IF;
 IF p_rule IS NULL THEN DELETE FROM private.tt_intern_policy_overrides WHERE intern_id=p_intern_id;
 ELSE INSERT INTO private.tt_intern_policy_overrides VALUES(p_intern_id,p_rule)
  ON CONFLICT(intern_id) DO UPDATE SET rule=excluded.rule; END IF;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,action,before_row,after_row,reason)
 VALUES(ws,p_board_id,auth.uid(),p_intern_id,'admin-edit',jsonb_build_object('policy',previous),jsonb_build_object('policy',p_rule),'Attendance policy assignment');
END $$;

-- A date-only admin filing is ambiguous when the intern has multiple sessions.
-- The selected-intern filing RPC already takes an exact attendance UUID.
SELECT pg_temp.tt_replace('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)',
 $old$ IF EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.workspace_id=ws AND r.board_id=p_board_id
  AND r.intern_id=p_intern_id AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this intern and date' USING ERRCODE='23505'; END IF;$old$,
 $new$ IF (SELECT count(*) FROM private.tt_ojt_attendance a WHERE (a.workspace_id,a.board_id,a.intern_id)=(ws,p_board_id,p_intern_id)
  AND (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date=p_date)>1 THEN
  RAISE EXCEPTION 'Multiple intern sessions match this work date' USING ERRCODE='PT409'; END IF;$new$);
SELECT pg_temp.tt_replace('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)',
 'AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=a.id)','');
SELECT pg_temp.tt_replace('public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text)',
 'AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=x.id)',
 'AND (SELECT count(*) FROM private.tt_ojt_attendance c WHERE (c.workspace_id,c.board_id,c.intern_id)=(ws,p_board_id,req.intern_id)
 AND (c.clock_in_at AT TIME ZONE ''Asia/Manila'')::date=req.ot_date)=1');

DO $privileges$
DECLARE sig regprocedure;
BEGIN
 FOR sig IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='private' AND (p.proname LIKE 'tt_policy_%' OR p.proname IN
 ('tt_ojt_cutoff','tt_auto_clockout_late_trigger','tt_pre_unified_ojt_cutoff','tt_pre_unified_late_trigger')) LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',sig);
 END LOOP;
END $privileges$;
REVOKE ALL ON FUNCTION public.timetracker_intern_policy_set(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_intern_policy_set(uuid,uuid,text) TO authenticated;

DO $postflight$
DECLARE start_at timestamptz; end_at timestamptz; credit jsonb;
BEGIN
 SELECT effective_start,regular_end INTO start_at,end_at FROM private.tt_policy_schedule('standard','2026-12-08 06:30+08');
 credit:=private.tt_policy_credit(start_at,end_at,end_at+interval '4 hours',240);
 IF end_at<>'2026-12-08 17:00+08'::timestamptz OR (credit->>'totalMs')::bigint<>45000000 THEN
  RAISE EXCEPTION 'Unified policy postflight failed'; END IF;
END $postflight$;
NOTIFY pgrst,'reload schema';
COMMIT;
