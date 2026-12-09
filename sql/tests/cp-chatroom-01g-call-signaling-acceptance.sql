-- Disposable only; never use production accounts or SDP.
-- The stub realtime.topic() models channel authorization; explicitly scope event counts to that channel.
\set ON_ERROR_STOP on
\set wid '00000000-0000-4000-8000-000000000001'
UPDATE private.chatroom_calls SET status='cancelled',ended_at=clock_timestamp(),end_reason='fixture_cleanup'
  WHERE ended_at IS NULL;
DELETE FROM realtime.messages WHERE event='chatroom-call';
SELECT set_config('app.test_workspace',:'wid',false);
SET ROLE authenticated;
DO $$
DECLARE w uuid:=current_setting('app.test_workspace')::uuid;
  a uuid:='20000000-0000-4000-8000-000000000001';
  b uuid:='20000000-0000-4000-8000-000000000002';
  z uuid:='20000000-0000-4000-8000-000000000003';
  ae uuid:=gen_random_uuid(); be uuid:=gen_random_uuid(); alt uuid:=gen_random_uuid();
  offer text:=E'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=candidate:1 1 UDP 1 192.0.2.1 9 typ host\r\n';
  answer text:=E'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=candidate:2 1 UDP 1 192.0.2.2 9 typ host\r\n';
  cid uuid; call_id uuid; result jsonb; hint_count bigint;
BEGIN
  PERFORM set_config('app.test_actor',a::text,false);
  PERFORM set_config('app.test_topic','chatroom:user:'||a::text,false);
  cid:=(public.chatroom_open_direct_v1(w,b)->>'id')::uuid;
  call_id:=(public.chatroom_call_start_v1(w,cid,gen_random_uuid(),ae)->'call'->>'id')::uuid;
  PERFORM public.chatroom_test_assert(public.chatroom_call_active_v1(w)->'call'->>'id'=call_id::text,'caller active call');
  PERFORM public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE event='chatroom-call' AND topic=current_setting('app.test_topic')
    AND payload->>'call_id'=call_id::text AND payload->>'kind'='call-state')=1,'caller state hint');
  BEGIN
    PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer);
    RAISE EXCEPTION 'Negotiation before acceptance';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
  PERFORM set_config('app.test_actor',z::text,false);
  PERFORM set_config('app.test_topic','chatroom:user:'||z::text,false);
  PERFORM public.chatroom_test_assert(public.chatroom_call_active_v1(w)->'call'='null'::jsonb,'nonparticipant has no active call');
  PERFORM public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE event='chatroom-call' AND topic=current_setting('app.test_topic'))=0,'nonparticipant sees no hints');
  BEGIN
    PERFORM public.chatroom_call_signals_v1(w,call_id,alt);
    RAISE EXCEPTION 'Foreign negotiation read';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('app.test_actor',b::text,false);
  PERFORM set_config('app.test_topic','chatroom:user:'||b::text,false);
  PERFORM public.chatroom_test_assert(public.chatroom_call_active_v1(w)->'call'->>'id'=call_id::text,'recipient active call');
  PERFORM public.chatroom_call_action_v1(w,call_id,be,'accept');
  BEGIN
    PERFORM public.chatroom_call_signal_v1(w,call_id,be,'answer',answer);
    RAISE EXCEPTION 'Answer without offer';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
  PERFORM set_config('app.test_actor',a::text,false);
  PERFORM set_config('app.test_topic','chatroom:user:'||a::text,false);
  BEGIN
    PERFORM public.chatroom_call_signal_v1(w,call_id,alt,'offer',offer);
    RAISE EXCEPTION 'Wrong caller endpoint';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer||repeat('x',65536));
    RAISE EXCEPTION 'Oversized SDP accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer||E'm=video 9 UDP/TLS/RTP/SAVPF 96\r\n');
    RAISE EXCEPTION 'Video enabled in audio-only foundation';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer);
  PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer);
  BEGIN
    PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer||'different');
    RAISE EXCEPTION 'Conflicting offer accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM public.chatroom_test_assert(jsonb_array_length(public.chatroom_call_signals_v1(w,call_id,ae)->'signals')=0,'sender sees no own offer');
  PERFORM set_config('app.test_actor',b::text,false);
  PERFORM set_config('app.test_topic','chatroom:user:'||b::text,false);
  PERFORM public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE event='chatroom-call' AND topic=current_setting('app.test_topic')
    AND payload->>'call_id'=call_id::text AND payload->>'kind'='call-signal')=1,'exact retry emits no duplicate hint');
  result:=public.chatroom_call_signals_v1(w,call_id,be)->'signals';
  PERFORM public.chatroom_test_assert(jsonb_array_length(result)=1 AND result->0->>'sdp'=offer,'exact offer');
  BEGIN
    PERFORM public.chatroom_call_signals_v1(w,call_id,alt);
    RAISE EXCEPTION 'Losing device read offer';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.chatroom_call_signal_v1(w,call_id,be,'answer',answer);
  PERFORM set_config('app.test_actor',a::text,false);
  PERFORM set_config('app.test_topic','chatroom:user:'||a::text,false);
  result:=public.chatroom_call_signals_v1(w,call_id,ae)->'signals';
  PERFORM public.chatroom_test_assert(jsonb_array_length(result)=1 AND result->0->>'sdp'=answer,'exact answer');
  PERFORM public.chatroom_call_action_v1(w,call_id,ae,'connect');
  PERFORM set_config('app.test_actor',b::text,false);
  PERFORM public.chatroom_call_action_v1(w,call_id,be,'connect');
  PERFORM public.chatroom_test_assert(jsonb_array_length(public.chatroom_call_signals_v1(w,call_id,be)->'signals')=0,'connected signal cleanup');
  PERFORM set_config('app.test_topic','chatroom:user:'||b::text,false);
  SELECT count(*) INTO hint_count FROM realtime.messages WHERE event='chatroom-call' AND topic=current_setting('app.test_topic');
  PERFORM public.chatroom_call_action_v1(w,call_id,be,'keepalive');
  PERFORM public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE event='chatroom-call' AND topic=current_setting('app.test_topic'))=hint_count,'lease sends no broadcast');
  PERFORM public.chatroom_call_action_v1(w,call_id,be,'end');
  PERFORM set_config('app.test_actor',a::text,false);
  call_id:=(public.chatroom_call_start_v1(w,cid,gen_random_uuid(),ae)->'call'->>'id')::uuid;
  PERFORM set_config('app.test_actor',b::text,false);
  PERFORM public.chatroom_call_action_v1(w,call_id,be,'accept');
  PERFORM set_config('app.test_actor',a::text,false);
  PERFORM public.chatroom_call_signal_v1(w,call_id,ae,'offer',offer);
  PERFORM set_config('app.test_signal_call',call_id::text,false);
  PERFORM set_config('app.test_signal_cid',cid::text,false);
  PERFORM set_config('app.test_signal_ae',ae::text,false);
  PERFORM set_config('app.test_signal_be',be::text,false);
END $$;
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_call_signals)=1,'only current offer retained');
UPDATE private.chatroom_calls SET expires_at=clock_timestamp()-interval '1 second'
  WHERE id=current_setting('app.test_signal_call')::uuid;
UPDATE private.chatroom_call_signals SET expires_at=clock_timestamp()-interval '1 second'
  WHERE call_id=current_setting('app.test_signal_call')::uuid;
SET ROLE authenticated;
SELECT set_config('app.test_actor','20000000-0000-4000-8000-000000000002',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_call_signals_v1(:'wid',
  current_setting('app.test_signal_call')::uuid,current_setting('app.test_signal_be')::uuid)->'signals')=0,'expired SDP unavailable');
SELECT public.chatroom_test_assert(public.chatroom_call_active_v1(:'wid')->'call'='null'::jsonb,'expired call not active');
SELECT set_config('app.test_actor','20000000-0000-4000-8000-000000000001',false);
SELECT public.chatroom_call_start_v1(:'wid',current_setting('app.test_signal_cid')::uuid,gen_random_uuid(),current_setting('app.test_signal_ae')::uuid);
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_call_signals)=0,'expired call cleanup');
SELECT public.chatroom_test_assert(NOT EXISTS(SELECT 1 FROM realtime.messages WHERE event='chatroom-call'
  AND (NOT private OR payload ? 'sdp' OR payload ? 'body' OR payload ? 'conversation_id'
    OR payload->>'kind' NOT IN('call-state','call-signal'))),'private hints only');
SELECT public.chatroom_test_assert(NOT EXISTS(SELECT 1 FROM realtime.messages WHERE event='chatroom-call'
  AND topic='chatroom:user:20000000-0000-4000-8000-000000000003'),'no foreign recipient events in signaling fixture');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_call_signals','SELECT'),'private signals');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_call_signal_v1(uuid,uuid,uuid,text,text)','EXECUTE'),'anonymous signaling denied');
SELECT 'CP_CHATROOM_01G_M3_SIGNAL_PASS' AS result;
