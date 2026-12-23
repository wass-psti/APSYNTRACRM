-- CP-CHATROOM-01G.1A M3. Inactive candidate; follows the exact M2 call-state candidate.
-- Initial voice negotiation uses one complete ICE-gathered offer and answer, not per-candidate writes.
BEGIN;
CREATE TABLE private.chatroom_call_signals (
  call_id uuid NOT NULL REFERENCES private.chatroom_calls(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('offer','answer')),
  sender_id uuid NOT NULL,
  endpoint_id uuid NOT NULL,
  sdp text NOT NULL CHECK(octet_length(sdp) BETWEEN 1 AND 65536),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(call_id,kind)
);
ALTER TABLE private.chatroom_call_signals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_call_signals FROM PUBLIC,anon,authenticated;
CREATE INDEX chatroom_call_signals_expiry ON private.chatroom_call_signals(expires_at);

-- Reuse the existing receive-only private user topics. Broadcast only invalidation hints.
CREATE FUNCTION private.chatroom_call_notify(c private.chatroom_calls,p_kind text,p_recipient uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE recipient uuid;
BEGIN
  FOREACH recipient IN ARRAY ARRAY[c.caller_id,c.callee_id] LOOP
    IF p_recipient IS NULL OR p_recipient=recipient THEN
      PERFORM realtime.send(jsonb_build_object('call_id',c.id,'kind',p_kind),
        'chatroom-call','chatroom:user:'||recipient::text,true);
    END IF;
  END LOOP;
END $$;

CREATE FUNCTION private.chatroom_call_notify_trigger()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
  END IF;
  IF NEW.status NOT IN ('ringing','accepted') THEN
    DELETE FROM private.chatroom_call_signals WHERE call_id=NEW.id;
  END IF;
  PERFORM private.chatroom_call_notify(NEW,'call-state');
  RETURN NEW;
END $$;
CREATE TRIGGER chatroom_call_state_notify AFTER INSERT OR UPDATE OF status ON private.chatroom_calls
  FOR EACH ROW EXECUTE FUNCTION private.chatroom_call_notify_trigger();

CREATE FUNCTION public.chatroom_call_active_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_actor(p_workspace_id); c private.chatroom_calls;
BEGIN
  SELECT * INTO c FROM private.chatroom_calls
    WHERE workspace_id=p_workspace_id AND actor IN(caller_id,callee_id)
      AND ended_at IS NULL AND expires_at>statement_timestamp()
    ORDER BY created_at DESC,id DESC LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',NULL); END IF;
  PERFORM private.chatroom_require_participant(p_workspace_id,c.conversation_id);
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',private.chatroom_call_json(c));
END $$;

CREATE FUNCTION public.chatroom_call_signal_v1(p_workspace_id uuid,p_call_id uuid,p_endpoint_id uuid,
  p_kind text,p_sdp text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_actor(p_workspace_id); c private.chatroom_calls;
  previous private.chatroom_call_signals;
BEGIN
  IF p_endpoint_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('offer','answer') OR p_sdp IS NULL
    OR octet_length(p_sdp) NOT BETWEEN 1 AND 65536 OR left(p_sdp,3)<>'v=0'
    OR strpos(p_sdp,E'\nm=audio ')=0 OR strpos(p_sdp,E'\nm=video ')>0
    OR strpos(p_sdp,E'\nm=application ')>0 OR strpos(p_sdp,'a=candidate:')=0 THEN
    RAISE EXCEPTION 'Invalid voice negotiation description' USING ERRCODE='22023';
  END IF;
  SELECT * INTO c FROM private.chatroom_calls WHERE id=p_call_id AND workspace_id=p_workspace_id
    AND actor IN(caller_id,callee_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Call unavailable' USING ERRCODE='42501'; END IF;
  PERFORM private.chatroom_require_participant(p_workspace_id,c.conversation_id);
  IF (p_kind='offer' AND (actor<>c.caller_id OR p_endpoint_id<>c.caller_endpoint))
    OR (p_kind='answer' AND (actor<>c.callee_id OR p_endpoint_id IS DISTINCT FROM c.callee_endpoint)) THEN
    RAISE EXCEPTION 'Negotiation endpoint unavailable' USING ERRCODE='42501';
  END IF;
  IF c.status<>'accepted' OR c.expires_at<=clock_timestamp() THEN
    RAISE EXCEPTION 'Call negotiation unavailable' USING ERRCODE='55000';
  END IF;
  -- Logical expiry is enforced on reads; opportunistically remove expired descriptions in bounded batches.
  WITH expired AS (
    SELECT call_id,kind FROM private.chatroom_call_signals WHERE expires_at<=clock_timestamp()
    ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
  )
  DELETE FROM private.chatroom_call_signals s USING expired e WHERE s.call_id=e.call_id AND s.kind=e.kind;
  SELECT * INTO previous FROM private.chatroom_call_signals WHERE call_id=p_call_id AND kind=p_kind;
  IF FOUND THEN
    IF previous.sdp<>p_sdp THEN RAISE EXCEPTION 'Negotiation description already stored' USING ERRCODE='22023'; END IF;
    RETURN jsonb_build_object('workspaceId',p_workspace_id,'callId',p_call_id,'stored',true);
  END IF;
  IF p_kind='answer' AND NOT EXISTS(SELECT 1 FROM private.chatroom_call_signals
     WHERE call_id=p_call_id AND kind='offer' AND expires_at>clock_timestamp()) THEN
    RAISE EXCEPTION 'Call offer not available' USING ERRCODE='55000';
  END IF;
  INSERT INTO private.chatroom_call_signals(call_id,kind,sender_id,endpoint_id,sdp,expires_at)
    VALUES(p_call_id,p_kind,actor,p_endpoint_id,p_sdp,c.expires_at);
  PERFORM private.chatroom_call_notify(c,'call-signal',CASE WHEN actor=c.caller_id THEN c.callee_id ELSE c.caller_id END);
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'callId',p_call_id,'stored',true);
END $$;

CREATE FUNCTION public.chatroom_call_signals_v1(p_workspace_id uuid,p_call_id uuid,p_endpoint_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_actor(p_workspace_id); c private.chatroom_calls;
BEGIN
  SELECT * INTO c FROM private.chatroom_calls WHERE id=p_call_id AND workspace_id=p_workspace_id
    AND actor IN(caller_id,callee_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Call unavailable' USING ERRCODE='42501'; END IF;
  PERFORM private.chatroom_require_participant(p_workspace_id,c.conversation_id);
  IF p_endpoint_id IS NULL OR (actor=c.caller_id AND p_endpoint_id<>c.caller_endpoint)
    OR (actor=c.callee_id AND p_endpoint_id IS DISTINCT FROM c.callee_endpoint) THEN
    RAISE EXCEPTION 'Negotiation endpoint unavailable' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'callId',p_call_id,'signals',coalesce((
    SELECT jsonb_agg(jsonb_build_object('kind',s.kind,'sdp',s.sdp) ORDER BY s.created_at)
      FROM private.chatroom_call_signals s WHERE s.call_id=c.id AND s.sender_id<>actor
        AND c.status='accepted' AND c.expires_at>statement_timestamp()
        AND s.expires_at>statement_timestamp()),'[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION private.chatroom_call_notify(private.chatroom_calls,text,uuid),
  private.chatroom_call_notify_trigger() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_call_active_v1(uuid),
  public.chatroom_call_signal_v1(uuid,uuid,uuid,text,text),
  public.chatroom_call_signals_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chatroom_call_active_v1(uuid),
  public.chatroom_call_signal_v1(uuid,uuid,uuid,text,text),
  public.chatroom_call_signals_v1(uuid,uuid,uuid) TO authenticated;
COMMIT;
