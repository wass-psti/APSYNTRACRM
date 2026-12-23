-- CP-TT-GEOFENCE-01 acceptance. Requires the fixture and both migrations.
\set ON_ERROR_STOP on

-- Helper: a fresh, well-formed browser GPS fix at a given point.
CREATE OR REPLACE FUNCTION public.fx_geo(p_lat double precision,p_lon double precision)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('status','captured','source','browser-geolocation',
  'latitude',p_lat::text,'longitude',p_lon::text,'accuracy','12',
  'capturedAt',to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
$$;

-- 1. Distance sanity -------------------------------------------------------
DO $d$
DECLARE d1 double precision; d2 double precision; d3 double precision;
BEGIN
 -- Cebu Office -> Shangri-La Mactan, measured ~6.9 km.
 d1:=private.tt_geo_distance_m(10.305414412858022,123.9544408512163,
                               10.308259396729305,124.01973505349737);
 -- Cebu -> Makati, roughly 570 km.
 d2:=private.tt_geo_distance_m(10.305414412858022,123.9544408512163,
                               14.510730,120.978211);
 -- One thousandth of a degree of latitude is about 111 m.
 d3:=private.tt_geo_distance_m(10.305414,123.954440,10.306414,123.954440);
 IF d1 NOT BETWEEN 6500 AND 7300 THEN
  RAISE EXCEPTION 'FAIL: Cebu->Mactan distance % m', round(d1); END IF;
 IF d2 NOT BETWEEN 540000 AND 600000 THEN
  RAISE EXCEPTION 'FAIL: Cebu->Makati distance % m', round(d2); END IF;
 IF d3 NOT BETWEEN 105 AND 118 THEN
  RAISE EXCEPTION 'FAIL: 0.001 deg latitude is % m', round(d3); END IF;
 RAISE NOTICE 'Distance function: % m Cebu->Mactan, % km Cebu->Makati, % m per 0.001 lat',
  round(d1), round(d2/1000), round(d3);
END;
$d$;

-- 2. Seed landed -----------------------------------------------------------
DO $s$
DECLARE ws uuid; n integer; pinned integer;
BEGIN
 SELECT v INTO ws FROM public.fx WHERE k='ws';
 SELECT count(*) INTO n FROM private.tt_geofence_sites WHERE workspace_id=ws AND enabled;
 IF n<>3 THEN RAISE EXCEPTION 'FAIL: expected 3 seeded sites, found %',n; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tt_geofence_sites
  WHERE workspace_id=ws AND name='Cebu Office' AND kind='office' AND radius_m=400
   AND round(latitude::numeric,6)=10.305414 AND round(longitude::numeric,6)=123.954441) THEN
  RAISE EXCEPTION 'FAIL: Cebu Office seeded wrong'; END IF;
 SELECT count(*) INTO pinned FROM private.tt_geofence_assignments a
 JOIN private.tt_geofence_sites s ON s.id=a.site_id
 WHERE a.workspace_id=ws AND a.user_id=(SELECT v FROM public.fx WHERE k='mervin')
  AND a.work_location='Local Field Works' AND s.name='Cebu Shangri-La Mactan';
 IF pinned<>1 THEN RAISE EXCEPTION 'FAIL: Mervin Premacio not pinned to Shangri-La Mactan'; END IF;
 RAISE NOTICE 'Seed: 3 sites at 400 m, Mervin Premacio pinned to Cebu Shangri-La Mactan';
END;
$s$;

-- 3. Clock-in enforcement --------------------------------------------------
DO $e$
DECLARE
 ws uuid; board uuid; mervin uuid; office uuid; unpinned uuid;
 msg text; n integer;
 -- Cebu Office, and points ~300 m / ~1.1 km away (0.001 lat ~ 111 m).
 office_lat constant double precision:=10.305414412858022;
 office_lon constant double precision:=123.9544408512163;
 mactan_lat constant double precision:=10.308259396729305;
 mactan_lon constant double precision:=124.01973505349737;
BEGIN
 SELECT v INTO ws FROM public.fx WHERE k='ws';
 SELECT v INTO board FROM public.fx WHERE k='board';
 SELECT v INTO mervin FROM public.fx WHERE k='mervin';
 SELECT v INTO office FROM public.fx WHERE k='office_emp';
 SELECT v INTO unpinned FROM public.fx WHERE k='field_unassigned';
 PERFORM set_config('harness.ws',ws::text,true);

 -- 3a. At the office, Office-Base Duty: allowed.
 PERFORM set_config('harness.uid',office::text,true);
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',public.fx_geo(office_lat,office_lon),NULL);

 -- 3b. 300 m away: still inside the 400 m radius.
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',public.fx_geo(office_lat+0.0027,office_lon),NULL);

 -- 3c. ~1.1 km away: refused, and the message must say why.
 BEGIN
  PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
   'Office-Base Duty','Engineering',public.fx_geo(office_lat+0.0100,office_lon),NULL);
  RAISE EXCEPTION 'FAIL: office clock-in 1.1 km away was allowed';
 EXCEPTION WHEN invalid_parameter_value THEN
  GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT;
  IF msg NOT LIKE 'Clock-in blocked:%' OR msg NOT LIKE '%Cebu Office%'
   OR msg NOT LIKE '%400 m%' OR msg NOT LIKE '%km%' THEN
   RAISE EXCEPTION 'FAIL: unhelpful refusal message: %',msg; END IF;
  RAISE NOTICE 'Refusal message: %',msg;
 END;

 -- 3d. An unpinned office worker may use ANY enabled office site.
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',public.fx_geo(14.510730,120.978211),NULL);

 -- 3e. Mervin at his assigned field site: allowed.
 PERFORM set_config('harness.uid',mervin::text,true);
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Local Field Works','Engineering',public.fx_geo(mactan_lat,mactan_lon),NULL);

 -- 3f. Mervin at the Cebu office, filing Local Field Works: refused. He is
 -- pinned to one field site, and an office site is not a substitute.
 BEGIN
  PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
   'Local Field Works','Engineering',public.fx_geo(office_lat,office_lon),NULL);
  RAISE EXCEPTION 'FAIL: pinned field worker clocked in at another location';
 EXCEPTION WHEN invalid_parameter_value THEN
  GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT;
  IF msg NOT LIKE '%Cebu Shangri-La Mactan%' THEN
   RAISE EXCEPTION 'FAIL: wrong site named in refusal: %',msg; END IF;
 END;

 -- 3g. Mervin may still clock in at the OFFICE as Office-Base Duty: the pin
 -- is per work location, not a blanket restriction.
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',public.fx_geo(office_lat,office_lon),NULL);

 -- 3h. An employee with no field pin is not checked for field work.
 PERFORM set_config('harness.uid',unpinned::text,true);
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Local Field Works','Engineering',public.fx_geo(1.0,1.0),NULL);

 -- 3i. Offsite (Home) is never geofenced.
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Offsite (Home)','Engineering',public.fx_geo(51.5,-0.12),'Working from home today');

 -- 3j. A clock-out is never blocked, wherever the employee is.
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-out','some-record-id',
  'Office-Base Duty','Engineering',public.fx_geo(51.5,-0.12),NULL);

 SELECT count(*) INTO n FROM public.harness_writes;
 IF n<>8 THEN RAISE EXCEPTION 'FAIL: expected 8 accepted writes, got %',n; END IF;
 RAISE NOTICE 'Enforcement: 8 legitimate commits accepted, 2 out-of-range clock-ins refused';
END;
$e$;

-- 4. A workspace with sites but an employee of another workspace -----------
-- (ws2 was seeded too; prove enforcement is per workspace and still works.)
DO $w2$
DECLARE ws2 uuid; board2 uuid; emp2 uuid; msg text;
BEGIN
 SELECT v INTO ws2 FROM public.fx WHERE k='ws2';
 SELECT v INTO board2 FROM public.fx WHERE k='board2';
 SELECT v INTO emp2 FROM public.fx WHERE k='emp2';
 PERFORM set_config('harness.ws',ws2::text,true);
 PERFORM set_config('harness.uid',emp2::text,true);
 BEGIN
  PERFORM public.timetracker_attendance_commit_v2(board2,'clock-in',NULL,
   'Office-Base Duty','Engineering',public.fx_geo(0.0,0.0),NULL);
  RAISE EXCEPTION 'FAIL: second workspace did not enforce its own sites';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 RAISE NOTICE 'Per-workspace enforcement: second workspace enforces independently';
END;
$w2$;

-- 5. An unconfigured workspace enforces nothing ----------------------------
DO $none$
DECLARE ws uuid; board uuid; emp uuid;
BEGIN
 SELECT v INTO ws FROM public.fx WHERE k='ws2';
 SELECT v INTO board FROM public.fx WHERE k='board2';
 SELECT v INTO emp FROM public.fx WHERE k='emp2';
 -- Disable every site in ws2: it reverts to no enforcement at all.
 UPDATE private.tt_geofence_sites SET enabled=false WHERE workspace_id=ws;
 PERFORM set_config('harness.ws',ws::text,true);
 PERFORM set_config('harness.uid',emp::text,true);
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',public.fx_geo(0.0,0.0),NULL);
 UPDATE private.tt_geofence_sites SET enabled=true WHERE workspace_id=ws;
 RAISE NOTICE 'Unconfigured workspace: clock-in anywhere accepted, as before';
END;
$none$;

-- 6. Management RPCs --------------------------------------------------------
DO $m$
DECLARE
 ws uuid; board uuid; admin uuid; emp uuid; mervin uuid;
 snap jsonb; receipt jsonb; site uuid;
BEGIN
 SELECT v INTO ws FROM public.fx WHERE k='ws';
 SELECT v INTO board FROM public.fx WHERE k='board';
 SELECT v INTO admin FROM public.fx WHERE k='admin';
 SELECT v INTO emp FROM public.fx WHERE k='office_emp';
 SELECT v INTO mervin FROM public.fx WHERE k='mervin';
 PERFORM set_config('harness.ws',ws::text,true);

 -- A regular employee may read the rule that applies to them, not manage it.
 PERFORM set_config('harness.uid',mervin::text,true);
 snap:=public.timetracker_geofence_snapshot(board);
 IF snap->>'canManage'<>'false' THEN
  RAISE EXCEPTION 'FAIL: employee reported as a geofence manager'; END IF;
 IF jsonb_array_length(snap->'assignments')<>0 THEN
  RAISE EXCEPTION 'FAIL: employee can read the full assignment roster'; END IF;
 IF jsonb_array_length(snap->'myAssignments')<>1
  OR snap->'myAssignments'->0->>'siteName'<>'Cebu Shangri-La Mactan' THEN
  RAISE EXCEPTION 'FAIL: employee cannot see their own site: %',snap->'myAssignments'; END IF;
 BEGIN
  PERFORM public.timetracker_geofence_site_set(board,NULL,'Rogue Site','office',1,1,400,true);
  RAISE EXCEPTION 'FAIL: employee created a geofence site';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 -- System Admin manages sites and pins.
 PERFORM set_config('harness.uid',admin::text,true);
 snap:=public.timetracker_geofence_snapshot(board);
 IF snap->>'canManage'<>'true' OR snap->>'enforced'<>'true'
  OR jsonb_array_length(snap->'sites')<>3 THEN
  RAISE EXCEPTION 'FAIL: admin snapshot wrong: %',snap; END IF;

 receipt:=public.timetracker_geofence_site_set(board,NULL,'Davao Office','office',
  7.190708,125.455341,250,true);
 site:=(receipt->>'id')::uuid;
 IF receipt->>'action'<>'site-add' THEN RAISE EXCEPTION 'FAIL: site-add receipt'; END IF;

 -- Latitude and longitude out of range are refused.
 BEGIN
  PERFORM public.timetracker_geofence_site_set(board,NULL,'Bad Site','office',91,0,400,true);
  RAISE EXCEPTION 'FAIL: latitude 91 accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 BEGIN
  PERFORM public.timetracker_geofence_site_set(board,NULL,'Bad Radius','office',10,123,10,true);
  RAISE EXCEPTION 'FAIL: 10 m radius accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;

 -- An office site cannot be pinned as a field-work site.
 BEGIN
  PERFORM public.timetracker_geofence_assign(board,emp,'Local Field Works',site);
  RAISE EXCEPTION 'FAIL: office site assigned as field work';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;

 -- Pin the office worker to Davao, and prove enforcement follows the pin.
 PERFORM public.timetracker_geofence_assign(board,emp,'Office-Base Duty',site);
 PERFORM set_config('harness.uid',emp::text,true);
 BEGIN
  PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
   'Office-Base Duty','Engineering',
   public.fx_geo(10.305414412858022,123.9544408512163),NULL);
  RAISE EXCEPTION 'FAIL: employee pinned to Davao clocked in at Cebu';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',public.fx_geo(7.190708,125.455341),NULL);

 -- Clearing the pin restores "any office".
 PERFORM set_config('harness.uid',admin::text,true);
 PERFORM public.timetracker_geofence_assign(board,emp,'Office-Base Duty',NULL);
 PERFORM set_config('harness.uid',emp::text,true);
 PERFORM public.timetracker_attendance_commit_v2(board,'clock-in',NULL,
  'Office-Base Duty','Engineering',
  public.fx_geo(10.305414412858022,123.9544408512163),NULL);

 -- Deleting a site releases the employees pinned to it.
 PERFORM set_config('harness.uid',admin::text,true);
 PERFORM public.timetracker_geofence_assign(board,emp,'Office-Base Duty',site);
 receipt:=public.timetracker_geofence_site_delete(board,site);
 IF (receipt->>'unassignedEmployees')::int<>1 THEN
  RAISE EXCEPTION 'FAIL: delete did not report the pinned employee: %',receipt; END IF;
 IF EXISTS(SELECT 1 FROM private.tt_geofence_assignments WHERE site_id=site) THEN
  RAISE EXCEPTION 'FAIL: assignment survived its site'; END IF;

 RAISE NOTICE 'Management RPCs: scope, validation, pinning and deletion all correct';
END;
$m$;

-- 7. Audit trail -------------------------------------------------------------
DO $a$
DECLARE n integer;
BEGIN
 SELECT count(*) INTO n FROM private.tt_geofence_audit
 WHERE action IN ('site-add','site-update','site-delete','assign','unassign','seed');
 IF n<6 THEN RAISE EXCEPTION 'FAIL: thin audit trail (% rows)',n; END IF;
 RAISE NOTICE 'Audit: % geofence changes recorded',n;
END;
$a$;

-- 8. OT filing timestamp on the workspace-wide read path --------------------
DO $ot$
DECLARE ws uuid; board uuid; mervin uuid; other uuid; snap jsonb; row_json jsonb; req uuid;
BEGIN
 SELECT v INTO ws FROM public.fx WHERE k='ws';
 SELECT v INTO board FROM public.fx WHERE k='board';
 SELECT v INTO mervin FROM public.fx WHERE k='mervin';
 SELECT v INTO other FROM public.fx WHERE k='office_emp';

 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,submitted_at)
 VALUES(ws,mervin,current_date,120,'Field overtime','Submitted',mervin,
  now()-interval '3 hours')
 RETURNING id INTO req;

 PERFORM set_config('harness.ws',ws::text,true);
 -- A DIFFERENT employee reads the workspace-wide snapshot.
 PERFORM set_config('harness.uid',other::text,true);
 snap:=public.timetracker_shared_read_snapshot(board,NULL);

 SELECT value INTO row_json FROM jsonb_array_elements(snap->'overtime') value
 WHERE value->>'id'=req::text;
 IF row_json IS NULL THEN
  RAISE EXCEPTION 'FAIL: co-worker cannot see the OT request at all'; END IF;
 IF row_json->>'submittedAt' IS NULL THEN
  RAISE EXCEPTION 'FAIL: filing timestamp still hidden from a co-worker: %',row_json; END IF;
 IF row_json->>'filedByName'<>'Mervin Premacio' THEN
  RAISE EXCEPTION 'FAIL: filer name wrong: %',row_json->>'filedByName'; END IF;
 -- The read path must stay read-only.
 IF row_json->>'canReviewOt'<>'false' OR row_json->>'canWithdraw'<>'false' THEN
  RAISE EXCEPTION 'FAIL: shared read granted a review capability: %',row_json; END IF;
 RAISE NOTICE 'OT filing timestamp: co-worker sees "Filed %" by %',
  to_char((row_json->>'submittedAt')::timestamptz,'HH24:MI'),row_json->>'filedByName';
END;
$ot$;
