-- CP-TT-LATE-POLICY-01: per-employee late rule and late-aware automatic clock-out.
--
-- Rules (Philippine Time, Asia/Manila):
--  * Late time ("late cutoff"):
--      standard  -> 08:00   (default for every employee)
--      extended  -> 10:00   (default for the Sales and Marketing department)
--      flexible  -> none    (never late)
--    An approved OT request dated the previous calendar day moves a standard
--    employee's late time to 10:00 for that day.
--    Late = the clock-in minute is after the late time (08:00:59 is on time).
--  * Automatic clock-out:
--      on time or flexible -> exactly 9 credited hours (existing threshold,
--                             12:00-13:00 unpaid; 08:00 -> 18:00)
--      late                -> 18:00 the same day, so late minutes are deducted
--                             (a late clock-in at or after 18:00 keeps 9 hours)
--    Approved overtime still extends the cutoff exactly as before.
--
-- One source of truth: the department comes from private.tt_employee_departments
-- (the same store Teams and TimeTracker already share). Only an explicit
-- per-employee override is stored here; "follow department" stores nothing.
--
-- Integration: every existing writer of tt_auto_clockout_sessions.threshold_at
-- stores the 9-hour threshold; a BEFORE trigger applies the late rule to that
-- value, so the scheduler, OT continuity and the Clock display all use it
-- without rewriting those functions. Existing open sessions are not changed.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

CREATE TABLE private.tt_late_policies (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 rule text NOT NULL CHECK (rule IN ('standard','extended','flexible')),
 changed_by uuid NOT NULL REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (workspace_id,user_id)
);
CREATE TABLE private.tt_late_policy_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL,
 target_user_id uuid NOT NULL,
 changed_by uuid NOT NULL,
 previous_rule text,
 rule text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.tt_late_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_late_policy_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_late_policies,private.tt_late_policy_audit FROM PUBLIC,anon,authenticated;

-- Default rule from the shared department store.
CREATE FUNCTION private.tt_department_late_rule(p_department text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=''
AS $$
 SELECT CASE WHEN pg_catalog.regexp_replace(pg_catalog.lower(coalesce(p_department,'')),'\s+',' ','g')
   IN ('sales and marketing','sales & marketing') THEN 'extended' ELSE 'standard' END;
$$;

CREATE FUNCTION private.tt_late_rule(p_workspace uuid,p_user uuid)
RETURNS text LANGUAGE sql STABLE SET search_path=''
AS $$
 SELECT coalesce(
  (SELECT p.rule FROM private.tt_late_policies p WHERE p.workspace_id=p_workspace AND p.user_id=p_user),
  private.tt_department_late_rule(
   (SELECT d.department FROM private.tt_employee_departments d WHERE d.workspace_id=p_workspace AND d.user_id=p_user)));
$$;

-- Late cutoff in minutes after local midnight for one clock-in, or NULL when flexible.
CREATE FUNCTION private.tt_late_cutoff_minutes(p_workspace uuid,p_user uuid,p_clock_in timestamptz)
RETURNS integer LANGUAGE plpgsql STABLE SET search_path=''
AS $$
DECLARE v_rule text:=private.tt_late_rule(p_workspace,p_user);
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
BEGIN
 IF v_rule='flexible' THEN RETURN NULL; END IF;
 IF v_rule='extended' THEN RETURN 600; END IF;
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
   WHERE r.workspace_id=p_workspace AND r.owner_id=p_user
     AND r.ot_date=v_day-1 AND r.status='Approved') THEN
  RETURN 600;
 END IF;
 RETURN 480;
END;
$$;

-- Apply the late rule to a 9-hour threshold. Idempotent: applying it to an
-- already-capped value returns the same value.
CREATE FUNCTION private.tt_late_aware_threshold(
 p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_nine_hour timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=''
AS $$
DECLARE v_cut integer; v_local timestamp; v_minute integer; v_end timestamptz;
BEGIN
 IF p_clock_in IS NULL OR p_nine_hour IS NULL THEN RETURN p_nine_hour; END IF;
 v_cut:=private.tt_late_cutoff_minutes(p_workspace,p_user,p_clock_in);
 IF v_cut IS NULL THEN RETURN p_nine_hour; END IF;
 v_local:=p_clock_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 IF v_minute<=v_cut OR v_minute>=1080 THEN RETURN p_nine_hour; END IF;
 v_end:=(v_local::date+TIME '18:00') AT TIME ZONE 'Asia/Manila';
 RETURN LEAST(p_nine_hour,v_end);
END;
$$;
REVOKE ALL ON FUNCTION private.tt_department_late_rule(text),private.tt_late_rule(uuid,uuid),
 private.tt_late_cutoff_minutes(uuid,uuid,timestamptz),
 private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;

-- Never block attendance: on an unexpected error keep the 9-hour value.
CREATE FUNCTION private.tt_auto_clockout_late_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.threshold_at IS DISTINCT FROM OLD.threshold_at
    OR NEW.clock_in_at IS DISTINCT FROM OLD.clock_in_at THEN
  BEGIN
   NEW.threshold_at:=private.tt_late_aware_threshold(NEW.workspace_id,NEW.employee_id,NEW.clock_in_at,NEW.threshold_at);
  EXCEPTION WHEN OTHERS THEN
   RAISE WARNING 'TimeTracker late policy skipped for session %: %',NEW.record_id,SQLERRM;
  END;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.tt_auto_clockout_late_trigger() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tt_auto_clockout_late_policy
 BEFORE INSERT OR UPDATE OF threshold_at,clock_in_at ON private.tt_auto_clockout_sessions
 FOR EACH ROW EXECUTE FUNCTION private.tt_auto_clockout_late_trigger();

-- The deployed scheduler (patched by CP-TT active clock-in correction)
-- recomputes the 9-hour threshold from the canonical clock-in on every run
-- instead of reading the stored value. Apply the same late rule there.
-- Fails the migration if the expected expression is absent (baseline differs).
DO $late_patch$
DECLARE d text;
 target constant text:='private.tt_process_auto_clockouts()';
 old constant text:='private.tt_auto_clockout_threshold(v_clock_in)';
 replacement constant text:='private.tt_late_aware_threshold(v_session.workspace_id,v_session.employee_id,v_clock_in,private.tt_auto_clockout_threshold(v_clock_in))';
BEGIN
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 IF pg_catalog.strpos(d,'tt_late_aware_threshold')>0 THEN RETURN; END IF;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<2 THEN
  RAISE EXCEPTION 'Auto clock-out scheduler baseline differs: %',target USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$late_patch$;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

-- Read: TimeTracker reviewers see everyone; others see only themselves.
-- otDays lists approved OT dates (last 400 days) so the UI can apply the
-- next-day 10:00 allowance when labelling historical records.
CREATE FUNCTION public.timetracker_late_policy_snapshot(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_role text; v_all boolean;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_role:=private.tt_role_in_workspace(v_actor,v_ws);
 IF v_actor IS NULL OR v_role IS NULL THEN
  RAISE EXCEPTION 'TimeTracker access required' USING ERRCODE='42501';
 END IF;
 v_all:=v_role IN ('System Admin','IT Administrator','HR','Supervisor','Finance');
 RETURN jsonb_build_object(
  'contract','tt-late-policy-1','workspaceId',v_ws,'boardId',p_board_id,'actorId',v_actor,
  'canManage',v_role IN ('System Admin','IT Administrator','HR'),
  'standardMinutes',480,'extendedMinutes',600,'shiftEndMinutes',1080,
  'employees',coalesce((SELECT jsonb_agg(jsonb_build_object(
     'userId',m.user_id,
     'rule',private.tt_late_rule(v_ws,m.user_id),
     'override',(SELECT p.rule FROM private.tt_late_policies p WHERE p.workspace_id=v_ws AND p.user_id=m.user_id),
     'department',(SELECT d.department FROM private.tt_employee_departments d WHERE d.workspace_id=v_ws AND d.user_id=m.user_id))
    ORDER BY m.user_id)
   FROM public.workspace_members m JOIN public.profiles pr ON pr.id=m.user_id
   WHERE m.workspace_id=v_ws AND m.active AND pr.status='active' AND (v_all OR m.user_id=v_actor)),'[]'::jsonb),
  'otDays',coalesce((SELECT jsonb_agg(DISTINCT jsonb_build_object('userId',r.owner_id,'date',r.ot_date))
   FROM public.timetracker_ot_requests r
   WHERE r.workspace_id=v_ws AND r.status='Approved' AND r.ot_date>=(now() AT TIME ZONE 'Asia/Manila')::date-400
     AND (v_all OR r.owner_id=v_actor)),'[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.timetracker_late_policy_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.timetracker_late_policy_snapshot(uuid) TO authenticated;

-- Write: p_rule NULL = follow department. Audited. Applies to future clock-ins.
CREATE FUNCTION public.timetracker_late_policy_set(p_board_id uuid,p_target_user_id uuid,p_rule text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_before text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR private.tt_role_in_workspace(v_actor,v_ws) IS NULL
    OR private.tt_role_in_workspace(v_actor,v_ws) NOT IN ('System Admin','IT Administrator','HR') THEN
  RAISE EXCEPTION 'TimeTracker late policy administration denied' USING ERRCODE='42501';
 END IF;
 IF p_target_user_id IS NULL OR (p_rule IS NOT NULL AND p_rule NOT IN ('standard','extended','flexible')) THEN
  RAISE EXCEPTION 'Invalid late rule or employee' USING ERRCODE='22023';
 END IF;
 IF private.tt_role_in_workspace(p_target_user_id,v_ws) IS NULL THEN
  RAISE EXCEPTION 'Target must be an active TimeTracker workspace member' USING ERRCODE='42501';
 END IF;
 SELECT rule INTO v_before FROM private.tt_late_policies
  WHERE workspace_id=v_ws AND user_id=p_target_user_id FOR UPDATE;
 IF p_rule IS NULL THEN
  DELETE FROM private.tt_late_policies WHERE workspace_id=v_ws AND user_id=p_target_user_id;
 ELSE
  INSERT INTO private.tt_late_policies(workspace_id,user_id,rule,changed_by)
  VALUES(v_ws,p_target_user_id,p_rule,v_actor)
  ON CONFLICT(workspace_id,user_id) DO UPDATE SET rule=EXCLUDED.rule,changed_by=EXCLUDED.changed_by,
   updated_at=clock_timestamp();
 END IF;
 IF v_before IS DISTINCT FROM p_rule THEN
  INSERT INTO private.tt_late_policy_audit(workspace_id,target_user_id,changed_by,previous_rule,rule)
  VALUES(v_ws,p_target_user_id,v_actor,v_before,p_rule);
 END IF;
 RETURN jsonb_build_object('contract','tt-late-policy-set-1','workspaceId',v_ws,'actorId',v_actor,
  'targetUserId',p_target_user_id,'override',p_rule,'rule',private.tt_late_rule(v_ws,p_target_user_id));
END;
$$;
REVOKE ALL ON FUNCTION public.timetracker_late_policy_set(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.timetracker_late_policy_set(uuid,uuid,text) TO authenticated;
COMMIT;
