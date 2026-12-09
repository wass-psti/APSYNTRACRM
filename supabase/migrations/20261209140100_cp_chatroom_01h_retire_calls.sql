-- CP-CHATROOM-01H: retire live calling without deleting any call history.
-- Apply only after the no-calling frontend is deployed and production approval is obtained.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM private.chatroom_calls WHERE ended_at IS NULL) THEN
    RAISE EXCEPTION 'Cannot retire calling while an unterminated call exists';
  END IF;
  IF EXISTS (SELECT 1 FROM private.chatroom_call_signals) THEN
    RAISE EXCEPTION 'Cannot retire calling while negotiation signals remain';
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_action_v1(uuid,uuid,uuid,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_active_v1(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_get_v1(uuid,uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_list_v1(uuid,timestamptz,uuid,integer) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_signal_v1(uuid,uuid,uuid,text,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_signals_v1(uuid,uuid,uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.chatroom_call_start_v1(uuid,uuid,uuid,uuid) FROM authenticated;
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname LIKE 'chatroom_call_%') <> 7
     OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname LIKE 'chatroom_call_%'
      AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE'))) THEN
    RAISE EXCEPTION 'Unexpected calling contract or effective execute grant';
  END IF;
END $$;
COMMIT;
