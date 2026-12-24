DO $t$ BEGIN
 IF (SELECT role FROM public.fueltrans_memberships)<>'local_l2_support' THEN RAISE EXCEPTION 'seed'; END IF;
 INSERT INTO private.fueltrans_station_documents(kind,mime) VALUES ('decal','application/vnd.openxmlformats-officedocument.wordprocessingml.document'),('ptu',null);
 BEGIN INSERT INTO private.fueltrans_station_documents(kind,mime) VALUES ('permit','application/msword'); RAISE EXCEPTION 'word in permit allowed';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO private.fueltrans_station_documents(kind,mime) VALUES ('other',null); RAISE EXCEPTION 'bad kind allowed';
 EXCEPTION WHEN check_violation THEN NULL; END;
 RAISE NOTICE 'CP-FT-UI-28 PASS';
END $t$;
