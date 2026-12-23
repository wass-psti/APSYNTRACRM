-- CP-FT-SHIFT-ATTENDANCE-47 disposable acceptance. Run after the setup file and the migration.
\ir cp-ft-shift-attendance-47-disposable-data.sql
DO $t$
DECLARE r jsonb; m jsonb; ws uuid:='11111111-1111-4111-8111-111111111111';
BEGIN
 PERFORM set_config('test.uid','a0000000-0000-4000-8000-000000000006',true);
 r:=public.fueltrans_shift_attendance_v1(ws);
 IF r->>'contract'<>'fueltrans-shift-attendance-v1' THEN RAISE EXCEPTION 'contract'; END IF;
 IF jsonb_array_length(r->'members')<>5 THEN RAISE EXCEPTION 'expected L1/L2/call center/admin members only, got %',jsonb_array_length(r->'members'); END IF;
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Benjie R. Go';
 IF m->>'status'<>'active' OR (m->>'overtimeMinutes')::int<>180 OR m->>'overtimeEndAt' IS NULL THEN RAISE EXCEPTION 'Benjie %',m; END IF;
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Dale M. Rusiana';
 IF m->>'status'<>'clocked_out' THEN RAISE EXCEPTION 'Dale %',m; END IF;
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Brendaline Señagan';
 IF m->>'status'<>'active' OR m->>'role'<>'call_center_specialist' OR (m->>'overtimeMinutes')::int<>210 THEN RAISE EXCEPTION 'Brendaline %',m; END IF;
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Lucky Ampalayohan';
 IF m->>'status'<>'not_clocked_in' THEN RAISE EXCEPTION 'Lucky (yesterday only) %',m; END IF;
 SELECT x INTO m FROM jsonb_array_elements(r->'members') x WHERE x->>'name'='Jelou Enson';
 IF m->>'status'<>'active' THEN RAISE EXCEPTION 'Jelou open record %',m; END IF;
 IF r::text ~* 'latitude|geo|"email"' THEN RAISE EXCEPTION 'location or email exposed'; END IF;
 PERFORM set_config('test.uid','a0000000-0000-4000-8000-000000000005',true);
 BEGIN PERFORM public.fueltrans_shift_attendance_v1(ws); RAISE EXCEPTION 'client not refused';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'CP-FT-SHIFT-ATTENDANCE-47 acceptance: PASS';
END $t$;
