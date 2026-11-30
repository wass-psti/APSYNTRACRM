-- Disposable PostgreSQL simulated actor claims. Not a genuine signed runtime test.
SELECT set_config('cp_test.workspace','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('cp_test.actor','11111111-1111-4111-8111-111111111111',false);
SET ROLE authenticated;
DO $test$
DECLARE a jsonb; b jsonb;
BEGIN
 a:=public.mrh_native_ordinary_page(NULL,NULL,1);
 IF a->>'contract'<>'mrh-native-ordinary-v1' OR a->>'role'<>'REQUESTOR'
 OR a->>'userId'<>'11111111-1111-4111-8111-111111111111'
 OR a->>'boardView'<>'false' OR a->>'has_more'<>'true'
 OR a#>>'{counts,total_count}'<>'2' OR a#>>'{counts,active_count}'<>'1'
 OR a#>>'{counts,archived_count}'<>'1' OR jsonb_array_length(a->'columns')<>7
 OR jsonb_array_length(a->'items')<>1 OR jsonb_array_length(a->'values')<>2
 OR a#>>'{items,0,id}'<>'11111111-0000-4000-8000-000000000001'
 OR a::text ~ 'SECRET_NOTE|OTHER_GROUP_SECRET|Buying Price|99999|987654|LOOKALIKE_SECRET|OBJECT_SECRET|created_by'
 THEN RAISE EXCEPTION 'Ordinary entry projection incorrect: %',a; END IF;
 b:=public.mrh_native_ordinary_page((a#>>'{next_cursor,position}')::int,(a#>>'{next_cursor,id}')::uuid,1);
 IF b->>'has_more'<>'false' OR b->'next_cursor'<>'null'::jsonb
 OR b#>>'{items,0,id}'<>'11111111-0000-4000-8000-000000000002'
 OR b#>>'{items,0,archived_at}' IS NULL OR b#>>'{values,0,value}'<>'Archived brand'
 THEN RAISE EXCEPTION 'Archive or tie-break cursor failed: %',b; END IF;
 IF public.work_board_access('617c4c0f-e343-4b3b-8456-50d47dcbaf99','view') IS DISTINCT FROM false
 OR public.work_board_access('617c4c0f-e343-4b3b-8456-50d47dcbaf99','edit') IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Generic board rights broadened'; END IF;
 BEGIN
  PERFORM public.mrh_sourcing_board_viewer_read('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Commercial read leaked';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.mrh_native_ordinary_page(NULL,NULL,501);
  RAISE EXCEPTION 'Invalid limit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.mrh_native_ordinary_page(1,NULL,1);
  RAISE EXCEPTION 'Incomplete cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 RAISE NOTICE 'PASS ordinary fields, exact rows, archive, cursor, redaction, commercial and generic board denial';
END $test$;
RESET ROLE;
UPDATE public.material_request_hub_memberships SET enabled=false,status='disabled'
 WHERE user_id='11111111-1111-4111-8111-111111111111';
SET ROLE authenticated;
DO $test$ BEGIN
 BEGIN PERFORM public.mrh_native_ordinary_page(); RAISE EXCEPTION 'Revoked actor entered via legacy shadow';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
UPDATE public.material_request_hub_memberships SET enabled=true,status='active'
 WHERE user_id='11111111-1111-4111-8111-111111111111';
SET ROLE authenticated;
DO $test$ BEGIN
 IF public.mrh_native_ordinary_page()->>'role'<>'REQUESTOR' THEN RAISE EXCEPTION 'Restore lost role'; END IF;
END $test$;
RESET ROLE;
INSERT INTO public.apsyntra_crm_platform_roles VALUES
 ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001','viewer');
SET ROLE authenticated;
DO $test$ BEGIN
 BEGIN PERFORM public.mrh_native_ordinary_page(); RAISE EXCEPTION 'Existing role ceiling bypassed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
DELETE FROM public.apsyntra_crm_platform_roles WHERE user_id='11111111-1111-4111-8111-111111111111';
SELECT set_config('cp_test.actor','44444444-4444-4444-8444-444444444444',false);
SELECT set_config('cp_test.workspace','00000000-0000-4000-8000-000000000002',false);
SET ROLE authenticated;
DO $test$ BEGIN
 BEGIN PERFORM public.mrh_native_ordinary_page(); RAISE EXCEPTION 'Foreign workspace entered';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
SELECT set_config('cp_test.workspace','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('cp_test.actor','88888888-8888-4888-8888-888888888888',false);
SET ROLE authenticated;
DO $test$ BEGIN
 BEGIN PERFORM public.mrh_native_ordinary_page(); RAISE EXCEPTION 'Disabled profile entered';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
SELECT set_config('cp_test.actor','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
DO $test$
DECLARE a jsonb;
BEGIN
 a:=public.mrh_native_ordinary_page();
 IF a->>'role'<>'ADMIN' OR a->>'boardView'<>'true' OR jsonb_array_length(a->'items')<>2
 THEN RAISE EXCEPTION 'Existing owner entry failed: %',a; END IF;
 IF public.mrh_sourcing_board_viewer_read('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000001')#>>'{Buying Price,value}'<>'987654'
 THEN RAISE EXCEPTION 'Existing commercial authority lost'; END IF;
END $test$;
RESET ROLE;
UPDATE public.material_request_hub_memberships SET enabled=false,status='disabled'
 WHERE user_id='22222222-2222-4222-8222-222222222222';
SET ROLE authenticated;
DO $test$ BEGIN
 BEGIN PERFORM public.mrh_native_ordinary_page(); RAISE EXCEPTION 'Revoked native owner entered';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.mrh_sourcing_board_viewer_read('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000001')#>>'{Buying Price,value}'<>'987654'
 THEN RAISE EXCEPTION 'Independent commercial right lost'; END IF;
END $test$;
RESET ROLE;
SELECT set_config('cp_test.actor','',false);
SET ROLE authenticated;
DO $test$ BEGIN
 BEGIN PERFORM public.mrh_native_ordinary_page(); RAISE EXCEPTION 'Unsigned actor entered';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
DO $test$ BEGIN
 IF has_function_privilege('anon','public.mrh_native_ordinary_page(integer,uuid,integer)','EXECUTE')
 OR has_function_privilege('anon','private.mrh_native_ordinary_page(integer,uuid,integer)','EXECUTE')
 OR (SELECT count(*) FROM public.work_board_members WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99')<>1
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99')<>3
 OR (SELECT count(*) FROM private.mrh_sourcing_sensitive_cells)<>1
 THEN RAISE EXCEPTION 'ACL, membership, or records changed'; END IF;
 RAISE NOTICE 'PASS revocation/restore, role ceiling, workspace, disabled/unsigned denial, independent commercial right and unchanged records';
END $test$;
