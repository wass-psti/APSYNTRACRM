-- Deploy apsyntra-board-channels and apply.sql before production activation.
-- The only value in pg_net is a single-use challenge, never a session credential.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE OR REPLACE FUNCTION private.apsyntra_board_channel_tick_v1() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE challenge text;
BEGIN
 challenge:=private.apsyntra_board_channel_issue_challenge_v1();
 PERFORM net.http_post(url:='https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/apsyntra-board-channels',
  headers:=jsonb_build_object('Content-Type','application/json','x-apsyntra-board-channels-token',challenge),
  body:='{}'::jsonb,timeout_milliseconds:=55000);
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_channel_tick_v1() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('apsyntra-board-channels-worker-v1','* * * * *','SELECT private.apsyntra_board_channel_tick_v1()');
SELECT cron.alter_job(job_id:=jobid,active:=true) FROM cron.job WHERE jobname='apsyntra-board-channels-worker-v1';
COMMIT;
