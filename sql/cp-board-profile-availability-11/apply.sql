-- Signed personal availability only; no HR leave, payroll or notification mutations.
CREATE TABLE IF NOT EXISTS private.apsyntra_profile_availability_v1 (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'in_office',
 theme text NOT NULL DEFAULT 'rose',
 week jsonb NOT NULL DEFAULT '[null,null,null,null,null,null,null]',
 revision bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS private.apsyntra_profile_pto_v1 (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 id uuid NOT NULL, start_date date NOT NULL, end_date date NOT NULL,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
 CHECK(start_date >= DATE '1900-01-01' AND end_date <= DATE '9999-12-31' AND end_date-start_date BETWEEN 0 AND 365),
 PRIMARY KEY(workspace_id,user_id,id)
);
CREATE INDEX IF NOT EXISTS apsyntra_profile_pto_year_idx ON private.apsyntra_profile_pto_v1(workspace_id,user_id,start_date,end_date);
ALTER TABLE private.apsyntra_profile_availability_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_profile_pto_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_profile_availability_v1,private.apsyntra_profile_pto_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_availability_v1(p_workspace_id uuid,p_year integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; prefs private.apsyntra_profile_availability_v1%ROWTYPE; entries jsonb;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_year IS NULL OR p_year NOT BETWEEN 1900 AND 9999 THEN RAISE EXCEPTION 'Invalid year' USING ERRCODE='22023'; END IF;
 SELECT * INTO prefs FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'start',start_date,'end',end_date,'days',end_date-start_date+1,'type','personal') ORDER BY start_date,id),'[]'::jsonb)
 INTO entries FROM private.apsyntra_profile_pto_v1 WHERE workspace_id=p_workspace_id AND user_id=a
 AND start_date<=make_date(p_year,12,31) AND end_date>=make_date(p_year,1,1);
 RETURN jsonb_build_object('contract','apsyntra-profile-availability-v1','actorId',a,'workspaceId',p_workspace_id,'year',p_year,
 'status',coalesce(prefs.status,'in_office'),'theme',coalesce(prefs.theme,'rose'),'week',coalesce(prefs.week,'[null,null,null,null,null,null,null]'::jsonb),'revision',coalesce(prefs.revision,0),'pto',entries);
END $$;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_preferences_set_v1(p_workspace_id uuid,p_expected_revision bigint,p_status text,p_theme text,p_week jsonb,p_year integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
 UPDATE private.apsyntra_profile_availability_v1 SET status=p_status,theme=p_theme,week=p_week,revision=revision+1
 WHERE workspace_id=p_workspace_id AND user_id=a AND (status,theme,week) IS DISTINCT FROM (p_status,p_theme,p_week);
 RETURN public.apsyntra_own_board_profile_availability_v1(p_workspace_id,p_year);
END $$;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_pto_add_v1(p_workspace_id uuid,p_request_id uuid,p_start date,p_end date,p_name text,p_year integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; prior private.apsyntra_profile_pto_v1%ROWTYPE; n text:=btrim(p_name);
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_request_id IS NULL OR p_start IS NULL OR p_end IS NULL OR NOT isfinite(p_start) OR NOT isfinite(p_end)
 OR p_start<DATE '1900-01-01' OR p_end>DATE '9999-12-31' OR p_end-p_start NOT BETWEEN 0 AND 365
 OR n IS NULL OR length(n) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Invalid time off' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a FOR UPDATE;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO prior FROM private.apsyntra_profile_pto_v1 WHERE workspace_id=p_workspace_id AND user_id=a AND id=p_request_id;
 IF FOUND THEN
 IF (prior.start_date,prior.end_date,prior.name) IS DISTINCT FROM (p_start,p_end,n) THEN RAISE EXCEPTION 'Request already used' USING ERRCODE='PT409'; END IF;
 ELSE
 IF EXISTS(SELECT 1 FROM private.apsyntra_profile_pto_v1 WHERE workspace_id=p_workspace_id AND user_id=a AND start_date<=p_end AND end_date>=p_start)
 THEN RAISE EXCEPTION 'Time off overlaps an existing entry' USING ERRCODE='PT409'; END IF;
 INSERT INTO private.apsyntra_profile_pto_v1(workspace_id,user_id,id,start_date,end_date,name) VALUES(p_workspace_id,a,p_request_id,p_start,p_end,n);
 END IF;
 RETURN public.apsyntra_own_board_profile_availability_v1(p_workspace_id,p_year);
END $$;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_pto_remove_v1(p_workspace_id uuid,p_id uuid,p_year integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 a:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 IF p_id IS NULL THEN RAISE EXCEPTION 'Invalid entry' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a FOR UPDATE;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 DELETE FROM private.apsyntra_profile_pto_v1 WHERE workspace_id=p_workspace_id AND user_id=a AND id=p_id;
 RETURN public.apsyntra_own_board_profile_availability_v1(p_workspace_id,p_year);
END $$;

CREATE OR REPLACE FUNCTION public.apsyntra_board_creator_presence_v1(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b record; prefs private.apsyntra_profile_availability_v1%ROWTYPE;
BEGIN
 SELECT workspace_id,created_by INTO b FROM public.work_boards WHERE id=p_board_id AND archived_at IS NULL AND trashed_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 PERFORM private.apsyntra_own_profile_details_actor_v1(b.workspace_id);
 IF public.work_board_access(p_board_id,'view') IS NOT TRUE THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id WHERE wm.workspace_id=b.workspace_id AND wm.user_id=b.created_by AND wm.active AND p.status='active') THEN RETURN NULL; END IF;
 SELECT * INTO prefs FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=b.workspace_id AND user_id=b.created_by;
 RETURN jsonb_build_object('subjectId',b.created_by,'workspaceId',b.workspace_id,'status',coalesce(prefs.status,'in_office'),'theme',coalesce(prefs.theme,'rose'));
END $$;

REVOKE ALL ON FUNCTION public.apsyntra_own_board_profile_availability_v1(uuid,integer),public.apsyntra_own_board_profile_preferences_set_v1(uuid,bigint,text,text,jsonb,integer),public.apsyntra_own_board_profile_pto_add_v1(uuid,uuid,date,date,text,integer),public.apsyntra_own_board_profile_pto_remove_v1(uuid,uuid,integer),public.apsyntra_board_creator_presence_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_profile_availability_v1(uuid,integer),public.apsyntra_own_board_profile_preferences_set_v1(uuid,bigint,text,text,jsonb,integer),public.apsyntra_own_board_profile_pto_add_v1(uuid,uuid,date,date,text,integer),public.apsyntra_own_board_profile_pto_remove_v1(uuid,uuid,integer),public.apsyntra_board_creator_presence_v1(uuid) TO authenticated;
