-- CP-TT-GEOFENCE-01: configurable work sites and enforced clock-in radius.
--
-- What it does
--   * `private.tt_geofence_sites` holds the approved coordinates: office sites
--     and field-work sites, each with its own radius (default 400 m).
--   * `private.tt_geofence_assignments` pins one employee to one site for a
--     given work location, e.g. a field engineer to the site they work at.
--   * Clock-in with 'Office-Base Duty' or 'Local Field Works' is REFUSED when
--     the browser GPS fix is outside the radius. The error names the site and
--     how far away the employee is, so they know why it failed.
--
-- Scope of enforcement (deliberately narrow)
--   * Clock-IN only. A clock-out is never blocked: nobody should be unable to
--     end a shift they already started.
--   * Only in a workspace that HAS at least one enabled site. Until sites are
--     configured, nothing is enforced, so disposable, Preview and CI
--     workspaces are unaffected.
--   * 'Office-Base Duty': the employee's assigned office if they have one,
--     otherwise any enabled office site. No enabled office site => not checked.
--   * 'Local Field Works': only the employee's assigned field site. No
--     assignment => not checked, because there is nothing to check against.
--   * 'Offsite (Home)', 'Out of Town Assignment' and 'International Field
--     Assignments' are never geofenced.
--   * The OJT shared-login path (`timetracker_ojt_commit`) is NOT changed.
--
-- Safety valve: HR / System Admin manual attendance entry is unchanged, so a
-- genuine clock-in that the geofence refuses can still be recorded by hand.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_require_scope(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.is_platform_admin(uuid)') IS NULL
  OR pg_catalog.to_regclass('private.tt_employee_departments') IS NULL THEN
  RAISE EXCEPTION 'TimeTracker geofence prerequisites missing' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regclass('private.tt_geofence_sites') IS NOT NULL THEN
  RAISE EXCEPTION 'Geofence already installed; review before applying' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- 1. Sites and assignments
-- ---------------------------------------------------------------------------

CREATE TABLE private.tt_geofence_sites (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 2 AND 80),
 kind text NOT NULL CHECK (kind IN ('office','field')),
 latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
 radius_m integer NOT NULL DEFAULT 400 CHECK (radius_m BETWEEN 50 AND 50000),
 enabled boolean NOT NULL DEFAULT true,
 created_by uuid REFERENCES public.profiles(id),
 changed_by uuid REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 UNIQUE (workspace_id,id)
);
CREATE UNIQUE INDEX tt_geofence_sites_unique_name
 ON private.tt_geofence_sites (workspace_id,pg_catalog.lower(pg_catalog.btrim(name)));
CREATE INDEX tt_geofence_sites_enabled
 ON private.tt_geofence_sites (workspace_id,kind) WHERE enabled;
ALTER TABLE private.tt_geofence_sites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_geofence_sites FROM PUBLIC,anon,authenticated;

CREATE TABLE private.tt_geofence_assignments (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 work_location text NOT NULL CHECK (work_location IN ('Office-Base Duty','Local Field Works')),
 site_id uuid NOT NULL,
 changed_by uuid REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 PRIMARY KEY (workspace_id,user_id,work_location),
 FOREIGN KEY (workspace_id,site_id)
  REFERENCES private.tt_geofence_sites(workspace_id,id) ON DELETE CASCADE
);
ALTER TABLE private.tt_geofence_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_geofence_assignments FROM PUBLIC,anon,authenticated;

CREATE TABLE private.tt_geofence_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 actor_id uuid REFERENCES public.profiles(id),
 action text NOT NULL CHECK (action IN
  ('site-add','site-update','site-delete','assign','unassign','seed')),
 site_id uuid,
 target_user_id uuid REFERENCES public.profiles(id),
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 changed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE private.tt_geofence_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_geofence_audit FROM PUBLIC,anon,authenticated;

-- ---------------------------------------------------------------------------
-- 2. Distance and evaluation
-- ---------------------------------------------------------------------------

-- Great-circle distance in metres (mean Earth radius). LEAST(1,…) keeps asin
-- inside its domain when rounding pushes the term fractionally above 1.
CREATE FUNCTION private.tt_geo_distance_m(
 p_lat1 double precision,p_lon1 double precision,
 p_lat2 double precision,p_lon2 double precision
) RETURNS double precision
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path=''
AS $$
 SELECT 2*6371008.8*pg_catalog.asin(least(1::double precision,pg_catalog.sqrt(
   pg_catalog.power(pg_catalog.sin(pg_catalog.radians(p_lat2-p_lat1)/2),2)
   + pg_catalog.cos(pg_catalog.radians(p_lat1))
     * pg_catalog.cos(pg_catalog.radians(p_lat2))
     * pg_catalog.power(pg_catalog.sin(pg_catalog.radians(p_lon2-p_lon1)/2),2)
 )));
$$;

-- A short, human distance for the refusal message: "820 m", "1.4 km".
CREATE FUNCTION private.tt_geo_distance_label(p_metres double precision)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path=''
AS $$
 SELECT CASE
  WHEN p_metres IS NULL THEN 'an unknown distance'
  WHEN p_metres < 1000 THEN pg_catalog.round(p_metres)::bigint::text||' m'
  ELSE pg_catalog.to_char(p_metres/1000,'FM999999990.0')||' km'
 END;
$$;

-- Decides whether a clock-in fix satisfies the geofence.
-- Returns: enforced (was any rule applicable), ok, nearest site and distance.
CREATE FUNCTION private.tt_geofence_evaluate(
 p_workspace uuid,p_user uuid,p_location text,
 p_lat double precision,p_lon double precision
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_kind text;
 v_assigned uuid;
 v_best record;
 v_candidates integer;
BEGIN
 IF p_workspace IS NULL OR p_user IS NULL OR p_lat IS NULL OR p_lon IS NULL THEN
  RETURN pg_catalog.jsonb_build_object('enforced',false,'ok',true,'reason','incomplete_input');
 END IF;

 -- Until a workspace configures sites, nothing is enforced anywhere in it.
 IF NOT EXISTS(SELECT 1 FROM private.tt_geofence_sites s
  WHERE s.workspace_id=p_workspace AND s.enabled) THEN
  RETURN pg_catalog.jsonb_build_object('enforced',false,'ok',true,'reason','no_sites_configured');
 END IF;

 v_kind:=CASE p_location
  WHEN 'Office-Base Duty' THEN 'office'
  WHEN 'Local Field Works' THEN 'field'
  ELSE NULL END;
 IF v_kind IS NULL THEN
  RETURN pg_catalog.jsonb_build_object('enforced',false,'ok',true,'reason','location_not_geofenced');
 END IF;

 SELECT a.site_id INTO v_assigned
 FROM private.tt_geofence_assignments a
 JOIN private.tt_geofence_sites s
   ON s.workspace_id=a.workspace_id AND s.id=a.site_id AND s.enabled
 WHERE a.workspace_id=p_workspace AND a.user_id=p_user
   AND a.work_location=p_location AND s.kind=v_kind;

 -- Field work is checked only against the site the employee is assigned to.
 IF v_kind='field' AND v_assigned IS NULL THEN
  RETURN pg_catalog.jsonb_build_object('enforced',false,'ok',true,'reason','no_assigned_field_site');
 END IF;

 SELECT pg_catalog.count(*) INTO v_candidates
 FROM private.tt_geofence_sites s
 WHERE s.workspace_id=p_workspace AND s.enabled AND s.kind=v_kind
  AND (v_assigned IS NULL OR s.id=v_assigned);

 IF v_candidates=0 THEN
  RETURN pg_catalog.jsonb_build_object('enforced',false,'ok',true,'reason','no_site_of_kind');
 END IF;

 -- Nearest applicable site decides. An employee pinned to one site has
 -- exactly one candidate; an unpinned office worker may use any office.
 SELECT s.id,s.name,s.radius_m,
   private.tt_geo_distance_m(p_lat,p_lon,s.latitude,s.longitude) AS distance_m
 INTO v_best
 FROM private.tt_geofence_sites s
 WHERE s.workspace_id=p_workspace AND s.enabled AND s.kind=v_kind
  AND (v_assigned IS NULL OR s.id=v_assigned)
 ORDER BY private.tt_geo_distance_m(p_lat,p_lon,s.latitude,s.longitude)
 LIMIT 1;

 RETURN pg_catalog.jsonb_build_object(
  'enforced',true,
  'ok',(v_best.distance_m<=v_best.radius_m),
  'siteId',v_best.id::text,'siteName',v_best.name,
  'distanceM',pg_catalog.round(v_best.distance_m)::bigint,
  'distanceLabel',private.tt_geo_distance_label(v_best.distance_m),
  'radiusM',v_best.radius_m,
  'assigned',(v_assigned IS NOT NULL),
  'candidates',v_candidates);
END;
$f$;

REVOKE ALL ON FUNCTION private.tt_geo_distance_m(double precision,double precision,double precision,double precision)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_geo_distance_label(double precision)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_geofence_evaluate(uuid,uuid,text,double precision,double precision)
 FROM PUBLIC,anon,authenticated,service_role;

COMMENT ON FUNCTION private.tt_geofence_evaluate(uuid,uuid,text,double precision,double precision) IS
 'Clock-in geofence decision. enforced=false means no rule applied (no sites configured, location not geofenced, or no assigned field site). Office-Base Duty uses the assigned office or any enabled office; Local Field Works uses the assigned field site only.';

-- ---------------------------------------------------------------------------
-- 3. Enforce it on clock-in
-- ---------------------------------------------------------------------------

DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(
  pg_catalog.pg_get_functiondef(
   'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure),
  E'\r\n',E'\n');

 -- Insert immediately before the raw write, after every GPS validation.
 old:='  -- Existing raw engine owns serialized, per-actor mutations, state integrity,';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'Attendance commit geofence anchor drift' USING ERRCODE='55000';
 END IF;

 d:=pg_catalog.replace(d,old,
  E'  -- CP-TT-GEOFENCE-01. Clock-in only; a clock-out is never blocked.\n'
  ||E'  IF p_action=''clock-in'' THEN\n'
  ||E'    DECLARE v_fence jsonb;\n'
  ||E'    BEGIN\n'
  ||E'      v_fence:=private.tt_geofence_evaluate(v_ws,v_user,p_location,\n'
  ||E'        (p_geo->>''latitude'')::double precision,\n'
  ||E'        (p_geo->>''longitude'')::double precision);\n'
  ||E'      IF (v_fence->>''enforced'')::boolean AND NOT (v_fence->>''ok'')::boolean THEN\n'
  ||E'        RAISE EXCEPTION ''Clock-in blocked: you are % from %, outside its % m clock-in radius. Move closer to % and try again, or ask HR to record this entry.'',\n'
  ||E'          v_fence->>''distanceLabel'',v_fence->>''siteName'',\n'
  ||E'          v_fence->>''radiusM'',v_fence->>''siteName''\n'
  ||E'          USING ERRCODE=''22023'';\n'
  ||E'      END IF;\n'
  ||E'    END;\n'
  ||E'  END IF;\n\n'
  ||old);

 EXECUTE d;
END;
$patch$;

-- ---------------------------------------------------------------------------
-- 4. Management RPCs, surfaced in TimeTracker -> GPS
-- ---------------------------------------------------------------------------

CREATE FUNCTION private.tt_geofence_can_manage(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT COALESCE(
  private.tt_role_in_workspace(p_actor,p_workspace) IN ('System Admin','IT Administrator')
  OR public.is_platform_admin(p_actor)
  OR public.apsyntra_role_is_bootstrap(),false);
$$;
REVOKE ALL ON FUNCTION private.tt_geofence_can_manage(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.timetracker_geofence_snapshot(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_actor uuid:=auth.uid(); v_ws uuid; v_manage boolean;
 v_sites jsonb; v_assignments jsonb; v_mine jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_manage:=COALESCE(private.tt_geofence_can_manage(v_actor,v_ws),false);

 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id',s.id::text,'name',s.name,'kind',s.kind,
   'latitude',s.latitude,'longitude',s.longitude,
   'radiusM',s.radius_m,'enabled',s.enabled,
   'assignedCount',(SELECT pg_catalog.count(*) FROM private.tt_geofence_assignments a
     WHERE a.workspace_id=v_ws AND a.site_id=s.id))
  ORDER BY s.kind,pg_catalog.lower(s.name)),'[]'::jsonb)
 INTO v_sites FROM private.tt_geofence_sites s WHERE s.workspace_id=v_ws;

 -- The roster of pinned employees is management information.
 IF v_manage THEN
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'userId',a.user_id::text,
    'name',COALESCE(p.display_name,p.email,'Workforce member'),
    'workLocation',a.work_location,'siteId',a.site_id::text,'siteName',s.name)
   ORDER BY pg_catalog.lower(COALESCE(p.display_name,'')),a.work_location),'[]'::jsonb)
  INTO v_assignments
  FROM private.tt_geofence_assignments a
  JOIN private.tt_geofence_sites s ON s.workspace_id=a.workspace_id AND s.id=a.site_id
  LEFT JOIN public.profiles p ON p.id=a.user_id
  WHERE a.workspace_id=v_ws;
 ELSE
  v_assignments:='[]'::jsonb;
 END IF;

 -- Every employee may see the rule that applies to them.
 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'workLocation',a.work_location,'siteName',s.name,
   'latitude',s.latitude,'longitude',s.longitude,'radiusM',s.radius_m)
  ORDER BY a.work_location),'[]'::jsonb)
 INTO v_mine
 FROM private.tt_geofence_assignments a
 JOIN private.tt_geofence_sites s
   ON s.workspace_id=a.workspace_id AND s.id=a.site_id AND s.enabled
 WHERE a.workspace_id=v_ws AND a.user_id=v_actor;

 RETURN pg_catalog.jsonb_build_object(
  'contract','tt-geofence-1','workspaceId',v_ws::text,'boardId',p_board_id::text,
  'actorId',v_actor::text,'canManage',v_manage,
  'enforced',EXISTS(SELECT 1 FROM private.tt_geofence_sites s
    WHERE s.workspace_id=v_ws AND s.enabled),
  'defaultRadiusM',400,
  'workLocations',pg_catalog.jsonb_build_array('Office-Base Duty','Local Field Works'),
  'sites',v_sites,'assignments',v_assignments,'myAssignments',v_mine);
END;
$f$;

CREATE FUNCTION public.timetracker_geofence_site_set(
 p_board_id uuid,p_site_id uuid,p_name text,p_kind text,
 p_latitude double precision,p_longitude double precision,
 p_radius_m integer,p_enabled boolean
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_actor uuid:=auth.uid(); v_ws uuid;
 v_name text:=pg_catalog.btrim(COALESCE(p_name,''));
 v_id uuid; v_action text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT COALESCE(private.tt_geofence_can_manage(v_actor,v_ws),false) THEN
  RAISE EXCEPTION 'TimeTracker geofence management denied' USING ERRCODE='42501';
 END IF;
 IF pg_catalog.length(v_name) NOT BETWEEN 2 AND 80
  OR p_kind IS NULL OR p_kind NOT IN ('office','field')
  OR p_latitude IS NULL OR p_latitude NOT BETWEEN -90 AND 90
  OR p_longitude IS NULL OR p_longitude NOT BETWEEN -180 AND 180
  OR p_radius_m IS NULL OR p_radius_m NOT BETWEEN 50 AND 50000
  OR p_enabled IS NULL THEN
  RAISE EXCEPTION 'Provide a site name, kind, latitude, longitude and a radius of 50–50000 m'
   USING ERRCODE='22023';
 END IF;

 IF p_site_id IS NULL THEN
  INSERT INTO private.tt_geofence_sites
   (workspace_id,name,kind,latitude,longitude,radius_m,enabled,created_by,changed_by)
  VALUES(v_ws,v_name,p_kind,p_latitude,p_longitude,p_radius_m,p_enabled,v_actor,v_actor)
  RETURNING id INTO v_id;
  v_action:='site-add';
 ELSE
  UPDATE private.tt_geofence_sites SET
   name=v_name,kind=p_kind,latitude=p_latitude,longitude=p_longitude,
   radius_m=p_radius_m,enabled=p_enabled,changed_by=v_actor,
   updated_at=pg_catalog.clock_timestamp()
  WHERE workspace_id=v_ws AND id=p_site_id
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
   RAISE EXCEPTION 'Site not found in this workspace' USING ERRCODE='22023';
  END IF;
  v_action:='site-update';
 END IF;

 -- Changing a site's kind must not leave an assignment pointing at the wrong one.
 DELETE FROM private.tt_geofence_assignments a
 WHERE a.workspace_id=v_ws AND a.site_id=v_id
  AND a.work_location<>CASE p_kind WHEN 'office' THEN 'Office-Base Duty'
                                   ELSE 'Local Field Works' END;

 INSERT INTO private.tt_geofence_audit
  (workspace_id,actor_id,action,site_id,details)
 VALUES(v_ws,v_actor,v_action,v_id,pg_catalog.jsonb_build_object(
  'name',v_name,'kind',p_kind,'latitude',p_latitude,'longitude',p_longitude,
  'radiusM',p_radius_m,'enabled',p_enabled));

 RETURN pg_catalog.jsonb_build_object('id',v_id::text,'action',v_action,
  'workspaceId',v_ws::text,'name',v_name,'kind',p_kind,
  'latitude',p_latitude,'longitude',p_longitude,
  'radiusM',p_radius_m,'enabled',p_enabled);
END;
$f$;

CREATE FUNCTION public.timetracker_geofence_site_delete(p_board_id uuid,p_site_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_name text; v_unpinned integer;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT COALESCE(private.tt_geofence_can_manage(v_actor,v_ws),false) THEN
  RAISE EXCEPTION 'TimeTracker geofence management denied' USING ERRCODE='42501';
 END IF;
 SELECT s.name INTO v_name FROM private.tt_geofence_sites s
 WHERE s.workspace_id=v_ws AND s.id=p_site_id;
 IF v_name IS NULL THEN
  RAISE EXCEPTION 'Site not found in this workspace' USING ERRCODE='22023';
 END IF;
 SELECT pg_catalog.count(*) INTO v_unpinned FROM private.tt_geofence_assignments a
 WHERE a.workspace_id=v_ws AND a.site_id=p_site_id;

 -- Assignments cascade; attendance history is untouched.
 DELETE FROM private.tt_geofence_sites s WHERE s.workspace_id=v_ws AND s.id=p_site_id;

 INSERT INTO private.tt_geofence_audit(workspace_id,actor_id,action,site_id,details)
 VALUES(v_ws,v_actor,'site-delete',p_site_id,
  pg_catalog.jsonb_build_object('name',v_name,'unassignedEmployees',v_unpinned));

 RETURN pg_catalog.jsonb_build_object('id',p_site_id::text,'name',v_name,
  'unassignedEmployees',v_unpinned);
END;
$f$;

CREATE FUNCTION public.timetracker_geofence_assign(
 p_board_id uuid,p_user_id uuid,p_work_location text,p_site_id uuid
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_kind text; v_site_kind text; v_name text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT COALESCE(private.tt_geofence_can_manage(v_actor,v_ws),false) THEN
  RAISE EXCEPTION 'TimeTracker geofence management denied' USING ERRCODE='42501';
 END IF;
 IF p_work_location IS NULL
  OR p_work_location NOT IN ('Office-Base Duty','Local Field Works') THEN
  RAISE EXCEPTION 'Assignments cover Office-Base Duty and Local Field Works only'
   USING ERRCODE='22023';
 END IF;
 IF p_user_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles p
  JOIN public.workspace_members wm ON wm.user_id=p.id
   AND wm.workspace_id=v_ws AND wm.active
  WHERE p.id=p_user_id AND p.status='active'
   AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
 ) THEN
  RAISE EXCEPTION 'Select an active TimeTracker employee in this workspace' USING ERRCODE='22023';
 END IF;

 -- NULL site clears the pin.
 IF p_site_id IS NULL THEN
  DELETE FROM private.tt_geofence_assignments a
  WHERE a.workspace_id=v_ws AND a.user_id=p_user_id AND a.work_location=p_work_location;
  INSERT INTO private.tt_geofence_audit
   (workspace_id,actor_id,action,target_user_id,details)
  VALUES(v_ws,v_actor,'unassign',p_user_id,
   pg_catalog.jsonb_build_object('workLocation',p_work_location));
  RETURN pg_catalog.jsonb_build_object('userId',p_user_id::text,
   'workLocation',p_work_location,'siteId',NULL,'action','unassign');
 END IF;

 v_kind:=CASE p_work_location WHEN 'Office-Base Duty' THEN 'office' ELSE 'field' END;
 SELECT s.kind,s.name INTO v_site_kind,v_name FROM private.tt_geofence_sites s
 WHERE s.workspace_id=v_ws AND s.id=p_site_id AND s.enabled;
 IF v_site_kind IS NULL THEN
  RAISE EXCEPTION 'Enabled site not found in this workspace' USING ERRCODE='22023';
 END IF;
 IF v_site_kind<>v_kind THEN
  RAISE EXCEPTION 'A % site cannot be assigned as %',v_site_kind,p_work_location
   USING ERRCODE='22023';
 END IF;

 INSERT INTO private.tt_geofence_assignments
  (workspace_id,user_id,work_location,site_id,changed_by)
 VALUES(v_ws,p_user_id,p_work_location,p_site_id,v_actor)
 ON CONFLICT (workspace_id,user_id,work_location) DO UPDATE
 SET site_id=EXCLUDED.site_id,changed_by=EXCLUDED.changed_by,
  updated_at=pg_catalog.clock_timestamp();

 INSERT INTO private.tt_geofence_audit
  (workspace_id,actor_id,action,site_id,target_user_id,details)
 VALUES(v_ws,v_actor,'assign',p_site_id,p_user_id,
  pg_catalog.jsonb_build_object('workLocation',p_work_location,'siteName',v_name));

 RETURN pg_catalog.jsonb_build_object('userId',p_user_id::text,
  'workLocation',p_work_location,'siteId',p_site_id::text,'siteName',v_name,
  'action','assign');
END;
$f$;

REVOKE ALL ON FUNCTION public.timetracker_geofence_snapshot(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_geofence_snapshot(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.timetracker_geofence_site_set(uuid,uuid,text,text,double precision,double precision,integer,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_geofence_site_set(uuid,uuid,text,text,double precision,double precision,integer,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.timetracker_geofence_site_delete(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_geofence_site_delete(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.timetracker_geofence_assign(uuid,uuid,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_geofence_assign(uuid,uuid,text,uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Seed the approved sites
--
-- Coordinates supplied by the project owner, 2026-12-15. Seeding a workspace
-- SWITCHES ENFORCEMENT ON there, so only workspaces that already run
-- TimeTracker attendance are seeded.
-- ---------------------------------------------------------------------------

DO $seed$
DECLARE
 v_ws uuid; v_site uuid; v_user uuid; v_matches integer; r record;
BEGIN
 FOR v_ws IN
  SELECT b.workspace_id FROM public.work_boards b
  WHERE b.name='TimeTracker Attendance'
   AND b.description LIKE '[APSYNTRA:MODULE:timetracker:v1]%'
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND EXISTS(SELECT 1 FROM private.tt_employee_departments d
     WHERE d.workspace_id=b.workspace_id)
  GROUP BY b.workspace_id
 LOOP
  FOR r IN SELECT * FROM (VALUES
   ('Cebu Office',              'office', 10.305414412858022, 123.9544408512163),
   ('Makati Office',            'office', 14.510730,          120.978211),
   ('Cebu Shangri-La Mactan',   'field',  10.308259396729305, 124.01973505349737)
  ) AS v(name,kind,latitude,longitude)
  LOOP
   INSERT INTO private.tt_geofence_sites
    (workspace_id,name,kind,latitude,longitude,radius_m,enabled)
   VALUES(v_ws,r.name,r.kind,r.latitude,r.longitude,400,true)
   ON CONFLICT DO NOTHING;

   INSERT INTO private.tt_geofence_audit(workspace_id,action,details)
   SELECT v_ws,'seed',pg_catalog.jsonb_build_object('migration','20261215150000',
    'name',r.name,'kind',r.kind,'latitude',r.latitude,'longitude',r.longitude,
    'radiusM',400)
   WHERE EXISTS(SELECT 1 FROM private.tt_geofence_sites s
    WHERE s.workspace_id=v_ws
     AND pg_catalog.lower(pg_catalog.btrim(s.name))=pg_catalog.lower(r.name));
  END LOOP;

  RAISE NOTICE 'Geofence seed: workspace % now enforces % site(s) at 400 m',
   v_ws,(SELECT pg_catalog.count(*) FROM private.tt_geofence_sites s
         WHERE s.workspace_id=v_ws AND s.enabled);

  -- Mervin Premacio works out of the Shangri-La Mactan field site.
  SELECT s.id INTO v_site FROM private.tt_geofence_sites s
  WHERE s.workspace_id=v_ws
   AND pg_catalog.lower(pg_catalog.btrim(s.name))='cebu shangri-la mactan';

  SELECT pg_catalog.count(*),(pg_catalog.array_agg(p.id))[1]
  INTO v_matches,v_user
  FROM public.profiles p
  JOIN public.workspace_members wm ON wm.user_id=p.id
   AND wm.workspace_id=v_ws AND wm.active
  WHERE p.status='active'
   AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
   AND pg_catalog.regexp_replace(
        pg_catalog.lower(pg_catalog.translate(
         pg_catalog.btrim(COALESCE(p.display_name,'')),'ñÑ','nn')),
        '[^a-z0-9]+','','g')='mervinpremacio';

  IF v_matches=1 AND v_user IS NOT NULL AND v_site IS NOT NULL THEN
   INSERT INTO private.tt_geofence_assignments
    (workspace_id,user_id,work_location,site_id)
   VALUES(v_ws,v_user,'Local Field Works',v_site)
   ON CONFLICT (workspace_id,user_id,work_location) DO NOTHING;
   INSERT INTO private.tt_geofence_audit
    (workspace_id,action,site_id,target_user_id,details)
   VALUES(v_ws,'seed',v_site,v_user,pg_catalog.jsonb_build_object(
    'migration','20261215150000','workLocation','Local Field Works',
    'seededName','Mervin Premacio'));
   RAISE NOTICE 'Geofence seed: Mervin Premacio pinned to Cebu Shangri-La Mactan in workspace %',v_ws;
  ELSIF v_matches>1 THEN
   RAISE NOTICE 'Geofence seed: Mervin Premacio matches % profiles in workspace %; assign by hand',
    v_matches,v_ws;
  ELSE
   RAISE NOTICE 'Geofence seed: Mervin Premacio not found in workspace %; assign by hand',v_ws;
  END IF;
 END LOOP;
END;
$seed$;

-- ---------------------------------------------------------------------------
-- 6. Postflight
-- ---------------------------------------------------------------------------

DO $postflight$
DECLARE v_bad text; v_d double precision;
BEGIN
 IF pg_catalog.pg_get_functiondef(
   'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure)
   NOT LIKE '%tt_geofence_evaluate%' THEN
  RAISE EXCEPTION 'Geofence not wired into attendance commit' USING ERRCODE='55000';
 END IF;

 -- Known distance: the two seeded Cebu sites are roughly 6.9 km apart.
 v_d:=private.tt_geo_distance_m(10.305414412858022,123.9544408512163,
                                10.308259396729305,124.01973505349737);
 IF v_d IS NULL OR v_d<6000 OR v_d>8000 THEN
  RAISE EXCEPTION 'Geofence distance function returned an implausible %, expected ~6900 m',v_d
   USING ERRCODE='55000';
 END IF;
 IF pg_catalog.round(private.tt_geo_distance_m(10.305414412858022,123.9544408512163,
                                               10.305414412858022,123.9544408512163))<>0 THEN
  RAISE EXCEPTION 'Geofence distance function is not zero at the same point' USING ERRCODE='55000';
 END IF;

 SELECT pg_catalog.string_agg(s.name,', ') INTO v_bad
 FROM private.tt_geofence_sites s
 WHERE s.radius_m NOT BETWEEN 50 AND 50000
  OR s.latitude NOT BETWEEN -90 AND 90 OR s.longitude NOT BETWEEN -180 AND 180;
 IF v_bad IS NOT NULL THEN
  RAISE EXCEPTION 'Geofence sites out of range: %',v_bad USING ERRCODE='55000';
 END IF;
END;
$postflight$;

NOTIFY pgrst,'reload schema';
COMMIT;
