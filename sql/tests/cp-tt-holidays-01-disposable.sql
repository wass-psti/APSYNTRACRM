-- CP-TT-HOLIDAYS-01 disposable acceptance with stand-ins for auth, roles and geofence.
\set ON_ERROR_STOP 1
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid',true),'')::uuid $$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY);
CREATE TABLE public.module_state_entries(workspace_id uuid,module_id text,state_key text,scope text,owner_key text,value text);
CREATE FUNCTION public.timetracker_ot_require_scope(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT 'a0000000-0000-4000-8000-000000000001'::uuid $$;
CREATE FUNCTION private.tt_role_in_workspace(u uuid,w uuid) RETURNS text LANGUAGE sql STABLE AS
$$ SELECT CASE u WHEN 'b0000000-0000-4000-8000-000000000001' THEN 'HR' WHEN 'b0000000-0000-4000-8000-000000000002' THEN 'Employee' END $$;
CREATE FUNCTION public.is_platform_admin(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION private.tt_geo_distance_m(a double precision,b double precision,c double precision,d double precision) RETURNS double precision LANGUAGE sql IMMUTABLE AS
$$ SELECT 2*6371000*asin(sqrt(sin(radians(c-a)/2)^2+cos(radians(a))*cos(radians(c))*sin(radians(d-b)/2)^2)) $$;
CREATE TABLE private.tt_geofence_sites(id uuid PRIMARY KEY,workspace_id uuid,name text,kind text,latitude double precision,longitude double precision,radius_m int,enabled boolean,UNIQUE(workspace_id,id));
INSERT INTO public.workspaces VALUES ('a0000000-0000-4000-8000-000000000001'),('a0000000-0000-4000-8000-000000000009');
INSERT INTO public.profiles VALUES ('b0000000-0000-4000-8000-000000000001'),('b0000000-0000-4000-8000-000000000002');
INSERT INTO private.tt_geofence_sites VALUES
 ('c0000000-0000-4000-8000-0000000000c1','a0000000-0000-4000-8000-000000000001','Cebu Office','office',10.305414412858022,123.9544408512163,400,true),
 ('c0000000-0000-4000-8000-0000000000a2','a0000000-0000-4000-8000-000000000001','Makati Office','office',14.510730,120.978211,400,true),
 ('c0000000-0000-4000-8000-0000000000f3','a0000000-0000-4000-8000-000000000001','Shangri-La','field',10.308259,124.019735,400,true);
-- Attendance: 2027-01-14 (Cebu-only holiday to be added): Cebu office, Makati office, Cebu home, Cebu office far away.
INSERT INTO public.module_state_entries VALUES ('a0000000-0000-4000-8000-000000000001','time-tracker','timetracker.attendance.v1','shared','*',
 '{"version":1,"records":[
  {"id":"cebu-office","clockIn":{"timestamp":"2027-01-14T00:05:00Z","location":"Office-Base Duty","geo":{"status":"captured","latitude":10.3056,"longitude":123.9547}}},
  {"id":"makati-office","clockIn":{"timestamp":"2027-01-14T00:05:00Z","location":"Office-Base Duty","geo":{"status":"captured","latitude":14.5109,"longitude":120.9784}}},
  {"id":"cebu-home","clockIn":{"timestamp":"2027-01-14T00:05:00Z","location":"Offsite (Home)","geo":{"status":"captured","latitude":10.3056,"longitude":123.9547}}},
  {"id":"far","clockIn":{"timestamp":"2027-01-14T00:05:00Z","location":"Office-Base Duty","geo":{"status":"captured","latitude":10.40,"longitude":123.9547}}},
  {"id":"other-day","clockIn":{"timestamp":"2027-01-15T00:05:00Z","location":"Office-Base Duty","geo":{"status":"captured","latitude":10.3056,"longitude":123.9547}}},
  {"id":"no-geo","clockIn":{"timestamp":"2027-01-14T00:05:00Z","location":"Office-Base Duty"}}]}');
\i supabase/migrations/20261225150000_cp_tt_holidays_01.sql
\set ON_ERROR_STOP 0
\i supabase/migrations/20261225150000_cp_tt_holidays_01.sql
\set ON_ERROR_STOP 1
DO $$
DECLARE b uuid:='d0000000-0000-4000-8000-000000000001'; s jsonb; h jsonb; n int;
BEGIN
 SELECT count(*) INTO n FROM private.tt_holidays; IF n<>38 THEN RAISE EXCEPTION 'FAIL seed % rows',n; END IF;
 IF (SELECT count(*) FROM private.tt_holiday_audit WHERE action='seed')<>38 THEN RAISE EXCEPTION 'FAIL seed audit'; END IF;
 PERFORM set_config('t.uid','b0000000-0000-4000-8000-000000000002',true);
 s:=public.timetracker_holidays_snapshot(b);
 IF (s->>'canManage')::boolean OR jsonb_array_length(s->'holidays')<>38 OR s->'recordOffices'<>'{}'::jsonb OR jsonb_array_length(s->'sites')<>2 THEN RAISE EXCEPTION 'FAIL employee snapshot %',s; END IF;
 IF s::text ~ 'latitude' THEN RAISE EXCEPTION 'FAIL coordinates leaked'; END IF;
 BEGIN PERFORM public.timetracker_holiday_save(b,NULL,'2027-01-14','Cebu holiday','special_non_working',NULL,NULL,NULL); RAISE EXCEPTION 'FAIL employee could save';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('t.uid','b0000000-0000-4000-8000-000000000001',true);
 h:=public.timetracker_holiday_save(b,NULL,'2027-01-14','Cebu City Charter Day (sample)','special_non_working','c0000000-0000-4000-8000-0000000000c1','City Ordinance','HR list');
 IF h->>'siteName'<>'Cebu Office' THEN RAISE EXCEPTION 'FAIL save %',h; END IF;
 BEGIN PERFORM public.timetracker_holiday_save(b,NULL,'2027-01-14','Dup','regular','c0000000-0000-4000-8000-0000000000c1',NULL,NULL); RAISE EXCEPTION 'FAIL duplicate';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN PERFORM public.timetracker_holiday_save(b,NULL,'2027-01-20','Field','regular','c0000000-0000-4000-8000-0000000000f3',NULL,NULL); RAISE EXCEPTION 'FAIL field site accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 s:=public.timetracker_holidays_snapshot(b);
 IF s->'recordOffices'<>'{"cebu-office":"c0000000-0000-4000-8000-0000000000c1","makati-office":"c0000000-0000-4000-8000-0000000000a2"}'::jsonb
  THEN RAISE EXCEPTION 'FAIL office matching %',s->'recordOffices'; END IF;
 IF NOT (s->>'canManage')::boolean THEN RAISE EXCEPTION 'FAIL HR manage'; END IF;
 h:=public.timetracker_holiday_save(b,(h->>'id')::uuid,'2027-01-14','Cebu City Charter Day','special_non_working','c0000000-0000-4000-8000-0000000000c1','Ordinance 1','Renamed');
 IF (SELECT before->>'name' FROM private.tt_holiday_audit WHERE action='update')<>'Cebu City Charter Day (sample)' THEN RAISE EXCEPTION 'FAIL update audit'; END IF;
 PERFORM public.timetracker_holiday_delete(b,(h->>'id')::uuid,'Wrong date');
 IF (SELECT count(*) FROM private.tt_holiday_audit WHERE action='delete' AND reason='Wrong date')<>1 THEN RAISE EXCEPTION 'FAIL delete audit'; END IF;
 IF public.timetracker_holidays_snapshot(b)->'recordOffices'<>'{}'::jsonb THEN RAISE EXCEPTION 'FAIL offices after delete'; END IF;
 RAISE NOTICE 'PASS: CP-TT-HOLIDAYS-01';
END $$;
SELECT has_function_privilege('anon','public.timetracker_holidays_snapshot(uuid)','EXECUTE') anon_read,
 has_table_privilege('authenticated','private.tt_holidays','SELECT') auth_table;
