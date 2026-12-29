BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- CP-CRM-DB-CPU-RECOVERY-01A M2
-- Narrow M2 to the measured attendance-credit lookup: scan each owner/day
-- attendance slice once. The per-owner authority rewrite is deferred because
-- its first signed benchmark showed a material regression. No authorization
-- rules, signatures, result fields, or persistence behavior are changed.
DO $patch$
DECLARE
  credit_def text;
BEGIN
  credit_def := pg_catalog.pg_get_functiondef(
    'private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)'::regprocedure
  );

  IF pg_catalog.strpos(credit_def, 'CP-CRM-DB-CPU-RECOVERY-01A M2') = 0 THEN
    IF pg_catalog.md5(credit_def) <> '5d3b084a5400f89ebe37a4860f0168b1' THEN
      RAISE EXCEPTION 'M2 duration-credit baseline mismatch: %', pg_catalog.md5(credit_def);
    END IF;

    IF pg_catalog.cardinality(pg_catalog.string_to_array(credit_def,
      $old$
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_row FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
$old$)) <> 2 THEN
      RAISE EXCEPTION 'M2 duration-credit scan anchor mismatch';
    END IF;

    credit_def := pg_catalog.replace(credit_def,
      $old$
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_row FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
$old$,
      $new$
 -- CP-CRM-DB-CPU-RECOVERY-01A M2: count and retain the match in one JSON scan.
 SELECT r,count(*) OVER() INTO v_row,v_count
 FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text
 LIMIT 1;
 IF v_count IS DISTINCT FROM 1 THEN RETURN NULL; END IF;
$new$);

    IF pg_catalog.cardinality(pg_catalog.string_to_array(credit_def,
         'tt_duration_ot_matching_records')) <> 2 THEN
      RAISE EXCEPTION 'M2 duration-credit single-scan verification failed';
    END IF;

    EXECUTE credit_def;
  END IF;
END;
$patch$;

COMMIT;
