-- CP-BOARD-PROFILE-SETTINGS-17: account-level formatting preferences and own-session management.
BEGIN;
CREATE TABLE IF NOT EXISTS private.apsyntra_profile_region_v1 (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 language text NOT NULL DEFAULT 'en' CHECK (language IN ('en','de','es','fr','it','nl','pl','pt','ru','ja','ko','zh-CN','zh-TW','tr','sv','id')),
 timezone text NOT NULL DEFAULT 'Asia/Manila' CHECK (length(timezone) BETWEEN 1 AND 100),
 hour_cycle text NOT NULL DEFAULT '12' CHECK (hour_cycle IN ('12','24')),
 date_order text NOT NULL DEFAULT 'mdy' CHECK (date_order IN ('mdy','dmy')),
 first_day text NOT NULL DEFAULT 'monday' CHECK (first_day IN ('sunday','monday')),
 revision bigint NOT NULL DEFAULT 0 CHECK (revision>=0)
);
ALTER TABLE private.apsyntra_profile_region_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_profile_region_v1 FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.apsyntra_own_profile_region_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; r private.apsyntra_profile_region_v1%ROWTYPE;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO r FROM private.apsyntra_profile_region_v1 WHERE user_id=a;
 RETURN jsonb_build_object('contract','apsyntra-own-profile-region-v1','actorId',a,'workspaceId',p_workspace_id,
 'revision',coalesce(r.revision,0),'language',coalesce(r.language,'en'),'timezone',coalesce(r.timezone,'Asia/Manila'),
 'hourCycle',coalesce(r.hour_cycle,'12'),'dateOrder',coalesce(r.date_order,'mdy'),'firstDay',coalesce(r.first_day,'monday'));
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_profile_region_set_v1(p_workspace_id uuid,p_expected_revision bigint,
 p_language text,p_timezone text,p_hour_cycle text,p_date_order text,p_first_day text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; r private.apsyntra_profile_region_v1%ROWTYPE;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_expected_revision IS NULL OR p_expected_revision<0 OR p_language IS NULL OR p_language NOT IN ('en','de','es','fr','it','nl','pl','pt','ru','ja','ko','zh-CN','zh-TW','tr','sv','id')
 OR p_timezone IS NULL OR length(p_timezone)>100 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone)
 OR p_hour_cycle IS NULL OR p_hour_cycle NOT IN ('12','24') OR p_date_order IS NULL OR p_date_order NOT IN ('mdy','dmy')
 OR p_first_day IS NULL OR p_first_day NOT IN ('sunday','monday') THEN RAISE EXCEPTION 'Invalid regional preferences' USING ERRCODE='22023'; END IF;
 INSERT INTO private.apsyntra_profile_region_v1(user_id) VALUES(a) ON CONFLICT DO NOTHING;
 SELECT * INTO STRICT r FROM private.apsyntra_profile_region_v1 WHERE user_id=a FOR UPDATE;
 IF r.revision<>p_expected_revision THEN RAISE EXCEPTION 'Preferences changed in another session; reload and retry' USING ERRCODE='PT409'; END IF;
 UPDATE private.apsyntra_profile_region_v1 SET language=p_language,timezone=p_timezone,hour_cycle=p_hour_cycle,
 date_order=p_date_order,first_day=p_first_day,revision=revision+1 WHERE user_id=a;
 RETURN public.apsyntra_own_profile_region_v1(p_workspace_id);
END $$;
-- A retained authentication session, not a fabricated activity/geolocation log.
-- Refreshed_at is a UTC timestamp without time zone in Supabase Auth.
CREATE OR REPLACE FUNCTION public.apsyntra_own_profile_sessions_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; sid uuid; rows jsonb; total bigint;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 sid:=private.ws01_signed_actor_session();
 SELECT count(*) INTO total FROM auth.sessions WHERE user_id=a AND (not_after IS NULL OR not_after>now());
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'userAgent',left(s.user_agent,512),'ip',host(s.ip),
 'lastUsage',s.last_usage,'current',s.id=sid) ORDER BY (s.id=sid) DESC,s.last_usage DESC NULLS LAST,s.id),'[]'::jsonb)
 INTO rows FROM (SELECT id,user_agent,ip,coalesce(refreshed_at AT TIME ZONE 'UTC',updated_at,created_at) last_usage
 FROM auth.sessions WHERE user_id=a AND (not_after IS NULL OR not_after>now())
 ORDER BY (id=sid) DESC,coalesce(refreshed_at AT TIME ZONE 'UTC',updated_at,created_at) DESC NULLS LAST,id LIMIT 100) s;
 RETURN jsonb_build_object('contract','apsyntra-own-profile-sessions-v1','actorId',a,'workspaceId',p_workspace_id,'currentSessionId',sid,'total',total,'sessions',rows);
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_profile_session_revoke_v1(p_workspace_id uuid,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; sid uuid;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 sid:=private.ws01_signed_actor_session();
 -- Current-session sign-out uses the normal Auth logout and local teardown.
 IF p_session_id IS NULL OR p_session_id=sid THEN RAISE EXCEPTION 'Use current-device sign out' USING ERRCODE='22023'; END IF;
 -- Auth sessions own cascading refresh-token rows; never read or expose credentials.
 DELETE FROM auth.sessions WHERE id=p_session_id AND user_id=a;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session is not available to this account' USING ERRCODE='42501'; END IF;
 RETURN public.apsyntra_own_profile_sessions_v1(p_workspace_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_profile_region_v1(uuid),public.apsyntra_own_profile_region_set_v1(uuid,bigint,text,text,text,text,text),
 public.apsyntra_own_profile_sessions_v1(uuid),public.apsyntra_own_profile_session_revoke_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_profile_region_v1(uuid),public.apsyntra_own_profile_region_set_v1(uuid,bigint,text,text,text,text,text),
 public.apsyntra_own_profile_sessions_v1(uuid),public.apsyntra_own_profile_session_revoke_v1(uuid,uuid) TO authenticated;
COMMIT;
