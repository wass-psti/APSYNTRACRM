-- Controlled first-period initialization acceptance: NONPRODUCTION ONLY.
-- Actual committed seed is inserted at each application point below (pg_temp mapped).
BEGIN;
CREATE TEMP TABLE workspaces (id uuid PRIMARY KEY);
CREATE TEMP TABLE employee_evaluation_settings(
 workspace_id uuid PRIMARY KEY,active_period text NOT NULL,evaluation_window text NOT NULL,
 window_open_date timestamptz,window_close_date timestamptz,
 grace_period_days int NOT NULL DEFAULT 3,revision bigint NOT NULL DEFAULT 1);
INSERT INTO pg_temp.workspaces VALUES('00000000-0000-4000-8000-000000000001'::uuid);
-- First initialization.
-- CP-EE-CRM-03: controlled first-period bootstrap CANDIDATE ONLY.
-- NOT APPLIED to production. Preserve all existing periods and records.
-- The deployed employee_evaluation_update_settings RPC updates existing rows only.
-- This inserts one inactive baseline for the canonical Work Management workspace;
-- it does not open an evaluation window or create any evaluation submissions.
INSERT INTO pg_temp.employee_evaluation_settings
  (workspace_id, active_period, evaluation_window, window_open_date,
   window_close_date, grace_period_days)
SELECT
  w.id, 'Not configured', 'Closed', NULL, NULL, 3
FROM pg_temp.workspaces AS w
WHERE w.id = '00000000-0000-4000-8000-000000000001'::uuid
ON CONFLICT (workspace_id) DO NOTHING;

DO $check$
BEGIN
 IF (SELECT count(*) FROM pg_temp.employee_evaluation_settings) <> 1 OR
    NOT EXISTS(SELECT 1 FROM pg_temp.employee_evaluation_settings
      WHERE workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND active_period='Not configured'
      AND evaluation_window='Closed' AND window_open_date IS NULL AND window_close_date IS NULL
      AND grace_period_days=3 AND revision=1)
 THEN RAISE EXCEPTION 'closed initialization failed'; END IF;
END;
$check$;
-- Repeated initialization must be idempotent.
-- CP-EE-CRM-03: controlled first-period bootstrap CANDIDATE ONLY.
-- NOT APPLIED to production. Preserve all existing periods and records.
-- The deployed employee_evaluation_update_settings RPC updates existing rows only.
-- This inserts one inactive baseline for the canonical Work Management workspace;
-- it does not open an evaluation window or create any evaluation submissions.
INSERT INTO pg_temp.employee_evaluation_settings
  (workspace_id, active_period, evaluation_window, window_open_date,
   window_close_date, grace_period_days)
SELECT
  w.id, 'Not configured', 'Closed', NULL, NULL, 3
FROM pg_temp.workspaces AS w
WHERE w.id = '00000000-0000-4000-8000-000000000001'::uuid
ON CONFLICT (workspace_id) DO NOTHING;

DO $check$
BEGIN
 IF (SELECT count(*) FROM pg_temp.employee_evaluation_settings) <> 1 OR
    NOT EXISTS(SELECT 1 FROM pg_temp.employee_evaluation_settings
      WHERE active_period='Not configured' AND revision=1)
 THEN RAISE EXCEPTION 'bootstrap repetition altered baseline'; END IF;
END;
$check$;
-- An existing configured period must never be overwritten.
UPDATE pg_temp.employee_evaluation_settings SET active_period='Prior configured period',
 evaluation_window='Open',revision=4 WHERE workspace_id='00000000-0000-4000-8000-000000000001'::uuid;
-- CP-EE-CRM-03: controlled first-period bootstrap CANDIDATE ONLY.
-- NOT APPLIED to production. Preserve all existing periods and records.
-- The deployed employee_evaluation_update_settings RPC updates existing rows only.
-- This inserts one inactive baseline for the canonical Work Management workspace;
-- it does not open an evaluation window or create any evaluation submissions.
INSERT INTO pg_temp.employee_evaluation_settings
  (workspace_id, active_period, evaluation_window, window_open_date,
   window_close_date, grace_period_days)
SELECT
  w.id, 'Not configured', 'Closed', NULL, NULL, 3
FROM pg_temp.workspaces AS w
WHERE w.id = '00000000-0000-4000-8000-000000000001'::uuid
ON CONFLICT (workspace_id) DO NOTHING;

DO $check$
BEGIN
 IF (SELECT count(*) FROM pg_temp.employee_evaluation_settings) <> 1 OR
    NOT EXISTS(SELECT 1 FROM pg_temp.employee_evaluation_settings
      WHERE active_period='Prior configured period' AND evaluation_window='Open' AND revision=4)
 THEN RAISE EXCEPTION 'bootstrap overwrote existing period'; END IF;
 RAISE NOTICE '3 closed-period initialization acceptance checks passed';
END;
$check$;
SELECT '3 initialization assertions passed' AS result;
ROLLBACK;