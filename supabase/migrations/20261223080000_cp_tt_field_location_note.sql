-- CP-TT-FIELD-LOCATION-01: field work must name the place of work.
--
-- Decided 2026-12-23 with the product owner.
--
-- An employee who clocks in for field work states where they will actually be
-- ("Shangri-La Mactan, Cebu"), the same way Offsite (Home) states a work plan.
-- Both are carried by the existing signed clockIn.workNote, so this migration
-- adds no column, no table, no grant and no role change: it only makes the
-- note mandatory for the three field work locations.
--
--   Local Field Works
--   Out of Town Assignment
--   International Field Assignments
--
-- The GPS fix is NOT required to agree with the typed place: people name where
-- they are going before they travel. Where CP-TT-GEOFENCE-01 pins an employee
-- to a site, that radius check is unchanged and still decides the clock-in.
--
-- Four signed clock-in paths are covered, so no client can skip the rule:
--   public.timetracker_attendance_commit_v2          (employee)
--   public.timetracker_attendance_admin_create       (HR/Admin, today)
--   public.timetracker_attendance_admin_create_historical (HR/Admin, past date)
--   public.timetracker_ojt_commit                    (OJT intern)
--
-- Existing attendance records are NOT changed and NOT backfilled. A past field
-- log simply has no place recorded; HR can add one through the existing signed
-- note correction (CP-TT-LOG-03, patch key "workNote").
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ojt_commit(uuid,text,text,uuid,text,jsonb,text)') IS NULL
 THEN RAISE EXCEPTION 'TimeTracker attendance clock-in baseline required' USING ERRCODE='55000'; END IF;
END;
$preflight$;

-- One definition of "this location must name the place", shared by every path
-- and mirrored in frontend/time-tracker-offsite-note.js.
CREATE OR REPLACE FUNCTION private.tt_requires_field_location(p_location text)
 RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $f$
 SELECT p_location IN ('Local Field Works','Out of Town Assignment',
   'International Field Assignments')
$f$;

-- 1. Employee clock-in.
DO $patch_employee$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure),
  E'\r\n',E'\n');
 IF pg_catalog.strpos(d,'tt_requires_field_location')>0 THEN
  RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: employee clock-in already patched; left as is.';
  RETURN;
 END IF;
 old:=E'  IF p_action=''clock-in'' AND p_location=''Offsite (Home)'' AND v_note IS NULL\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Attendance commit offsite-note anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,
  E'  -- CP-TT-FIELD-LOCATION-01: field work must name where the work happens.\n'
  ||E'  IF p_action=''clock-in'' AND private.tt_requires_field_location(p_location)\n'
  ||E'     AND v_note IS NULL THEN\n'
  ||E'    RAISE EXCEPTION ''Specific Field Works Location is mandatory'' USING ERRCODE=''22023'';\n'
  ||E'  END IF;\n'
  ||old);
 RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: employee clock-in patched.';
END;
$patch_employee$;

-- 2 and 3. HR / System Admin manual entries, today and past dates.
DO $patch_admin$
DECLARE d text; old text; target text; f text;
BEGIN
 FOREACH target IN ARRAY ARRAY[
  'public.timetracker_attendance_admin_create',
  'public.timetracker_attendance_admin_create_historical'
 ] LOOP
  SELECT p.oid::regprocedure::text INTO f
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname=pg_catalog.split_part(target,'.',2)
  ORDER BY p.oid LIMIT 1;
  IF f IS NULL THEN
   RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: % is not installed; skipped.',target;
   CONTINUE;
  END IF;
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(f::regprocedure),E'\r\n',E'\n');
  IF pg_catalog.strpos(d,'tt_requires_field_location')>0 THEN
   RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: % already patched; left as is.',target;
   CONTINUE;
  END IF;
  old:=E'  OR (p_location=''Offsite (Home)'' AND v_note IS NULL)\n';
  IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
   RAISE EXCEPTION 'Manual attendance offsite-note anchor drift: %',target USING ERRCODE='55000'; END IF;
  EXECUTE pg_catalog.replace(d,old,old
   ||E'  OR (private.tt_requires_field_location(p_location) AND v_note IS NULL)\n');
  RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: % patched.',target;
 END LOOP;
END;
$patch_admin$;

-- 4. OJT intern clock-in.
DO $patch_ojt$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_ojt_commit(uuid,text,text,uuid,text,jsonb,text)'::regprocedure),
  E'\r\n',E'\n');
 IF pg_catalog.strpos(d,'tt_requires_field_location')>0 THEN
  RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: OJT clock-in already patched; left as is.';
  RETURN;
 END IF;
 old:=E'    OR (p_action=''clock-in'' AND p_location=''Offsite (Home)'' AND length(v_note)=0)\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OJT commit offsite-note anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,old
  ||E'    OR (p_action=''clock-in'' AND private.tt_requires_field_location(p_location)\n'
  ||E'        AND length(v_note)=0)\n');
 RAISE NOTICE 'CP-TT-FIELD-LOCATION-01: OJT clock-in patched.';
END;
$patch_ojt$;

DO $postflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_requires_field_location(text)') IS NULL
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef(
      'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure),
      'tt_requires_field_location')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef(
      'public.timetracker_ojt_commit(uuid,text,text,uuid,text,jsonb,text)'::regprocedure),
      'tt_requires_field_location')=0
 THEN RAISE EXCEPTION 'CP-TT-FIELD-LOCATION-01 patch incomplete' USING ERRCODE='55000'; END IF;
 IF private.tt_requires_field_location('Local Field Works') IS NOT TRUE
  OR private.tt_requires_field_location('Out of Town Assignment') IS NOT TRUE
  OR private.tt_requires_field_location('International Field Assignments') IS NOT TRUE
  OR private.tt_requires_field_location('Office-Base Duty') IS NOT FALSE
  OR private.tt_requires_field_location('Offsite (Home)') IS NOT FALSE
 THEN RAISE EXCEPTION 'CP-TT-FIELD-LOCATION-01 location set incorrect' USING ERRCODE='55000'; END IF;
END;
$postflight$;

NOTIFY pgrst, 'reload schema';
COMMIT;
