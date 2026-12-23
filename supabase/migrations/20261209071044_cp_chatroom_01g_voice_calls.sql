-- CP-CHATROOM-01G.1A M2. Inactive candidate; do not apply to production.
-- Uses the existing signed Work Management actor and direct-conversation participants.
BEGIN;
CREATE TABLE private.chatroom_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES private.chatroom_conversations(id) ON DELETE CASCADE,
  caller_id uuid NOT NULL,
  callee_id uuid NOT NULL CHECK (callee_id<>caller_id),
  request_id uuid NOT NULL,
  caller_endpoint uuid NOT NULL,
  callee_endpoint uuid,
  status text NOT NULL DEFAULT 'ringing' CHECK (status IN
    ('ringing','accepted','connected','declined','cancelled','missed','failed','ended')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  accepted_at timestamptz,
  caller_connected_at timestamptz,
  callee_connected_at timestamptz,
  connected_at timestamptz,
  ended_at timestamptz,
  caller_seen_at timestamptz,
  callee_seen_at timestamptz,
  expires_at timestamptz NOT NULL,
  end_reason text,
  UNIQUE(caller_id,request_id),
  CHECK ((status IN ('ringing','accepted','connected'))=(ended_at IS NULL)),
  CHECK (status NOT IN ('accepted','connected') OR (callee_endpoint IS NOT NULL AND accepted_at IS NOT NULL)),
  CHECK (status<>'connected' OR (connected_at IS NOT NULL AND caller_connected_at IS NOT NULL AND callee_connected_at IS NOT NULL))
);
ALTER TABLE private.chatroom_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_calls FROM PUBLIC,anon,authenticated;
CREATE INDEX chatroom_calls_caller_history ON private.chatroom_calls(caller_id,created_at DESC,id DESC);
CREATE INDEX chatroom_calls_callee_history ON private.chatroom_calls(callee_id,created_at DESC,id DESC);
CREATE INDEX chatroom_calls_caller_active ON private.chatroom_calls(caller_id) WHERE ended_at IS NULL;
CREATE INDEX chatroom_calls_callee_active ON private.chatroom_calls(callee_id) WHERE ended_at IS NULL;

-- Read-only projection of expired records keeps history accurate without idle polling or a scheduler.
CREATE FUNCTION private.chatroom_call_json(c private.chatroom_calls)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE effective_status text:=c.status;
  effective_end timestamptz:=c.ended_at;
  effective_reason text:=c.end_reason;
BEGIN
  IF c.ended_at IS NULL AND c.expires_at<=statement_timestamp() THEN
    effective_status:=CASE WHEN c.status='ringing' THEN 'missed' ELSE 'failed' END;
    effective_reason:=CASE WHEN c.status='ringing' THEN 'unanswered' ELSE 'connection_timeout' END;
    effective_end:=c.expires_at;
  END IF;
  RETURN jsonb_build_object('id',c.id,'conversationId',c.conversation_id,
    'callerId',c.caller_id,'calleeId',c.callee_id,
    'callerEndpoint',c.caller_endpoint,'calleeEndpoint',c.callee_endpoint,
    'status',effective_status,'createdAt',c.created_at,'acceptedAt',c.accepted_at,
    'connectedAt',c.connected_at,'endedAt',effective_end,'endReason',effective_reason,
    'expiresAt',c.expires_at,'durationSeconds',CASE WHEN c.connected_at IS NULL THEN 0 ELSE
      greatest(0,floor(extract(epoch FROM coalesce(effective_end,statement_timestamp())-c.connected_at)))::bigint END);
END $$;

CREATE FUNCTION public.chatroom_call_start_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_request_id uuid,p_endpoint_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  other_user uuid;
  c private.chatroom_calls;
  at_time timestamptz;
BEGIN
  IF p_request_id IS NULL OR p_endpoint_id IS NULL THEN
    RAISE EXCEPTION 'Call request and endpoint required' USING ERRCODE='22023';
  END IF;
  SELECT CASE WHEN direct_low=actor THEN direct_high ELSE direct_low END INTO other_user
    FROM private.chatroom_conversations WHERE id=p_conversation_id AND workspace_id=p_workspace_id AND kind='direct';
  IF other_user IS NULL OR other_user=actor OR NOT private.chatroom_active_account(p_workspace_id,other_user)
     OR NOT EXISTS(SELECT 1 FROM private.chatroom_participants
       WHERE conversation_id=p_conversation_id AND user_id=other_user AND active) THEN
    RAISE EXCEPTION 'Active direct conversation required' USING ERRCODE='42501';
  END IF;
  -- Both user locks use a deterministic order. Cross-conversation starts cannot double-book a user.
  PERFORM pg_advisory_xact_lock(hashtextextended('chatroom-call:'||least(actor,other_user)::text,0));
  PERFORM pg_advisory_xact_lock(hashtextextended('chatroom-call:'||greatest(actor,other_user)::text,0));
  SELECT * INTO c FROM private.chatroom_calls WHERE caller_id=actor AND request_id=p_request_id;
  IF FOUND THEN
    IF c.conversation_id<>p_conversation_id OR c.caller_endpoint<>p_endpoint_id THEN
      RAISE EXCEPTION 'Call request identifier already used' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',private.chatroom_call_json(c));
  END IF;
  at_time:=clock_timestamp();
  UPDATE private.chatroom_calls SET status=CASE WHEN status='ringing' THEN 'missed' ELSE 'failed' END,
    ended_at=expires_at,end_reason=CASE WHEN status='ringing' THEN 'unanswered' ELSE 'connection_timeout' END
    WHERE ended_at IS NULL AND expires_at<=at_time
    AND (caller_id IN(actor,other_user) OR callee_id IN(actor,other_user));
  IF EXISTS(SELECT 1 FROM private.chatroom_calls WHERE ended_at IS NULL
    AND (caller_id IN(actor,other_user) OR callee_id IN(actor,other_user))) THEN
    RAISE EXCEPTION 'Participant already in a call' USING ERRCODE='55000';
  END IF;
  INSERT INTO private.chatroom_calls(workspace_id,conversation_id,caller_id,callee_id,request_id,caller_endpoint,created_at,expires_at)
    VALUES(p_workspace_id,p_conversation_id,actor,other_user,p_request_id,p_endpoint_id,at_time,at_time+interval '30 seconds')
    RETURNING * INTO c;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',private.chatroom_call_json(c));
END $$;

CREATE FUNCTION public.chatroom_call_get_v1(p_workspace_id uuid,p_call_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_actor(p_workspace_id); c private.chatroom_calls;
BEGIN
  SELECT * INTO c FROM private.chatroom_calls WHERE id=p_call_id AND workspace_id=p_workspace_id
    AND actor IN(caller_id,callee_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Call unavailable' USING ERRCODE='42501'; END IF;
  PERFORM private.chatroom_require_participant(p_workspace_id,c.conversation_id);
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',private.chatroom_call_json(c));
END $$;

CREATE FUNCTION public.chatroom_call_list_v1(p_workspace_id uuid,p_before timestamptz DEFAULT NULL,
  p_before_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_actor(p_workspace_id);
  page_size integer:=least(greatest(coalesce(p_limit,50),1),100);
BEGIN
  IF (p_before IS NULL)<>(p_before_id IS NULL) THEN
    RAISE EXCEPTION 'Both history cursor fields required' USING ERRCODE='22023';
  END IF;
  RETURN (WITH candidates AS (
    SELECT c.* FROM private.chatroom_calls c WHERE c.workspace_id=p_workspace_id
      AND actor IN(c.caller_id,c.callee_id)
      AND EXISTS(SELECT 1 FROM private.chatroom_participants p WHERE p.conversation_id=c.conversation_id
        AND p.user_id=actor AND p.active)
      AND (p_before IS NULL OR (c.created_at,c.id)<(p_before,p_before_id))
      ORDER BY c.created_at DESC,c.id DESC LIMIT page_size+1
  ), page AS (SELECT * FROM candidates ORDER BY created_at DESC,id DESC LIMIT page_size)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'hasMore',(SELECT count(*) FROM candidates)>page_size,
    'calls',coalesce((SELECT jsonb_agg(private.chatroom_call_json(c) ORDER BY c.created_at DESC,c.id DESC) FROM page p JOIN private.chatroom_calls c ON c.id=p.id),'[]'::jsonb)));
END $$;

CREATE FUNCTION public.chatroom_call_action_v1(p_workspace_id uuid,p_call_id uuid,p_endpoint_id uuid,p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_actor(p_workspace_id);
  c private.chatroom_calls;
  is_caller boolean;
  at_time timestamptz;
BEGIN
  IF p_endpoint_id IS NULL OR p_action IS NULL OR p_action NOT IN
    ('accept','decline','cancel','connect','end','fail','expire','keepalive') THEN
    RAISE EXCEPTION 'Invalid call action' USING ERRCODE='22023';
  END IF;
  SELECT * INTO c FROM private.chatroom_calls WHERE id=p_call_id AND workspace_id=p_workspace_id
    AND actor IN(caller_id,callee_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Call unavailable' USING ERRCODE='42501'; END IF;
  PERFORM private.chatroom_require_participant(p_workspace_id,c.conversation_id);
  is_caller:=actor=c.caller_id;
  IF (p_action IN('accept','decline') AND is_caller) OR (p_action='cancel' AND NOT is_caller) THEN
    RAISE EXCEPTION 'Call action unavailable' USING ERRCODE='42501';
  END IF;
  -- Endpoints correlate the winning device, not additional CRM permissions.
  IF p_action<>'expire' AND ((is_caller AND p_endpoint_id<>c.caller_endpoint)
     OR (NOT is_caller AND c.callee_endpoint IS NOT NULL AND p_endpoint_id<>c.callee_endpoint)) THEN
    RAISE EXCEPTION 'Call handled on another device' USING ERRCODE='55000';
  END IF;
  at_time:=clock_timestamp();
  IF c.ended_at IS NULL AND c.expires_at<=at_time THEN
    UPDATE private.chatroom_calls SET status=CASE WHEN status='ringing' THEN 'missed' ELSE 'failed' END,
      ended_at=expires_at,end_reason=CASE WHEN status='ringing' THEN 'unanswered' ELSE 'connection_timeout' END
      WHERE id=c.id RETURNING * INTO c;
  END IF;
  -- Terminal states are immutable, including retried commands.
  IF c.ended_at IS NOT NULL OR p_action='expire' THEN
    RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',private.chatroom_call_json(c));
  END IF;
  CASE p_action
    WHEN 'accept' THEN
      IF c.status='ringing' THEN
        UPDATE private.chatroom_calls SET status='accepted',callee_endpoint=p_endpoint_id,
          accepted_at=at_time,caller_seen_at=at_time,callee_seen_at=at_time,expires_at=at_time+interval '45 seconds'
          WHERE id=c.id RETURNING * INTO c;
      END IF;
    WHEN 'decline' THEN
      IF c.status<>'ringing' THEN RAISE EXCEPTION 'Call no longer ringing' USING ERRCODE='55000'; END IF;
      UPDATE private.chatroom_calls SET status='declined',ended_at=at_time,end_reason='declined'
        WHERE id=c.id RETURNING * INTO c;
    WHEN 'cancel' THEN
      IF c.status<>'ringing' THEN RAISE EXCEPTION 'Call no longer ringing' USING ERRCODE='55000'; END IF;
      UPDATE private.chatroom_calls SET status='cancelled',ended_at=at_time,end_reason='cancelled'
        WHERE id=c.id RETURNING * INTO c;
    WHEN 'connect' THEN
      IF c.status NOT IN('accepted','connected') THEN RAISE EXCEPTION 'Call not accepted' USING ERRCODE='55000'; END IF;
      IF c.status='accepted' THEN
        UPDATE private.chatroom_calls SET
          caller_connected_at=CASE WHEN is_caller THEN coalesce(caller_connected_at,at_time) ELSE caller_connected_at END,
          callee_connected_at=CASE WHEN NOT is_caller THEN coalesce(callee_connected_at,at_time) ELSE callee_connected_at END,
          caller_seen_at=CASE WHEN is_caller THEN at_time ELSE caller_seen_at END,
          callee_seen_at=CASE WHEN NOT is_caller THEN at_time ELSE callee_seen_at END
          WHERE id=c.id RETURNING * INTO c;
        IF c.caller_connected_at IS NOT NULL AND c.callee_connected_at IS NOT NULL THEN
          UPDATE private.chatroom_calls SET status='connected',connected_at=at_time,
            expires_at=least(caller_seen_at,callee_seen_at)+interval '90 seconds' WHERE id=c.id RETURNING * INTO c;
        END IF;
      END IF;
    WHEN 'keepalive' THEN
      IF c.status<>'connected' THEN RAISE EXCEPTION 'Call not connected' USING ERRCODE='55000'; END IF;
      UPDATE private.chatroom_calls SET caller_seen_at=CASE WHEN is_caller THEN at_time ELSE caller_seen_at END,
        callee_seen_at=CASE WHEN NOT is_caller THEN at_time ELSE callee_seen_at END,
        expires_at=least(CASE WHEN is_caller THEN at_time ELSE caller_seen_at END,
          CASE WHEN NOT is_caller THEN at_time ELSE callee_seen_at END)+interval '90 seconds'
        WHERE id=c.id RETURNING * INTO c;
    WHEN 'end' THEN
      IF c.status NOT IN('accepted','connected') THEN RAISE EXCEPTION 'Call not accepted' USING ERRCODE='55000'; END IF;
      UPDATE private.chatroom_calls SET status='ended',ended_at=at_time,end_reason='ended' WHERE id=c.id RETURNING * INTO c;
    WHEN 'fail' THEN
      UPDATE private.chatroom_calls SET status='failed',ended_at=at_time,end_reason='media_failure' WHERE id=c.id RETURNING * INTO c;
  END CASE;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'call',private.chatroom_call_json(c));
END $$;

REVOKE ALL ON FUNCTION private.chatroom_call_json(private.chatroom_calls) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_call_start_v1(uuid,uuid,uuid,uuid),
  public.chatroom_call_get_v1(uuid,uuid),public.chatroom_call_list_v1(uuid,timestamptz,uuid,integer),
  public.chatroom_call_action_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chatroom_call_start_v1(uuid,uuid,uuid,uuid),
  public.chatroom_call_get_v1(uuid,uuid),public.chatroom_call_list_v1(uuid,timestamptz,uuid,integer),
  public.chatroom_call_action_v1(uuid,uuid,uuid,text) TO authenticated;
COMMIT;
