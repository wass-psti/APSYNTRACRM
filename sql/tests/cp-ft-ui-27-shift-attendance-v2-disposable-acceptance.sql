-- CP-FT-UI-27 disposable acceptance. Run after the setup file and both migrations.
\ir cp-ft-shift-attendance-47-disposable-data.sql
-- Brendaline (call center) is clocked in but on approved sick leave today; Dale has a PENDING leave (ignored);
-- Benjie had leave last week only.
INSERT INTO private.tt_lrm_requests(workspace_id,employee_id,type_id,start_date,end_date,status) VALUES
 ('11111111-1111-4111-8111-111111111111','a0000000-0000-4000-8000-000000000003','sick',(now() AT TIME ZONE 'Asia/Manila')::date,(now() AT TIME ZONE 'Asia/Manila')::date+1,'Approved'),
 ('11111111-1111-4111-8111-111111111111','a0000000-0000-4000-8000-000000000002','vacation',(now() AT TIME ZONE 'Asia/Manila')::date,(now() AT TIME ZONE 'Asia/Manila')::date,'Pending'),
 ('11111111-1111-4111-8111-111111111111','a0000000-0000-4000-8000-000000000001','vacation',(now() AT TIME ZONE 'Asia/Manila')::date-8,(now() AT TIME ZONE 'Asia/Manila')::date-7,'Approved');
DO $t$
DECLARE r jsonb; m jsonb; ws uuid:='11111111-1111-4111-8111-111111111111';
 manila_now time := (clock_timestamp() AT TIME ZONE 'Asia/Manila')::time;
BEGIN
 PERFORM set_config('test.uid','a0000000-0000-4000-8000-000000000004',true);
 r:=public.fueltrans_shift_attendance_v2(ws);
 IF r->>'contract'<>'fueltrans-shift-attendance-v2' THEN RAISE EXCEPTION 'contract %',r->>'contract'; END IF;
 IF jsonb_array_length(r->'members')<>5 THEN RAISE EXCEPTION 'members %',jsonb_array_length(r->'members'); END IF;
 -- Call center member is listed, clocked in, but on approved leave: never available.
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Brendaline Señagan';
 IF m->>'role'<>'call_center_specialist' OR m->>'status'<>'active' OR (m->>'onLeave')::boolean IS NOT TRUE
  OR m->>'leaveType'<>'Sick Leave' OR (m->>'leavePaid')::boolean IS NOT TRUE OR (m->>'onShift')::boolean IS NOT FALSE THEN RAISE EXCEPTION 'Brendaline %',m; END IF;
 -- Pending leave does not count; clocked out is never available.
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Dale M. Rusiana';
 IF (m->>'onLeave')::boolean OR (m->>'onShift')::boolean THEN RAISE EXCEPTION 'Dale %',m; END IF;
 -- Benjie: in 07:52 -> shift 08:00-18:00 (stand-in), approved OT 3h -> available until 21:00 Manila.
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Benjie R. Go';
 IF (m->>'onLeave')::boolean THEN RAISE EXCEPTION 'Benjie old leave counted %',m; END IF;
 IF manila_now >= '07:52' AND manila_now < '21:00' AND (m->>'onShift')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Benjie should be on shift %',m; END IF;
 IF manila_now >= '18:00' AND manila_now < '21:00' AND (m->>'inOvertime')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Benjie should be in OT %',m; END IF;
 IF manila_now < '18:00' AND (m->>'inOvertime')::boolean THEN RAISE EXCEPTION 'Benjie not yet in OT %',m; END IF;
 -- Jelou: open record from yesterday, shift and no OT long over -> not available.
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Jelou Enson';
 IF m->>'status'<>'active' OR (m->>'onShift')::boolean IS NOT FALSE THEN RAISE EXCEPTION 'Jelou %',m; END IF;
 IF r::text ~* 'latitude|geo|"email"|private reason' THEN RAISE EXCEPTION 'location, email or leave reason exposed'; END IF;
 PERFORM set_config('test.uid','a0000000-0000-4000-8000-000000000005',true);
 BEGIN PERFORM public.fueltrans_shift_attendance_v2(ws); RAISE EXCEPTION 'client not refused';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'CP-FT-UI-27 shift attendance v2 acceptance: PASS';
END $t$;
