-- CP-TT-LRM-HR-ONLY-RPC-01:
-- Align the public leave decision and balance RPCs with the HR-only policy.
-- Preserve employee cancellation of their own pending request and read-only
-- System Admin visibility supplied by the leave snapshot.

BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $migration$
DECLARE
  v_decide text := pg_get_functiondef(
    'public.timetracker_lrm_decide(uuid,uuid,text,text)'::regprocedure
  );
  v_adjust text := pg_get_functiondef(
    'public.timetracker_lrm_adjust(uuid,uuid,uuid,text,numeric,text)'::regprocedure
  );
  v_decide_pattern text := $pattern$v_role[[:space:]]+NOT[[:space:]]+IN[[:space:]]*[(][[:space:]]*'HR'[[:space:]]*,[[:space:]]*'System Admin'[[:space:]]*[)][[:space:]]+OR[[:space:]]+v_row[.]employee_id[[:space:]]*=[[:space:]]*v_actor$pattern$;
  v_adjust_pattern text := $pattern$v_role[[:space:]]+NOT[[:space:]]+IN[[:space:]]*[(][[:space:]]*'HR'[[:space:]]*,[[:space:]]*'System Admin'[[:space:]]*[)]$pattern$;
  v_decide_replacement text := $replacement$v_role IS DISTINCT FROM 'HR' OR v_row.employee_id=v_actor$replacement$;
  v_adjust_replacement text := $replacement$v_role IS DISTINCT FROM 'HR'$replacement$;
  v_matches integer;
BEGIN
  SELECT count(*) INTO v_matches
  FROM regexp_matches(v_decide, v_decide_pattern, 'g');

  IF v_matches = 1 THEN
    v_decide := regexp_replace(v_decide, v_decide_pattern, v_decide_replacement, 'g');
    v_decide := replace(
      v_decide,
      'Reviewer role required; self-approval prohibited',
      'HR reviewer role required; self-approval prohibited'
    );
    EXECUTE v_decide;
  ELSIF v_matches <> 0 OR position('v_role IS DISTINCT FROM ''HR''' in v_decide) = 0 THEN
    RAISE EXCEPTION 'Unexpected TimeTracker leave decision RPC definition; refusing an unsafe replacement';
  END IF;

  SELECT count(*) INTO v_matches
  FROM regexp_matches(v_adjust, v_adjust_pattern, 'g');

  IF v_matches = 1 THEN
    v_adjust := regexp_replace(v_adjust, v_adjust_pattern, v_adjust_replacement, 'g');
    v_adjust := replace(v_adjust, 'LRM reviewer role required', 'HR leave-credit administrator required');
    EXECUTE v_adjust;
  ELSIF v_matches <> 0 OR position('v_role IS DISTINCT FROM ''HR''' in v_adjust) = 0 THEN
    RAISE EXCEPTION 'Unexpected TimeTracker leave adjustment RPC definition; refusing an unsafe replacement';
  END IF;

  v_decide := pg_get_functiondef(
    'public.timetracker_lrm_decide(uuid,uuid,text,text)'::regprocedure
  );
  v_adjust := pg_get_functiondef(
    'public.timetracker_lrm_adjust(uuid,uuid,uuid,text,numeric,text)'::regprocedure
  );

  IF position('v_role IS DISTINCT FROM ''HR''' in v_decide) = 0
     OR position('System Admin' in v_decide) > 0
     OR position('v_row.employee_id=v_actor' in v_decide) = 0 THEN
    RAISE EXCEPTION 'TimeTracker leave decision RPC is not HR-only or self-cancellation logic changed';
  END IF;

  IF position('v_role IS DISTINCT FROM ''HR''' in v_adjust) = 0
     OR position('System Admin' in v_adjust) > 0 THEN
    RAISE EXCEPTION 'TimeTracker leave-credit adjustment RPC is not HR-only';
  END IF;
END;
$migration$;

NOTIFY pgrst, 'reload schema';
COMMIT;
