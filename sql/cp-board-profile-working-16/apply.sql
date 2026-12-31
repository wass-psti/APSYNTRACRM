-- CP-BOARD-PROFILE-WORKING-16. Apply after inline-15 and availability-11.
-- Only the signed actor can set their own status schedule/privacy. Existing
-- revisions remain authoritative and old preferences calls remain compatible.
BEGIN;
ALTER TABLE private.apsyntra_profile_availability_v1
 ADD COLUMN IF NOT EXISTS status_start date,
 ADD COLUMN IF NOT EXISTS status_end date,
 ADD COLUMN IF NOT EXISTS hide_online boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS last_board_activity timestamptz;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='private.apsyntra_profile_availability_v1'::regclass AND conname='apsyntra_profile_status_range_check') THEN
 ALTER TABLE private.apsyntra_profile_availability_v1 ADD CONSTRAINT apsyntra_profile_status_range_check CHECK (
 (status_start IS NULL AND status_end IS NULL) OR
 (status<>'in_office' AND status_start IS NOT NULL AND status_end IS NOT NULL AND status_start>=DATE '1900-01-01' AND status_end<=DATE '9999-12-31' AND status_end-status_start BETWEEN 0 AND 365));
 END IF;
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_effective_status_v1(s text,starts date,ends date,as_of date)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN starts IS NOT NULL AND (as_of<starts OR as_of>ends) THEN 'in_office' ELSE coalesce(s,'in_office') END
$$;
REVOKE ALL ON FUNCTION private.apsyntra_board_effective_status_v1(text,date,date,date) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_availability_v1(p_workspace_id uuid, p_year integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a uuid; prefs private.apsyntra_profile_availability_v1%ROWTYPE; entries jsonb;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_year IS NULL OR p_year NOT BETWEEN 1900 AND 9999 THEN RAISE EXCEPTION 'Invalid year' USING ERRCODE='22023'; END IF;
 SELECT * INTO prefs FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'start',start_date,'end',end_date,'days',end_date-start_date+1,'type','personal') ORDER BY start_date,id),'[]'::jsonb)
 INTO entries FROM private.apsyntra_profile_pto_v1 WHERE workspace_id=p_workspace_id AND user_id=a
 AND start_date<=make_date(p_year,12,31) AND end_date>=make_date(p_year,1,1);
 RETURN jsonb_build_object('contract','apsyntra-profile-availability-v1','actorId',a,'workspaceId',p_workspace_id,'year',p_year,
 'status',coalesce(prefs.status,'in_office'),'statusStart',prefs.status_start,'statusEnd',prefs.status_end,'hideOnline',coalesce(prefs.hide_online,false),'theme',coalesce(prefs.theme,'rose'),'week',coalesce(prefs.week,'[null,null,null,null,null,null,null]'::jsonb),'revision',coalesce(prefs.revision,0),'pto',entries);
END $function$
;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_preferences_set_v1(p_workspace_id uuid, p_expected_revision bigint, p_status text, p_theme text, p_week jsonb, p_year integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a uuid; d jsonb; rev bigint;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_expected_revision IS NULL OR p_expected_revision<0 OR p_status IS NULL OR p_status NOT IN ('in_office','working_from_home','out_sick','on_break','out_of_office','working_outside','family_time','do_not_disturb')
 OR p_theme IS NULL OR p_theme NOT IN ('rose','green','plum','indigo','navy','sky','amber','gold','blue','coral','pink','red','gray','azure','berry','forest','orchid','teal','orange','lime','ocean')
 OR p_week IS NULL OR jsonb_typeof(p_week)<>'array' THEN RAISE EXCEPTION 'Invalid profile preferences' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_week)<>7 THEN RAISE EXCEPTION 'Seven days required' USING ERRCODE='22023'; END IF;
 FOR d IN SELECT value FROM jsonb_array_elements(p_week) LOOP
 IF d='null'::jsonb THEN CONTINUE; END IF;
 IF jsonb_typeof(d)<>'object' THEN RAISE EXCEPTION 'Invalid working hours' USING ERRCODE='22023'; END IF;
 IF NOT (d ? 'start' AND d ? 'end') OR (d - 'start' - 'end')<>'{}'::jsonb
 OR jsonb_typeof(d->'start')<>'string' OR jsonb_typeof(d->'end')<>'string'
 OR (d->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR (d->>'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 OR (d->>'start') >= (d->>'end') THEN RAISE EXCEPTION 'Invalid working hours' USING ERRCODE='22023'; END IF;
 END LOOP;
 PERFORM 1 FROM public.profiles WHERE id=a FOR UPDATE;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 INSERT INTO private.apsyntra_profile_availability_v1(workspace_id,user_id) VALUES(p_workspace_id,a) ON CONFLICT DO NOTHING;
 SELECT revision INTO rev FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 IF rev<>p_expected_revision THEN RAISE EXCEPTION 'Profile changed; reload before saving' USING ERRCODE='PT409'; END IF;
 UPDATE private.apsyntra_profile_availability_v1 SET status=p_status,theme=p_theme,week=p_week,revision=revision+1,
 status_start=CASE WHEN status=p_status THEN status_start ELSE NULL END,
 status_end=CASE WHEN status=p_status THEN status_end ELSE NULL END
 WHERE workspace_id=p_workspace_id AND user_id=a AND (status,theme,week) IS DISTINCT FROM (p_status,p_theme,p_week);
 RETURN public.apsyntra_own_board_profile_availability_v1(p_workspace_id,p_year);
END $function$
;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_profile_availability_v1(uuid,integer),public.apsyntra_own_board_profile_preferences_set_v1(uuid,bigint,text,text,jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_profile_availability_v1(uuid,integer),public.apsyntra_own_board_profile_preferences_set_v1(uuid,bigint,text,text,jsonb,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_status_set_v1(
 p_workspace_id uuid,p_expected_revision bigint,p_status text,p_start date,p_end date,p_hide_online boolean,p_year integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rev bigint;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_expected_revision IS NULL OR p_expected_revision<0 OR p_year IS NULL OR p_year NOT BETWEEN 1900 AND 9999
 OR p_status IS NULL OR p_status NOT IN ('in_office','working_from_home','out_sick','on_break','out_of_office','working_outside','family_time','do_not_disturb')
 OR p_hide_online IS NULL OR (p_start IS NULL)<>(p_end IS NULL)
 OR (p_start IS NOT NULL AND (p_status='in_office' OR p_start<DATE '1900-01-01' OR p_end>DATE '9999-12-31' OR p_end-p_start NOT BETWEEN 0 AND 365))
 THEN RAISE EXCEPTION 'Invalid working status or date range' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a FOR UPDATE;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 INSERT INTO private.apsyntra_profile_availability_v1(workspace_id,user_id) VALUES(p_workspace_id,a) ON CONFLICT DO NOTHING;
 SELECT revision INTO rev FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 IF rev<>p_expected_revision THEN RAISE EXCEPTION 'Profile changed; reload before saving' USING ERRCODE='PT409'; END IF;
 UPDATE private.apsyntra_profile_availability_v1
 SET status=p_status,status_start=p_start,status_end=p_end,hide_online=p_hide_online,
 last_board_activity=CASE WHEN p_hide_online THEN NULL ELSE last_board_activity END,revision=revision+1
 WHERE workspace_id=p_workspace_id AND user_id=a AND (status,status_start,status_end,hide_online) IS DISTINCT FROM (p_status,p_start,p_end,p_hide_online);
 RETURN public.apsyntra_own_board_profile_availability_v1(p_workspace_id,p_year);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_profile_status_set_v1(uuid,bigint,text,date,date,boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_profile_status_set_v1(uuid,bigint,text,date,date,boolean,integer) TO authenticated;

-- No public activity directory or timestamp. Only a fresh boolean is returned
-- from the existing board-authorized creator projection, and only when neither
-- the viewer nor the subject has disabled it. Throttle repeat heartbeats.
CREATE OR REPLACE FUNCTION public.apsyntra_board_activity_touch_v1(p_workspace_id uuid,p_board_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF NOT EXISTS(SELECT 1 FROM public.work_boards WHERE id=p_board_id AND workspace_id=p_workspace_id AND archived_at IS NULL AND trashed_at IS NULL)
 OR public.work_board_access(p_board_id,'view') IS NOT TRUE THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO private.apsyntra_profile_availability_v1(workspace_id,user_id,last_board_activity)
 VALUES(p_workspace_id,a,now())
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET last_board_activity=EXCLUDED.last_board_activity
 WHERE NOT private.apsyntra_profile_availability_v1.hide_online
 AND (private.apsyntra_profile_availability_v1.last_board_activity IS NULL OR private.apsyntra_profile_availability_v1.last_board_activity<now()-interval '45 seconds');
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_board_activity_touch_v1(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_activity_touch_v1(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_board_creator_presence_v1(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b record; prefs private.apsyntra_profile_availability_v1%ROWTYPE; headline_row private.apsyntra_board_profile_headline_v1%ROWTYPE; viewer uuid;
BEGIN
 SELECT workspace_id,created_by INTO b FROM public.work_boards WHERE id=p_board_id AND archived_at IS NULL AND trashed_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 viewer:=private.apsyntra_own_profile_details_actor_v1(b.workspace_id);
 IF public.work_board_access(p_board_id,'view') IS NOT TRUE THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id WHERE wm.workspace_id=b.workspace_id AND wm.user_id=b.created_by AND wm.active AND p.status='active') THEN RETURN NULL; END IF;
 SELECT * INTO prefs FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=b.workspace_id AND user_id=b.created_by;
 SELECT * INTO headline_row FROM private.apsyntra_board_profile_headline_v1 WHERE workspace_id=b.workspace_id AND user_id=b.created_by;
 RETURN jsonb_build_object('subjectId',b.created_by,'workspaceId',b.workspace_id,'status',private.apsyntra_board_effective_status_v1(prefs.status,prefs.status_start,prefs.status_end,(now() AT TIME ZONE 'Asia/Manila')::date),'theme',coalesce(prefs.theme,'rose'),'crmRole',public.apsyntra_crm_effective_role(b.created_by,b.workspace_id),'headline',headline_row.headline,'headlineRevision',CASE WHEN viewer=b.created_by THEN coalesce(headline_row.revision,0) ELSE 0 END,
 'online',CASE WHEN coalesce(prefs.hide_online,false) OR EXISTS(SELECT 1 FROM private.apsyntra_profile_availability_v1 v WHERE v.workspace_id=b.workspace_id AND v.user_id=viewer AND v.hide_online) THEN NULL ELSE coalesce(prefs.last_board_activity>=now()-interval '2 minutes',false) END);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_board_creator_presence_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_creator_presence_v1(uuid) TO authenticated;

COMMIT;
