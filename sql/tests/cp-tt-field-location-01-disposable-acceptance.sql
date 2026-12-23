-- CP-TT-FIELD-LOCATION-01 acceptance, run after the setup fixture and the
-- migration 20261223080000_cp_tt_field_location_note.sql.
\set ON_ERROR_STOP on
DO $t$
DECLARE
 v_geo jsonb:='{"status":"captured","latitude":10.3,"longitude":123.9,"accuracy":12}'::jsonb;
 v_ws uuid:='00000000-0000-4000-8000-000000000001';
 v_emp uuid:='00000000-0000-4000-8000-000000000002';
 v_pass int:=0;
 v_msg text;
BEGIN
 -- 1. Employee: each field location is refused without a place.
 FOREACH v_msg IN ARRAY ARRAY['Local Field Works','Out of Town Assignment','International Field Assignments'] LOOP
  BEGIN
   PERFORM public.timetracker_attendance_commit_v2(v_ws,'clock-in',NULL,v_msg,'Engineering',v_geo,NULL);
   RAISE EXCEPTION 'FAIL: % accepted an empty place',v_msg;
  EXCEPTION WHEN sqlstate '22023' THEN
   IF SQLERRM<>'Specific Field Works Location is mandatory' THEN
    RAISE EXCEPTION 'FAIL: % wrong message: %',v_msg,SQLERRM; END IF;
   v_pass:=v_pass+1;
  END;
  -- whitespace only is the same as empty
  BEGIN
   PERFORM public.timetracker_attendance_commit_v2(v_ws,'clock-in',NULL,v_msg,'Engineering',v_geo,'   ');
   RAISE EXCEPTION 'FAIL: % accepted whitespace',v_msg;
  EXCEPTION WHEN sqlstate '22023' THEN v_pass:=v_pass+1; END;
  -- a named place is accepted
  IF (public.timetracker_attendance_commit_v2(v_ws,'clock-in',NULL,v_msg,'Engineering',v_geo,
      'Shangri-La Mactan, Cebu')->>'workNote')<>'Shangri-La Mactan, Cebu' THEN
   RAISE EXCEPTION 'FAIL: % did not store the place',v_msg; END IF;
  v_pass:=v_pass+1;
 END LOOP;

 -- 2. Office-Base Duty is unchanged: no place, no note, still accepted.
 IF (public.timetracker_attendance_commit_v2(v_ws,'clock-in',NULL,'Office-Base Duty','Engineering',v_geo,NULL)
     ->>'committed')<>'true' THEN RAISE EXCEPTION 'FAIL: Office-Base Duty regressed'; END IF;
 v_pass:=v_pass+1;

 -- 3. Offsite (Home) keeps its own work-plan rule and its own message.
 BEGIN
  PERFORM public.timetracker_attendance_commit_v2(v_ws,'clock-in',NULL,'Offsite (Home)','Engineering',v_geo,NULL);
  RAISE EXCEPTION 'FAIL: Offsite (Home) accepted an empty work plan';
 EXCEPTION WHEN sqlstate '22023' THEN
  IF SQLERRM<>'Offsite Work Note is mandatory' THEN
   RAISE EXCEPTION 'FAIL: Offsite (Home) message changed: %',SQLERRM; END IF;
  v_pass:=v_pass+1;
 END;

 -- 4. Clock-out is never blocked by the rule.
 IF (public.timetracker_attendance_commit_v2(v_ws,'clock-out','r1','Local Field Works','Engineering',v_geo,NULL)
     ->>'committed')<>'true' THEN RAISE EXCEPTION 'FAIL: clock-out blocked'; END IF;
 v_pass:=v_pass+1;

 -- 5. HR / System Admin manual entry for today.
 BEGIN
  PERFORM public.timetracker_attendance_admin_create(v_ws,v_emp,pg_catalog.now(),'Local Field Works',NULL,'Forgot to clock in',1);
  RAISE EXCEPTION 'FAIL: manual entry accepted an empty place';
 EXCEPTION WHEN sqlstate '22023' THEN v_pass:=v_pass+1; END;
 IF (public.timetracker_attendance_admin_create(v_ws,v_emp,pg_catalog.now(),'Local Field Works','Shangri-La Mactan','Forgot to clock in',1)
     ->>'created')<>'true' THEN RAISE EXCEPTION 'FAIL: manual entry with a place refused'; END IF;
 v_pass:=v_pass+1;

 -- 6. HR / System Admin past-date entry.
 BEGIN
  PERFORM public.timetracker_attendance_admin_create_historical(v_ws,v_emp,pg_catalog.now(),'standard',NULL,'Out of Town Assignment',NULL,'Site visit',1);
  RAISE EXCEPTION 'FAIL: past-date entry accepted an empty place';
 EXCEPTION WHEN sqlstate '22023' THEN v_pass:=v_pass+1; END;
 IF (public.timetracker_attendance_admin_create_historical(v_ws,v_emp,pg_catalog.now(),'standard',NULL,'Out of Town Assignment','Davao plant','Site visit',1)
     ->>'created')<>'true' THEN RAISE EXCEPTION 'FAIL: past-date entry with a place refused'; END IF;
 v_pass:=v_pass+1;

 -- 7. OJT intern clock-in.
 BEGIN
  PERFORM public.timetracker_ojt_commit(v_ws,'token','clock-in',NULL,'Local Field Works',v_geo,'');
  RAISE EXCEPTION 'FAIL: OJT accepted an empty place';
 EXCEPTION WHEN sqlstate '22023' THEN v_pass:=v_pass+1; END;
 IF (public.timetracker_ojt_commit(v_ws,'token','clock-in',NULL,'Local Field Works',v_geo,'Shangri-La Mactan')
     ->>'committed')<>'true' THEN RAISE EXCEPTION 'FAIL: OJT with a place refused'; END IF;
 v_pass:=v_pass+1;
 IF (public.timetracker_ojt_commit(v_ws,'token','clock-in',NULL,'Office-Base Duty',v_geo,'')
     ->>'committed')<>'true' THEN RAISE EXCEPTION 'FAIL: OJT Office-Base Duty regressed'; END IF;
 v_pass:=v_pass+1;

 RAISE NOTICE 'CP-TT-FIELD-LOCATION-01 ACCEPTANCE PASS: % checks',v_pass;
END;
$t$;
