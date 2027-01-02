-- CP-BOARD-PROFILE-NOTIFICATIONS-20: independent opt-in email channel.
-- No historical backfill; no Auth settings changes. Install worker/scheduler separately.
BEGIN;
CREATE TABLE IF NOT EXISTS private.apsyntra_board_email_preferences_v1 (
 workspace_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 events jsonb NOT NULL DEFAULT '{"mention":false,"owned":false,"subscribed":false,"own_reply":false,"thread_reply":false,"assigned":false,"reminder":false}'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS private.apsyntra_board_email_worker_state_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 ready boolean NOT NULL DEFAULT false, checked_at timestamptz NOT NULL DEFAULT '-infinity'
);
INSERT INTO private.apsyntra_board_email_worker_state_v1(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS private.apsyntra_board_email_queue_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL,
 recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, board_id uuid NOT NULL,
 item_id uuid, update_id bigint, reply_id uuid, discussion_id bigint, schedule_id uuid,
 kind text NOT NULL CHECK(kind IN ('mention','owned','subscribed','own_reply','thread_reply','assigned','reminder')),
 event_key text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','claimed','submitted','failed','uncertain','cancelled')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 lease_id uuid, lease_until timestamptz, finished_at timestamptz,
 UNIQUE(workspace_id,recipient_id,event_key)
);
CREATE INDEX IF NOT EXISTS apsyntra_board_email_queue_due_v1 ON private.apsyntra_board_email_queue_v1(next_attempt_at,id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS apsyntra_board_email_queue_lease_v1 ON private.apsyntra_board_email_queue_v1(lease_until) WHERE status='claimed';
CREATE INDEX IF NOT EXISTS apsyntra_board_email_queue_finished_v1 ON private.apsyntra_board_email_queue_v1(finished_at) WHERE finished_at IS NOT NULL;
ALTER TABLE private.apsyntra_board_email_preferences_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_board_email_worker_state_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_board_email_queue_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_email_preferences_v1,private.apsyntra_board_email_worker_state_v1,private.apsyntra_board_email_queue_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.apsyntra_board_email_ready_v1() RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT ready AND checked_at>statement_timestamp()-interval '5 minutes' FROM private.apsyntra_board_email_worker_state_v1 WHERE singleton),false)
$$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_email_preferences_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_email_preferences_v1%ROWTYPE;
BEGIN
 SELECT * INTO r FROM private.apsyntra_board_email_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=actor;
 RETURN jsonb_build_object('contract','apsyntra-own-board-email-preferences-v1','actorId',actor,'workspaceId',p_workspace_id,
  'revision',coalesce(r.revision,0),'events',coalesce(r.events,'{"mention":false,"owned":false,"subscribed":false,"own_reply":false,"thread_reply":false,"assigned":false,"reminder":false}'::jsonb),
  'deliveryReady',private.apsyntra_board_email_ready_v1());
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_email_preferences_set_v1(p_workspace_id uuid,p_expected_revision bigint,p_events jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); rev bigint;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740990 OR jsonb_typeof(p_events) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid email preferences' USING ERRCODE='22023';
 END IF;
 IF (SELECT count(*) FROM jsonb_each(p_events))<>7 OR EXISTS(SELECT 1 FROM jsonb_each(p_events) e WHERE e.key NOT IN ('mention','owned','subscribed','own_reply','thread_reply','assigned','reminder') OR jsonb_typeof(e.value)<>'boolean') THEN
  RAISE EXCEPTION 'Invalid email preferences' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.profiles WHERE id=actor AND status='active' FOR UPDATE;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT revision INTO rev FROM private.apsyntra_board_email_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=actor;
 IF p_expected_revision IS DISTINCT FROM coalesce(rev,0) THEN RAISE EXCEPTION 'Email preferences changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
 INSERT INTO private.apsyntra_board_email_preferences_v1(workspace_id,user_id,revision,events)
 VALUES(p_workspace_id,actor,1,p_events)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET events=EXCLUDED.events,revision=apsyntra_board_email_preferences_v1.revision+1,updated_at=clock_timestamp();
 RETURN public.apsyntra_own_board_email_preferences_v1(p_workspace_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_email_preferences_v1(uuid),public.apsyntra_own_board_email_preferences_set_v1(uuid,bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_email_preferences_v1(uuid),public.apsyntra_own_board_email_preferences_set_v1(uuid,bigint,jsonb) TO authenticated;

-- Use the existing explicit-recipient scheduled-access guard for item events.
-- Discussion mentions use the same ordinary-board exclusions with an explicit
-- active member or platform/workspace admin (no signed-actor impersonation).
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_discussion_access_v1(p_user uuid,p_ws uuid,p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.workspace_members w ON w.user_id=p.id AND w.workspace_id=p_ws AND w.active IS TRUE
 JOIN public.work_boards b ON b.id=p_board AND b.workspace_id=w.workspace_id
 LEFT JOIN public.work_board_members m ON m.board_id=b.id AND m.user_id=p.id
 WHERE p.id=p_user AND p.status='active' AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
 AND NOT private.wm_board_is_protected(b.id) AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
 AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99')
 AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs')
 AND (public.is_platform_admin(p.id) OR m.role IN ('owner','editor','viewer') OR (private.wm_is_workspace_board_admin(p.id,p_ws) IS TRUE AND private.wm_board_shared_rules_v1(b.id))))
$$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_opted_v1(p_ws uuid,p_user uuid,p_board uuid,p_kind text) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.apsyntra_board_email_preferences_v1 p WHERE p.workspace_id=p_ws AND p.user_id=p_user AND p.events->p_kind='true'::jsonb)
 AND (p_kind='reminder' OR NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes m WHERE m.workspace_id=p_ws AND m.user_id=p_user AND m.board_id=p_board))
$$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_scope_v1(p_ws uuid,p_user uuid,p_board uuid,p_item uuid,p_update bigint,p_discussion bigint) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN p_discussion IS NOT NULL THEN
  private.apsyntra_board_email_discussion_access_v1(p_user,p_ws,p_board) AND EXISTS(SELECT 1 FROM private.wm_board_discussion_posts_v1 d WHERE d.id=p_discussion AND d.board_id=p_board)
 ELSE private.wm_board_scheduled_actor_access_v1(p_user,p_ws,p_board,p_item,p_update,'view') END
$$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_enqueue_v1(p_ws uuid,p_user uuid,p_board uuid,p_item uuid,p_update bigint,p_reply uuid,p_discussion bigint,p_schedule uuid,p_kind text,p_key text) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF p_ws IS NULL OR p_user IS NULL OR NOT private.apsyntra_board_email_ready_v1()
 OR private.apsyntra_board_email_opted_v1(p_ws,p_user,p_board,p_kind) IS NOT TRUE
 OR private.apsyntra_board_email_scope_v1(p_ws,p_user,p_board,p_item,p_update,p_discussion) IS NOT TRUE THEN RETURN; END IF;
 INSERT INTO private.apsyntra_board_email_queue_v1(workspace_id,recipient_id,board_id,item_id,update_id,reply_id,discussion_id,schedule_id,kind,event_key)
 VALUES(p_ws,p_user,p_board,p_item,p_update,p_reply,p_discussion,p_schedule,p_kind,p_key)
 ON CONFLICT(workspace_id,recipient_id,event_key) DO NOTHING;
END $$;
-- These capture triggers are independent of in-app opt-ins, and do not modify
-- existing activity receipts or recreate historical mail.
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_on_mention_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b uuid; i uuid; ws uuid; sender uuid; key text;
BEGIN
 IF NOT private.apsyntra_board_email_ready_v1() THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='wm_board_update_mentions_v1' THEN
  SELECT u.board_id,u.item_id,NEW.author_id INTO b,i,sender FROM public.work_board_item_updates u WHERE u.id=NEW.update_id;
  key:=CASE WHEN NEW.reply_id IS NULL THEN 'update:'||NEW.update_id ELSE 'reply:'||NEW.reply_id END;
  SELECT workspace_id INTO ws FROM public.work_boards WHERE id=b;
  IF sender IS NOT NULL AND sender<>NEW.recipient_id THEN
   PERFORM private.apsyntra_board_email_enqueue_v1(ws,NEW.recipient_id,b,i,NEW.update_id,NEW.reply_id,NULL,NULL,'mention',key);
  END IF;
 ELSE
  SELECT d.board_id,coalesce(r.author_id,d.author_id) INTO b,sender FROM private.wm_board_discussion_posts_v1 d
  LEFT JOIN private.wm_board_discussion_replies_v1 r ON r.id=NEW.reply_id AND r.post_id=d.id WHERE d.id=NEW.post_id;
  SELECT workspace_id INTO ws FROM public.work_boards WHERE id=b;
  IF sender IS NOT NULL AND sender<>NEW.recipient_id THEN
   PERFORM private.apsyntra_board_email_enqueue_v1(ws,NEW.recipient_id,b,NULL,NULL,NEW.reply_id,NEW.post_id,NULL,'mention','discussion:'||NEW.post_id||':'||coalesce(NEW.reply_id::text,'post'));
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_on_update_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.work_board_items%ROWTYPE; ws uuid; r record;
BEGIN
 IF NOT private.apsyntra_board_email_ready_v1() OR NEW.created_by IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO i FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=NEW.board_id;
 FOR r IN SELECT d.user_id,CASE WHEN d.user_id=i.created_by AND d.events->'owned'='true'::jsonb THEN 'owned'
  WHEN d.events->'subscribed'='true'::jsonb AND coalesce(f.subscribed,coalesce(i.created_by=d.user_id,false) OR coalesce(i.assignee_id=d.user_id,false) OR coalesce(bf.subscribed,
   EXISTS(SELECT 1 FROM public.work_board_members bm WHERE bm.board_id=NEW.board_id AND bm.user_id=d.user_id AND NOT EXISTS
    (SELECT 1 FROM private.wm_board_main_grants mg WHERE mg.board_id=bm.board_id AND mg.user_id=bm.user_id)))) THEN 'subscribed' END AS kind
 FROM private.apsyntra_board_email_preferences_v1 d
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f ON f.item_id=i.id AND f.actor_id=d.user_id
 LEFT JOIN private.wm_board_feed_preferences_v1 bf ON bf.board_id=i.board_id AND bf.actor_id=d.user_id
 WHERE d.workspace_id=ws AND d.user_id<>NEW.created_by AND (d.events->'owned'='true'::jsonb OR d.events->'subscribed'='true'::jsonb)
 LOOP
  IF r.kind IS NOT NULL THEN PERFORM private.apsyntra_board_email_enqueue_v1(ws,r.user_id,NEW.board_id,NEW.item_id,NEW.id,NULL,NULL,NULL,r.kind,'update:'||NEW.id); END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_on_reply_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE; ws uuid; r record;
BEGIN
 IF NOT private.apsyntra_board_email_ready_v1() THEN RETURN NEW; END IF;
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=NEW.update_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=u.board_id;
 FOR r IN SELECT u.created_by AS recipient,'own_reply'::text AS kind UNION ALL
  SELECT f.recipient,'thread_reply' FROM (SELECT author_id AS recipient FROM private.wm_board_update_replies_v1 WHERE update_id=u.id AND id<>NEW.id
  UNION SELECT actor_id FROM private.wm_board_update_reactions_v1 WHERE update_id=u.id) f WHERE f.recipient IS DISTINCT FROM u.created_by
 LOOP
  IF r.recipient IS NOT NULL AND r.recipient<>NEW.author_id THEN PERFORM private.apsyntra_board_email_enqueue_v1(ws,r.recipient,u.board_id,u.item_id,u.id,NEW.id,NULL,NULL,r.kind,'reply:'||NEW.id); END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_on_assignment_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid; actor uuid:=auth.uid();
BEGIN
 IF NOT private.apsyntra_board_email_ready_v1() OR NEW.assignee_id IS NULL OR actor IS NULL OR actor=NEW.assignee_id THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF NEW.assignee_id IS NOT DISTINCT FROM OLD.assignee_id THEN RETURN NEW; END IF; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=NEW.board_id;
 PERFORM private.apsyntra_board_email_enqueue_v1(ws,NEW.assignee_id,NEW.board_id,NEW.id,NULL,NULL,NULL,NULL,'assigned','assignment:'||NEW.id||':'||gen_random_uuid());
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_on_reminder_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.kind='reminder' AND NEW.status='delivered' AND OLD.status IS DISTINCT FROM 'delivered' THEN
  PERFORM private.apsyntra_board_email_enqueue_v1(NEW.workspace_id,NEW.actor_id,NEW.board_id,NEW.item_id,NEW.target_update_id,NULL,NULL,NEW.id,'reminder','reminder:'||NEW.id);
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER apsyntra_board_email_mention_v1 AFTER INSERT ON private.wm_board_update_mentions_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_email_on_mention_v1();
CREATE OR REPLACE TRIGGER apsyntra_board_email_discussion_mention_v1 AFTER INSERT ON private.wm_board_discussion_mentions_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_email_on_mention_v1();
CREATE OR REPLACE TRIGGER apsyntra_board_email_update_v1 AFTER INSERT ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_email_on_update_v1();
CREATE OR REPLACE TRIGGER apsyntra_board_email_reply_v1 AFTER INSERT ON private.wm_board_update_replies_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_email_on_reply_v1();
CREATE OR REPLACE TRIGGER apsyntra_board_email_assignment_v1 AFTER INSERT OR UPDATE OF assignee_id ON public.work_board_items FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_email_on_assignment_v1();
CREATE OR REPLACE TRIGGER apsyntra_board_email_reminder_v1 AFTER UPDATE OF status ON private.wm_board_update_schedules_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_email_on_reminder_v1();

-- Worker uses a distinct rotatable scheduler token; only service_role may
-- invoke these RPCs. No client may read queue rows, addresses, or token.
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_worker_authorized_v1(p_token text) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT length(p_token)=64 AND EXISTS(SELECT 1 FROM vault.decrypted_secrets s WHERE s.name='apsyntra_board_email_worker_token_v1' AND s.decrypted_secret=p_token)
$$;
CREATE OR REPLACE FUNCTION public.apsyntra_board_email_worker_authorize_v1(p_token text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(private.apsyntra_board_email_worker_authorized_v1(p_token),false)
$$;
CREATE OR REPLACE FUNCTION public.apsyntra_board_email_worker_heartbeat_v1(p_token text,p_ready boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.apsyntra_board_email_worker_authorized_v1(p_token) IS NOT TRUE OR p_ready IS NULL THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 UPDATE private.apsyntra_board_email_worker_state_v1 SET ready=p_ready,checked_at=clock_timestamp() WHERE singleton;
 -- Ambiguous interrupted claims must not be resent. Bound queue retention.
 UPDATE private.apsyntra_board_email_queue_v1 SET status='uncertain',finished_at=clock_timestamp(),lease_id=NULL,lease_until=NULL WHERE status='claimed' AND lease_until<clock_timestamp();
 UPDATE private.apsyntra_board_email_queue_v1 SET status='cancelled',finished_at=clock_timestamp() WHERE status='pending' AND created_at<clock_timestamp()-interval '24 hours';
 DELETE FROM private.apsyntra_board_email_queue_v1 WHERE finished_at<clock_timestamp()-interval '30 days';
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_event_live_v1(q private.apsyntra_board_email_queue_v1) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT private.apsyntra_board_email_opted_v1(q.workspace_id,q.recipient_id,q.board_id,q.kind)
 AND private.apsyntra_board_email_scope_v1(q.workspace_id,q.recipient_id,q.board_id,q.item_id,q.update_id,q.discussion_id)
 AND (q.discussion_id IS NULL OR q.reply_id IS NULL OR EXISTS(SELECT 1 FROM private.wm_board_discussion_replies_v1 r WHERE r.id=q.reply_id AND r.post_id=q.discussion_id))
 AND (q.discussion_id IS NOT NULL OR q.reply_id IS NULL OR EXISTS(SELECT 1 FROM private.wm_board_update_replies_v1 r WHERE r.id=q.reply_id AND r.update_id=q.update_id))
 AND (q.kind<>'mention' OR CASE WHEN q.discussion_id IS NOT NULL THEN EXISTS(SELECT 1 FROM private.wm_board_discussion_mentions_v1 m WHERE m.post_id=q.discussion_id AND m.reply_id IS NOT DISTINCT FROM q.reply_id AND m.recipient_id=q.recipient_id)
 ELSE EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m WHERE m.update_id=q.update_id AND m.reply_id IS NOT DISTINCT FROM q.reply_id AND m.recipient_id=q.recipient_id) END)
 AND (q.kind<>'assigned' OR EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=q.item_id AND i.board_id=q.board_id AND i.assignee_id=q.recipient_id))
 AND (q.kind<>'reminder' OR EXISTS(SELECT 1 FROM private.wm_board_update_schedules_v1 s WHERE s.id=q.schedule_id AND s.actor_id=q.recipient_id AND s.kind='reminder' AND s.status='delivered'))
$$;
CREATE OR REPLACE FUNCTION public.apsyntra_board_email_worker_claim_v1(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q private.apsyntra_board_email_queue_v1%ROWTYPE; address text; lease uuid;
BEGIN
 IF private.apsyntra_board_email_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 IF NOT private.apsyntra_board_email_ready_v1() THEN RETURN NULL; END IF;
 -- Bounded scanning, row locking prevents concurrent claims.
 FOR j IN 1..25 LOOP
  SELECT * INTO q FROM private.apsyntra_board_email_queue_v1 WHERE status='pending' AND next_attempt_at<=clock_timestamp() ORDER BY next_attempt_at,id FOR UPDATE SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  address:=NULL;
  IF q.created_at>=clock_timestamp()-interval '24 hours' AND q.attempts<5 AND private.apsyntra_board_email_event_live_v1(q) IS TRUE THEN
   SELECT u.email INTO address FROM auth.users u WHERE u.id=q.recipient_id AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<clock_timestamp());
  END IF;
  IF address IS NULL OR length(address)>254 OR address !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$' THEN
   UPDATE private.apsyntra_board_email_queue_v1 SET status='cancelled',finished_at=clock_timestamp() WHERE id=q.id; CONTINUE;
  END IF;
  lease:=gen_random_uuid();
  UPDATE private.apsyntra_board_email_queue_v1 SET status='claimed',attempts=attempts+1,lease_id=lease,lease_until=clock_timestamp()+interval '5 minutes' WHERE id=q.id;
  RETURN jsonb_build_object('id',q.id,'lease',lease,'to',address,'kind',q.kind,'boardId',q.board_id,'itemId',coalesce(q.item_id,q.board_id),'updateId',coalesce(q.update_id,q.discussion_id)::text);
 END LOOP;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_board_email_worker_finish_v1(p_token text,p_id uuid,p_lease uuid,p_outcome text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q private.apsyntra_board_email_queue_v1%ROWTYPE;
BEGIN
 IF private.apsyntra_board_email_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 IF p_outcome IS NULL OR p_outcome NOT IN ('submitted','retry','failed','uncertain') THEN RAISE EXCEPTION 'Invalid delivery outcome' USING ERRCODE='22023'; END IF;
 SELECT * INTO q FROM private.apsyntra_board_email_queue_v1 WHERE id=p_id AND status='claimed' AND lease_id=p_lease AND lease_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_outcome='retry' AND q.attempts<5 AND q.created_at>clock_timestamp()-interval '24 hours' THEN
  UPDATE private.apsyntra_board_email_queue_v1 SET status='pending',next_attempt_at=clock_timestamp()+make_interval(mins=>power(2,q.attempts)::integer),lease_id=NULL,lease_until=NULL WHERE id=p_id;
 ELSE
  UPDATE private.apsyntra_board_email_queue_v1 SET status=CASE WHEN p_outcome='retry' THEN 'failed' ELSE p_outcome END,finished_at=clock_timestamp(),lease_id=NULL,lease_until=NULL WHERE id=p_id;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_board_email_worker_authorize_v1(text),public.apsyntra_board_email_worker_heartbeat_v1(text,boolean),public.apsyntra_board_email_worker_claim_v1(text),public.apsyntra_board_email_worker_finish_v1(text,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_email_worker_authorize_v1(text),public.apsyntra_board_email_worker_heartbeat_v1(text,boolean),public.apsyntra_board_email_worker_claim_v1(text),public.apsyntra_board_email_worker_finish_v1(text,uuid,uuid,text) TO service_role;
REVOKE ALL ON FUNCTION private.apsyntra_board_email_ready_v1(),private.apsyntra_board_email_discussion_access_v1(uuid,uuid,uuid),private.apsyntra_board_email_opted_v1(uuid,uuid,uuid,text),private.apsyntra_board_email_scope_v1(uuid,uuid,uuid,uuid,bigint,bigint),private.apsyntra_board_email_enqueue_v1(uuid,uuid,uuid,uuid,bigint,uuid,bigint,uuid,text,text),private.apsyntra_board_email_on_mention_v1(),private.apsyntra_board_email_on_update_v1(),private.apsyntra_board_email_on_reply_v1(),private.apsyntra_board_email_on_assignment_v1(),private.apsyntra_board_email_on_reminder_v1(),private.apsyntra_board_email_worker_authorized_v1(text),private.apsyntra_board_email_event_live_v1(private.apsyntra_board_email_queue_v1) FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
