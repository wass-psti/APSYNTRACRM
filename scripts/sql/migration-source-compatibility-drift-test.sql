\set ON_ERROR_STOP on

-- A function definition outside the exact precondition/postcondition must fail.
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration(
  p_owner uuid,
  p_actor uuid,
  p_decision text
)
RETURNS void
LANGUAGE plpgsql
AS $function$
DECLARE
  v_owner uuid := p_owner;
  v_actor uuid := p_actor;
  v_bootstrap boolean := false;
BEGIN
  IF NOT FOUND OR v_owner IS DISTINCT FROM v_actor THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;
END;
$function$;

\ir ../../supabase/migrations/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql
