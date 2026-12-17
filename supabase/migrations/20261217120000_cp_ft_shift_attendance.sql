-- CP-FT-SHIFT-ATTENDANCE-47: FuelTrans Shift Handover reads TimeTracker attendance.
--
-- Adds ONE read-only function, public.fueltrans_shift_attendance_v1(workspace).
-- It changes no table, no data and no existing function. Apply by hand (see
-- project doc claude/fueltrans-shift-attendance-apply-by-hand.md).
--
-- Who appears: enabled FuelTrans members whose role is L1 Support, L2 Escalation,
-- Call Center Specialist or System Admin (admin).
-- What each row carries, for today in Philippine time only:
--   * status: active (clocked in, not out), clocked_out, or not_clocked_in;
--   * clock-in / clock-out times from the TimeTracker shared attendance record;
--   * the paid 9-hour shift start (private.tt_shift_credit_start), the regular
--     shift end (private.tt_late_aware_threshold) and, with approved overtime for
--     today, the overtime end (regular end + paid OT minutes,
--     private.tt_ot_paid_minutes) — the same rules TimeTracker itself uses.
-- No GPS, location, notes or audit data is returned.
-- Callers: FuelTrans internal members only (client accounts are refused).

BEGIN;

DO $preflight$
BEGIN
 IF to_regprocedure('private.fueltrans_current_role(uuid)') IS NULL
  OR to_regprocedure('private.tt_shift_credit_start(uuid,uuid,timestamptz)') IS NULL
  OR to_regprocedure('private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz)') IS NULL
  OR to_regprocedure('private.tt_auto_clockout_threshold(timestamptz)') IS NULL
  OR to_regprocedure('private.tt_ot_paid_minutes(integer)') IS NULL
  OR to_regclass('public.fueltrans_memberships') IS NULL
  OR to_regclass('public.timetracker_ot_requests') IS NULL
  OR to_regclass('public.module_state_entries') IS NULL THEN
  RAISE EXCEPTION 'Prerequisite FuelTrans or TimeTracker objects are missing; apply the late-policy and paid-OT migrations first.'
   USING ERRCODE = '55000';
 END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.fueltrans_shift_attendance_v1(p_workspace_id uuid)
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
 ), shaped AS (
  SELECT pe.*, t.clock_in, t.clock_out,
   CASE WHEN t.clock_in IS NOT NULL THEN private.tt_shift_credit_start(p_workspace_id, pe.user_id, t.clock_in) END AS shift_start,
   CASE WHEN t.clock_in IS NOT NULL THEN private.tt_late_aware_threshold(p_workspace_id, pe.user_id, t.clock_in,
    private.tt_auto_clockout_threshold(t.clock_in)) END AS regular_end,
   coalesce(ot.paid_minutes, 0) AS ot_minutes
  FROM people pe
  LEFT JOIN today_record t ON t.user_id = pe.user_id
  LEFT JOIN ot ON ot.owner_id = pe.user_id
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
   'overtimeEndAt', CASE WHEN s.regular_end IS NOT NULL AND s.ot_minutes > 0 THEN s.regular_end + make_interval(mins => s.ot_minutes) END
  ) ORDER BY lower(s.name)), '[]'::jsonb)
 INTO v_members
 FROM shaped s;

 RETURN jsonb_build_object(
  'contract', 'fueltrans-shift-attendance-v1',
  'workspaceId', p_workspace_id,
  'day', v_today,
  'generatedAt', v_now,
  'members', v_members
 );
END;
$$;

REVOKE ALL ON FUNCTION public.fueltrans_shift_attendance_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fueltrans_shift_attendance_v1(uuid) TO authenticated;

COMMIT;
