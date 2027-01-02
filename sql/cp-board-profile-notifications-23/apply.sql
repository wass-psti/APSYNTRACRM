-- CP23: provider-owned OAuth connection flow, preserving CP22 private delivery queue.
BEGIN;
ALTER TABLE private.apsyntra_board_channel_connections_v1 ADD COLUMN transport text NOT NULL DEFAULT 'webhook' CHECK(transport IN ('webhook','slack_oauth','teams_graph')),
 ADD COLUMN destination_label text, ADD COLUMN team_id uuid, ADD COLUMN channel_id text;
ALTER TABLE private.apsyntra_board_channel_connections_v1 DROP CONSTRAINT apsyntra_board_channel_connections_v1_status_check;
ALTER TABLE private.apsyntra_board_channel_connections_v1 ADD CONSTRAINT apsyntra_board_channel_connections_v1_status_check CHECK(status IN ('disconnected','authorized','pending','connected','error'));
CREATE TABLE private.apsyntra_board_oauth_attempts_v1(
 state text PRIMARY KEY CHECK(length(state)=64), workspace_id uuid NOT NULL,user_id uuid NOT NULL,session_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('teams','slack')), revision bigint NOT NULL, generation uuid, purpose text NOT NULL CHECK(purpose IN ('connect','list','select')),
 verifier text, board_id uuid, team_id uuid, channel_id text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '10 minutes', claim_id uuid, completed_at timestamptz
);
ALTER TABLE private.apsyntra_board_oauth_attempts_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_oauth_attempts_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX apsyntra_board_oauth_attempts_scope_v1 ON private.apsyntra_board_oauth_attempts_v1(workspace_id,user_id,provider,created_at DESC);

-- The provider registrations are created once by the organization's administrator.
-- Only the client ID may reach the browser inside the fixed authorization URL.
CREATE FUNCTION private.apsyntra_board_oauth_config_v1(p_provider text) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN (p_provider='teams' AND client_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' OR p_provider='slack' AND client_id ~ '^[0-9]+[.][0-9]+$')
 AND length(client_secret) BETWEEN 8 AND 4096 THEN jsonb_build_object('clientId',client_id,'clientSecret',client_secret) ELSE NULL END
 FROM (SELECT max(decrypted_secret) FILTER(WHERE name='apsyntra_board_oauth_'||p_provider||'_client_id') AS client_id,
 max(decrypted_secret) FILTER(WHERE name='apsyntra_board_oauth_'||p_provider||'_client_secret') AS client_secret
 FROM vault.decrypted_secrets WHERE p_provider IN ('teams','slack') AND name IN ('apsyntra_board_oauth_'||p_provider||'_client_id','apsyntra_board_oauth_'||p_provider||'_client_secret')) s
$$;
CREATE FUNCTION private.apsyntra_board_oauth_scope_live_v1(p_actor uuid,p_workspace uuid,p_session uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id JOIN public.profiles p ON p.id=u.id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=u.id AND w.workspace_id=p_workspace AND w.active
 WHERE s.id=p_session AND s.user_id=p_actor AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<statement_timestamp()))
$$;
CREATE FUNCTION private.apsyntra_board_oauth_token_valid_v1(p_credential jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_typeof(p_credential)='object' AND length(p_credential->>'accessToken') BETWEEN 16 AND 20000 AND length(p_credential->>'refreshToken') BETWEEN 16 AND 20000
 AND (p_credential->>'expiresAt') ~ '^[0-9]{10,15}$' AND jsonb_typeof(p_credential->'expiresAt')='number',false)
$$;
CREATE FUNCTION private.apsyntra_board_oauth_channel_id_v1(p_id text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(length(p_id) BETWEEN 5 AND 300 AND p_id ~ '^19:[A-Za-z0-9_.-]+@thread[.][A-Za-z0-9_.-]+$',false)
$$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_channels_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); providers jsonb;
BEGIN
 SELECT jsonb_object_agg(p.provider,jsonb_build_object('status',coalesce(c.status,'disconnected'),'revision',coalesce(c.revision,0),
  'events',coalesce(c.events,private.apsyntra_board_channel_off_v1()),'testedAt',c.tested_at,'transport',coalesce(c.transport,'webhook'),
  'destination',c.destination_label,'oauthReady',private.apsyntra_board_oauth_config_v1(p.provider) IS NOT NULL))
 INTO providers FROM (VALUES('teams'),('slack')) p(provider)
 LEFT JOIN private.apsyntra_board_channel_connections_v1 c ON c.provider=p.provider AND c.workspace_id=p_workspace_id AND c.user_id=actor;
 RETURN jsonb_build_object('contract','apsyntra-own-board-channels-v1','actorId',actor,'workspaceId',p_workspace_id,
  'deliveryReady',private.apsyntra_board_channel_ready_v1(),'providers',providers);
END $$;
-- OAuth start requires the same actor and workspace guard as profile settings. No secrets are returned.
CREATE FUNCTION public.apsyntra_own_board_channel_oauth_begin_v1(p_workspace_id uuid,p_provider text,p_expected_revision bigint,p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); sess uuid:=private.ws01_signed_actor_session();
 c private.apsyntra_board_channel_connections_v1%ROWTYPE; cfg jsonb; st text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 verifier text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); challenge text; client_id text; url text;
 callback constant text:='https%3A%2F%2Fjtlusodorfnyzgyuewkz.supabase.co%2Ffunctions%2Fv1%2Fapsyntra-board-channel-oauth%2F';
BEGIN
 IF p_provider IS NULL OR p_provider NOT IN ('teams','slack') OR p_expected_revision IS NULL THEN RAISE EXCEPTION 'Invalid provider' USING ERRCODE='22023'; END IF;
 IF NOT private.apsyntra_board_oauth_scope_live_v1(actor,p_workspace_id,sess) THEN RAISE EXCEPTION 'Session unavailable' USING ERRCODE='42501'; END IF;
 cfg:=private.apsyntra_board_oauth_config_v1(p_provider);client_id:=cfg->>'clientId';
 IF client_id IS NULL THEN RAISE EXCEPTION 'OAuth application has not been configured by your administrator' USING ERRCODE='PT503'; END IF;
 IF NOT private.apsyntra_board_channel_ready_v1() THEN RAISE EXCEPTION 'Channel delivery is temporarily unavailable' USING ERRCODE='PT503'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=actor FOR UPDATE;
 SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider FOR UPDATE;
 IF p_expected_revision IS DISTINCT FROM coalesce(c.revision,0) THEN RAISE EXCEPTION 'Connection changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
 -- Superseding a start invalidates any unfinished callback.
 DELETE FROM private.apsyntra_board_oauth_attempts_v1 WHERE expires_at<clock_timestamp() OR (workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider AND purpose='connect');
 INSERT INTO private.apsyntra_board_oauth_attempts_v1(state,workspace_id,user_id,session_id,provider,revision,generation,purpose,verifier,board_id)
 VALUES(st,p_workspace_id,actor,sess,p_provider,p_expected_revision,c.generation,'connect',CASE WHEN p_provider='teams' THEN verifier END,p_board_id);
 IF p_provider='teams' THEN
  challenge:=rtrim(translate(encode(extensions.digest(verifier,'sha256'),'base64'),'+/','-_'),'=');
  url:='https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize?client_id='||client_id||'&response_type=code&response_mode=query&prompt=select_account&redirect_uri='||callback||'teams&scope=offline_access%20https%3A%2F%2Fgraph.microsoft.com%2FTeam.ReadBasic.All%20https%3A%2F%2Fgraph.microsoft.com%2FChannel.ReadBasic.All%20https%3A%2F%2Fgraph.microsoft.com%2FChannelMessage.Send&state='||st||'&code_challenge='||challenge||'&code_challenge_method=S256';
 ELSE
  url:='https://slack.com/oauth/v2/authorize?client_id='||client_id||'&scope=incoming-webhook&redirect_uri='||callback||'slack&state='||st;
 END IF;
 RETURN jsonb_build_object('contract','apsyntra-board-channel-oauth-begin-v1','provider',p_provider,'authorizeUrl',url);
END $$;
CREATE FUNCTION public.apsyntra_own_board_channel_target_ticket_v1(p_workspace_id uuid,p_expected_revision bigint,p_action text,p_team_id uuid,p_channel_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); sess uuid:=private.ws01_signed_actor_session();
 c private.apsyntra_board_channel_connections_v1%ROWTYPE; st text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('list','select') OR p_expected_revision IS NULL OR (p_action='select' AND (p_team_id IS NULL OR NOT private.apsyntra_board_oauth_channel_id_v1(p_channel_id))) OR (p_action='list' AND p_channel_id IS NOT NULL) THEN RAISE EXCEPTION 'Invalid destination request' USING ERRCODE='22023'; END IF;
 IF NOT private.apsyntra_board_oauth_scope_live_v1(actor,p_workspace_id,sess) THEN RAISE EXCEPTION 'Session unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=actor FOR UPDATE;
 SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=p_workspace_id AND user_id=actor AND provider='teams' FOR UPDATE;
 IF c.status IS DISTINCT FROM 'authorized' OR c.transport IS DISTINCT FROM 'teams_graph' OR c.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Authorize Microsoft Teams first or refresh your connection' USING ERRCODE='PT409'; END IF;
 DELETE FROM private.apsyntra_board_oauth_attempts_v1 WHERE expires_at<clock_timestamp() OR (workspace_id=p_workspace_id AND user_id=actor AND provider='teams' AND purpose IN ('list','select'));
 INSERT INTO private.apsyntra_board_oauth_attempts_v1(state,workspace_id,user_id,session_id,provider,revision,generation,purpose,team_id,channel_id,expires_at)
 VALUES(st,p_workspace_id,actor,sess,'teams',c.revision,c.generation,p_action,p_team_id,p_channel_id,clock_timestamp()+interval '90 seconds');
 RETURN jsonb_build_object('contract','apsyntra-board-channel-target-ticket-v1','ticket',st);
END $$;
-- Service-only exchange. State is one-use, fixed-provider, and bound to a still-live signed CRM session.
CREATE FUNCTION public.apsyntra_board_channel_oauth_claim_v1(p_state text,p_provider text,p_purpose text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a private.apsyntra_board_oauth_attempts_v1%ROWTYPE; c private.apsyntra_board_channel_connections_v1%ROWTYPE; cfg jsonb; credential text;
BEGIN
 IF p_state IS NULL OR p_state !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO a FROM private.apsyntra_board_oauth_attempts_v1 WHERE state=p_state AND provider=p_provider AND purpose=p_purpose AND claim_id IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR NOT private.apsyntra_board_oauth_scope_live_v1(a.user_id,a.workspace_id,a.session_id) THEN RETURN NULL; END IF;
 cfg:=private.apsyntra_board_oauth_config_v1(a.provider);IF cfg IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=a.workspace_id AND user_id=a.user_id AND provider=a.provider;
 IF coalesce(c.revision,0)<>a.revision OR c.generation IS DISTINCT FROM a.generation THEN RETURN NULL; END IF;
 IF a.purpose<>'connect' THEN
  IF c.status<>'authorized' OR c.transport<>'teams_graph' THEN RETURN NULL; END IF;
  SELECT decrypted_secret INTO credential FROM vault.decrypted_secrets WHERE id=c.secret_id;
  IF NOT private.apsyntra_board_oauth_token_valid_v1(credential::jsonb) THEN RETURN NULL; END IF;
 END IF;
 UPDATE private.apsyntra_board_oauth_attempts_v1 SET claim_id=gen_random_uuid() WHERE state=p_state RETURNING * INTO a;
 RETURN jsonb_build_object('claimId',a.claim_id,'provider',a.provider,'purpose',a.purpose,'config',cfg,'verifier',a.verifier,'boardId',a.board_id,
 'credential',credential,'teamId',a.team_id,'channelId',a.channel_id);
END $$;
-- Write only server-validated provider output; recheck revision and live signed session at commit.
CREATE FUNCTION public.apsyntra_board_channel_oauth_complete_v1(p_claim_id uuid,p_credential text,p_label text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a private.apsyntra_board_oauth_attempts_v1%ROWTYPE; c private.apsyntra_board_channel_connections_v1%ROWTYPE;
 gen uuid:=gen_random_uuid(); sid uuid; new_status text; mode text; next_events jsonb;
BEGIN
 SELECT * INTO a FROM private.apsyntra_board_oauth_attempts_v1 WHERE claim_id=p_claim_id AND completed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR NOT private.apsyntra_board_oauth_scope_live_v1(a.user_id,a.workspace_id,a.session_id) THEN RETURN false; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a.user_id FOR UPDATE;
 IF NOT private.apsyntra_board_oauth_scope_live_v1(a.user_id,a.workspace_id,a.session_id) THEN RETURN false; END IF;
 SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=a.workspace_id AND user_id=a.user_id AND provider=a.provider FOR UPDATE;
 IF coalesce(c.revision,0)<>a.revision OR c.generation IS DISTINCT FROM a.generation THEN RETURN false; END IF;
 IF a.provider='teams' THEN
  IF NOT private.apsyntra_board_oauth_token_valid_v1(p_credential::jsonb) THEN RETURN false; END IF;
  mode:='teams_graph';
 ELSE
  IF a.purpose<>'connect' OR NOT private.apsyntra_board_channel_url_v1('slack',p_credential) THEN RETURN false; END IF;
  mode:='slack_oauth';
 END IF;
 IF a.purpose IN ('list','select') AND (c.status<>'authorized' OR c.transport<>'teams_graph') THEN RETURN false; END IF;
 IF a.purpose='select' AND (a.team_id IS NULL OR NOT private.apsyntra_board_oauth_channel_id_v1(a.channel_id) OR p_label IS NULL OR length(p_label) NOT BETWEEN 1 AND 300 OR NOT private.apsyntra_board_channel_ready_v1()) THEN RETURN false; END IF;
 IF a.purpose='connect' AND a.provider='slack' AND (p_label IS NULL OR length(p_label) NOT BETWEEN 1 AND 300 OR NOT private.apsyntra_board_channel_ready_v1()) THEN RETURN false; END IF;
 BEGIN
  sid:=vault.create_secret(p_credential,'apsyntra_board_channel_'||gen,'APSYNTRA Boards OAuth credential');
 EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Could not store provider credential securely'; END;
 IF a.purpose='list' THEN
  -- Credential refresh does not alter the user's connection revision or delivery generation.
  UPDATE private.apsyntra_board_channel_connections_v1 SET secret_id=sid WHERE workspace_id=a.workspace_id AND user_id=a.user_id AND provider=a.provider;
 ELSE
  new_status:=CASE WHEN a.provider='teams' AND a.purpose='connect' THEN 'authorized' ELSE 'pending' END;
  next_events:=coalesce(c.events,private.apsyntra_board_channel_off_v1());
  INSERT INTO private.apsyntra_board_channel_connections_v1(workspace_id,user_id,provider,revision,generation,secret_id,status,events,transport,destination_label,team_id,channel_id)
  VALUES(a.workspace_id,a.user_id,a.provider,1,gen,sid,new_status,next_events,mode,CASE WHEN new_status='pending' THEN p_label END,a.team_id,a.channel_id)
  ON CONFLICT(workspace_id,user_id,provider) DO UPDATE SET revision=apsyntra_board_channel_connections_v1.revision+1,generation=gen,secret_id=sid,status=new_status,events=next_events,transport=mode,destination_label=CASE WHEN new_status='pending' THEN p_label END,team_id=a.team_id,channel_id=a.channel_id,updated_at=clock_timestamp(),tested_at=NULL;
  IF new_status='pending' THEN
   INSERT INTO private.apsyntra_board_channel_queue_v1(workspace_id,recipient_id,provider,generation,kind,event_key) VALUES(a.workspace_id,a.user_id,a.provider,gen,'test','test:'||gen);
  END IF;
 END IF;
 UPDATE private.apsyntra_board_oauth_attempts_v1 SET completed_at=clock_timestamp(),verifier=NULL WHERE claim_id=p_claim_id;
 RETURN true;
END $$;
-- A cancelled OAuth attempt cannot be used again; no provider credential is retained.
CREATE FUNCTION public.apsyntra_board_channel_oauth_abort_v1(p_claim_id uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 WITH changed AS(UPDATE private.apsyntra_board_oauth_attempts_v1 SET completed_at=clock_timestamp(),verifier=NULL WHERE claim_id=p_claim_id AND completed_at IS NULL RETURNING 1)
 SELECT EXISTS(SELECT 1 FROM changed)
$$;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_channel_set_v1(p_workspace_id uuid,p_provider text,p_expected_revision bigint,p_action text,p_webhook text,p_events jsonb) RETURNS jsonb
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
  ON CONFLICT(workspace_id,user_id,provider) DO UPDATE SET revision=apsyntra_board_channel_connections_v1.revision+1,generation=gen,secret_id=sid,status='pending',events=p_events,transport='webhook',destination_label=NULL,team_id=NULL,channel_id=NULL,updated_at=clock_timestamp(),tested_at=NULL;
  INSERT INTO private.apsyntra_board_channel_queue_v1(workspace_id,recipient_id,provider,generation,kind,event_key) VALUES(p_workspace_id,actor,p_provider,gen,'test','test:'||gen);
 ELSIF p_action='preferences' THEN
  IF c.status IS DISTINCT FROM 'connected' THEN RAISE EXCEPTION 'First verify the connection' USING ERRCODE='PT409'; END IF;
  UPDATE private.apsyntra_board_channel_connections_v1 SET events=p_events,revision=revision+1,updated_at=clock_timestamp()
   WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider;
 ELSE
  DELETE FROM private.apsyntra_board_oauth_attempts_v1 WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider;
  IF c.status IS DISTINCT FROM 'disconnected' THEN
   UPDATE private.apsyntra_board_channel_connections_v1 SET revision=revision+1,generation=gen,secret_id=NULL,status='disconnected',events=private.apsyntra_board_channel_off_v1(),transport='webhook',destination_label=NULL,team_id=NULL,channel_id=NULL,updated_at=clock_timestamp(),tested_at=NULL
    WHERE workspace_id=p_workspace_id AND user_id=actor AND provider=p_provider;
  END IF;
 END IF;
 RETURN public.apsyntra_own_board_channels_v1(p_workspace_id);
END $$;
-- Existing queue still supports legacy CP22 webhooks and Slack OAuth webhooks.
CREATE OR REPLACE FUNCTION public.apsyntra_board_channel_worker_heartbeat_v1(p_token text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.apsyntra_board_channel_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 UPDATE private.apsyntra_board_channel_worker_state_v1 SET ready=true,checked_at=clock_timestamp() WHERE singleton;
 UPDATE private.apsyntra_board_channel_queue_v1 SET status='uncertain',finished_at=clock_timestamp(),lease_id=NULL,lease_until=NULL WHERE status='claimed' AND lease_until<clock_timestamp();
 UPDATE private.apsyntra_board_channel_queue_v1 SET status='cancelled',finished_at=clock_timestamp() WHERE status='pending' AND created_at<clock_timestamp()-interval '24 hours';
 UPDATE private.apsyntra_board_channel_connections_v1 c SET status='error',revision=revision+1,updated_at=clock_timestamp()
 WHERE c.status='pending' AND EXISTS(SELECT 1 FROM private.apsyntra_board_channel_queue_v1 q WHERE q.generation=c.generation AND q.kind='test' AND q.status IN ('failed','uncertain','cancelled'));
 DELETE FROM private.apsyntra_board_channel_queue_v1 WHERE finished_at<clock_timestamp()-interval '30 days';
 DELETE FROM private.apsyntra_board_oauth_attempts_v1 WHERE expires_at<=clock_timestamp() OR completed_at<clock_timestamp()-interval '1 hour';
 RETURN true;
END $$;
CREATE INDEX apsyntra_board_channel_claim_generation_v1 ON private.apsyntra_board_channel_queue_v1(generation,lease_until) WHERE status='claimed';
-- For Graph, at most one live lease per destination generation; token rotation is lease-scoped.
CREATE OR REPLACE FUNCTION public.apsyntra_board_channel_worker_claim_v1(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q private.apsyntra_board_channel_queue_v1%ROWTYPE; c private.apsyntra_board_channel_connections_v1%ROWTYPE; endpoint text; lease uuid; cfg jsonb;
BEGIN
 IF private.apsyntra_board_channel_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 IF NOT private.apsyntra_board_channel_ready_v1() THEN RETURN NULL; END IF;
 FOR j IN 1..25 LOOP
  SELECT * INTO q FROM private.apsyntra_board_channel_queue_v1 z WHERE z.status='pending' AND z.next_attempt_at<=clock_timestamp()
  AND NOT EXISTS(SELECT 1 FROM private.apsyntra_board_channel_queue_v1 a WHERE a.generation=z.generation AND a.status='claimed' AND a.lease_until>clock_timestamp())
  ORDER BY z.next_attempt_at,z.id FOR UPDATE SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  endpoint:=NULL;cfg:=NULL;
  IF q.created_at>=clock_timestamp()-interval '24 hours' AND q.attempts<5 AND EXISTS(
   SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id AND p.status='active'
   JOIN public.workspace_members w ON w.user_id=u.id AND w.workspace_id=q.workspace_id AND w.active
   WHERE u.id=q.recipient_id AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<clock_timestamp()))
   AND (q.kind='test' OR private.apsyntra_board_channel_event_live_v1(q) IS TRUE) THEN
   SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1
    WHERE workspace_id=q.workspace_id AND user_id=q.recipient_id AND provider=q.provider AND generation=q.generation
    AND status=CASE WHEN q.kind='test' THEN 'pending' ELSE 'connected' END FOR UPDATE;
   IF FOUND THEN
    IF EXISTS(SELECT 1 FROM private.apsyntra_board_channel_queue_v1 a WHERE a.generation=q.generation AND a.status='claimed' AND a.lease_until>clock_timestamp()) THEN RETURN NULL; END IF;
    SELECT decrypted_secret INTO endpoint FROM vault.decrypted_secrets WHERE id=c.secret_id;
    IF c.transport='teams_graph' THEN cfg:=private.apsyntra_board_oauth_config_v1('teams'); END IF;
   END IF;
  END IF;
  IF endpoint IS NULL OR (c.transport='teams_graph' AND (cfg IS NULL OR c.team_id IS NULL OR NOT private.apsyntra_board_oauth_channel_id_v1(c.channel_id) OR NOT private.apsyntra_board_oauth_token_valid_v1(endpoint::jsonb)))
   OR (c.transport<>'teams_graph' AND NOT private.apsyntra_board_channel_url_v1(q.provider,endpoint)) THEN
   UPDATE private.apsyntra_board_channel_queue_v1 SET status='cancelled',finished_at=clock_timestamp() WHERE id=q.id; CONTINUE;
  END IF;
  lease:=gen_random_uuid();
  UPDATE private.apsyntra_board_channel_queue_v1 SET status='claimed',attempts=attempts+1,lease_id=lease,lease_until=clock_timestamp()+interval '5 minutes' WHERE id=q.id;
  IF c.transport='teams_graph' THEN
   RETURN jsonb_build_object('id',q.id,'lease',lease,'provider','teams','transport','teams_graph','credential',endpoint::jsonb,'config',cfg,'teamId',c.team_id,'channelId',c.channel_id,'kind',q.kind);
  END IF;
  RETURN jsonb_build_object('id',q.id,'lease',lease,'provider',q.provider,'webhook',endpoint,'kind',q.kind);
 END LOOP;
 RETURN NULL;
END $$;
CREATE FUNCTION public.apsyntra_board_channel_worker_rotate_v1(p_token text,p_id uuid,p_lease uuid,p_credential jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE q private.apsyntra_board_channel_queue_v1%ROWTYPE;c private.apsyntra_board_channel_connections_v1%ROWTYPE;sid uuid;
BEGIN
 IF private.apsyntra_board_channel_worker_authorized_v1(p_token) IS NOT TRUE THEN RAISE EXCEPTION 'Worker denied' USING ERRCODE='42501'; END IF;
 IF NOT private.apsyntra_board_oauth_token_valid_v1(p_credential) THEN RETURN false; END IF;
 SELECT * INTO q FROM private.apsyntra_board_channel_queue_v1 WHERE id=p_id AND lease_id=p_lease AND status='claimed' AND lease_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO c FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=q.workspace_id AND user_id=q.recipient_id AND provider='teams' AND generation=q.generation AND transport='teams_graph' AND status IN ('pending','connected') FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 BEGIN sid:=vault.create_secret(p_credential::text,'apsyntra_board_channel_'||gen_random_uuid(),'APSYNTRA Teams refreshed token');
 EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Could not store refreshed credential securely'; END;
 UPDATE private.apsyntra_board_channel_connections_v1 SET secret_id=sid WHERE workspace_id=c.workspace_id AND user_id=c.user_id AND provider=c.provider;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_oauth_config_v1(text),private.apsyntra_board_oauth_scope_live_v1(uuid,uuid,uuid),private.apsyntra_board_oauth_token_valid_v1(jsonb),private.apsyntra_board_oauth_channel_id_v1(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_channel_oauth_begin_v1(uuid,text,bigint,uuid),public.apsyntra_own_board_channel_target_ticket_v1(uuid,bigint,text,uuid,text),public.apsyntra_board_channel_oauth_claim_v1(text,text,text),public.apsyntra_board_channel_oauth_complete_v1(uuid,text,text),public.apsyntra_board_channel_oauth_abort_v1(uuid),public.apsyntra_board_channel_worker_rotate_v1(text,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_channel_oauth_begin_v1(uuid,text,bigint,uuid),public.apsyntra_own_board_channel_target_ticket_v1(uuid,bigint,text,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_channel_oauth_claim_v1(text,text,text),public.apsyntra_board_channel_oauth_complete_v1(uuid,text,text),public.apsyntra_board_channel_oauth_abort_v1(uuid),public.apsyntra_board_channel_worker_rotate_v1(text,uuid,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
