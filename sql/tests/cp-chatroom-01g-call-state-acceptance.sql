-- Disposable only. Uses the established synthetic signed actor fixtures.
\set ON_ERROR_STOP on
\set wid '00000000-0000-4000-8000-000000000001'
\set actor '20000000-0000-4000-8000-000000000001'
\set other '20000000-0000-4000-8000-000000000002'
\set third '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'wid',false);
SET ROLE authenticated;
DO $$
DECLARE w uuid:=current_setting('app.test_workspace')::uuid;
  a uuid:='20000000-0000-4000-8000-000000000001';
  b uuid:='20000000-0000-4000-8000-000000000002';
  z uuid:='20000000-0000-4000-8000-000000000003';
  ae uuid:=gen_random_uuid(); be uuid:=gen_random_uuid(); alt uuid:=gen_random_uuid();
  request uuid:=gen_random_uuid(); cid uuid; other_cid uuid; gid uuid; call_id uuid;
  result jsonb; last_row jsonb;
BEGIN
  PERFORM set_config('app.test_actor',a::text,false);
  cid:=(public.chatroom_open_direct_v1(w,b)->>'id')::uuid;
  other_cid:=(public.chatroom_open_direct_v1(w,z)->>'id')::uuid;
  gid:=(public.chatroom_create_group_v1(w,'Voice fixture group',ARRAY[b,z])->>'id')::uuid;
  BEGIN
    PERFORM public.chatroom_call_start_v1(w,gid,gen_random_uuid(),ae);
    RAISE EXCEPTION 'Group calling unexpectedly enabled';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  result:=public.chatroom_call_start_v1(w,cid,request,ae)->'call';
  call_id:=(result->>'id')::uuid;
  PERFORM public.chatroom_test_assert(result->>'status'='ringing','ringing');
  PERFORM public.chatroom_test_assert(result->>'callerId'=a::text AND result->>'calleeId'=b::text,'authoritative participants');
  PERFORM public.chatroom_test_assert(public.chatroom_call_start_v1(w,cid,request,ae)->'call'->>'id'=call_id::text,'idempotent start');
  BEGIN
    PERFORM public.chatroom_call_start_v1(w,cid,request,alt);
    RAISE EXCEPTION 'Request identifier reused for another endpoint';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_call_start_v1(w,other_cid,gen_random_uuid(),ae);
    RAISE EXCEPTION 'Busy caller double booked';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_call_action_v1(w,call_id,ae,'accept');
    RAISE EXCEPTION 'Caller accepted own call';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('app.test_actor',z::text,false);
  PERFORM public.chatroom_test_assert(jsonb_array_length(public.chatroom_call_list_v1(w)->'calls')=0,'nonparticipant history empty');
  BEGIN
    PERFORM public.chatroom_call_get_v1(w,call_id);
    RAISE EXCEPTION 'Nonparticipant read call';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_call_action_v1(w,call_id,alt,'end');
    RAISE EXCEPTION 'Nonparticipant ended call';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('app.test_actor',b::text,false);
  PERFORM public.chatroom_test_assert(public.chatroom_call_get_v1(w,call_id)->'call'->>'status'='ringing','recipient sees incoming call');
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,be,'accept')->'call'->>'status'='accepted','accept');
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,be,'accept')->'call'->>'status'='accepted','accept retry');
  BEGIN
    PERFORM public.chatroom_call_action_v1(w,call_id,alt,'accept');
    RAISE EXCEPTION 'Second device accepted';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,be,'connect')->'call'->>'status'='accepted','one endpoint cannot mark connected');
  PERFORM set_config('app.test_actor',a::text,false);
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,ae,'connect')->'call'->>'status'='connected','two endpoints connected');
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,ae,'keepalive')->'call'->>'status'='connected','active lease');
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,ae,'end')->'call'->>'status'='ended','hangup');
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,ae,'fail')->'call'->>'status'='ended','terminal immutable');
  PERFORM public.chatroom_test_assert((public.chatroom_call_get_v1(w,call_id)->'call'->>'durationSeconds')::int>=0,'duration recorded');
  call_id:=(public.chatroom_call_start_v1(w,cid,gen_random_uuid(),ae)->'call'->>'id')::uuid;
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,ae,'cancel')->'call'->>'status'='cancelled','cancel');
  call_id:=(public.chatroom_call_start_v1(w,cid,gen_random_uuid(),ae)->'call'->>'id')::uuid;
  PERFORM set_config('app.test_actor',b::text,false);
  PERFORM public.chatroom_test_assert(public.chatroom_call_action_v1(w,call_id,be,'decline')->'call'->>'status'='declined','decline');
  PERFORM set_config('app.test_actor',a::text,false);
  result:=public.chatroom_call_list_v1(w,NULL,NULL,1);
  PERFORM public.chatroom_test_assert((result->>'hasMore')::boolean AND jsonb_array_length(result->'calls')=1,'history bounded');
  last_row:=result->'calls'->0;
  result:=public.chatroom_call_list_v1(w,(last_row->>'createdAt')::timestamptz,(last_row->>'id')::uuid,100);
  PERFORM public.chatroom_test_assert(jsonb_array_length(result->'calls')=2,'stable cursor');
  call_id:=(public.chatroom_call_start_v1(w,cid,gen_random_uuid(),ae)->'call'->>'id')::uuid;
  PERFORM set_config('app.test_expired_call',call_id::text,false);
  PERFORM set_config('app.test_direct',cid::text,false);
  PERFORM set_config('app.test_endpoint',ae::text,false);
END $$;
RESET ROLE;
UPDATE private.chatroom_calls SET expires_at=clock_timestamp()-interval '1 second'
  WHERE id=current_setting('app.test_expired_call')::uuid;
SET ROLE authenticated;
SELECT public.chatroom_test_assert(public.chatroom_call_get_v1(:'wid',current_setting('app.test_expired_call')::uuid)->'call'->>'status'='missed','read-only expiry');
SELECT public.chatroom_test_assert(public.chatroom_call_start_v1(:'wid',current_setting('app.test_direct')::uuid,gen_random_uuid(),current_setting('app.test_endpoint')::uuid)->'call'->>'status'='ringing','expired invitation releases busy state');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT status='missed' AND ended_at=expires_at FROM private.chatroom_calls WHERE id=current_setting('app.test_expired_call')::uuid),'expiry persisted on next start');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_calls','SELECT'),'private call table not exposed');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_call_start_v1(uuid,uuid,uuid,uuid)','EXECUTE'),'no anonymous calling');
SELECT 'CP_CHATROOM_01G_M2_CALL_STATE_PASS' AS result;
