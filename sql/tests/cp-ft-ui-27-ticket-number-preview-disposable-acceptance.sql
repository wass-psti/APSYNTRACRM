-- CP-FT-UI-27 disposable acceptance for public.fueltrans_next_ticket_number_v1 and the 3-digit patch.
DO $t$
DECLARE ws uuid:='11111111-1111-4111-8111-111111111111'; r jsonb; y int:=extract(year FROM (clock_timestamp() AT TIME ZONE 'Asia/Manila'))::int; n text;
BEGIN
 PERFORM set_config('test.uid','a0000000-0000-4000-8000-000000000001',true);
 r:=public.fueltrans_next_ticket_number_v1(ws,'unioil');
 IF r->>'ticketNumber'<>format('UNI-%s-001',y) THEN RAISE EXCEPTION 'first of year %',r; END IF;
 INSERT INTO public.fueltrans_tickets(workspace_id,client_code,payload) VALUES (ws,'UNIOIL','{}') RETURNING ticket_number INTO n;
 IF n<>format('UNI-%s-001',y) THEN RAISE EXCEPTION 'trigger first %',n; END IF;
 r:=public.fueltrans_next_ticket_number_v1(ws,'UNIOIL');
 IF r->>'ticketNumber'<>format('UNI-%s-002',y) THEN RAISE EXCEPTION 'preview after one %',r; END IF;
 IF public.fueltrans_next_ticket_number_v1(ws,'PETRON')->>'ticketNumber'<>format('PET-%s-001',y) THEN RAISE EXCEPTION 'per-client counter'; END IF;
 -- A new Philippine year starts again at -001 (counter row for last year only).
 UPDATE private.fueltrans_ticket_number_counters SET ticket_year=y-1 WHERE client_code='UNIOIL';
 IF public.fueltrans_next_ticket_number_v1(ws,'UNIOIL')->>'ticketNumber'<>format('UNI-%s-001',y) THEN RAISE EXCEPTION 'new year'; END IF;
 -- 999 -> 1000 keeps all digits in both the preview and the trigger.
 INSERT INTO private.fueltrans_ticket_number_counters(client_code,ticket_year,last_value) VALUES ('ARAMCO',y,999);
 IF public.fueltrans_next_ticket_number_v1(ws,'ARAMCO')->>'ticketNumber'<>format('ARA-%s-1000',y) THEN RAISE EXCEPTION 'preview 1000'; END IF;
 INSERT INTO public.fueltrans_tickets(workspace_id,client_code,payload) VALUES (ws,'ARAMCO','{}') RETURNING ticket_number INTO n;
 IF n<>format('ARA-%s-1000',y) THEN RAISE EXCEPTION 'trigger 1000 got %',n; END IF;
 BEGIN PERFORM public.fueltrans_next_ticket_number_v1(ws,'SHELL'); RAISE EXCEPTION 'bad client accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('test.uid','a0000000-0000-4000-8000-000000000005',true);
 IF public.fueltrans_next_ticket_number_v1(ws,'UNIOIL')->>'client'<>'UNIOIL' THEN RAISE EXCEPTION 'own client'; END IF;
 BEGIN PERFORM public.fueltrans_next_ticket_number_v1(ws,'PETRON'); RAISE EXCEPTION 'client saw another client';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.uid','',true);
 BEGIN PERFORM public.fueltrans_next_ticket_number_v1(ws,'UNIOIL'); RAISE EXCEPTION 'anonymous accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'CP-FT-UI-27 ticket number preview acceptance: PASS';
END $t$;
