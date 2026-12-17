\set ws '''11111111-1111-4111-8111-111111111111'''
INSERT INTO public.profiles(id,display_name,email) VALUES
 ('a0000000-0000-4000-8000-000000000001','Benjie R. Go','b@x'),('a0000000-0000-4000-8000-000000000002','Dale M. Rusiana','d@x'),
 ('a0000000-0000-4000-8000-000000000003','Brendaline Señagan','br@x'),('a0000000-0000-4000-8000-000000000004','Lucky Ampalayohan','l@x'),
 ('a0000000-0000-4000-8000-000000000005','Unioil Client','u@x'),('a0000000-0000-4000-8000-000000000006','Viewer Person','v@x'),
 ('a0000000-0000-4000-8000-000000000007','Jelou Enson','j@x');
INSERT INTO public.workspace_members(workspace_id,user_id) SELECT :ws::uuid,id FROM public.profiles;
INSERT INTO public.fueltrans_memberships(workspace_id,user_id,role) VALUES
 (:ws,'a0000000-0000-4000-8000-000000000001','global_l1_support'),(:ws,'a0000000-0000-4000-8000-000000000002','local_l2_support'),
 (:ws,'a0000000-0000-4000-8000-000000000003','call_center_specialist'),(:ws,'a0000000-0000-4000-8000-000000000004','admin'),
 (:ws,'a0000000-0000-4000-8000-000000000005','unioil'),(:ws,'a0000000-0000-4000-8000-000000000006','viewer'),
 (:ws,'a0000000-0000-4000-8000-000000000007','global_l1_support');
-- Today in Manila: Benjie in at 07:52 still active with 3h approved OT; Dale in 06:30 and out; Brendaline in 08:41 active;
-- Lucky has only yesterday's closed record; Jelou has an open record from yesterday (forgotten clock-out).
INSERT INTO public.module_state_entries VALUES (:ws,'time-tracker','timetracker.attendance.v1','shared','*', jsonb_build_object('records',jsonb_build_array(
 jsonb_build_object('id','r1','ownerId','cloud:a0000000-0000-4000-8000-000000000001','clockIn',jsonb_build_object('timestamp',(current_date AT TIME ZONE 'Asia/Manila' + time '07:52') AT TIME ZONE 'Asia/Manila')),
 jsonb_build_object('id','r2','ownerId','cloud:a0000000-0000-4000-8000-000000000002','clockIn',jsonb_build_object('timestamp',((now() AT TIME ZONE 'Asia/Manila')::date + time '06:30') AT TIME ZONE 'Asia/Manila'),'clockOut',jsonb_build_object('timestamp',((now() AT TIME ZONE 'Asia/Manila')::date + time '16:59') AT TIME ZONE 'Asia/Manila')),
 jsonb_build_object('id','r3','ownerId','cloud:a0000000-0000-4000-8000-000000000003','clockIn',jsonb_build_object('timestamp',((now() AT TIME ZONE 'Asia/Manila')::date + time '08:41') AT TIME ZONE 'Asia/Manila'),'clockOut',null),
 jsonb_build_object('id','r4','ownerId','cloud:a0000000-0000-4000-8000-000000000004','clockIn',jsonb_build_object('timestamp',((now() AT TIME ZONE 'Asia/Manila')::date - 1 + time '08:00') AT TIME ZONE 'Asia/Manila'),'clockOut',jsonb_build_object('timestamp',((now() AT TIME ZONE 'Asia/Manila')::date - 1 + time '18:00') AT TIME ZONE 'Asia/Manila')),
 jsonb_build_object('id','r7','ownerId','cloud:a0000000-0000-4000-8000-000000000007','clockIn',jsonb_build_object('timestamp',((now() AT TIME ZONE 'Asia/Manila')::date - 1 + time '09:00') AT TIME ZONE 'Asia/Manila'))
))::text);
UPDATE public.module_state_entries SET value=jsonb_set(value::jsonb,'{records,0,clockIn,timestamp}',to_jsonb(((now() AT TIME ZONE 'Asia/Manila')::date + time '07:52') AT TIME ZONE 'Asia/Manila'))::text;
INSERT INTO public.timetracker_ot_requests VALUES (:ws,'a0000000-0000-4000-8000-000000000001','Approved',(now() AT TIME ZONE 'Asia/Manila')::date,180),
 (:ws,'a0000000-0000-4000-8000-000000000001','Pending',(now() AT TIME ZONE 'Asia/Manila')::date,60),
 (:ws,'a0000000-0000-4000-8000-000000000003','Approved',(now() AT TIME ZONE 'Asia/Manila')::date,240);
