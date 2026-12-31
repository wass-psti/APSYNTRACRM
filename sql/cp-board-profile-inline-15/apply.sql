-- CP-BOARD-PROFILE-INLINE-15
-- Apply only after signed profile details, availability and status-14.
-- A display headline is not an organization-managed title or CRM role.
BEGIN;
CREATE TABLE IF NOT EXISTS private.apsyntra_board_profile_headline_v1 (
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 headline text CHECK (headline IS NULL OR (char_length(headline) BETWEEN 1 AND 80 AND headline !~ '[[:cntrl:]<>]')),
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(workspace_id,user_id)
);
ALTER TABLE private.apsyntra_board_profile_headline_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.apsyntra_board_profile_headline_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_profile_headline_set_v1(
 p_workspace_id uuid,p_expected_revision bigint,p_headline text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 v_headline text:=private.apsyntra_own_profile_clean_text_v1(p_headline,80);
 previous private.apsyntra_board_profile_headline_v1%ROWTYPE;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740991 THEN
  RAISE EXCEPTION 'Invalid profile headline revision' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.profiles p WHERE p.id=actor AND p.status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Signed personal profile scope required' USING ERRCODE='42501'; END IF;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO previous FROM private.apsyntra_board_profile_headline_v1 WHERE workspace_id=p_workspace_id AND user_id=actor;
 IF previous.headline IS DISTINCT FROM v_headline THEN
  IF p_expected_revision IS DISTINCT FROM coalesce(previous.revision,0) THEN
   RAISE EXCEPTION 'Profile headline changed; refresh and review your draft' USING ERRCODE='PT409';
  END IF;
  INSERT INTO private.apsyntra_board_profile_headline_v1(workspace_id,user_id,headline,revision)
   VALUES(p_workspace_id,actor,v_headline,1)
   ON CONFLICT(workspace_id,user_id) DO UPDATE SET headline=EXCLUDED.headline,revision=private.apsyntra_board_profile_headline_v1.revision+1
   RETURNING * INTO previous;
 END IF;
 RETURN jsonb_build_object('contract','apsyntra-own-board-profile-headline-v1','actorId',actor,'workspaceId',p_workspace_id,'headline',previous.headline,'headlineRevision',coalesce(previous.revision,0));
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_profile_headline_set_v1(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_profile_headline_set_v1(uuid,bigint,text) TO authenticated;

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
 RETURN jsonb_build_object('subjectId',b.created_by,'workspaceId',b.workspace_id,'status',coalesce(prefs.status,'in_office'),'theme',coalesce(prefs.theme,'rose'),'crmRole',public.apsyntra_crm_effective_role(b.created_by,b.workspace_id),'headline',headline_row.headline,'headlineRevision',CASE WHEN viewer=b.created_by THEN coalesce(headline_row.revision,0) ELSE 0 END);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_board_creator_presence_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_creator_presence_v1(uuid) TO authenticated;
COMMIT;
