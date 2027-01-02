\set ON_ERROR_STOP on
-- Run after ../cp-board-profile-notifications-20/verify_fixture.sql in the same disposable DB.
-- This mock represents Vault's interface only; it deliberately never uses real credentials.
ALTER TABLE vault.decrypted_secrets RENAME TO secrets;
ALTER TABLE vault.secrets ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
CREATE VIEW vault.decrypted_secrets AS SELECT id,name,decrypted_secret FROM vault.secrets;
CREATE FUNCTION vault.create_secret(p_secret text,p_name text DEFAULT NULL,p_description text DEFAULT NULL,p_key uuid DEFAULT NULL) RETURNS uuid LANGUAGE sql AS $$
 INSERT INTO vault.secrets(name,decrypted_secret) VALUES(p_name,p_secret) RETURNING id
$$;
\ir apply.sql
\ir teams_callback_compat.sql
DO $$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000002'; a uuid:='00000000-0000-4000-8000-000000000003';
 b uuid:='00000000-0000-4000-8000-000000000011'; c uuid:='00000000-0000-4000-8000-000000000012';
 board uuid:='00000000-0000-4000-8000-000000000001'; item uuid:='00000000-0000-4000-8000-000000000041';
 off jsonb:=private.apsyntra_board_channel_off_v1(); prefs jsonb:=off||'{"mention":true,"owned":true,"assigned":true,"reminder":true}'::jsonb;
 slack text:='https://hooks.slack.com/services/TTEST/BTEST/fictional_fixture_token';
 teams text:='https://default-test.f0.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/20/workflows/0123456789abcdef0123456789abcdef/triggers/manual/paths/invoke/?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=synthetic_fixture_token';
 r jsonb; result jsonb; challenge text; token text; qid uuid; lease uuid; rev bigint; sid uuid; oldgen uuid;
BEGIN
 PERFORM set_config('fixture.workspace',w::text,false); PERFORM set_config('fixture.board',board::text,false);
 PERFORM set_config('fixture.actor',a::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 r:=public.apsyntra_own_board_channels_v1(w);
 IF r#>>'{providers,slack,status}'<>'disconnected' OR r#>'{providers,teams,events}' IS DISTINCT FROM off OR r->>'deliveryReady'<>'false' THEN RAISE EXCEPTION 'Bad default'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_channel_set_v1(w,'slack',0,'connect','https://localhost/private',prefs); RAISE EXCEPTION 'Arbitrary URL accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF private.apsyntra_board_channel_url_v1('teams',replace(teams,'api-version=1','api-version=1&api-version=1')) OR private.apsyntra_board_channel_url_v1('slack',slack||'?x=1') OR private.apsyntra_board_channel_url_v1('slack',replace(slack,'hooks.slack.com','hooks.slack.com.evil.invalid')) THEN RAISE EXCEPTION 'Allowlist escape'; END IF;
 challenge:=private.apsyntra_board_channel_issue_challenge_v1();
 IF private.apsyntra_board_channel_worker_authorized_v1(challenge) THEN RAISE EXCEPTION 'Challenge accepted as token'; END IF;
 token:=public.apsyntra_board_channel_worker_exchange_v1(challenge);
 IF token IS NULL OR public.apsyntra_board_channel_worker_exchange_v1(challenge) IS NOT NULL THEN RAISE EXCEPTION 'Exchange replay'; END IF;
 PERFORM public.apsyntra_board_channel_worker_heartbeat_v1(token);
 r:=public.apsyntra_own_board_channel_set_v1(w,'slack',0,'connect',slack,prefs);
 IF r#>>'{providers,slack,status}'<>'pending' OR r::text LIKE '%fictional_fixture_token%' OR r::text LIKE '%secret_id%' THEN RAISE EXCEPTION 'Connection or projection unsafe'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_channel_set_v1(w,'slack',0,'disconnect',NULL,NULL); RAISE EXCEPTION 'Stale accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.apsyntra_board_channel_worker_claim_v1(token);
 IF r->>'provider'<>'slack' OR r->>'kind'<>'test' OR r->>'webhook'<>slack THEN RAISE EXCEPTION 'Invalid test claim'; END IF;
 qid:=(r->>'id')::uuid; lease:=(r->>'lease')::uuid;
 IF public.apsyntra_board_channel_worker_finish_v1(token,qid,gen_random_uuid(),'submitted') THEN RAISE EXCEPTION 'Wrong lease accepted'; END IF;
 IF NOT public.apsyntra_board_channel_worker_finish_v1(token,qid,lease,'submitted') OR public.apsyntra_board_channel_worker_finish_v1(token,qid,lease,'submitted') THEN RAISE EXCEPTION 'Test receipt replay'; END IF;
 r:=public.apsyntra_own_board_channels_v1(w);
 IF r#>>'{providers,slack,status}'<>'connected' OR r#>'{providers,slack,events}' IS DISTINCT FROM prefs THEN RAISE EXCEPTION 'Did not persist'; END IF;
 r:=public.apsyntra_own_board_channel_set_v1(w,'teams',0,'connect',teams,off||'{"mention":true}'::jsonb);
 r:=public.apsyntra_board_channel_worker_claim_v1(token);
 IF r->>'provider'<>'teams' OR r->>'webhook'<>teams THEN RAISE EXCEPTION 'Teams claim failed'; END IF;
 PERFORM public.apsyntra_board_channel_worker_finish_v1(token,(r->>'id')::uuid,(r->>'lease')::uuid,'submitted');
 -- Recipient b cannot inspect a's destination or change it.
 PERFORM set_config('fixture.actor',b::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 IF public.apsyntra_own_board_channels_v1(w)#>>'{providers,slack,status}'<>'disconnected' THEN RAISE EXCEPTION 'Cross-account leak'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_channels_v1('00000000-0000-4000-8000-000000000099'); RAISE EXCEPTION 'Cross-workspace allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- New update independently delivers to Slack only; mention delivers to Teams; dedup per provider.
 PERFORM set_config('fixture.actor',c::text,false);
 INSERT INTO public.work_board_item_updates VALUES(101,board,item,c);
 INSERT INTO private.wm_board_update_mentions_v1(update_id,recipient_id,author_id) VALUES(101,a,c);
 IF (SELECT count(*) FROM private.apsyntra_board_channel_queue_v1 WHERE update_id=101 AND recipient_id=a)<>2 OR NOT EXISTS(SELECT 1 FROM private.apsyntra_board_channel_queue_v1 WHERE update_id=101 AND provider='slack' AND kind='owned') OR NOT EXISTS(SELECT 1 FROM private.apsyntra_board_channel_queue_v1 WHERE update_id=101 AND provider='teams' AND kind='mention') THEN RAISE EXCEPTION 'Independent provider event routing failed'; END IF;
 IF EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE update_id=101 AND recipient_id=a) THEN RAISE EXCEPTION 'Email opt-out changed'; END IF;
 -- Mute after capture must suppress both pending sends.
 INSERT INTO private.apsyntra_board_mention_mutes VALUES(w,a,board) ON CONFLICT DO NOTHING;
 IF public.apsyntra_board_channel_worker_claim_v1(token) IS NOT NULL THEN RAISE EXCEPTION 'Mute not rechecked'; END IF;
 DELETE FROM private.apsyntra_board_mention_mutes WHERE user_id=a AND board_id=board;
 -- Only the connected provider's settings can route a reminder, even when muted.
 INSERT INTO private.apsyntra_board_mention_mutes VALUES(w,a,board);
 INSERT INTO private.wm_board_update_schedules_v1 VALUES('00000000-0000-4000-8000-000000000072',w,a,board,item,101,'reminder','pending');
 UPDATE private.wm_board_update_schedules_v1 SET status='delivered' WHERE id='00000000-0000-4000-8000-000000000072';
 r:=public.apsyntra_board_channel_worker_claim_v1(token);
 IF r->>'provider'<>'slack' OR r->>'kind'<>'reminder' THEN RAISE EXCEPTION 'Explicit reminder lost'; END IF;
 -- Disconnect while a claim is in flight; old receipt cannot reconnect.
 PERFORM set_config('fixture.actor',a::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 SELECT secret_id,generation,revision INTO sid,oldgen,rev FROM private.apsyntra_board_channel_connections_v1 WHERE user_id=a AND provider='slack';
 result:=public.apsyntra_own_board_channel_set_v1(w,'slack',rev,'disconnect',NULL,NULL);
 IF result#>>'{providers,slack,status}'<>'disconnected' OR EXISTS(SELECT 1 FROM vault.secrets WHERE id=sid) THEN RAISE EXCEPTION 'Disconnect did not erase secret'; END IF;
 PERFORM public.apsyntra_board_channel_worker_finish_v1(token,(r->>'id')::uuid,(r->>'lease')::uuid,'revoked');
 IF public.apsyntra_own_board_channels_v1(w)#>>'{providers,slack,status}'<>'disconnected' THEN RAISE EXCEPTION 'Stale receipt changed connection'; END IF;
 IF has_table_privilege('authenticated','private.apsyntra_board_channel_connections_v1','SELECT') OR has_table_privilege('anon','private.apsyntra_board_channel_queue_v1','SELECT') OR has_function_privilege('authenticated','public.apsyntra_board_channel_worker_claim_v1(text)','EXECUTE') OR NOT has_function_privilege('service_role','public.apsyntra_board_channel_worker_claim_v1(text)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_board_channels_v1(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Connection privileges exposed'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_22_FIXTURE_PASS' AS result;
