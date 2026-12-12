-- CP-TT-LRM-ACCEPTANCE-01A.3
-- Synthetic-only lifecycle acceptance for the native TimeTracker Leave Manager.
-- Run exclusively inside the disposable PostgreSQL 17 M45 replay database.
-- All synthetic identities, workspaces and Leave Manager rows are rolled back.

BEGIN;
SET LOCAL statement_timeout = '60s';

DO $test$
DECLARE
  v_workspace uuid := gen_random_uuid();
  v_hr uuid := gen_random_uuid();
  v_employee uuid := gen_random_uuid();
  v_balance_operation uuid := gen_random_uuid();
  v_approved_request uuid := gen_random_uuid();
  v_rejected_request uuid := gen_random_uuid();
  v_first_date date;
  v_second_date date;
  v_hr_email text;
  v_employee_email text;
  v_result jsonb;
  v_balance jsonb;
  v_snapshot jsonb;
  v_count integer;
BEGIN
  IF (SELECT signup_enabled FROM private.ws02_activation_flags WHERE id) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Disposable replay does not have the expected closed-admission baseline';
  END IF;

  IF EXISTS (
    SELECT 1 FROM auth.users
    WHERE email LIKE 'cp-tt-lrm-acceptance-%@example.invalid'
  ) OR EXISTS (
    SELECT 1 FROM public.workspaces
    WHERE name LIKE 'CP-TT-LRM acceptance fixture %'
  ) THEN
    RAISE EXCEPTION 'Unexpected residue from an earlier Leave Manager fixture';
  END IF;

  v_hr_email := 'cp-tt-lrm-acceptance-hr-' || replace(v_hr::text, '-', '') || '@example.invalid';
  v_employee_email := 'cp-tt-lrm-acceptance-employee-' || replace(v_employee::text, '-', '') || '@example.invalid';

  -- The existing Auth trigger provisions non-login synthetic identities in
  -- this disposable database. Empty password hashes prevent authentication.
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    is_super_admin, is_sso_user, is_anonymous
  ) VALUES
    (
      v_hr, NULL, 'authenticated', 'authenticated', v_hr_email, '',
      clock_timestamp(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object('display_name', 'Synthetic HR'),
      clock_timestamp(), clock_timestamp(), false, false, false
    ),
    (
      v_employee, NULL, 'authenticated', 'authenticated', v_employee_email, '',
      clock_timestamp(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object('display_name', 'Synthetic Employee'),
      clock_timestamp(), clock_timestamp(), false, false, false
    );

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_hr AND status = 'active'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_employee AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Existing Auth provisioning did not create both active synthetic profiles';
  END IF;

  UPDATE public.profiles
  SET platform_role = 'hr'
  WHERE id = v_hr;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Synthetic HR profile could not be prepared';
  END IF;

  INSERT INTO public.workspaces (id, name)
  VALUES (v_workspace, 'CP-TT-LRM acceptance fixture ' || replace(v_workspace::text, '-', ''));

  INSERT INTO public.workspace_members (workspace_id, user_id, active)
  VALUES (v_workspace, v_hr, true), (v_workspace, v_employee, true);

  INSERT INTO public.apsyntra_workspace_module_roles (
    workspace_id, user_id, module_id, role, enabled, assigned_by
  ) VALUES
    (v_workspace, v_hr, 'time-tracker', 'HR', true, v_hr),
    (v_workspace, v_employee, 'time-tracker', 'Employee', true, v_hr);

  INSERT INTO private.tt_employee_departments (
    workspace_id, user_id, department, changed_by
  ) VALUES (v_workspace, v_employee, 'Engineering', v_hr);

  IF private.tt_lrm_is_employee(v_workspace, v_employee) IS DISTINCT FROM true
     OR private.tt_lrm_is_hr(v_workspace, v_hr) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Synthetic HR or Employee workspace identity did not resolve';
  END IF;

  SELECT current_date + day_offset
    INTO v_first_date
  FROM pg_catalog.generate_series(1, 30) AS days(day_offset)
  WHERE extract(isodow FROM current_date + day_offset) BETWEEN 1 AND 5
  ORDER BY day_offset
  LIMIT 1;

  SELECT v_first_date + day_offset
    INTO v_second_date
  FROM pg_catalog.generate_series(1, 30) AS days(day_offset)
  WHERE extract(isodow FROM v_first_date + day_offset) BETWEEN 1 AND 5
  ORDER BY day_offset
  LIMIT 1;

  IF v_first_date IS NULL OR v_second_date IS NULL
     OR private.tt_lrm_working_days(v_first_date, v_first_date) <> 1
     OR private.tt_lrm_working_days(v_second_date, v_second_date) <> 1 THEN
    RAISE EXCEPTION 'Could not create two distinct synthetic working-day dates';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_hr::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_hr::text, 'role', 'authenticated', 'aud', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  IF auth.uid() IS DISTINCT FROM v_hr OR private.tt_lrm_role(v_workspace) IS DISTINCT FROM 'HR' THEN
    RAISE EXCEPTION 'Synthetic HR request identity did not resolve';
  END IF;

  v_balance := public.timetracker_lrm_adjust(
    v_workspace, v_balance_operation, v_employee, 'vacation', 4,
    'CP-TT-LRM-ACCEPTANCE-01A.3 synthetic allocation'
  );
  v_balance := public.timetracker_lrm_adjust(
    v_workspace, v_balance_operation, v_employee, 'vacation', 4,
    'CP-TT-LRM-ACCEPTANCE-01A.3 synthetic allocation'
  );

  IF (v_balance->>'allocated')::numeric <> 4
     OR (v_balance->>'used')::numeric <> 0 THEN
    RAISE EXCEPTION 'HR balance allocation returned an unexpected balance';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_ledger
  WHERE workspace_id = v_workspace
    AND actor_id = v_hr
    AND operation_id = v_balance_operation
    AND kind = 'allocation';

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Repeated HR balance adjustment created duplicate ledger entries';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_employee::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_employee::text, 'role', 'authenticated', 'aud', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  IF auth.uid() IS DISTINCT FROM v_employee
     OR private.tt_lrm_role(v_workspace) IS DISTINCT FROM 'Employee' THEN
    RAISE EXCEPTION 'Synthetic Employee request identity did not resolve';
  END IF;

  v_result := public.timetracker_lrm_submit(
    v_workspace, v_approved_request, 'vacation',
    v_first_date, v_first_date, 'CP-TT-LRM synthetic employee self-filing'
  );
  v_result := public.timetracker_lrm_submit(
    v_workspace, v_approved_request, 'vacation',
    v_first_date, v_first_date, 'CP-TT-LRM synthetic employee self-filing'
  );

  IF v_result->>'status' IS DISTINCT FROM 'Pending'
     OR v_result->>'employee_id' IS DISTINCT FROM v_employee::text THEN
    RAISE EXCEPTION 'Employee self-filing did not return the expected pending request';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_history
  WHERE workspace_id = v_workspace
    AND request_id = v_approved_request
    AND previous_status IS NULL
    AND new_status = 'Pending';

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Repeated employee self-filing created duplicate submission history';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_hr::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_hr::text, 'role', 'authenticated', 'aud', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  v_result := public.timetracker_lrm_submit_for(
    v_workspace, v_rejected_request, v_employee, 'vacation',
    v_second_date, v_second_date, 'CP-TT-LRM synthetic HR delegated filing'
  );
  v_result := public.timetracker_lrm_submit_for(
    v_workspace, v_rejected_request, v_employee, 'vacation',
    v_second_date, v_second_date, 'CP-TT-LRM synthetic HR delegated filing'
  );

  IF v_result->>'status' IS DISTINCT FROM 'Pending'
     OR v_result->>'employee_id' IS DISTINCT FROM v_employee::text THEN
    RAISE EXCEPTION 'HR delegated filing did not preserve the employee as request owner';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_history
  WHERE workspace_id = v_workspace
    AND request_id = v_rejected_request
    AND actor_id = v_hr
    AND previous_status IS NULL
    AND new_status = 'Pending';

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Repeated HR delegated filing created duplicate submission history';
  END IF;

  v_result := public.timetracker_lrm_decide(
    v_workspace, v_approved_request, 'Approved', 'CP-TT-LRM synthetic approval'
  );
  v_result := public.timetracker_lrm_decide(
    v_workspace, v_approved_request, 'Approved', 'CP-TT-LRM synthetic approval'
  );

  IF v_result->>'status' IS DISTINCT FROM 'Approved'
     OR v_result->>'reviewed_by' IS DISTINCT FROM v_hr::text THEN
    RAISE EXCEPTION 'HR paid approval did not return the expected reviewer and status';
  END IF;

  v_result := public.timetracker_lrm_decide(
    v_workspace, v_rejected_request, 'Rejected', 'CP-TT-LRM synthetic rejection feedback'
  );
  v_result := public.timetracker_lrm_decide(
    v_workspace, v_rejected_request, 'Rejected', 'CP-TT-LRM synthetic rejection feedback'
  );

  IF v_result->>'status' IS DISTINCT FROM 'Rejected'
     OR v_result->>'reviewed_by' IS DISTINCT FROM v_hr::text
     OR v_result->>'review_comment' IS DISTINCT FROM 'CP-TT-LRM synthetic rejection feedback' THEN
    RAISE EXCEPTION 'HR rejection did not preserve the required feedback';
  END IF;

  SELECT to_jsonb(b) INTO v_balance
  FROM private.tt_lrm_balances b
  WHERE b.workspace_id = v_workspace
    AND b.employee_id = v_employee
    AND b.type_id = 'vacation';

  IF (v_balance->>'allocated')::numeric <> 4
     OR (v_balance->>'used')::numeric <> 1 THEN
    RAISE EXCEPTION 'Paid approval did not deduct exactly one working-day credit';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_ledger
  WHERE workspace_id = v_workspace
    AND employee_id = v_employee
    AND kind = 'deduction';

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Paid approval did not produce exactly one deduction ledger entry';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_ledger
  WHERE workspace_id = v_workspace;

  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Synthetic ledger should contain one allocation and one deduction';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_history
  WHERE workspace_id = v_workspace;

  IF v_count <> 4 THEN
    RAISE EXCEPTION 'Synthetic history should contain two filings and two decisions';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_history
  WHERE workspace_id = v_workspace
    AND request_id = v_rejected_request
    AND new_status = 'Rejected'
    AND comment = 'CP-TT-LRM synthetic rejection feedback';

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'HR rejection feedback was not recorded exactly once';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_notifications
  WHERE workspace_id = v_workspace
    AND recipient_id = v_employee
    AND event = 'decision';

  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Employee should receive one notification for each HR decision';
  END IF;

  SELECT count(*) INTO v_count
  FROM private.tt_lrm_notifications
  WHERE workspace_id = v_workspace
    AND recipient_id = v_employee
    AND event = 'submitted';

  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Employee should receive both self-filed and delegated filing notifications';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_employee::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_employee::text, 'role', 'authenticated', 'aud', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  v_snapshot := public.timetracker_lrm_snapshot(v_workspace);
  IF v_snapshot->>'role' IS DISTINCT FROM 'Employee'
     OR v_snapshot->>'can_review' IS DISTINCT FROM 'false'
     OR v_snapshot->>'can_view_all_balances' IS DISTINCT FROM 'false'
     OR jsonb_array_length(v_snapshot->'balances') <> 1 THEN
    RAISE EXCEPTION 'Employee Leave Manager snapshot contract is incorrect';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_hr::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_hr::text, 'role', 'authenticated', 'aud', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  v_snapshot := public.timetracker_lrm_snapshot(v_workspace);
  IF v_snapshot->>'role' IS DISTINCT FROM 'HR'
     OR v_snapshot->>'can_review' IS DISTINCT FROM 'true'
     OR v_snapshot->>'can_view_all_balances' IS DISTINCT FROM 'true'
     OR jsonb_array_length(v_snapshot->'balances') <> 1 THEN
    RAISE EXCEPTION 'HR Leave Manager snapshot contract is incorrect';
  END IF;

  RAISE NOTICE 'CP_TT_LRM_LIFECYCLE_PASS: employee filing, HR delegated filing, paid approval, rejection feedback, balance accounting, idempotency, notifications, snapshots';
END;
$test$;

ROLLBACK;

DO $cleanup$
BEGIN
  IF EXISTS (
    SELECT 1 FROM auth.users
    WHERE email LIKE 'cp-tt-lrm-acceptance-%@example.invalid'
  ) OR EXISTS (
    SELECT 1 FROM public.workspaces
    WHERE name LIKE 'CP-TT-LRM acceptance fixture %'
  ) THEN
    RAISE EXCEPTION 'Leave Manager synthetic fixture rows survived rollback';
  END IF;
END;
$cleanup$;

SELECT 'CP_TT_LRM_LIFECYCLE_PASS';
