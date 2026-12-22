-- CP-TT-FIELD-LOCATION-01 test fixture: minimal stand-ins for the four signed
-- clock-in RPCs, carrying the EXACT anchor lines the migration patches, so the
-- patch technique is exercised the way it runs against production.
BEGIN;
CREATE SCHEMA IF NOT EXISTS private;
CREATE SCHEMA IF NOT EXISTS public;

CREATE OR REPLACE FUNCTION public.timetracker_attendance_commit_v2(
 p_board_id uuid, p_action text, p_record_id text, p_location text,
 p_department text, p_geo jsonb, p_work_note text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $write$
DECLARE
  v_note text:=NULLIF(pg_catalog.btrim(p_work_note),'');
  v_actor_email text:='employee@watchdogautomation.com.ph';
BEGIN
  IF p_location IS NULL OR p_location NOT IN (
    'Office-Base Duty','Offsite (Home)','Local Field Works',
    'Out of Town Assignment','International Field Assignments') THEN
    RAISE EXCEPTION 'Attendance work location or department invalid' USING ERRCODE='22023';
  END IF;
  IF p_action='clock-in' AND p_location='Offsite (Home)' AND v_note IS NULL
     AND (v_actor_email IS NULL OR v_actor_email NOT IN (
       'asenagan@watchdogautomation.com.ph',
       'mvasquez@watchdogautomation.com.ph')) THEN
    RAISE EXCEPTION 'Offsite Work Note is mandatory' USING ERRCODE='22023';
  END IF;
  RETURN pg_catalog.jsonb_build_object('committed',true,'workNote',v_note);
END;
$write$;

CREATE OR REPLACE FUNCTION public.timetracker_attendance_admin_create(
 p_board_id uuid,p_employee_id uuid,p_clock_in_at timestamptz,p_location text,
 p_work_note text,p_reason text,p_expected_revision bigint)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_note text:=NULLIF(pg_catalog.btrim(p_work_note),'');
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 IF p_employee_id IS NULL
  OR p_expected_revision IS NULL OR p_expected_revision<1
  OR pg_catalog.length(v_reason) NOT BETWEEN 1 AND 500
  OR pg_catalog.length(COALESCE(v_note,''))>500
  OR p_location IS NULL OR p_location NOT IN ('Office-Base Duty','Offsite (Home)',
    'Local Field Works','Out of Town Assignment','International Field Assignments')
  OR (p_location='Offsite (Home)' AND v_note IS NULL)
 THEN RAISE EXCEPTION 'Invalid manual attendance input' USING ERRCODE='22023'; END IF;
 RETURN pg_catalog.jsonb_build_object('created',true,'workNote',v_note);
END;
$f$;

CREATE OR REPLACE FUNCTION public.timetracker_attendance_admin_create_historical(
 p_board_id uuid,p_employee_id uuid,p_clock_in_at timestamptz,p_clock_out_mode text,
 p_clock_out_at timestamptz,p_location text,p_work_note text,p_reason text,
 p_expected_revision bigint)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_note text:=NULLIF(pg_catalog.btrim(p_work_note),'');
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 IF p_employee_id IS NULL
  OR pg_catalog.length(v_reason) NOT BETWEEN 1 AND 500
  OR pg_catalog.length(COALESCE(v_note,''))>500
  OR p_location IS NULL OR p_location NOT IN (
    'Office-Base Duty','Offsite (Home)','Local Field Works',
    'Out of Town Assignment','International Field Assignments')
  OR (p_location='Offsite (Home)' AND v_note IS NULL)
  OR (p_clock_out_mode='standard' AND p_clock_out_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Invalid historical manual attendance input' USING ERRCODE='22023'; END IF;
 RETURN pg_catalog.jsonb_build_object('created',true,'workNote',v_note);
END;
$f$;

CREATE OR REPLACE FUNCTION public.timetracker_ojt_commit(
 p_board_id uuid,p_token text,p_action text,p_record_id uuid,
 p_location text,p_geo jsonb,p_work_note text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_note text:=trim(coalesce(p_work_note,''));
BEGIN
  IF p_location IS NULL
    OR p_location NOT IN ('Office-Base Duty','Offsite (Home)','Local Field Works',
      'Out of Town Assignment','International Field Assignments')
    OR (p_action='clock-in' AND p_location='Offsite (Home)' AND length(v_note)=0)
    OR jsonb_typeof(p_geo)<>'object' THEN
   RAISE EXCEPTION 'Valid location, GPS fix and work note are required' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object('committed',true,'workNote',v_note);
END;
$f$;
COMMIT;
