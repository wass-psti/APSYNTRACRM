-- CP-TT-OT-OVERNIGHT-01.1: preserve the existing Bootstrap Administrator self-review parity.
-- The interval-based decision RPC replaces the duration decision body and must retain
-- the existing bootstrap exception from 20261127110000.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $patch$
DECLARE
 d text;
 old text;
 replacement text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure);
 old:=$old$IF NOT FOUND OR v_owner=v_actor THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;$old$;
 replacement:=$new$IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;$new$;
 IF pg_catalog.position(replacement IN d)>0 THEN
  NULL;
 ELSIF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))=2 THEN
  EXECUTE pg_catalog.replace(d,old,replacement);
 ELSE
  RAISE EXCEPTION 'Overnight duration self-review source drift' USING ERRCODE='55000';
 END IF;
END;
$patch$;

COMMENT ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) IS
 'Approves/rejects employee duration OT for existing HR, System Admin and platform Admin reviewers; Bootstrap Administrators retain their pre-existing self-review parity while interval timestamps and attendance cutoff behavior remain unchanged.';

NOTIFY pgrst,'reload schema';
COMMIT;
