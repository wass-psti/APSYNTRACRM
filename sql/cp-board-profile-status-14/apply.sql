-- CP-BOARD-PROFILE-STATUS-14
-- Backward-compatible, board-scoped CRM role projection. Apply after the
-- availability-11 and CRM role resolver migrations. No data changes.
BEGIN;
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
 RETURN jsonb_build_object('subjectId',b.created_by,'workspaceId',b.workspace_id,'status',coalesce(prefs.status,'in_office'),'theme',coalesce(prefs.theme,'rose'),'crmRole',public.apsyntra_crm_effective_role(b.created_by,b.workspace_id));
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_board_creator_presence_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_board_creator_presence_v1(uuid) TO authenticated;
COMMIT;
