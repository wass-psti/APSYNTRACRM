-- Hosted pg_net versions may grant PUBLIC access to their internal queue.
-- Never send a persistent secret through pg_net. A short-lived, single-use
-- ingress challenge is exchanged by the Edge worker for a private session.
BEGIN;
CREATE TABLE IF NOT EXISTS private.apsyntra_board_email_worker_sessions_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 challenge text UNIQUE,
 session_token text UNIQUE,
 expires_at timestamptz NOT NULL,
 CHECK ((challenge IS NULL) <> (session_token IS NULL))
);
ALTER TABLE private.apsyntra_board_email_worker_sessions_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_email_worker_sessions_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_issue_challenge_v1() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_challenge text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
BEGIN
 DELETE FROM private.apsyntra_board_email_worker_sessions_v1 WHERE expires_at<=clock_timestamp();
 INSERT INTO private.apsyntra_board_email_worker_sessions_v1(challenge,expires_at) VALUES(v_challenge,clock_timestamp()+interval '55 seconds');
 RETURN v_challenge;
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_board_email_worker_exchange_v1(p_token text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_session text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); v_result text;
BEGIN
 IF p_token IS NULL OR length(p_token)<>64 THEN RETURN NULL; END IF;
 UPDATE private.apsyntra_board_email_worker_sessions_v1
 SET challenge=NULL,session_token=v_session,expires_at=clock_timestamp()+interval '2 minutes'
 WHERE challenge=p_token AND expires_at>clock_timestamp()
 RETURNING session_token INTO v_result;
 RETURN v_result;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_email_worker_authorized_v1(p_token text) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT length(p_token)=64 AND EXISTS(SELECT 1 FROM private.apsyntra_board_email_worker_sessions_v1 s WHERE s.session_token=p_token AND s.expires_at>clock_timestamp())
$$;
REVOKE ALL ON FUNCTION private.apsyntra_board_email_issue_challenge_v1(),private.apsyntra_board_email_worker_authorized_v1(text),public.apsyntra_board_email_worker_exchange_v1(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_email_worker_exchange_v1(text) TO service_role;
COMMIT;
