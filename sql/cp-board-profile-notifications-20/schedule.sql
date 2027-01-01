-- Deploy apsyntra-board-email before this production-only activation.
-- The token is generated in Vault; never placed in source, cron job text, or browser.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM vault.secrets WHERE name='apsyntra_board_email_worker_token_v1') THEN
  PERFORM vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'apsyntra_board_email_worker_token_v1','Dedicated Boards email worker scheduler token');
 END IF;
END $$;
-- pg_net 1.0 no longer grants PUBLIC usage. Do not grant client access on older versions either.
REVOKE USAGE ON SCHEMA net FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_tick_v1() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE token text;
BEGIN
 SELECT decrypted_secret INTO token FROM vault.decrypted_secrets WHERE name='apsyntra_board_email_worker_token_v1';
 IF token IS NULL THEN RETURN; END IF;
 PERFORM net.http_post(url:='https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/apsyntra-board-email',
  headers:=jsonb_build_object('Content-Type','application/json','x-apsyntra-board-email-token',token),
  body:='{}'::jsonb,timeout_milliseconds:=55000);
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_email_tick_v1() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('apsyntra-board-email-worker-v1','* * * * *','SELECT private.apsyntra_board_email_tick_v1()');
COMMIT;
