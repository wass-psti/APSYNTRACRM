DO $test$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 client text;
 data jsonb;
 expected_id text;
BEGIN
 IF has_function_privilege('anon','public.fueltrans_ticket_station_options_v1(uuid)','EXECUTE') OR
 has_function_privilege('anon','private.fueltrans_ticket_station_options_v1(uuid)','EXECUTE') OR
 NOT has_function_privilege('authenticated','public.fueltrans_ticket_station_options_v1(uuid)','EXECUTE') OR
 has_table_privilege('authenticated','private.fueltrans_stations','SELECT')
 THEN RAISE EXCEPTION 'Unexpected station grants'; END IF;
 PERFORM set_config('test.actor','11111111-1111-4111-8111-111111111111',true);
 PERFORM set_config('test.workspace',w::text,true);
 PERFORM set_config('test.edit','true',true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 FOREACH client IN ARRAY ARRAY['UNIOIL','ARAMCO','REPHIL','PETRON'] LOOP
  PERFORM set_config('test.client',client,true);
  data:=public.fueltrans_ticket_station_options_v1(w);
  expected_id:=left(client,1)||'01';
  IF data->>'clientCode' IS DISTINCT FROM client OR data->>'workspaceId' IS DISTINCT FROM w::text
     OR jsonb_array_length(data->'stations')<>1 OR data#>>'{stations,0,siteId}' IS DISTINCT FROM expected_id
     OR (SELECT count(*) FROM jsonb_object_keys(data#>'{stations,0}'))<>2
     OR data#>>'{stations,0,name}' IS NULL THEN RAISE EXCEPTION 'Unexpected ticket station scope: %',data; END IF;
 END LOOP;
 BEGIN PERFORM public.fueltrans_ticket_station_options_v1('00000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'Wrong workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.edit','false',true);
 BEGIN PERFORM public.fueltrans_ticket_station_options_v1(w); RAISE EXCEPTION 'View-only actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.edit','true',true);
 PERFORM set_config('test.client','',true);
 BEGIN PERFORM public.fueltrans_ticket_station_options_v1(w); RAISE EXCEPTION 'Unassigned actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
END
$test$;
