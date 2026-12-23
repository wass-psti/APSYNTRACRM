-- Dependencies outside the OJT fixture. Exercise the production OT read patch
-- against its existing capability field and workspace-local review variables.
ALTER TABLE public.profiles ADD COLUMN display_name text;
CREATE FUNCTION private.tt_role_in_workspace(actor uuid,ws uuid) RETURNS text LANGUAGE sql AS $$
 SELECT r.module_role FROM public.test_module_roles r JOIN public.workspace_members m ON m.user_id=r.user_id
 WHERE m.workspace_id=ws AND m.active AND r.user_id=actor AND r.module_id='time-tracker'
$$;
CREATE FUNCTION public.is_platform_admin(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION public.timetracker_ot_snapshot(p_board_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_ws uuid:=private.tt_ojt_scope(p_board_id); v_ot_approver boolean:=private.tt_role_in_workspace(auth.uid(),v_ws) IN ('HR','System Admin');
BEGIN RETURN jsonb_build_object('durationOtContract','tt-duration-ot-1'); END $$;
CREATE TABLE public.timetracker_ot_requests(
 id uuid,workspace_id uuid,owner_id uuid,ot_date date,duration_minutes integer,reason text,status text,
 submission_source text,ot_policy text,attendance_record_id uuid,attendance_clock_in_at timestamptz,decided_at timestamptz,submitted_at timestamptz
);

-- Minimal scheduler catalog for the OJT active manual-attendance readiness gate.
CREATE SCHEMA IF NOT EXISTS cron;
CREATE TABLE IF NOT EXISTS cron.job(jobname text,active boolean);
INSERT INTO cron.job(jobname,active)
SELECT 'tt-ojt-auto-clockout-9h',true
WHERE NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname='tt-ojt-auto-clockout-9h');
