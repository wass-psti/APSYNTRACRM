-- CP-TT-HOLIDAYS-01: Philippine holidays kept by HR, applied per office by clock-in GPS.
--
-- * One list per workspace: date, name, type (regular, special non-working,
--   special working) and where it applies: national, or one office site.
-- * HR and System Admin add, change and remove holidays. Every change is audited.
-- * Seeded with the 2026 and 2027 national holidays already shown in TimeTracker.
-- * An office holiday applies to an Office-Base Duty clock-in whose GPS fix is
--   inside that office's radius. Nothing else is inferred.
-- * Indicators only: credited hours, OT and payroll are not changed.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $pre$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_require_scope(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_geo_distance_m(double precision,double precision,double precision,double precision)') IS NULL
  OR pg_catalog.to_regclass('private.tt_geofence_sites') IS NULL THEN
  RAISE EXCEPTION 'Holiday prerequisites missing (TimeTracker geofence)' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regclass('private.tt_holidays') IS NOT NULL THEN
  RAISE EXCEPTION 'Holidays already installed; review before applying' USING ERRCODE='55000';
 END IF;
END $pre$;

CREATE TABLE private.tt_holidays (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 day date NOT NULL CHECK (day BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
 name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 2 AND 120),
 kind text NOT NULL CHECK (kind IN ('regular','special_non_working','special_working')),
 site_id uuid,
 source text CHECK (source IS NULL OR pg_catalog.length(source) <= 300),
 created_by uuid REFERENCES public.profiles(id),
 changed_by uuid REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 FOREIGN KEY (workspace_id,site_id) REFERENCES private.tt_geofence_sites(workspace_id,id) ON DELETE CASCADE
);
-- One entry per day and place.
CREATE UNIQUE INDEX tt_holidays_day_place ON private.tt_holidays
 (workspace_id,day,COALESCE(site_id,'00000000-0000-0000-0000-000000000000'::uuid));
ALTER TABLE private.tt_holidays ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_holidays FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE private.tt_holiday_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 holiday_id uuid,
 actor_id uuid REFERENCES public.profiles(id),
 action text NOT NULL CHECK (action IN ('seed','add','update','delete')),
 before jsonb,
 after jsonb,
 reason text CHECK (reason IS NULL OR pg_catalog.length(reason) <= 500),
 at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
CREATE INDEX tt_holiday_audit_ws ON private.tt_holiday_audit (workspace_id,at DESC);
ALTER TABLE private.tt_holiday_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_holiday_audit FROM PUBLIC,anon,authenticated,service_role;

-- HR keeps the list; System Admin and platform administrators may too.
CREATE FUNCTION private.tt_holiday_can_manage(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT COALESCE(private.tt_role_in_workspace(p_actor,p_workspace) IN ('HR','System Admin')
  OR public.is_platform_admin(p_actor),false);
$$;
REVOKE ALL ON FUNCTION private.tt_holiday_can_manage(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.tt_holiday_json(h private.tt_holidays)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT pg_catalog.jsonb_build_object('id',h.id,'day',h.day,'name',h.name,'kind',h.kind,
  'siteId',h.site_id,'siteName',(SELECT s.name FROM private.tt_geofence_sites s WHERE s.id=h.site_id),
  'source',h.source,'updatedAt',h.updated_at);
$$;
REVOKE ALL ON FUNCTION private.tt_holiday_json(private.tt_holidays) FROM PUBLIC,anon,authenticated,service_role;

-- Holidays, office sites, and for each Office-Base Duty clock-in on a day with an
-- office holiday, the office whose radius holds its GPS fix. Coordinates are never returned.
CREATE FUNCTION public.timetracker_holidays_snapshot(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_holidays jsonb; v_sites jsonb; v_offices jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR private.tt_role_in_workspace(v_actor,v_ws) IS NULL THEN
  RAISE EXCEPTION 'TimeTracker workspace membership required' USING ERRCODE='42501';
 END IF;
 SELECT COALESCE(pg_catalog.jsonb_agg(private.tt_holiday_json(h) ORDER BY h.day,h.site_id NULLS FIRST),'[]'::jsonb)
 INTO v_holidays FROM private.tt_holidays h WHERE h.workspace_id=v_ws;
 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',s.id,'name',s.name) ORDER BY s.name),'[]'::jsonb)
 INTO v_sites FROM private.tt_geofence_sites s WHERE s.workspace_id=v_ws AND s.kind='office';

 WITH site_days AS (
  SELECT DISTINCT h.day FROM private.tt_holidays h WHERE h.workspace_id=v_ws AND h.site_id IS NOT NULL
 ), recs AS (
  SELECT r.value->>'id' AS record_id,
   (r.value#>>'{clockIn,geo,latitude}')::double precision AS lat,
   (r.value#>>'{clockIn,geo,longitude}')::double precision AS lon
  FROM public.module_state_entries e,
   pg_catalog.jsonb_array_elements(CASE WHEN pg_catalog.jsonb_typeof(e.value::jsonb->'records')='array'
    THEN e.value::jsonb->'records' ELSE '[]'::jsonb END) r(value)
  WHERE e.workspace_id=v_ws AND e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1'
   AND e.scope='shared' AND e.owner_key='*'
   AND r.value#>>'{clockIn,location}'='Office-Base Duty'
   AND COALESCE(r.value#>>'{clockIn,geo,latitude}','') ~ '^-?[0-9]+(\.[0-9]+)?$'
   AND COALESCE(r.value#>>'{clockIn,geo,longitude}','') ~ '^-?[0-9]+(\.[0-9]+)?$'
   AND COALESCE(r.value#>>'{clockIn,timestamp}','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ]'
   AND ((r.value#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date IN (SELECT day FROM site_days)
 ), matched AS (
  SELECT DISTINCT ON (x.record_id) x.record_id,s.id AS site_id
  FROM recs x JOIN private.tt_geofence_sites s ON s.workspace_id=v_ws AND s.kind='office'
  WHERE x.record_id IS NOT NULL AND private.tt_geo_distance_m(x.lat,x.lon,s.latitude,s.longitude)<=s.radius_m
  ORDER BY x.record_id,private.tt_geo_distance_m(x.lat,x.lon,s.latitude,s.longitude)
 )
 SELECT COALESCE(pg_catalog.jsonb_object_agg(m.record_id,m.site_id),'{}'::jsonb) INTO v_offices FROM matched m;

 RETURN pg_catalog.jsonb_build_object('contract','tt-holidays-1','actorId',v_actor,'workspaceId',v_ws,
  'boardId',p_board_id,'canManage',private.tt_holiday_can_manage(v_actor,v_ws),
  'holidays',v_holidays,'sites',v_sites,'recordOffices',v_offices);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_holidays_snapshot(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_holidays_snapshot(uuid) TO authenticated;

-- Add (p_id NULL) or change a holiday.
CREATE FUNCTION public.timetracker_holiday_save(p_board_id uuid,p_id uuid,p_day date,p_name text,
 p_kind text,p_site_id uuid,p_source text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_before private.tt_holidays; v_after private.tt_holidays;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT private.tt_holiday_can_manage(v_actor,v_ws) THEN
  RAISE EXCEPTION 'Only HR or a System Admin can change holidays' USING ERRCODE='42501';
 END IF;
 IF p_day IS NULL OR p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) NOT BETWEEN 2 AND 120
  OR p_kind IS NULL OR p_kind NOT IN ('regular','special_non_working','special_working')
  OR pg_catalog.length(COALESCE(p_source,''))>300 OR pg_catalog.length(COALESCE(p_reason,''))>500 THEN
  RAISE EXCEPTION 'Holiday date, name (2-120 characters) and type are required' USING ERRCODE='22023';
 END IF;
 IF p_site_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM private.tt_geofence_sites s
   WHERE s.workspace_id=v_ws AND s.id=p_site_id AND s.kind='office') THEN
  RAISE EXCEPTION 'Choose an office site of this workspace' USING ERRCODE='22023';
 END IF;
 IF p_id IS NULL THEN
  INSERT INTO private.tt_holidays(workspace_id,day,name,kind,site_id,source,created_by,changed_by)
  VALUES(v_ws,p_day,pg_catalog.btrim(p_name),p_kind,p_site_id,NULLIF(pg_catalog.btrim(p_source),''),v_actor,v_actor)
  RETURNING * INTO v_after;
 ELSE
  SELECT * INTO v_before FROM private.tt_holidays WHERE id=p_id AND workspace_id=v_ws FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Holiday not found' USING ERRCODE='22023'; END IF;
  UPDATE private.tt_holidays SET day=p_day,name=pg_catalog.btrim(p_name),kind=p_kind,site_id=p_site_id,
   source=NULLIF(pg_catalog.btrim(p_source),''),changed_by=v_actor,updated_at=pg_catalog.clock_timestamp()
  WHERE id=p_id RETURNING * INTO v_after;
 END IF;
 INSERT INTO private.tt_holiday_audit(workspace_id,holiday_id,actor_id,action,before,after,reason)
 VALUES(v_ws,v_after.id,v_actor,CASE WHEN p_id IS NULL THEN 'add' ELSE 'update' END,
  CASE WHEN p_id IS NULL THEN NULL ELSE private.tt_holiday_json(v_before) END,private.tt_holiday_json(v_after),
  NULLIF(pg_catalog.btrim(p_reason),''));
 RETURN private.tt_holiday_json(v_after);
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'A holiday already exists on that date for the same place' USING ERRCODE='23505';
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_holiday_save(uuid,uuid,date,text,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_holiday_save(uuid,uuid,date,text,text,uuid,text,text) TO authenticated;

CREATE FUNCTION public.timetracker_holiday_delete(p_board_id uuid,p_id uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_before private.tt_holidays;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT private.tt_holiday_can_manage(v_actor,v_ws) THEN
  RAISE EXCEPTION 'Only HR or a System Admin can change holidays' USING ERRCODE='42501';
 END IF;
 IF pg_catalog.length(COALESCE(p_reason,''))>500 THEN RAISE EXCEPTION 'Reason is too long' USING ERRCODE='22023'; END IF;
 DELETE FROM private.tt_holidays WHERE id=p_id AND workspace_id=v_ws RETURNING * INTO v_before;
 IF NOT FOUND THEN RAISE EXCEPTION 'Holiday not found' USING ERRCODE='22023'; END IF;
 INSERT INTO private.tt_holiday_audit(workspace_id,holiday_id,actor_id,action,before,reason)
 VALUES(v_ws,v_before.id,v_actor,'delete',private.tt_holiday_json(v_before),NULLIF(pg_catalog.btrim(p_reason),''));
 RETURN pg_catalog.jsonb_build_object('id',v_before.id,'deleted',true);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_holiday_delete(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_holiday_delete(uuid,uuid,text) TO authenticated;

-- Seed every workspace that uses TimeTracker attendance with the national list.
WITH ws AS (
 SELECT DISTINCT e.workspace_id FROM public.module_state_entries e
 WHERE e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1' AND e.scope='shared'
), seed(day,name,kind,source) AS (VALUES
  ('2026-01-01','New Year’s Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-02-17','Chinese New Year','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-02-25','EDSA People Power Revolution Anniversary','special_working','Proclamation No. 1006, s. 2025'),
  ('2026-04-02','Maundy Thursday','regular','Proclamation No. 1006, s. 2025'),
  ('2026-04-03','Good Friday','regular','Proclamation No. 1006, s. 2025'),
  ('2026-04-04','Black Saturday','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-04-09','Araw ng Kagitingan','regular','Proclamation No. 1006, s. 2025'),
  ('2026-05-01','Labor Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-06-12','Independence Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-08-21','Ninoy Aquino Day','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-08-31','National Heroes Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-11-01','All Saints’ Day','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-11-02','All Souls’ Day','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-11-30','Bonifacio Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-12-08','Feast of the Immaculate Conception of Mary','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-12-24','Christmas Eve','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2026-12-25','Christmas Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-12-30','Rizal Day','regular','Proclamation No. 1006, s. 2025'),
  ('2026-12-31','Last Day of the Year','special_non_working','Proclamation No. 1006, s. 2025'),
  ('2027-01-01','New Year’s Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-02-06','Chinese New Year','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-02-25','EDSA People Power Revolution Anniversary','special_working','Proclamation No. 1427, s. 2026'),
  ('2027-03-25','Maundy Thursday','regular','Proclamation No. 1427, s. 2026'),
  ('2027-03-26','Good Friday','regular','Proclamation No. 1427, s. 2026'),
  ('2027-03-27','Black Saturday','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-04-09','Araw ng Kagitingan','regular','Proclamation No. 1427, s. 2026'),
  ('2027-05-01','Labor Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-06-12','Independence Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-08-21','Ninoy Aquino Day','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-08-30','National Heroes Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-11-01','All Saints’ Day','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-11-02','All Souls’ Day','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-11-30','Bonifacio Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-12-08','Feast of the Immaculate Conception of Mary','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-12-24','Christmas Eve','special_non_working','Proclamation No. 1427, s. 2026'),
  ('2027-12-25','Christmas Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-12-30','Rizal Day','regular','Proclamation No. 1427, s. 2026'),
  ('2027-12-31','Last Day of the Year','special_non_working','Proclamation No. 1427, s. 2026')
), ins AS (
 INSERT INTO private.tt_holidays(workspace_id,day,name,kind,source)
 SELECT ws.workspace_id,s.day::date,s.name,s.kind,s.source FROM ws CROSS JOIN seed s
 ON CONFLICT DO NOTHING RETURNING *
)
INSERT INTO private.tt_holiday_audit(workspace_id,holiday_id,action,after,reason)
SELECT i.workspace_id,i.id,'seed',private.tt_holiday_json(i),'National holidays from the proclamations'
FROM ins i;

DO $post$
DECLARE n bigint;
BEGIN
 SELECT pg_catalog.count(*) INTO n FROM private.tt_holidays;
 RAISE NOTICE 'CP-TT-HOLIDAYS-01: % national holiday rows seeded', n;
END $post$;

NOTIFY pgrst,'reload schema';
COMMIT;
