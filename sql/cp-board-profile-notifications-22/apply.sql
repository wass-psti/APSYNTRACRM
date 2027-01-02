-- CP-BOARD-PROFILE-NOTIFICATIONS-22: opt-in, write-only Teams/Slack webhook connections.
-- No history backfill. External messages contain only a generic event label and the CRM root.
BEGIN;
CREATE TABLE private.apsyntra_board_channel_connections_v1 (
 workspace_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK(provider IN ('teams','slack')),
 revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0), generation uuid NOT NULL DEFAULT gen_random_uuid(),
 secret_id uuid, status text NOT NULL DEFAULT 'disconnected' CHECK(status IN ('disconnected','pending','connected','error')),
 events jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), tested_at timestamptz,
 PRIMARY KEY(workspace_id,user_id,provider), CHECK((status='disconnected')=(secret_id IS NULL))
);
CREATE TABLE private.apsyntra_board_channel_worker_state_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), ready boolean NOT NULL DEFAULT false,
 checked_at timestamptz NOT NULL DEFAULT '-infinity'
);
INSERT INTO private.apsyntra_board_channel_worker_state_v1(singleton) VALUES(true);
CREATE TABLE private.apsyntra_board_channel_queue_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL,
 recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK(provider IN ('teams','slack')), generation uuid NOT NULL,
 board_id uuid, item_id uuid, update_id bigint, reply_id uuid, discussion_id bigint, schedule_id uuid,
 kind text NOT NULL CHECK(kind IN ('test','mention','owned','subscribed','own_reply','thread_reply','assigned','reminder')),
 event_key text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','claimed','submitted','failed','uncertain','cancelled')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),lease_id uuid,lease_until timestamptz,finished_at timestamptz,
 UNIQUE(workspace_id,recipient_id,provider,event_key), CHECK((kind='test')=(board_id IS NULL))
);
CREATE INDEX apsyntra_board_channel_due_v1 ON private.apsyntra_board_channel_queue_v1(next_attempt_at,id) WHERE status='pending';
CREATE INDEX apsyntra_board_channel_lease_v1 ON private.apsyntra_board_channel_queue_v1(lease_until) WHERE status='claimed';
CREATE INDEX apsyntra_board_channel_finished_v1 ON private.apsyntra_board_channel_queue_v1(finished_at) WHERE finished_at IS NOT NULL;
CREATE INDEX apsyntra_board_channel_active_v1 ON private.apsyntra_board_channel_connections_v1(workspace_id,user_id) WHERE status='connected';
ALTER TABLE private.apsyntra_board_channel_connections_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_board_channel_worker_state_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_board_channel_queue_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_channel_connections_v1,private.apsyntra_board_channel_worker_state_v1,private.apsyntra_board_channel_queue_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.apsyntra_board_channel_ready_v1() RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT ready AND checked_at>statement_timestamp()-interval '5 minutes' FROM private.apsyntra_board_channel_worker_state_v1 WHERE singleton),false)
$$;
CREATE FUNCTION private.apsyntra_board_channel_off_v1() RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT '{"mention":false,"owned":false,"subscribed":false,"own_reply":false,"thread_reply":false,"assigned":false,"reminder":false}'::jsonb
$$;
-- Strict host/path allowlist. Only current Teams Workflows callback URLs, not arbitrary HTTP or legacy connectors.
CREATE FUNCTION private.apsyntra_board_channel_url_v1(p_provider text,p_url text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(length(p_url) BETWEEN 30 AND 2048 AND
 CASE WHEN p_provider='slack' THEN p_url ~ '^https://hooks[.]slack[.]com/services/[A-Z0-9]+/[A-Z0-9]+/[A-Za-z0-9_-]+$'
 WHEN p_provider='teams' THEN
  p_url ~ '^https://[a-z0-9-]+[.]environment[.]api[.]powerplatform[.]com/powerautomate/automations/direct(/cu/[0-9]+)?/workflows/[a-f0-9]{32}/triggers/manual/paths/invoke[?][A-Za-z0-9_%=&./-]+$'
  AND (SELECT count(*)=4 AND count(DISTINCT split_part(part,'=',1))=4
    AND bool_and(part ~ '^(api-version=1|sp=%2[Ff]triggers%2[Ff]manual%2[Ff]run|sv=1[.]0|sig=[A-Za-z0-9_-]+)$')
    FROM unnest(string_to_array(split_part(p_url,'?',2),'&')) part)
 ELSE false END,false)
$$;
CREATE FUNCTION private.apsyntra_board_channel_remove_secret_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.secret_id IS NOT NULL AND (TG_OP='DELETE' OR OLD.secret_id IS DISTINCT FROM NEW.secret_id) THEN
  DELETE FROM vault.secrets WHERE id=OLD.secret_id;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER apsyntra_board_channel_remove_secret_v1 AFTER DELETE OR UPDATE OF secret_id ON private.apsyntra_board_channel_connections_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_remove_secret_v1();
CREATE FUNCTION public.apsyntra_own_board_channels_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); providers jsonb;
BEGIN
 SELECT jsonb_object_agg(p.provider,jsonb_build_object('status',coalesce(c.status,'disconnected'),'revision',coalesce(c.revision,0),
  'events',coalesce(c.events,private.apsyntra_board_channel_off_v1()),'testedAt',c.tested_at))
 INTO providers FROM (VALUES('teams'),('slack')) p(provider)
 LEFT JOIN private.apsyntra_board_channel_connections_v1 c ON c.provider=p.provider AND c.workspace_id=p_workspace_id AND c.user_id=actor;
 RETURN jsonb_build_object('contract','apsyntra-own-board-channels-v1','actorId',actor,'workspaceId',p_workspace_id,
  'deliveryReady',private.apsyntra_board_channel_ready_v1(),'providers',providers);
END $$;
CREATE FUNCTION public.apsyntra_own_board_channel_set_v1(p_workspace_id uuid,p_provider text,p_expected_revision bigint,p_action text,p_webhook text,p_events jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); c private.apsyntra_board_channel_connections_v1%ROWTYPE; gen uuid:=gen_random_uuid(); sid uuid;
BEGIN
 IF p_provider IS NULL OR p_provider NOT IN ('teams','slack') OR p_action IS NULL OR p_action NOT IN ('connect','preferences','disconnect') OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740990 THEN
  RAISE EXCEPTION 'Invalid connection request' USING ERRCODE='22023';
 END IF;
 IF p_action<>'disconnect' AND (jsonb_typeof(p_events) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_each(p_events))<>7 OR EXISTS(SELECT 1 FROM jsonb_each(p_events) e WHERE e.key NOT IN ('mention','owned','subscribed','own_reply','thread_reply','assigned','reminder') OR jsonb_typeof(e.value)<>'boolean')) THEN
  RAISE EXCEPTION 'Invalid channel preferences' USING ERRCODE='22023';
 END IF;
 IF (p_action='connect' AND NOT private.apsyntra_board_channel_url_v1(p_provider,p_webhook)) OR (p_action<>'connect' AND p_webhook IS NOT NULL) THEN
  RAISE EXCEPTION 'Enter a valid authorized provider webhook URL' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.profiles WHERE id=actor AND status='active' FOR UPDATE;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider FOR UPDATE;
 IF p_expected_revision IS DISTINCT FROM coalesce(c.revision,0) THEN RAISE EXCEPTION 'Connection changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
 IF p_action='connect' THEN
  IF NOT private.apsyntra_board_channel_ready_v1() THEN RAISE EXCEPTION 'Channel delivery is temporarily unavailable' USING ERRCODE='PT503'; END IF;
  IF c.status='pending' OR (c.updated_at IS NOT NULL AND c.updated_at>clock_timestamp()-interval '15 seconds') THEN RAISE EXCEPTION 'Wait for the previous connection request or disconnect first' USING ERRCODE='PT409'; END IF;
  -- Do not reflect Vault errors or webhook values to the browser.
  BEGIN
   sid:=vault.create_secret(p_webhook,'apsyntra_board_channel_'||gen,'APSYNTRA Boards delivery credential');
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Could not store provider credential securely'; END;
  INSERT INTO private.apsyntra_board_channel_connections_v1(workspace_id,user_id,provider,revision,generation,secret_id,status,events)
  VALUES(p_workspace_id,actor,p_provider,1,gen,sid,'pending',p_events)
  ON CONFLICT(workspace_id,user_id,provider) DO UPDATE SET revision=apsyntra_board_channel_connections_v1.revision+1,generation=gen,secret_id=sid,status='pending',events=p_events,updated_at=clock_timestamp(),tested_at=NULL;
  INSERT INTO private.apsyntra_board_channel_queue_v1(workspace_id,recipient_id,provider,generation,kind,event_key) VALUES(p_workspace_id,actor,p_provider,gen,'test','test:'||gen);
 ELSIF p_action='preferences' THEN
  IF c.status IS DISTINCT FROM 'connected' THEN RAISE EXCEPTION 'First verify the connection' USING ERRCODE='PT409'; END IF;
  UPDATE private.apsyntra_board_channel_connections_v1 SET events=p_events,revision=revision+1,updated_at=clock_timestamp()
   WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider;
 ELSE
  IF c.status IS DISTINCT FROM 'disconnected' THEN
   UPDATE private.apsyntra_board_channel_connections_v1 SET revision=revision+1,generation=gen,secret_id=NULL,status='disconnected',events=private.apsyntra_board_channel_off_v1(),updated_at=clock_timestamp(),tested_at=NULL
    WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider;
  END IF;
 END IF;
 RETURN public.apsyntra_own_board_channels_v1(p_workspace_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_channels_v1(uuid),public.apsyntra_own_board_channel_set_v1(uuid,text,bigint,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_channels_v1(uuid),public.apsyntra_own_board_channel_set_v1(uuid,text,bigint,text,text,jsonb) TO authenticated;

CREATE FUNCTION private.apsyntra_board_channel_opted_v1(p_ws uuid,p_user uuid,p_board uuid,p_kind text,p_provider text,p_gen uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.apsyntra_board_channel_connections_v1 c WHERE c.workspace_id=p_ws AND c.user_id=p_user AND c.provider=p_provider
 AND c.generation=p_gen AND c.status='connected' AND c.events->p_kind='true'::jsonb)
 AND (p_kind='reminder' OR NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes m WHERE m.workspace_id=p_ws AND m.user_id=p_user AND m.board_id=p_board))
$$;
CREATE FUNCTION private.apsyntra_board_channel_enqueue_v1(p_ws uuid,p_user uuid,p_board uuid,p_item uuid,p_update bigint,p_reply uuid,p_discussion bigint,p_schedule uuid,p_kind text,p_key text,p_provider text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF p_ws IS NULL OR p_user IS NULL OR NOT private.apsyntra_board_channel_ready_v1() OR NOT EXISTS(
 SELECT 1 FROM private.apsyntra_board_channel_connections_v1 c WHERE c.workspace_id=p_ws AND c.user_id=p_user AND c.status='connected' AND c.events->p_kind='true'::jsonb)
 OR private.apsyntra_board_email_scope_v1(p_ws,p_user,p_board,p_item,p_update,p_discussion) IS NOT TRUE THEN RETURN; END IF;
 INSERT INTO private.apsyntra_board_channel_queue_v1(workspace_id,recipient_id,provider,generation,board_id,item_id,update_id,reply_id,discussion_id,schedule_id,kind,event_key)
 SELECT p_ws,p_user,c.provider,c.generation,p_board,p_item,p_update,p_reply,p_discussion,p_schedule,p_kind,p_key
 FROM private.apsyntra_board_channel_connections_v1 c WHERE c.workspace_id=p_ws AND c.user_id=p_user AND (p_provider IS NULL OR c.provider=p_provider)
 AND private.apsyntra_board_channel_opted_v1(p_ws,p_user,p_board,p_kind,c.provider,c.generation)
 ON CONFLICT(workspace_id,recipient_id,provider,event_key) DO NOTHING;
END $$;
CREATE FUNCTION private.apsyntra_board_channel_on_mention_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b uuid; i uuid; ws uuid; sender uuid; key text;
BEGIN
 IF NOT private.apsyntra_board_channel_ready_v1() THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='wm_board_update_mentions_v1' THEN
  SELECT u.board_id,u.item_id,NEW.author_id INTO b,i,sender FROM public.work_board_item_updates u WHERE u.id=NEW.update_id;
  key:=CASE WHEN NEW.reply_id IS NULL THEN 'update:'||NEW.update_id ELSE 'reply:'||NEW.reply_id END;
  SELECT workspace_id INTO ws FROM public.work_boards WHERE id=b;
  IF sender IS NOT NULL AND sender<>NEW.recipient_id THEN
   PERFORM private.apsyntra_board_channel_enqueue_v1(ws,NEW.recipient_id,b,i,NEW.update_id,NEW.reply_id,NULL,NULL,'mention',key);
  END IF;
 ELSE
  SELECT d.board_id,coalesce(r.author_id,d.author_id) INTO b,sender FROM private.wm_board_discussion_posts_v1 d
  LEFT JOIN private.wm_board_discussion_replies_v1 r ON r.id=NEW.reply_id AND r.post_id=d.id WHERE d.id=NEW.post_id;
  SELECT workspace_id INTO ws FROM public.work_boards WHERE id=b;
  IF sender IS NOT NULL AND sender<>NEW.recipient_id THEN
   PERFORM private.apsyntra_board_channel_enqueue_v1(ws,NEW.recipient_id,b,NULL,NULL,NEW.reply_id,NEW.post_id,NULL,'mention','discussion:'||NEW.post_id||':'||coalesce(NEW.reply_id::text,'post'));
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION private.apsyntra_board_channel_on_update_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.work_board_items%ROWTYPE; ws uuid; r record;
BEGIN
 IF NOT private.apsyntra_board_channel_ready_v1() OR NEW.created_by IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO i FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=NEW.board_id;
 FOR r IN SELECT d.user_id,d.provider,CASE WHEN d.user_id=i.created_by AND d.events->'owned'='true'::jsonb THEN 'owned'
  WHEN d.events->'subscribed'='true'::jsonb AND coalesce(f.subscribed,coalesce(i.created_by=d.user_id,false) OR coalesce(i.assignee_id=d.user_id,false) OR coalesce(bf.subscribed,
   EXISTS(SELECT 1 FROM public.work_board_members bm WHERE bm.board_id=NEW.board_id AND bm.user_id=d.user_id AND NOT EXISTS
    (SELECT 1 FROM private.wm_board_main_grants mg WHERE mg.board_id=bm.board_id AND mg.user_id=bm.user_id)))) THEN 'subscribed' END AS kind
 FROM private.apsyntra_board_channel_connections_v1 d
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f ON f.item_id=i.id AND f.actor_id=d.user_id
 LEFT JOIN private.wm_board_feed_preferences_v1 bf ON bf.board_id=i.board_id AND bf.actor_id=d.user_id
 WHERE d.status='connected' AND d.workspace_id=ws AND d.user_id<>NEW.created_by AND (d.events->'owned'='true'::jsonb OR d.events->'subscribed'='true'::jsonb)
 LOOP
  IF r.kind IS NOT NULL THEN PERFORM private.apsyntra_board_channel_enqueue_v1(ws,r.user_id,NEW.board_id,NEW.item_id,NEW.id,NULL,NULL,NULL,r.kind,'update:'||NEW.id,r.provider); END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE FUNCTION private.apsyntra_board_channel_on_reply_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE; ws uuid; r record;
BEGIN
 IF NOT private.apsyntra_board_channel_ready_v1() THEN RETURN NEW; END IF;
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=NEW.update_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=u.board_id;
 FOR r IN SELECT u.created_by AS recipient,'own_reply'::text AS kind UNION ALL
  SELECT f.recipient,'thread_reply' FROM (SELECT author_id AS recipient FROM private.wm_board_update_replies_v1 WHERE update_id=u.id AND id<>NEW.id
  UNION SELECT actor_id FROM private.wm_board_update_reactions_v1 WHERE update_id=u.id) f WHERE f.recipient IS DISTINCT FROM u.created_by
 LOOP
  IF r.recipient IS NOT NULL AND r.recipient<>NEW.author_id THEN PERFORM private.apsyntra_board_channel_enqueue_v1(ws,r.recipient,u.board_id,u.item_id,u.id,NEW.id,NULL,NULL,r.kind,'reply:'||NEW.id); END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE FUNCTION private.apsyntra_board_channel_on_assignment_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid; actor uuid:=auth.uid();
BEGIN
 IF NOT private.apsyntra_board_channel_ready_v1() OR NEW.assignee_id IS NULL OR actor IS NULL OR actor=NEW.assignee_id THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF NEW.assignee_id IS NOT DISTINCT FROM OLD.assignee_id THEN RETURN NEW; END IF; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=NEW.board_id;
 PERFORM private.apsyntra_board_channel_enqueue_v1(ws,NEW.assignee_id,NEW.board_id,NEW.id,NULL,NULL,NULL,NULL,'assigned','assignment:'||NEW.id||':'||gen_random_uuid());
 RETURN NEW;
END $$;
CREATE FUNCTION private.apsyntra_board_channel_on_reminder_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.kind='reminder' AND NEW.status='delivered' AND OLD.status IS DISTINCT FROM 'delivered' THEN
  PERFORM private.apsyntra_board_channel_enqueue_v1(NEW.workspace_id,NEW.actor_id,NEW.board_id,NEW.item_id,NEW.target_update_id,NULL,NULL,NEW.id,'reminder','reminder:'||NEW.id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER apsyntra_board_channel_mention_v1 AFTER INSERT ON private.wm_board_update_mentions_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_on_mention_v1();
CREATE TRIGGER apsyntra_board_channel_discussion_mention_v1 AFTER INSERT ON private.wm_board_discussion_mentions_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_on_mention_v1();
CREATE TRIGGER apsyntra_board_channel_update_v1 AFTER INSERT ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_on_update_v1();
CREATE TRIGGER apsyntra_board_channel_reply_v1 AFTER INSERT ON private.wm_board_update_replies_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_on_reply_v1();
CREATE TRIGGER apsyntra_board_channel_assignment_v1 AFTER INSERT OR UPDATE OF assignee_id ON public.work_board_items FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_on_assignment_v1();
CREATE TRIGGER apsyntra_board_channel_reminder_v1 AFTER UPDATE OF status ON private.wm_board_update_schedules_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_channel_on_reminder_v1();


CREATE TABLE private.apsyntra_board_channel_worker_sessions_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 challenge text UNIQUE,
 session_token text UNIQUE,
 expires_at timestamptz NOT NULL,
 CHECK ((challenge IS NULL) <> (session_token IS NULL))
);
ALTER TABLE private.apsyntra_board_channel_worker_sessions_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_channel_worker_sessions_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.apsyntra_board_channel_issue_challenge_v1() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_challenge text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
BEGIN
 DELETE FROM private.apsyntra_board_channel_worker_sessions_v1 WHERE expires_at<=clock_timestamp();
 INSERT INTO private.apsyntra_board_channel_worker_sessions_v1(challenge,expires_at) VALUES(v_challenge,clock_timestamp()+interval '55 seconds');
 RETURN v_challenge;
END $$;
CREATE FUNCTION public.apsyntra_board_channel_worker_exchange_v1(p_token text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_session text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); v_result text;
BEGIN
 IF p_token IS NULL OR length(p_token)<>64 THEN RETURN NULL; END IF;
 UPDATE private.apsyntra_board_channel_worker_sessions_v1
 SET challenge=NULL,session_token=v_session,expires_at=clock_timestamp()+interval '2 minutes'
 WHERE challenge=p_token AND expires_at>clock_timestamp()
 RETURNING session_token INTO v_result;
 RETURN v_result;
END $$;
CREATE FUNCTION private.apsyntra_board_channel_worker_authorized_v1(p_token text) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT length(p_token)=64 AND EXISTS(SELECT 1 FROM private.apsyntra_board_channel_worker_sessions_v1 s WHERE s.session_token=p_token AND s.expires_at>clock_timestamp())
$$;
REVOKE ALL ON FUNCTION private.apsyntra_board_channel_issue_challenge_v1(),private.apsyntra_board_channel_worker_authorized_v1(text),public.apsyntra_board_channel_worker_exchange_v1(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_channel_worker_exchange_v1(text) TO service_role;

CREATE FUNCTION private.apsyntra_board_channel_event_live_v1(q private.apsyntra_board_channel_queue_v1) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT private.apsyntra_board_channel_opted_v1(q.workspace_id,q.recipient_id,q.board_id,q.kind,q.provider,q.generation)
 AND private.apsyntra_board_email_scope_v1(q.workspace_id,q.recipient_id,q.board_id,q.item_id,q.update_id,q.discussion_id)
 AND (q.discussion_id IS NULL OR q.reply_id IS NULL OR EXISTS(SELECT 1 FROM private.wm_board_discussion_replies_v1 r WHERE r.id=q.reply_id AND r.post_id=q.discussion_id))
 AND (q.discussion_id IS NOT NULL OR q.reply_id IS NULL OR EXISTS(SELECT 1 FROM private.wm_board_update_replies_v1 r WHERE r.id=q.reply_id AND r.update_id=q.update_id))
 AND (q.kind<>'mention' OR CASE WHEN q.discussion_id IS NOT NULL THEN EXISTS(SELECT 1 FROM private.wm_board_discussion_mentions_v1 m WHERE m.post_id=q.discussion_id AND m.reply_id IS NOT DISTINCT FROM q.reply_id AND m.recipient_id=q.recipient_id)
 ELSE EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m WHERE m.update_id=q.update_id AND m.reply_id IS NOT DISTINCT FROM q.reply_id AND m.recipient_id=q.recipient_id) END)
 AND (q.kind<>'assigned' OR EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=q.item_id AND i.board_id=q.board_id AND i.assignee_id=q.recipient_id))
 AND (q.kind<>'reminder' OR EXISTS(SELECT 1 FROM private.wm_board_update_schedules_v1 s WHERE s.id=q.schedule_id AND s.actor_id=q.recipient_id AND s.kind='reminder' AND s.status='delivered'))
$$;
CREATE FUNCTION public.apsyntra_board_channel_worker_heartbeat_v1(p_token text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.apsyntra_board_channel_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 UPDATE private.apsyntra_board_channel_worker_state_v1 SET ready=true,checked_at=clock_timestamp() WHERE singleton;
 UPDATE private.apsyntra_board_channel_queue_v1 SET status='uncertain',finished_at=clock_timestamp(),lease_id=NULL,lease_until=NULL WHERE status='claimed' AND lease_until<clock_timestamp();
 UPDATE private.apsyntra_board_channel_queue_v1 SET status='cancelled',finished_at=clock_timestamp() WHERE status='pending' AND created_at<clock_timestamp()-interval '24 hours';
 UPDATE private.apsyntra_board_channel_connections_v1 c SET status='error',revision=revision+1,updated_at=clock_timestamp()
 WHERE c.status='pending' AND EXISTS(SELECT 1 FROM private.apsyntra_board_channel_queue_v1 q WHERE q.generation=c.generation AND q.kind='test' AND q.status IN ('failed','uncertain','cancelled'));
 DELETE FROM private.apsyntra_board_channel_queue_v1 WHERE finished_at<clock_timestamp()-interval '30 days';
 RETURN true;
END $$;
CREATE FUNCTION public.apsyntra_board_channel_worker_claim_v1(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q private.apsyntra_board_channel_queue_v1%ROWTYPE; endpoint text; lease uuid;
BEGIN
 IF private.apsyntra_board_channel_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 IF NOT private.apsyntra_board_channel_ready_v1() THEN RETURN NULL; END IF;
 FOR j IN 1..25 LOOP
  SELECT * INTO q FROM private.apsyntra_board_channel_queue_v1 WHERE status='pending' AND next_attempt_at<=clock_timestamp() ORDER BY next_attempt_at,id FOR UPDATE SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  endpoint:=NULL;
  IF q.created_at>=clock_timestamp()-interval '24 hours' AND q.attempts<5 AND EXISTS(
   SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id AND p.status='active'
   JOIN public.workspace_members w ON w.user_id=u.id AND w.workspace_id=q.workspace_id AND w.active
   WHERE u.id=q.recipient_id AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<clock_timestamp()))
   AND (q.kind='test' OR private.apsyntra_board_channel_event_live_v1(q) IS TRUE) THEN
   SELECT s.decrypted_secret INTO endpoint FROM private.apsyntra_board_channel_connections_v1 c JOIN vault.decrypted_secrets s ON s.id=c.secret_id
   WHERE c.workspace_id=q.workspace_id AND c.user_id=q.recipient_id AND c.provider=q.provider AND c.generation=q.generation
   AND c.status=CASE WHEN q.kind='test' THEN 'pending' ELSE 'connected' END;
  END IF;
  IF NOT private.apsyntra_board_channel_url_v1(q.provider,endpoint) THEN
   UPDATE private.apsyntra_board_channel_queue_v1 SET status='cancelled',finished_at=clock_timestamp() WHERE id=q.id; CONTINUE;
  END IF;
  lease:=gen_random_uuid();
  UPDATE private.apsyntra_board_channel_queue_v1 SET status='claimed',attempts=attempts+1,lease_id=lease,lease_until=clock_timestamp()+interval '5 minutes' WHERE id=q.id;
  RETURN jsonb_build_object('id',q.id,'lease',lease,'provider',q.provider,'webhook',endpoint,'kind',q.kind);
 END LOOP;
 RETURN NULL;
END $$;
CREATE FUNCTION public.apsyntra_board_channel_worker_finish_v1(p_token text,p_id uuid,p_lease uuid,p_outcome text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q private.apsyntra_board_channel_queue_v1%ROWTYPE;
BEGIN
 IF private.apsyntra_board_channel_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 IF p_outcome IS NULL OR p_outcome NOT IN ('submitted','retry','failed','uncertain','revoked') THEN RAISE EXCEPTION 'Invalid delivery outcome' USING ERRCODE='22023'; END IF;
 SELECT * INTO q FROM private.apsyntra_board_channel_queue_v1 WHERE id=p_id AND status='claimed' AND lease_id=p_lease AND lease_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_outcome='retry' AND q.attempts<5 AND q.created_at>clock_timestamp()-interval '24 hours' THEN
  UPDATE private.apsyntra_board_channel_queue_v1 SET status='pending',next_attempt_at=clock_timestamp()+make_interval(mins=>power(2,q.attempts)::integer),lease_id=NULL,lease_until=NULL WHERE id=p_id;
 ELSE
  UPDATE private.apsyntra_board_channel_queue_v1 SET status=CASE WHEN p_outcome IN ('retry','revoked') THEN 'failed' ELSE p_outcome END,finished_at=clock_timestamp(),lease_id=NULL,lease_until=NULL WHERE id=p_id;
  IF q.kind='test' OR p_outcome='revoked' THEN
   UPDATE private.apsyntra_board_channel_connections_v1 SET status=CASE WHEN q.kind='test' AND p_outcome='submitted' THEN 'connected' ELSE 'error' END,
    tested_at=clock_timestamp(),revision=revision+1,updated_at=clock_timestamp()
   WHERE workspace_id=q.workspace_id AND user_id=q.recipient_id AND provider=q.provider AND generation=q.generation
   AND status=CASE WHEN q.kind='test' THEN 'pending' ELSE 'connected' END;
  END IF;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_board_channel_worker_heartbeat_v1(text),public.apsyntra_board_channel_worker_claim_v1(text),public.apsyntra_board_channel_worker_finish_v1(text,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_channel_worker_heartbeat_v1(text),public.apsyntra_board_channel_worker_claim_v1(text),public.apsyntra_board_channel_worker_finish_v1(text,uuid,uuid,text) TO service_role;
REVOKE ALL ON FUNCTION private.apsyntra_board_channel_ready_v1(),private.apsyntra_board_channel_off_v1(),private.apsyntra_board_channel_url_v1(text,text),private.apsyntra_board_channel_remove_secret_v1(),private.apsyntra_board_channel_opted_v1(uuid,uuid,uuid,text,text,uuid),private.apsyntra_board_channel_enqueue_v1(uuid,uuid,uuid,uuid,bigint,uuid,bigint,uuid,text,text,text),private.apsyntra_board_channel_on_mention_v1(),private.apsyntra_board_channel_on_update_v1(),private.apsyntra_board_channel_on_reply_v1(),private.apsyntra_board_channel_on_assignment_v1(),private.apsyntra_board_channel_on_reminder_v1(),private.apsyntra_board_channel_event_live_v1(private.apsyntra_board_channel_queue_v1) FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
