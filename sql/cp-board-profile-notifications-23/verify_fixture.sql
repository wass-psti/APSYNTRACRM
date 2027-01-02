\set ON_ERROR_STOP on
-- Disposable DB only: run after CP20 and CP22 fixtures.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE TABLE IF NOT EXISTS auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
INSERT INTO auth.sessions(id,user_id) VALUES('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000011') ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.session',true),'')::uuid $$;
\ir apply.sql
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; b uuid:='00000000-0000-4000-8000-000000000011'; board uuid:='00000000-0000-4000-8000-000000000001';
 team uuid:='11111111-1111-4111-8111-111111111111'; chan text:='19:fixture@thread.tacv2';
 r jsonb; st text; attempt jsonb; cred jsonb:=jsonb_build_object('accessToken',repeat('a',32),'refreshToken',repeat('r',32),'expiresAt',1900000000000);
 slack text:='https://hooks.slack.com/services/TTEST/BTEST/fictional_fixture_token'; worker text; sid uuid; rev bigint;
BEGIN
 PERFORM set_config('fixture.actor',b::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false); PERFORM set_config('fixture.workspace',w::text,false);
 IF public.apsyntra_own_board_channels_v1(w)#>>'{providers,teams,oauthReady}'<>'false' THEN RAISE EXCEPTION 'Unconfigured provider not reported'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_channel_oauth_begin_v1(w,'slack',0,board); RAISE EXCEPTION 'Unconfigured provider started'; EXCEPTION WHEN SQLSTATE 'PT503' THEN NULL; END;
 INSERT INTO vault.secrets(name,decrypted_secret) VALUES ('apsyntra_board_oauth_teams_client_id',team::text),('apsyntra_board_oauth_teams_client_secret','fixture-client-secret-teams'),('apsyntra_board_oauth_slack_client_id','111.222'),('apsyntra_board_oauth_slack_client_secret','fixture-client-secret-slack');
 worker:=public.apsyntra_board_channel_worker_exchange_v1(private.apsyntra_board_channel_issue_challenge_v1());
 PERFORM public.apsyntra_board_channel_worker_heartbeat_v1(worker);
 r:=public.apsyntra_own_board_channel_oauth_begin_v1(w,'slack',0,board);
 IF r->>'authorizeUrl' NOT LIKE 'https://slack.com/oauth/v2/authorize?%' OR r::text LIKE '%fixture-client-secret%' THEN RAISE EXCEPTION 'Unsafe Slack authorization URL'; END IF;
 st:=substring(r->>'authorizeUrl' FROM 'state=([a-f0-9]{64})');
 IF public.apsyntra_board_channel_oauth_claim_v1(st,'teams','connect') IS NOT NULL THEN RAISE EXCEPTION 'Wrong provider accepted'; END IF;
 attempt:=public.apsyntra_board_channel_oauth_claim_v1(st,'slack','connect');
 IF attempt IS NULL OR public.apsyntra_board_channel_oauth_claim_v1(st,'slack','connect') IS NOT NULL THEN RAISE EXCEPTION 'OAuth state replay'; END IF;
 IF NOT public.apsyntra_board_channel_oauth_complete_v1((attempt->>'claimId')::uuid,slack,'Fixture / alerts') THEN RAISE EXCEPTION 'Slack callback failed'; END IF;
 IF public.apsyntra_board_channel_oauth_complete_v1((attempt->>'claimId')::uuid,slack,'Fixture / alerts') THEN RAISE EXCEPTION 'Callback replay'; END IF;
 r:=public.apsyntra_own_board_channels_v1(w);
 IF r#>>'{providers,slack,status}'<>'pending' OR r#>>'{providers,slack,destination}'<>'Fixture / alerts' OR r::text LIKE '%fictional_fixture_token%' THEN RAISE EXCEPTION 'Slack projection invalid'; END IF;
 r:=public.apsyntra_board_channel_worker_claim_v1(worker);
 IF r->>'provider'<>'slack' OR r->>'webhook'<>slack THEN RAISE EXCEPTION 'Slack queue claim failed'; END IF;
 IF NOT public.apsyntra_board_channel_worker_finish_v1(worker,(r->>'id')::uuid,(r->>'lease')::uuid,'submitted') THEN RAISE EXCEPTION 'Slack test receipt failed'; END IF;
 r:=public.apsyntra_own_board_channel_oauth_begin_v1(w,'teams',0,board);
 IF r->>'authorizeUrl' NOT LIKE 'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize?%' OR r->>'authorizeUrl' NOT LIKE '%code_challenge_method=S256%' OR r::text LIKE '%fixture-client-secret%' THEN RAISE EXCEPTION 'Teams OAuth URL invalid'; END IF;
 st:=substring(r->>'authorizeUrl' FROM 'state=([a-f0-9]{64})');
 attempt:=public.apsyntra_board_channel_oauth_claim_v1(st,'teams','connect');
 IF length(attempt->>'verifier')<>64 OR NOT public.apsyntra_board_channel_oauth_complete_v1((attempt->>'claimId')::uuid,cred::text,NULL) THEN RAISE EXCEPTION 'Teams callback failed'; END IF;
 r:=public.apsyntra_own_board_channels_v1(w);
 IF r#>>'{providers,teams,status}'<>'authorized' OR r::text LIKE '%accessToken%' THEN RAISE EXCEPTION 'Teams projection invalid'; END IF;
 rev:=(r#>>'{providers,teams,revision}')::bigint;
 r:=public.apsyntra_own_board_channel_target_ticket_v1(w,rev,'list',NULL,NULL);
 attempt:=public.apsyntra_board_channel_oauth_claim_v1(r->>'ticket','teams','list');
 IF NOT public.apsyntra_board_channel_oauth_complete_v1((attempt->>'claimId')::uuid,cred::text,NULL) THEN RAISE EXCEPTION 'Teams list failed'; END IF;
 r:=public.apsyntra_own_board_channel_target_ticket_v1(w,rev,'select',team,chan);
 attempt:=public.apsyntra_board_channel_oauth_claim_v1(r->>'ticket','teams','select');
 IF NOT public.apsyntra_board_channel_oauth_complete_v1((attempt->>'claimId')::uuid,cred::text,'Fixture / General') THEN RAISE EXCEPTION 'Teams destination failed'; END IF;
 r:=public.apsyntra_board_channel_worker_claim_v1(worker);
 IF r->>'transport'<>'teams_graph' OR r->>'channelId'<>chan OR r->'credential' IS DISTINCT FROM cred THEN RAISE EXCEPTION 'Graph claim failed'; END IF;
 IF NOT public.apsyntra_board_channel_worker_rotate_v1(worker,(r->>'id')::uuid,(r->>'lease')::uuid,cred) THEN RAISE EXCEPTION 'Graph rotation failed'; END IF;
 IF NOT public.apsyntra_board_channel_worker_finish_v1(worker,(r->>'id')::uuid,(r->>'lease')::uuid,'submitted') THEN RAISE EXCEPTION 'Graph test receipt failed'; END IF;
 r:=public.apsyntra_own_board_channels_v1(w);
 rev:=(r#>>'{providers,teams,revision}')::bigint;
 SELECT secret_id INTO sid FROM private.apsyntra_board_channel_connections_v1 WHERE workspace_id=w AND user_id=b AND provider='teams';
 r:=public.apsyntra_own_board_channel_set_v1(w,'teams',rev,'disconnect',NULL,NULL);
 IF r#>>'{providers,teams,status}'<>'disconnected' OR EXISTS(SELECT 1 FROM vault.secrets WHERE id=sid) THEN RAISE EXCEPTION 'Disconnect credential cleanup failed'; END IF;
 IF has_table_privilege('authenticated','private.apsyntra_board_oauth_attempts_v1','SELECT') OR has_function_privilege('authenticated','public.apsyntra_board_channel_oauth_claim_v1(text,text,text)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_board_channel_oauth_begin_v1(uuid,text,bigint,uuid)','EXECUTE') THEN RAISE EXCEPTION 'OAuth capability exposed'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_23_FIXTURE_PASS' AS result;
