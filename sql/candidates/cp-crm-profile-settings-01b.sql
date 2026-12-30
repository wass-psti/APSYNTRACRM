-- CP-CRM-PROFILE-SETTINGS-01B: owner-only personal details.
-- Candidate only. Do not register/apply in production before signed acceptance.
BEGIN;

CREATE TABLE private.apsyntra_personal_profile_details (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 phone text CHECK (phone IS NULL OR (char_length(phone) BETWEEN 1 AND 40 AND phone !~ '[[:cntrl:]<>]')),
 mobile text CHECK (mobile IS NULL OR (char_length(mobile) BETWEEN 1 AND 40 AND mobile !~ '[[:cntrl:]<>]')),
 location text CHECK (location IS NULL OR (char_length(location) BETWEEN 1 AND 120 AND location !~ '[[:cntrl:]<>]')),
 birth_month smallint,
 birth_day smallint,
 -- Self-reported personal profile date only, not employment or attendance data.
 work_anniversary date CHECK (work_anniversary IS NULL OR
   (isfinite(work_anniversary) AND work_anniversary BETWEEN DATE '0001-01-01' AND DATE '9999-12-31')),
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CONSTRAINT personal_profile_birthday_valid CHECK (
   (birth_month IS NULL AND birth_day IS NULL) OR
   (birth_month IS NOT NULL AND birth_day IS NOT NULL
    AND birth_month BETWEEN 1 AND 12
    AND birth_day BETWEEN 1 AND CASE
     WHEN birth_month=2 THEN 29 WHEN birth_month IN (4,6,9,11) THEN 30 ELSE 31 END))
);
ALTER TABLE private.apsyntra_personal_profile_details ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.apsyntra_personal_profile_details FROM PUBLIC,anon,authenticated,service_role;

-- Existing active signed session and selected-workspace authority. No caller-supplied user ID.
CREATE FUNCTION private.apsyntra_own_profile_details_actor_v1(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR private.ws01_signed_actor_session() IS NULL
    OR p_workspace_id IS NULL
    OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
    OR NOT EXISTS (SELECT 1 FROM public.workspace_members wm
      JOIN public.profiles p ON p.id=wm.user_id
      WHERE wm.workspace_id=p_workspace_id AND wm.user_id=actor
        AND wm.active IS TRUE AND p.status='active') THEN
   RAISE EXCEPTION 'Signed personal profile scope required' USING ERRCODE='42501';
 END IF;
 RETURN actor;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_own_profile_details_actor_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Only one actor's indexed profile, title, department and team associations.
-- No roster, avatars, email, member IDs or other users' contact data are returned.
CREATE FUNCTION private.apsyntra_own_profile_details_snapshot_v1(p_workspace_id uuid,p_actor uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'contract','apsyntra-own-profile-details-v1',
  'actorId',p_actor,'workspaceId',p_workspace_id,
  'revision',coalesce(d.revision,0),
  'phone',d.phone,'mobile',d.mobile,'location',d.location,
  'birthMonth',d.birth_month,'birthDay',d.birth_day,'workAnniversary',d.work_anniversary,
  'jobTitle',(SELECT j.job_title FROM private.apsyntra_employee_job_titles j WHERE j.workspace_id=p_workspace_id AND j.user_id=p_actor),
  'department',(SELECT e.department FROM private.tt_employee_departments e WHERE e.workspace_id=p_workspace_id AND e.user_id=p_actor),
  'teams',coalesce((SELECT jsonb_agg(t.name ORDER BY t.name,t.id)
   FROM private.apsyntra_org_team_members tm
   JOIN private.apsyntra_org_teams t ON t.id=tm.team_id AND t.workspace_id=tm.workspace_id
   WHERE tm.workspace_id=p_workspace_id AND tm.user_id=p_actor),'[]'::jsonb))
 FROM (SELECT 1) AS one
 LEFT JOIN private.apsyntra_personal_profile_details d ON d.user_id=p_actor
$$;
REVOKE ALL ON FUNCTION private.apsyntra_own_profile_details_snapshot_v1(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- These narrow public entry points follow existing private-table RPC conventions.
-- Explicit ACL, pinned search_path and signed actor guard are required because
-- authenticated users have no direct table or private helper privileges.
CREATE FUNCTION public.apsyntra_own_profile_details_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
BEGIN
 RETURN private.apsyntra_own_profile_details_snapshot_v1(p_workspace_id,actor);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_profile_details_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_profile_details_v1(uuid) TO authenticated;

CREATE FUNCTION private.apsyntra_own_profile_clean_text_v1(p_value text,p_max integer)
RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v text;
BEGIN
 IF p_value IS NULL THEN RETURN NULL; END IF;
 IF p_value ~ '[[:cntrl:]<>]' THEN
   RAISE EXCEPTION 'Personal profile field contains unsupported characters' USING ERRCODE='22023';
 END IF;
 v:=nullif(btrim(pg_catalog.normalize(p_value,'NFC')),'');
 IF char_length(v)>p_max THEN
   RAISE EXCEPTION 'Personal profile field is too long' USING ERRCODE='22023';
 END IF;
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_own_profile_clean_text_v1(text,integer) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.apsyntra_own_profile_details_set_v1(
 p_workspace_id uuid,p_expected_revision bigint,p_phone text,p_mobile text,p_location text,
 p_birth_month smallint,p_birth_day smallint,p_work_anniversary date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 previous private.apsyntra_personal_profile_details%ROWTYPE;
 v_phone text:=private.apsyntra_own_profile_clean_text_v1(p_phone,40);
 v_mobile text:=private.apsyntra_own_profile_clean_text_v1(p_mobile,40);
 v_location text:=private.apsyntra_own_profile_clean_text_v1(p_location,120);
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision<0 OR p_expected_revision>9007199254740991
  OR (p_birth_month IS NULL) IS DISTINCT FROM (p_birth_day IS NULL)
  OR (p_birth_month IS NOT NULL AND (p_birth_month NOT BETWEEN 1 AND 12
     OR p_birth_day NOT BETWEEN 1 AND CASE WHEN p_birth_month=2 THEN 29
       WHEN p_birth_month IN (4,6,9,11) THEN 30 ELSE 31 END))
  OR (p_work_anniversary IS NOT NULL AND (NOT isfinite(p_work_anniversary)
     OR p_work_anniversary NOT BETWEEN DATE '0001-01-01' AND DATE '9999-12-31')) THEN
   RAISE EXCEPTION 'Invalid personal profile date or revision' USING ERRCODE='22023';
 END IF;

 -- Serialize only this account, including the first private details insert.
 -- No profile/role/attendance record is modified by the account-row lock.
 PERFORM 1 FROM public.profiles p WHERE p.id=actor AND p.status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Signed personal profile scope required' USING ERRCODE='42501'; END IF;
 -- Recheck the signed workspace after acquiring the lock.
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO previous FROM private.apsyntra_personal_profile_details WHERE user_id=actor;

 -- Same normalized value is a no-op, including retry after a lost response.
 IF ROW(previous.phone,previous.mobile,previous.location,previous.birth_month,previous.birth_day,previous.work_anniversary)
    IS NOT DISTINCT FROM ROW(v_phone,v_mobile,v_location,p_birth_month,p_birth_day,p_work_anniversary) THEN
   RETURN private.apsyntra_own_profile_details_snapshot_v1(p_workspace_id,actor);
 END IF;
 IF p_expected_revision IS DISTINCT FROM coalesce(previous.revision,0) THEN
   -- HTTP conflict, not SQLSTATE 40001 (PostgREST may otherwise retry indefinitely).
   RAISE EXCEPTION 'Personal profile changed; refresh and review your draft' USING ERRCODE='PT409';
 END IF;
 INSERT INTO private.apsyntra_personal_profile_details
  (user_id,phone,mobile,location,birth_month,birth_day,work_anniversary,revision,updated_at)
 VALUES (actor,v_phone,v_mobile,v_location,p_birth_month,p_birth_day,p_work_anniversary,1,clock_timestamp())
 ON CONFLICT (user_id) DO UPDATE SET
  phone=EXCLUDED.phone,mobile=EXCLUDED.mobile,location=EXCLUDED.location,
  birth_month=EXCLUDED.birth_month,birth_day=EXCLUDED.birth_day,work_anniversary=EXCLUDED.work_anniversary,
  revision=private.apsyntra_personal_profile_details.revision+1,updated_at=clock_timestamp();
 RETURN private.apsyntra_own_profile_details_snapshot_v1(p_workspace_id,actor);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_profile_details_set_v1(uuid,bigint,text,text,text,smallint,smallint,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_profile_details_set_v1(uuid,bigint,text,text,text,smallint,smallint,date) TO authenticated;

COMMIT;
