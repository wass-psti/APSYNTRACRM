-- CP-TT-OT-MAX-20H: raise the per-request overtime maximum to 20 hours (1200 min)
-- for employees, manual (System Admin / HR) entries and interns.
--
-- Works from either earlier state, so it can be applied whether or not
-- 20261208030000_cp_tt_ot_max_12_hours has been applied to this database:
-- * OT function checks "BETWEEN 1 AND 480" or "BETWEEN 1 AND 720" become
--   "BETWEEN 1 AND 1200", with their user-facing messages updated.
-- * The duration CHECK constraints on public.timetracker_ot_requests and
--   private.tt_ojt_duration_requests are rebuilt with the 1200-minute ceiling.
-- * Auto clock-out supports a 48-hour credited window, so 9h + 20h OT fits.
-- * Existing requests are unaffected (the limit only widens).
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_duration(uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ojt_edit_ot(uuid,uuid,text,integer,text)') IS NULL
  OR pg_catalog.to_regclass('public.timetracker_ot_requests') IS NULL
  OR pg_catalog.to_regclass('private.tt_ojt_duration_requests') IS NULL
 THEN RAISE EXCEPTION 'Current exact-minute OT baseline required' USING ERRCODE='55000'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy' USING ERRCODE='55P03'; END IF;
END;
$preflight$;

-- 1. Table constraints: widen the duration ceiling only.
DO $constraints$
DECLARE c record; def text; n integer:=0;
BEGIN
 FOR c IN
  SELECT con.conname,con.conrelid::regclass AS rel,pg_catalog.pg_get_constraintdef(con.oid) AS def
  FROM pg_catalog.pg_constraint con
  WHERE con.contype='c'
   AND con.conrelid IN ('public.timetracker_ot_requests'::regclass,'private.tt_ojt_duration_requests'::regclass)
   AND pg_catalog.pg_get_constraintdef(con.oid) ~ '<= (480|720)\)'
 LOOP
  def:=pg_catalog.replace(pg_catalog.replace(c.def,'<= 480)','<= 1200)'),'<= 720)','<= 1200)');
  EXECUTE pg_catalog.format('ALTER TABLE %s DROP CONSTRAINT %I',c.rel,c.conname);
  EXECUTE pg_catalog.format('ALTER TABLE %s ADD CONSTRAINT %I %s',c.rel,c.conname,def);
  n:=n+1;
 END LOOP;
 -- timetracker_ot_requests_duration_minutes_check, tt_ot_policy_shape, tt_ojt_duration_requests_minutes_check
 IF n<3 THEN RAISE EXCEPTION 'Expected at least 3 OT duration constraints, found %',n USING ERRCODE='55000'; END IF;
END;
$constraints$;

-- 2. Functions: rewrite the 480/720-minute validation and its messages.
DO $functions$
DECLARE f record; d text; n integer:=0;
BEGIN
 FOR f IN
  SELECT p.oid::regprocedure AS sig,p.proname
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace ns ON ns.oid=p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid=p.prolang
  WHERE ns.nspname IN ('public','private') AND p.prokind IN ('f','p') AND l.lanname IN ('plpgsql','sql')
   AND pg_catalog.pg_get_functiondef(p.oid) ~ 'BETWEEN 1 AND (480|720)\M'
 LOOP
  -- Only overtime / intern-overtime functions are expected to carry this check.
  IF f.proname !~ '(^|_)(ot|ojt)(_|$)' THEN
   RAISE EXCEPTION 'Unexpected OT-minute validation outside OT functions: %',f.sig USING ERRCODE='55000'; END IF;
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(f.sig),E'\r\n',E'\n');
  d:=pg_catalog.regexp_replace(d,'BETWEEN 1 AND (480|720)\M','BETWEEN 1 AND 1200','g');
  d:=pg_catalog.regexp_replace(d,'1 minute to (8|12) hours','1 minute to 20 hours','g');
  d:=pg_catalog.regexp_replace(d,'1–(480|720)\M','1–1200','g');
  EXECUTE d;
  n:=n+1;
 END LOOP;
 IF n<8 THEN RAISE EXCEPTION 'Expected at least 8 OT functions with the OT-minute check, found %',n USING ERRCODE='55000'; END IF;
END;
$functions$;

-- 3. Comments that describe the limit.
DO $comments$
DECLARE c text;
BEGIN
 c:=pg_catalog.obj_description('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)'::regprocedure,'pg_proc');
 IF c IS NOT NULL AND c ~ '1–(480|720)\M' THEN
  EXECUTE pg_catalog.format('COMMENT ON FUNCTION public.timetracker_ot_edit_request(uuid,uuid,text,integer,text) IS %L',
   pg_catalog.regexp_replace(c,'1–(480|720)\M','1–1200','g'));
 END IF;
END;
$comments$;

-- 4. Postflight: no older OT limit remains, and the new ceiling is live.
DO $postflight$
BEGIN
 IF EXISTS(
  SELECT 1 FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace ns ON ns.oid=p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid=p.prolang
  WHERE ns.nspname IN ('public','private') AND p.prokind IN ('f','p') AND l.lanname IN ('plpgsql','sql')
   AND pg_catalog.pg_get_functiondef(p.oid) ~ 'BETWEEN 1 AND (480|720)\M')
 OR EXISTS(
  SELECT 1 FROM pg_catalog.pg_constraint con
  WHERE con.contype='c'
   AND con.conrelid IN ('public.timetracker_ot_requests'::regclass,'private.tt_ojt_duration_requests'::regclass)
   AND pg_catalog.pg_get_constraintdef(con.oid) ~ '<= (480|720)\)')
 THEN RAISE EXCEPTION 'An older OT limit remains after migration' USING ERRCODE='55000'; END IF;
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef(
   'public.timetracker_ot_submit_duration(uuid,date,integer,text)'::regprocedure),'BETWEEN 1 AND 1200')=0
 THEN RAISE EXCEPTION 'Employee OT filing did not receive the 20-hour limit' USING ERRCODE='55000'; END IF;
END;
$postflight$;

COMMIT;
