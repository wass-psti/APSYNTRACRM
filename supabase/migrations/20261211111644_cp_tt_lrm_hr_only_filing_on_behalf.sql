-- CP-TT-LRM-HR-ONLY-02:
-- HR may file a leave request on behalf of another employee.
-- Employees may still submit for themselves. System Admin is not a leave reviewer.

CREATE OR REPLACE FUNCTION public.timetracker_lrm_submit_for(
  p_workspace uuid,
  p_id uuid,
  p_employee uuid,
  p_type text,
  p_start date,
  p_end date,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_user uuid := p_employee;
  v_role text;
  v_actor_name text;
  v_row private.tt_lrm_requests%ROWTYPE;
  v_name text;
  v_department text;
  v_days integer;
  v_type private.tt_lrm_types%ROWTYPE;
  v_reason text := btrim(coalesce(p_reason, ''));
BEGIN
  v_role := private.tt_lrm_role(p_workspace);

  IF v_actor IS NULL OR v_user IS NULL
     OR (v_user IS DISTINCT FROM v_actor AND v_role IS DISTINCT FROM 'HR') THEN
    RAISE EXCEPTION 'Only HR may file for another employee'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.tt_lrm_is_employee(p_workspace, v_user) THEN
    RAISE EXCEPTION 'Eligible individual employee required in this workspace'
      USING ERRCODE = '42501';
  END IF;

  SELECT display_name INTO v_actor_name
  FROM public.profiles
  WHERE id = v_actor;

  IF v_actor_name IS NULL THEN
    RAISE EXCEPTION 'Verified filer identity required' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL OR p_start IS NULL OR p_end IS NULL OR p_end < p_start
     OR NOT isfinite(p_start) OR NOT isfinite(p_end) OR p_end - p_start > 3660
     OR length(v_reason) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Valid finite leave dates and reason required'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_workspace::text || ':lrm:' || v_user::text, 0
  ));

  SELECT * INTO v_row
  FROM private.tt_lrm_requests
  WHERE id = p_id;

  IF FOUND THEN
    IF v_row.workspace_id = p_workspace
       AND v_row.employee_id = v_user
       AND v_row.type_id = p_type
       AND v_row.start_date = p_start
       AND v_row.end_date = p_end
       AND v_row.reason = v_reason
       AND EXISTS (
         SELECT 1 FROM private.tt_lrm_history h
         WHERE h.workspace_id = p_workspace
           AND h.request_id = p_id
           AND h.actor_id = v_actor
           AND h.previous_status IS NULL
           AND h.new_status = 'Pending'
       ) THEN
      RETURN to_jsonb(v_row);
    END IF;
    RAISE EXCEPTION 'Request key already used for a different submission'
      USING ERRCODE = '23505';
  END IF;

  SELECT * INTO v_type
  FROM private.tt_lrm_types
  WHERE id = p_type;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid leave type' USING ERRCODE = '22023';
  END IF;

  v_days := private.tt_lrm_working_days(p_start, p_end);

  IF v_days < 1 OR (v_type.single_day AND p_start <> p_end) THEN
    RAISE EXCEPTION 'Leave must include working days; birthday leave is one day'
      USING ERRCODE = '22023';
  END IF;

  SELECT p.display_name, d.department
  INTO v_name, v_department
  FROM public.profiles p
  LEFT JOIN private.tt_employee_departments d
    ON d.user_id = p.id AND d.workspace_id = p_workspace
  WHERE p.id = v_user;

  IF v_department IS NULL OR v_name IS NULL THEN
    RAISE EXCEPTION 'Verified employee department and name required'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM private.tt_lrm_requests r
    WHERE r.workspace_id = p_workspace
      AND r.employee_id = v_user
      AND r.status IN ('Pending', 'Approved', 'Approved Without Pay')
      AND r.start_date <= p_end
      AND r.end_date >= p_start
  ) THEN
    RAISE EXCEPTION 'Overlapping leave request; contact HR for resolution'
      USING ERRCODE = 'PT409';
  END IF;

  INSERT INTO private.tt_lrm_requests(
    id, workspace_id, employee_id, employee_name, department,
    type_id, start_date, end_date, working_days, calendar_days, reason
  )
  VALUES (
    p_id, p_workspace, v_user, v_name, v_department,
    p_type, p_start, p_end, v_days, p_end - p_start + 1, v_reason
  )
  RETURNING * INTO v_row;

  INSERT INTO private.tt_lrm_history(
    workspace_id, request_id, actor_id, actor_name, new_status
  )
  VALUES (p_workspace, p_id, v_actor, v_actor_name, 'Pending');

  INSERT INTO private.tt_lrm_notifications(
    workspace_id, recipient_id, request_id, event, message
  )
  VALUES (
    p_workspace, v_user, p_id, 'submitted',
    CASE WHEN v_user = v_actor
      THEN 'Leave request submitted.'
      ELSE 'Leave request submitted on your behalf by HR.'
    END
  );

  PERFORM private.tt_lrm_notify_reviewers(
    p_workspace, p_id, 'awaiting_review', 'New leave request awaiting review.'
  );

  RETURN to_jsonb(v_row);
END
$function$;

DO $function$
DECLARE
  v_definition text := pg_get_functiondef(
    'public.timetracker_lrm_submit_for(uuid,uuid,uuid,text,date,date,text)'::regprocedure
  );
BEGIN
  IF v_definition !~* 'v_role IS DISTINCT FROM ''HR'''
     OR v_definition !~* 'Only HR may file for another employee'
     OR v_definition ~* 'System Admin may file for another employee' THEN
    RAISE EXCEPTION 'TimeTracker HR filing-on-behalf contract is not installed';
  END IF;
END;
$function$;
