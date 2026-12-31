-- Disposable fixture: preserve previously tested creator authorization.
\set ON_ERROR_STOP on
\ir ../cp-board-profile-inline-15/verify_fixture.sql
UPDATE public.workspace_members SET active=true;
ALTER TABLE private.apsyntra_profile_availability_v1 ADD PRIMARY KEY(workspace_id,user_id),
 ADD COLUMN revision bigint NOT NULL DEFAULT 0,
 ALTER COLUMN status SET DEFAULT 'in_office',
 ALTER COLUMN theme SET DEFAULT 'rose',
 ALTER COLUMN week SET DEFAULT '[null,null,null,null,null,null,null]'::jsonb;
UPDATE private.apsyntra_profile_availability_v1 SET week='[null,null,null,null,null,null,null]'::jsonb;
ALTER TABLE private.apsyntra_profile_availability_v1 ENABLE ROW LEVEL SECURITY;
CREATE TABLE private.apsyntra_profile_pto_v1(id uuid,workspace_id uuid,user_id uuid,name text,start_date date,end_date date);
\ir apply.sql
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.board','00000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; b uuid:='00000000-0000-4000-8000-000000000001';
 r jsonb; today date:=(now() AT TIME ZONE 'Asia/Manila')::date; y int:=extract(year from today); original_week jsonb;
BEGIN
 r:=public.apsyntra_own_board_profile_availability_v1(w,y);
 original_week:=r->'week';
 r:=public.apsyntra_own_board_profile_status_set_v1(w,0,'out_of_office',today+1,today+2,false,y);
 IF r->>'statusStart'<> (today+1)::text OR r->>'statusEnd'<>(today+2)::text OR (r->>'revision')::int<>1 OR r->'week' IS DISTINCT FROM original_week THEN RAISE EXCEPTION 'Bad scheduled snapshot: %',r; END IF;
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF r->>'status'<>'in_office' OR r->>'crmRole'<>'supervisor' THEN RAISE EXCEPTION 'Future status exposed early: %',r; END IF;
 r:=public.apsyntra_own_board_profile_preferences_set_v1(w,1,'out_of_office','blue',original_week,y);
 IF r->>'statusStart'<>(today+1)::text OR (r->>'revision')::int<>2 THEN RAISE EXCEPTION 'Theme edit lost schedule: %',r; END IF;
 BEGIN
  PERFORM public.apsyntra_own_board_profile_status_set_v1(w,1,'out_sick',NULL,NULL,false,y);
  RAISE EXCEPTION 'Stale revision accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_own_board_profile_status_set_v1(w,2,'out_sick',today,today-1,false,y);
  RAISE EXCEPTION 'Reversed range accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.apsyntra_own_board_profile_status_set_v1(w,2,'out_of_office',today,today,false,y);
 PERFORM public.apsyntra_board_activity_touch_v1(w,b);
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF r->>'status'<>'out_of_office' OR r->'online' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Active range or heartbeat missing: %',r; END IF;
 r:=public.apsyntra_own_board_profile_status_set_v1(w,3,'out_of_office',today,today,true,y);
 PERFORM public.apsyntra_board_activity_touch_v1(w,b);
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF r->'online' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Hidden activity leaked: %',r; END IF;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000011',false);
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF r->'online' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Hidden subject leaked'; END IF;
 r:=public.apsyntra_own_board_profile_status_set_v1(w,0,'in_office',NULL,NULL,true,y);
 BEGIN
  PERFORM public.apsyntra_board_activity_touch_v1(w,'00000000-0000-4000-8000-000000000099');
  RAISE EXCEPTION 'Unauthorized heartbeat accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
 r:=public.apsyntra_own_board_profile_status_set_v1(w,4,'out_of_office',today,today,false,y);
 PERFORM public.apsyntra_board_activity_touch_v1(w,b);
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000011',false);
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF r->'online' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Hidden viewer could see others'; END IF;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
 r:=public.apsyntra_own_board_profile_status_set_v1(w,5,'in_office',NULL,NULL,false,y);
 IF r->'statusStart' IS DISTINCT FROM 'null'::jsonb OR r->'statusEnd' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Reset retained dates'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF private.apsyntra_board_effective_status_v1('on_break',DATE '2027-01-01',DATE '2027-01-02',DATE '2027-01-03')<>'in_office' THEN RAISE EXCEPTION 'Expired range still active'; END IF;
 IF has_function_privilege('anon','public.apsyntra_board_activity_touch_v1(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_board_profile_status_set_v1(uuid,bigint,text,date,date,boolean,integer)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous execute'; END IF;
 IF has_table_privilege('authenticated','private.apsyntra_profile_availability_v1','SELECT') THEN RAISE EXCEPTION 'Private activity exposed'; END IF;
END $$;
SELECT 'PROFILE_WORKING_STATUS_16_FIXTURE_PASS' AS result;
