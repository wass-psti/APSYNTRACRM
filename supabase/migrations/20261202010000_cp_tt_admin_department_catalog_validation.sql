-- Attendance record department edits must use the workspace-scoped Employees department catalog.
-- Supports OJT and workspace-created departments without weakening attendance RPC scope.
BEGIN;

CREATE OR REPLACE FUNCTION private.tt_attendance_admin_apply_patch(
  p_record jsonb,
  p_patch jsonb,
  p_actor uuid,
  p_workspace uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_record jsonb := p_record;
  v_clock_in jsonb := p_record->'clockIn';
  v_clock_out jsonb := p_record->'clockOut';
  v_geo jsonb;
  v_key text;
  v_employee uuid;
  v_employee_name text;
  v_location text;
  v_department text;
  v_status text;
  v_time timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_duration bigint;
  v_time_changed boolean := false;
BEGIN
  IF p_record IS NULL OR pg_catalog.jsonb_typeof(p_record) <> 'object'
     OR p_patch IS NULL OR pg_catalog.jsonb_typeof(p_patch) <> 'object'
     OR p_actor IS NULL OR p_workspace IS NULL THEN
    RAISE EXCEPTION 'Attendance correction payload is invalid' USING ERRCODE='22023';
  END IF;
  IF p_patch = '{}'::jsonb THEN
    RAISE EXCEPTION 'At least one attendance field must be changed' USING ERRCODE='22023';
  END IF;

  FOR v_key IN SELECT pg_catalog.jsonb_object_keys(p_patch) LOOP
    IF v_key NOT IN (
      'employeeId','location','department','clockInAt','clockInGeo',
      'clockOutAt','clockOutGeo','status','creditedMsOverride'
    ) THEN
      RAISE EXCEPTION 'Unsupported attendance correction field: %', v_key
        USING ERRCODE='22023';
    END IF;
  END LOOP;

  IF p_patch ? 'employeeId' THEN
    IF COALESCE(p_patch->>'employeeId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Selected employee identity is invalid' USING ERRCODE='22023';
    END IF;
    v_employee := (p_patch->>'employeeId')::uuid;
    SELECT COALESCE(NULLIF(pg_catalog.btrim(p.display_name),''),p.email,'Workforce member')
      INTO v_employee_name
    FROM public.profiles p
    JOIN public.workspace_members wm
      ON wm.user_id=p.id AND wm.workspace_id=p_workspace AND wm.active=true
    WHERE p.id=v_employee AND p.status='active'
      AND public.has_module_access('time-tracker',p.id);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected employee is not active in this TimeTracker workspace'
        USING ERRCODE='22023';
    END IF;
    v_record := pg_catalog.jsonb_set(v_record,ARRAY['ownerId'],
      pg_catalog.to_jsonb('cloud:'||v_employee::text),true);
    v_record := pg_catalog.jsonb_set(v_record,ARRAY['ownerName'],
      pg_catalog.to_jsonb(v_employee_name),true);
  END IF;

  IF p_patch ? 'location' THEN
    v_location := p_patch->>'location';
    IF v_location IS NULL OR v_location NOT IN (
      'Office-Base Duty','Offsite (Home)','Local Field Works',
      'Out of Town Assignment','International Field Assignments'
    ) THEN
      RAISE EXCEPTION 'Attendance work location is invalid' USING ERRCODE='22023';
    END IF;
    v_clock_in := pg_catalog.jsonb_set(v_clock_in,ARRAY['location'],pg_catalog.to_jsonb(v_location),true);
    IF pg_catalog.jsonb_typeof(v_clock_out)='object' THEN
      v_clock_out := pg_catalog.jsonb_set(v_clock_out,ARRAY['location'],pg_catalog.to_jsonb(v_location),true);
    END IF;
  END IF;

  IF p_patch ? 'department' THEN
    v_department := p_patch->>'department';
    IF v_department IS NULL THEN
      RAISE EXCEPTION 'Attendance department is required' USING ERRCODE='22023';
    END IF;
    -- Initialize once for a workspace, then validate against the same
    -- authoritative catalog used by Employees > Departments.
    PERFORM private.tt_department_catalog_init(p_workspace);
    IF NOT EXISTS (
      SELECT 1 FROM private.tt_department_catalog c
      WHERE c.workspace_id=p_workspace AND c.name=v_department
    ) THEN
      RAISE EXCEPTION 'Attendance department is not in the current TimeTracker department catalog'
        USING ERRCODE='22023';
    END IF;
    v_clock_in := pg_catalog.jsonb_set(v_clock_in,ARRAY['department'],pg_catalog.to_jsonb(v_department),true);
    IF pg_catalog.jsonb_typeof(v_clock_out)='object' THEN
      v_clock_out := pg_catalog.jsonb_set(v_clock_out,ARRAY['department'],pg_catalog.to_jsonb(v_department),true);
    END IF;
  END IF;

  IF p_patch ? 'clockInAt' THEN
    BEGIN
      v_time := (p_patch->>'clockInAt')::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Clock-In timestamp is invalid' USING ERRCODE='22023';
    END;
    IF v_time IS NULL THEN RAISE EXCEPTION 'Clock-In timestamp is required' USING ERRCODE='22023'; END IF;
    v_clock_in := pg_catalog.jsonb_set(v_clock_in,ARRAY['timestamp'],pg_catalog.to_jsonb(v_time),true);
    v_time_changed := true;
  END IF;

  IF p_patch ? 'clockInGeo' THEN
    v_geo := p_patch->'clockInGeo';
    IF pg_catalog.jsonb_typeof(v_geo)<>'object'
       OR pg_catalog.jsonb_typeof(v_geo->'latitude')<>'number'
       OR pg_catalog.jsonb_typeof(v_geo->'longitude')<>'number'
       OR pg_catalog.jsonb_typeof(v_geo->'accuracy')<>'number'
       OR (v_geo->>'latitude')::numeric NOT BETWEEN -90 AND 90
       OR (v_geo->>'longitude')::numeric NOT BETWEEN -180 AND 180
       OR (v_geo->>'accuracy')::numeric NOT BETWEEN 0 AND 100000 THEN
      RAISE EXCEPTION 'Clock-In GPS correction is invalid' USING ERRCODE='22023';
    END IF;
    v_geo := v_geo || pg_catalog.jsonb_build_object(
      'status','captured','source','administrative-correction',
      'correctedAt',pg_catalog.clock_timestamp(),'correctedBy',p_actor::text
    );
    v_clock_in := pg_catalog.jsonb_set(v_clock_in,ARRAY['geo'],v_geo,true);
  END IF;

  IF p_patch ? 'clockOutAt' THEN
    BEGIN
      v_time := (p_patch->>'clockOutAt')::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Clock-Out timestamp is invalid' USING ERRCODE='22023';
    END;
    IF v_time IS NULL THEN RAISE EXCEPTION 'Clock-Out timestamp is required' USING ERRCODE='22023'; END IF;
    IF pg_catalog.jsonb_typeof(v_clock_out)<>'object' THEN
      v_clock_out := pg_catalog.jsonb_build_object(
        'location',COALESCE(v_clock_in->>'location',''),
        'department',COALESCE(v_clock_in->>'department','')
      );
    END IF;
    v_clock_out := pg_catalog.jsonb_set(v_clock_out,ARRAY['timestamp'],pg_catalog.to_jsonb(v_time),true);
    v_time_changed := true;
  END IF;

  IF p_patch ? 'clockOutGeo' THEN
    v_geo := p_patch->'clockOutGeo';
    IF pg_catalog.jsonb_typeof(v_geo)<>'object'
       OR pg_catalog.jsonb_typeof(v_geo->'latitude')<>'number'
       OR pg_catalog.jsonb_typeof(v_geo->'longitude')<>'number'
       OR pg_catalog.jsonb_typeof(v_geo->'accuracy')<>'number'
       OR (v_geo->>'latitude')::numeric NOT BETWEEN -90 AND 90
       OR (v_geo->>'longitude')::numeric NOT BETWEEN -180 AND 180
       OR (v_geo->>'accuracy')::numeric NOT BETWEEN 0 AND 100000 THEN
      RAISE EXCEPTION 'Clock-Out GPS correction is invalid' USING ERRCODE='22023';
    END IF;
    v_geo := v_geo || pg_catalog.jsonb_build_object(
      'status','captured','source','administrative-correction',
      'correctedAt',pg_catalog.clock_timestamp(),'correctedBy',p_actor::text
    );
    IF pg_catalog.jsonb_typeof(v_clock_out)<>'object' THEN
      v_clock_out := pg_catalog.jsonb_build_object(
        'location',COALESCE(v_clock_in->>'location',''),
        'department',COALESCE(v_clock_in->>'department','')
      );
    END IF;
    v_clock_out := pg_catalog.jsonb_set(v_clock_out,ARRAY['geo'],v_geo,true);
  END IF;

  v_status := p_patch->>'status';
  IF v_status IS NULL AND (p_patch ? 'clockOutAt' OR p_patch ? 'clockOutGeo') THEN
    v_status := 'Completed';
  END IF;
  IF (p_patch ? 'status' AND v_status IS NULL) OR (v_status IS NOT NULL AND v_status NOT IN ('Active','Completed')) THEN
    RAISE EXCEPTION 'Attendance status must be Active or Completed' USING ERRCODE='22023';
  END IF;
  IF v_status='Active' THEN
    IF p_patch ? 'clockOutAt' OR p_patch ? 'clockOutGeo' THEN
      RAISE EXCEPTION 'Clock-Out fields cannot be changed while setting status to Active' USING ERRCODE='22023';
    END IF;
    v_clock_out := 'null'::jsonb;
  ELSIF v_status='Completed' AND pg_catalog.jsonb_typeof(v_clock_out)<>'object' THEN
    RAISE EXCEPTION 'Clock-Out timestamp and GPS are required to complete an active record' USING ERRCODE='22023';
  END IF;

  v_record := pg_catalog.jsonb_set(v_record,ARRAY['clockIn'],v_clock_in,true);
  v_record := pg_catalog.jsonb_set(v_record,ARRAY['clockOut'],COALESCE(v_clock_out,'null'::jsonb),true);

  BEGIN
    v_start := (v_clock_in->>'timestamp')::timestamptz;
    IF pg_catalog.jsonb_typeof(v_clock_out)='object' THEN
      v_end := (v_clock_out->>'timestamp')::timestamptz;
      IF v_end IS NULL OR v_end<v_start THEN
        RAISE EXCEPTION 'Clock-Out must be at or after Clock-In' USING ERRCODE='22023';
      END IF;
    ELSE
      v_end := NULL;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE='22023' THEN RAISE; END IF;
    RAISE EXCEPTION 'Attendance timestamps are invalid' USING ERRCODE='22023';
  END;
  IF v_start IS NULL THEN RAISE EXCEPTION 'Clock-In timestamp is required' USING ERRCODE='22023'; END IF;
  IF v_end IS NOT NULL AND v_end>v_start+INTERVAL '370 days' THEN
    RAISE EXCEPTION 'Attendance duration exceeds the supported policy window' USING ERRCODE='22023';
  END IF;
  IF pg_catalog.jsonb_typeof(v_clock_out)='object'
     AND (p_patch ? 'status' OR p_patch ? 'clockOutAt' OR p_patch ? 'clockOutGeo')
     AND (pg_catalog.jsonb_typeof(v_clock_out->'geo')<>'object'
       OR v_clock_out#>>'{geo,status}'<>'captured') THEN
    RAISE EXCEPTION 'Completed attendance requires a recorded Clock-Out GPS fix' USING ERRCODE='22023';
  END IF;

  IF p_patch ? 'creditedMsOverride' THEN
    IF p_patch->'creditedMsOverride'='null'::jsonb THEN
      v_record := v_record - 'creditedMsOverride';
    ELSE
      IF v_end IS NULL OR pg_catalog.jsonb_typeof(p_patch->'creditedMsOverride')<>'number' THEN
        RAISE EXCEPTION 'Manual working duration requires a completed attendance record' USING ERRCODE='22023';
      END IF;
      v_duration := (p_patch->>'creditedMsOverride')::bigint;
      IF v_duration<0 OR v_duration>2678400000 THEN
        RAISE EXCEPTION 'Working duration must be between zero and 744 hours' USING ERRCODE='22023';
      END IF;
      v_record := pg_catalog.jsonb_set(v_record,ARRAY['creditedMsOverride'],pg_catalog.to_jsonb(v_duration),true);
    END IF;
  ELSIF v_time_changed OR v_end IS NULL THEN
    -- Time corrections recalculate credited duration unless a manual override
    -- was explicitly supplied in the same edit. Active records never retain it.
    v_record := v_record - 'creditedMsOverride';
  END IF;

  RETURN pg_catalog.jsonb_set(v_record,ARRAY['updatedAt'],
    pg_catalog.to_jsonb(pg_catalog.clock_timestamp()),true);
END;
$function$;

REVOKE ALL ON FUNCTION private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid)
  FROM PUBLIC, anon, authenticated;

COMMIT;
