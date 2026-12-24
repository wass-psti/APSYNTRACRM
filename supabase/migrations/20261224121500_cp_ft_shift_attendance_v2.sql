-- CP-FT-UI-27: FuelTrans Shift Handover v2 — leave- and overtime-aware availability.
--
-- Adds ONE read-only function, public.fueltrans_shift_attendance_v2(workspace).
-- It changes no table, no data and no existing function (v1 is left in place).
-- Apply by hand (see project doc claude/fueltrans-shift-attendance-v2-apply-by-hand.md).
--
-- Same members and fields as v1 (L1 Support, L2 Escalation, Call Center
-- Specialist and System Admin; TimeTracker clock-in/out, 9-hour shift, approved
-- OT), plus, for today in Philippine time:
--   * onLeave / leaveType / leavePaid — an Approved or Approved Without Pay
--     TimeTracker Leave Manager request (private.tt_lrm_requests) covering today;
--   * onShift — clocked in and not out, NOT on leave, and the current time is
--     before the end of the 9-hour shift or, with approved OT, the OT end;
--   * inOvertime — on shift and past the regular end, inside approved OT.
-- No GPS, location, notes, leave reasons or audit data is returned.
-- Callers: FuelTrans internal members only (client accounts are refused).

BEGIN;

DO $preflight$
BEGIN
 IF to_regprocedure('public.fueltrans_shift_attendance_v1(uuid)') IS NULL
  OR to_regclass('private.tt_lrm_requests') IS NULL
  OR to_regclass('private.tt_lrm_types') IS NULL THEN
  RAISE EXCEPTION 'Apply 20261217120000_cp_ft_shift_attendance.sql and the Leave Manager foundation first.'
   USING ERRCODE = '55000';
 END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.fueltrans_shift_attendance_v2(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_role text;
 v_now timestamptz := clock_timestamp();
 v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 v_records jsonb;
 v_members jsonb;
BEGIN
 IF v_actor IS NULL OR p_workspace_id IS NULL THEN
  RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
 END IF;
 v_role := private.fueltrans_current_role(p_workspace_id);
 IF v_role IS NULL OR v_role IN ('unioil', 'aramco', 'rephil', 'petron') THEN
  RAISE EXCEPTION 'FuelTrans internal membership required' USING ERRCODE = '42501';
 END IF;

 SELECT e.value::jsonb -> 'records' INTO v_records
 FROM public.module_state_entries e
 WHERE e.workspace_id = p_workspace_id AND e.module_id = 'time-tracker'
  AND e.state_key = 'timetracker.attendance.v1' AND e.scope = 'shared' AND e.owner_key = '*';
 IF jsonb_typeof(v_records) IS DISTINCT FROM 'array' THEN v_records := '[]'::jsonb; END IF;

 WITH people AS (
  SELECT m.user_id, m.role,
   coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(m.display_name), ''), split_part(p.email, '@', 1)) AS name,
   p.avatar_path
  FROM public.fueltrans_memberships m
  JOIN public.workspace_members w ON w.workspace_id = m.workspace_id AND w.user_id = m.user_id AND w.active
  JOIN public.profiles p ON p.id = m.user_id AND p.status = 'active'
  WHERE m.workspace_id = p_workspace_id AND m.enabled AND m.status = 'active'
   AND m.role IN ('global_l1_support', 'local_l2_support', 'call_center_specialist', 'admin')
 ), today_record AS (
  SELECT DISTINCT ON (pe.user_id) pe.user_id,
   (r #>> '{clockIn,timestamp}')::timestamptz AS clock_in,
   CASE WHEN jsonb_typeof(r -> 'clockOut') = 'object' THEN (r #>> '{clockOut,timestamp}')::timestamptz END AS clock_out
  FROM people pe
  JOIN LATERAL jsonb_array_elements(v_records) r ON r ->> 'ownerId' = 'cloud:' || pe.user_id::text
  WHERE (r #>> '{clockIn,timestamp}') IS NOT NULL
   AND (((r #>> '{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date = v_today
    OR jsonb_typeof(r -> 'clockOut') IS DISTINCT FROM 'object')
  ORDER BY pe.user_id, (r #>> '{clockIn,timestamp}')::timestamptz DESC
 ), ot AS (
  SELECT o.owner_id, sum(private.tt_ot_paid_minutes(o.duration_minutes))::integer AS paid_minutes
  FROM public.timetracker_ot_requests o
  WHERE o.workspace_id = p_workspace_id AND o.status = 'Approved' AND o.ot_date = v_today
   AND o.duration_minutes IS NOT NULL
  GROUP BY o.owner_id
 ), on_leave AS (
  -- Approved TimeTracker Leave Manager requests covering today (Philippine date).
  SELECT DISTINCT ON (r.employee_id) r.employee_id, r.status, coalesce(ty.name, 'Leave') AS leave_type
  FROM private.tt_lrm_requests r
  LEFT JOIN private.tt_lrm_types ty ON ty.id = r.type_id
  WHERE r.workspace_id = p_workspace_id AND r.status IN ('Approved', 'Approved Without Pay')
   AND v_today BETWEEN r.start_date AND r.end_date
  ORDER BY r.employee_id, r.start_date
 ), shaped AS (
  SELECT pe.*, t.clock_in, t.clock_out, lv.leave_type, lv.status AS leave_status,
   CASE WHEN t.clock_in IS NOT NULL THEN private.tt_shift_credit_start(p_workspace_id, pe.user_id, t.clock_in) END AS shift_start,
   CASE WHEN t.clock_in IS NOT NULL THEN private.tt_late_aware_threshold(p_workspace_id, pe.user_id, t.clock_in,
    private.tt_auto_clockout_threshold(t.clock_in)) END AS regular_end,
   coalesce(ot.paid_minutes, 0) AS ot_minutes
  FROM people pe
  LEFT JOIN today_record t ON t.user_id = pe.user_id
  LEFT JOIN ot ON ot.owner_id = pe.user_id
  LEFT JOIN on_leave lv ON lv.employee_id = pe.user_id
 ), judged AS (
  SELECT s.*,
   CASE WHEN s.regular_end IS NOT NULL AND s.ot_minutes > 0 THEN s.regular_end + make_interval(mins => s.ot_minutes) END AS ot_end
  FROM shaped s
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'userId', s.user_id,
   'name', s.name,
   'avatarPath', s.avatar_path,
   'role', s.role,
   'status', CASE WHEN s.clock_in IS NULL THEN 'not_clocked_in' WHEN s.clock_out IS NULL THEN 'active' ELSE 'clocked_out' END,
   'clockInAt', s.clock_in,
   'clockOutAt', s.clock_out,
   'shiftStartAt', s.shift_start,
   'regularEndAt', s.regular_end,
   'overtimeMinutes', s.ot_minutes,
   'overtimeEndAt', s.ot_end,
   'onLeave', s.leave_type IS NOT NULL,
   'leaveType', s.leave_type,
   'leavePaid', CASE WHEN s.leave_type IS NULL THEN NULL ELSE s.leave_status = 'Approved' END,
   -- Available = clocked in and not out, not on approved leave, and still inside
   -- the 9-hour shift or today's approved overtime.
   'onShift', s.clock_in IS NOT NULL AND s.clock_out IS NULL AND s.leave_type IS NULL
    AND (coalesce(s.ot_end, s.regular_end) IS NULL OR v_now < coalesce(s.ot_end, s.regular_end)),
   'inOvertime', s.clock_in IS NOT NULL AND s.clock_out IS NULL AND s.leave_type IS NULL
    AND s.ot_end IS NOT NULL AND v_now >= s.regular_end AND v_now < s.ot_end
  ) ORDER BY lower(s.name)), '[]'::jsonb)
 INTO v_members
 FROM judged s;

 RETURN jsonb_build_object(
  'contract', 'fueltrans-shift-attendance-v2',
  'workspaceId', p_workspace_id,
  'day', v_today,
  'generatedAt', v_now,
  'members', v_members
 );
END;
$$;

REVOKE ALL ON FUNCTION public.fueltrans_shift_attendance_v2(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fueltrans_shift_attendance_v2(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
