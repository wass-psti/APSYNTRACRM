-- CP-EE-CRM-03: controlled first-period bootstrap CANDIDATE ONLY.
-- NOT APPLIED to production. Preserve all existing periods and records.
-- The deployed employee_evaluation_update_settings RPC updates existing rows only.
-- This inserts one inactive baseline for the canonical Work Management workspace;
-- it does not open an evaluation window or create any evaluation submissions.
INSERT INTO public.employee_evaluation_settings
  (workspace_id, active_period, evaluation_window, window_open_date,
   window_close_date, grace_period_days)
SELECT
  w.id, 'Not configured', 'Closed', NULL, NULL, 3
FROM public.workspaces AS w
WHERE w.id = '00000000-0000-4000-8000-000000000001'::uuid
ON CONFLICT (workspace_id) DO NOTHING;
