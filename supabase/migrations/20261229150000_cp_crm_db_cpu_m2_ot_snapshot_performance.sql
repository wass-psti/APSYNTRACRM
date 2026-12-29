BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- CP-CRM-DB-CPU-RECOVERY-01A M2
-- Reuse actor authority already computed by the snapshot and scan each owner/day
-- attendance slice once when calculating duration-OT credit. No authorization
-- rules, signatures, result fields, or persistence behavior are changed.
DO $patch$
DECLARE
  snapshot_def text;
  credit_def text;
BEGIN
  snapshot_def := pg_catalog.pg_get_functiondef(
    'public.timetracker_ot_snapshot(uuid)'::regprocedure
  );

  IF pg_catalog.strpos(snapshot_def, 'CP-CRM-DB-CPU-RECOVERY-01A M2') = 0 THEN
    IF pg_catalog.md5(snapshot_def) <> '6b1655ad4711434c33ddc5ec79f96db1' THEN
      RAISE EXCEPTION 'M2 snapshot baseline mismatch: %', pg_catalog.md5(snapshot_def);
    END IF;

    IF pg_catalog.cardinality(pg_catalog.string_to_array(snapshot_def,
      $old$
 JOIN (SELECT q.owner_id,private.tt_ot_can_decide(v_user,v_ws,q.owner_id) AS can_decide
  FROM (SELECT DISTINCT x.owner_id FROM public.timetracker_ot_requests x WHERE x.workspace_id=v_ws) q OFFSET 0) od
  ON od.owner_id=r.owner_id
$old$)) <> 2 THEN
      RAISE EXCEPTION 'M2 snapshot authority anchor mismatch';
    END IF;

    snapshot_def := pg_catalog.replace(snapshot_def,
      $old$
 JOIN (SELECT q.owner_id,private.tt_ot_can_decide(v_user,v_ws,q.owner_id) AS can_decide
  FROM (SELECT DISTINCT x.owner_id FROM public.timetracker_ot_requests x WHERE x.workspace_id=v_ws) q OFFSET 0) od
  ON od.owner_id=r.owner_id
$old$,
      $new$
 -- CP-CRM-DB-CPU-RECOVERY-01A M2: materialize one actor decision per distinct owner.
 JOIN (
  WITH owner_ids AS MATERIALIZED (
   SELECT DISTINCT x.owner_id
   FROM public.timetracker_ot_requests x
   WHERE x.workspace_id=v_ws
  ),
  owner_decisions AS MATERIALIZED (
   SELECT q.owner_id,
    CASE
     WHEN q.owner_id IS NULL THEN v_ot_approver
     WHEN NOT v_ot_approver THEN false
     WHEN q.owner_id=v_user THEN v_self
     ELSE EXISTS(
      SELECT 1 FROM private.tt_ot_approval_authority a
      WHERE a.workspace_id=v_ws AND a.user_id=v_user AND a.enabled
       AND (a.scope='all' OR (a.scope='department' AND EXISTS(
        SELECT 1 FROM private.tt_employee_departments d
        WHERE d.workspace_id=v_ws AND d.user_id=q.owner_id
         AND pg_catalog.lower(pg_catalog.btrim(d.department))=
             pg_catalog.lower(pg_catalog.btrim(a.department)))))
     )
    END AS can_decide
   FROM owner_ids q
  )
  SELECT owner_id,can_decide FROM owner_decisions
 ) od ON od.owner_id=r.owner_id
$new$);

    IF pg_catalog.strpos(snapshot_def, 'WHEN q.owner_id=v_user THEN v_self') = 0
       OR pg_catalog.strpos(snapshot_def, 'private.tt_ot_can_decide(v_user,v_ws,q.owner_id)') > 0 THEN
      RAISE EXCEPTION 'M2 snapshot rewrite verification failed';
    END IF;

    EXECUTE snapshot_def;
  END IF;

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
