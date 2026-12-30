DO $drift$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_r143c_base_dup_board' AND md5(pg_get_functiondef(p.oid))='b9b921223ec25e741e209d1985a02328') THEN RAISE EXCEPTION 'Definition drift: private.wm_r143c_base_dup_board'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_r143c_base_dup_item' AND md5(pg_get_functiondef(p.oid))='d3deeb9531818a766f7bbb17f96fe89e') THEN RAISE EXCEPTION 'Definition drift: private.wm_r143c_base_dup_item'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_r143c_base_legacy' AND md5(pg_get_functiondef(p.oid))='47b6b4affbdd3c9b001dfa6eec93c348') THEN RAISE EXCEPTION 'Definition drift: private.wm_r143c_base_legacy'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_r143c_base_shell' AND md5(pg_get_functiondef(p.oid))='ca7681cb44420164335dcf8be225a8bc') THEN RAISE EXCEPTION 'Definition drift: private.wm_r143c_base_shell'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_search_workspace_content_impl' AND md5(pg_get_functiondef(p.oid))='5455fc2b13ecad705435c440dc8bc67f') THEN RAISE EXCEPTION 'Definition drift: private.wm_search_workspace_content_impl'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_status_policy_indicators_v1' AND md5(pg_get_functiondef(p.oid))='1db279955773bc149a9d3d199ef9f324') THEN RAISE EXCEPTION 'Definition drift: private.wm_status_policy_indicators_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_column_descriptions_read' AND md5(pg_get_functiondef(p.oid))='6fd676dffa62202d6c3c8d59fac7bcf7') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_column_descriptions_read'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_item_workspace_v2' AND md5(pg_get_functiondef(p.oid))='02ef02a9464c46a4305a5600b5d263e4') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_item_workspace_v2'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_status_column_operation_v1' AND md5(pg_get_functiondef(p.oid))='117b5057770f55a974bdf892da739c85') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_status_column_operation_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_status_notification_read_v1' AND md5(pg_get_functiondef(p.oid))='1a15bea21d8882bcc9272dd4d75e3c98') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_status_notification_read_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_status_notifications_v1' AND md5(pg_get_functiondef(p.oid))='705dea4903e929b3588bf34976768945') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_status_notifications_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_status_template_save_v1' AND md5(pg_get_functiondef(p.oid))='f52feb162c0a70f4d13e12324f7663eb') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_status_template_save_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_view_delete' AND md5(pg_get_functiondef(p.oid))='281728265c528faf40fa3f89d5afd67f') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_view_delete'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_view_save' AND md5(pg_get_functiondef(p.oid))='48f36edad4ae5c1a52d033cedba285e0') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_view_save'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_board_views_read' AND md5(pg_get_functiondef(p.oid))='597b218785e983d176567df519edcc05') THEN RAISE EXCEPTION 'Definition drift: public.wm_board_views_read'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_duplicate_board_column' AND md5(pg_get_functiondef(p.oid))='b7081e5432845d897fcc86aec67e40ce') THEN RAISE EXCEPTION 'Definition drift: public.wm_duplicate_board_column'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_get_board_item_workspace' AND md5(pg_get_functiondef(p.oid))='09c7cd0963ecb6a61c1879cc12338f73') THEN RAISE EXCEPTION 'Definition drift: public.wm_get_board_item_workspace'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_get_board_items_page' AND md5(pg_get_functiondef(p.oid))='38c8b46bdd603cfb11f13036a82e1253') THEN RAISE EXCEPTION 'Definition drift: public.wm_get_board_items_page'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_group_operation_v1' AND md5(pg_get_functiondef(p.oid))='46be700f428ee731946e741287cefa8f') THEN RAISE EXCEPTION 'Definition drift: public.wm_group_operation_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_import_board_items_atomic' AND md5(pg_get_functiondef(p.oid))='68c8abe443d1dbc564d9ccef1efbcff4') THEN RAISE EXCEPTION 'Definition drift: public.wm_import_board_items_atomic'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_import_board_wizard_atomic' AND md5(pg_get_functiondef(p.oid))='f10712570cd50b09c79d09e0d5652cf1') THEN RAISE EXCEPTION 'Definition drift: public.wm_import_board_wizard_atomic'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_import_board_wizard_extended_atomic' AND md5(pg_get_functiondef(p.oid))='73402bbe558dfd2a501b4aaff8871fb2') THEN RAISE EXCEPTION 'Definition drift: public.wm_import_board_wizard_extended_atomic'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_import_board_wizard_groups_atomic' AND md5(pg_get_functiondef(p.oid))='76a4b0dcc5981fdd3d2cf1ce80c87ba2') THEN RAISE EXCEPTION 'Definition drift: public.wm_import_board_wizard_groups_atomic'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_import_extended_refs_read' AND md5(pg_get_functiondef(p.oid))='90bf89431cbd0ea62bf48d7166940161') THEN RAISE EXCEPTION 'Definition drift: public.wm_import_extended_refs_read'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_list_board_events' AND md5(pg_get_functiondef(p.oid))='3b84465c767dbe5da9cd3c842d94d362') THEN RAISE EXCEPTION 'Definition drift: public.wm_list_board_events'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_r143_column_history_v1' AND md5(pg_get_functiondef(p.oid))='1412fc0f8bd8941e2eb094308712ce8f') THEN RAISE EXCEPTION 'Definition drift: public.wm_r143_column_history_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_restore_board_backup_v4' AND md5(pg_get_functiondef(p.oid))='113b2b8efe873c0e2169e4b59a8580a3') THEN RAISE EXCEPTION 'Definition drift: public.wm_restore_board_backup_v4'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_restore_board_column_recoverable' AND md5(pg_get_functiondef(p.oid))='95f5587cf632de697f5122fba156395f') THEN RAISE EXCEPTION 'Definition drift: public.wm_restore_board_column_recoverable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_set_board_cell' AND md5(pg_get_functiondef(p.oid))='f25556d20a7d09e69953b726ab522194') THEN RAISE EXCEPTION 'Definition drift: public.wm_set_board_cell'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_set_board_cell_if_current' AND md5(pg_get_functiondef(p.oid))='4a16ad48bbaaa96420c715df6a9ecd5a') THEN RAISE EXCEPTION 'Definition drift: public.wm_set_board_cell_if_current'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_spreadsheet_board_batch_once' AND md5(pg_get_functiondef(p.oid))='f4d11c06ab15a83385ac9ff3fda81f1f') THEN RAISE EXCEPTION 'Definition drift: public.wm_spreadsheet_board_batch_once'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='work_board_realtime_broadcast_change' AND md5(pg_get_functiondef(p.oid))='e887693931d028ebb72bc1c21fb84080') THEN RAISE EXCEPTION 'Definition drift: public.work_board_realtime_broadcast_change'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='work_board_validate_column_type' AND md5(pg_get_functiondef(p.oid))='0919e46dfbb2911ad48331c6c5a5a371') THEN RAISE EXCEPTION 'Definition drift: public.work_board_validate_column_type'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='work_board_validate_column_value' AND md5(pg_get_functiondef(p.oid))='f469b4fe3a184353d90659439c369f5a') THEN RAISE EXCEPTION 'Definition drift: public.work_board_validate_column_value'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='work_board_validate_preferences' AND md5(pg_get_functiondef(p.oid))='766ef46c01fc00327b9af0c4734b9257') THEN RAISE EXCEPTION 'Definition drift: public.work_board_validate_preferences'; END IF;
END $drift$;
-- CP-BOARD-STATUS-SECURITY-07: dedicated Status view access control.
-- Qualification and deployment must use this entire transaction.
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='45s';
CREATE TABLE private.wm_status_view_acl_v1(
 column_id uuid PRIMARY KEY REFERENCES public.work_board_columns(id) ON DELETE RESTRICT,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE RESTRICT,
 allowed_user_ids uuid[] NOT NULL,
 changed_by uuid NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX wm_status_view_acl_board_v1_idx ON private.wm_status_view_acl_v1(board_id);
ALTER TABLE private.wm_status_view_acl_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_status_view_acl_v1 FROM PUBLIC,anon,authenticated;

-- Non-governed columns retain existing permissions. An existing ACL never
-- treats a missing, unsigned, wrong-workspace or revoked board member as allowed.
CREATE FUNCTION private.wm_status_can_view_v1(p_column uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.column_id=p_column)
 OR EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.column_id=p_column
 AND auth.uid() IS NOT NULL AND private.wm_board_config_session_active() IS TRUE
 AND public.work_board_access(a.board_id,'view') IS TRUE
 AND (public.work_board_access(a.board_id,'manage') IS TRUE OR auth.uid()=ANY(a.allowed_user_ids)))
$$;
CREATE FUNCTION private.wm_status_board_has_hidden_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.work_board_access(p_board,'view') IS TRUE AND EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.board_id=p_board
 AND NOT private.wm_status_can_view_v1(a.column_id))
$$;
CREATE FUNCTION private.wm_status_view_active_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 WHERE board_id=p_board)
$$;
CREATE FUNCTION private.wm_status_assert_visible_v1(p_column uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.wm_status_can_view_v1(p_column) THEN
   RAISE EXCEPTION 'Column access denied' USING ERRCODE='42501';
 END IF;
END $$;
CREATE FUNCTION private.wm_status_assert_copy_safe_v1(p_board uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- Prevent declassification into copies that cannot carry ACL metadata.
 PERFORM private.wm_status_policy_lock_v1(p_board,false);
 IF private.wm_status_view_active_v1(p_board) THEN
  RAISE EXCEPTION 'Remove column view restrictions before copying or replacing this board' USING ERRCODE='42501';
 END IF;
END $$;
-- Only support independent ordinary boards; fixed native source IDs are excluded.
CREATE FUNCTION private.wm_status_view_eligible_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_status_policy_ordinary_v1(p_board) IS TRUE
 AND p_board NOT IN ('1001f98d-d30f-45a1-a4e2-6182218e8d28','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','2d1af630-f416-4bf5-9da2-bd285253cf5b','3419881a-a980-4df4-89de-28a467955148','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','47df2cdc-503a-4a22-a35c-06f72be5c56b','617c4c0f-e343-4b3b-8456-50d47dcbaf99','7af78b3f-67bf-4600-9aa1-9006d19d486e','8070a1da-9090-476e-be5d-e8f4722adf0d','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','aa0d8acb-5f0e-4628-b0b4-76ef369b9f51','b2dabbd5-a04f-4e99-a8a3-62551cdbfe1d','b520cefe-6abb-446a-abec-ae5589329a99','bb46edd4-ea06-451f-9a26-4375151a36ef','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','fcd61d00-afbb-4104-8662-0675db7ef7c2')
 AND NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_board
    AND c.data_type NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files'))
$$;
REVOKE ALL ON FUNCTION private.wm_status_view_eligible_v1(uuid) FROM PUBLIC,anon,authenticated;
-- Manager operation; only public signed RPCs expose it.

CREATE FUNCTION private.wm_status_view_policy_set_v1(p_board uuid,p_column uuid,p_expected timestamptz,p_allowed uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board,'manage') IS DISTINCT FROM true
 OR private.wm_status_policy_ordinary_v1(p_board) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Ordinary board manage access required' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_status_policy_lock_v1(p_board,true);
 SELECT * INTO b FROM public.work_boards WHERE id=p_board FOR UPDATE;
 IF b.updated_at IS DISTINCT FROM p_expected OR p_expected IS NULL THEN
  RAISE EXCEPTION 'Board changed; refresh before updating column view access' USING ERRCODE='PT409'; END IF;
 IF public.work_board_access(p_board,'manage') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Board access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column AND board_id=p_board FOR UPDATE;
 IF c.id IS NULL OR c.data_type<>'status' OR c.system_key IS NOT NULL OR c.required
 OR NOT(c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_') THEN
  RAISE EXCEPTION 'Custom Status column required' USING ERRCODE='42501'; END IF;
 IF p_allowed IS NULL THEN
  DELETE FROM private.wm_status_view_acl_v1 WHERE column_id=p_column;
 ELSE
  IF NOT private.wm_status_view_eligible_v1(p_board) THEN
   RAISE EXCEPTION 'View restrictions are available only on independent ordinary boards' USING ERRCODE='42501'; END IF;
  IF cardinality(p_allowed)>500 OR array_position(p_allowed,NULL) IS NOT NULL
   OR EXISTS(SELECT 1 FROM unnest(p_allowed) x WHERE NOT EXISTS(
    SELECT 1 FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id
    JOIN public.workspace_members wm ON wm.user_id=m.user_id AND wm.workspace_id=b.workspace_id AND wm.active
    WHERE m.board_id=p_board AND m.user_id=x AND p.status='active')) THEN
   RAISE EXCEPTION 'Only active board members may be selected' USING ERRCODE='42501'; END IF;
  INSERT INTO private.wm_status_view_acl_v1(column_id,board_id,allowed_user_ids,changed_by)
  VALUES(p_column,p_board,ARRAY(SELECT DISTINCT x FROM unnest(p_allowed) x ORDER BY x),actor)
  ON CONFLICT(column_id) DO UPDATE SET allowed_user_ids=excluded.allowed_user_ids,changed_by=actor,changed_at=clock_timestamp();
 END IF;
 PERFORM public.work_board_log(p_board,'column.updated',CASE WHEN p_allowed IS NULL THEN 'Status view restriction removed' ELSE 'Status view access updated' END,
 'column',p_column::text,jsonb_build_object('view_restricted',p_allowed IS NOT NULL));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board RETURNING * INTO b;
 RETURN jsonb_build_object('board_id',p_board,'column_id',p_column,'updated_at',b.updated_at,'restricted',p_allowed IS NOT NULL,'allowed_user_ids',CASE WHEN p_allowed IS NULL THEN NULL ELSE ARRAY(SELECT DISTINCT x FROM unnest(p_allowed) x ORDER BY x) END,'view_restriction_supported',true);
END $$;
REVOKE ALL ON FUNCTION private.wm_status_can_view_v1(uuid),private.wm_status_board_has_hidden_v1(uuid),private.wm_status_view_active_v1(uuid),private.wm_status_assert_visible_v1(uuid),private.wm_status_assert_copy_safe_v1(uuid),private.wm_status_view_policy_set_v1(uuid,uuid,timestamptz,uuid[]) FROM PUBLIC,anon,authenticated;
-- Fail closed on saved-view payloads, which can hold filters and column labels.
GRANT EXECUTE ON FUNCTION private.wm_status_board_has_hidden_v1(uuid) TO authenticated;
CREATE POLICY wm_status_view_saved_view_guard_v1 ON public.work_board_views AS RESTRICTIVE
 FOR SELECT TO authenticated USING (NOT private.wm_status_board_has_hidden_v1(board_id));

CREATE OR REPLACE FUNCTION private.wm_r143c_base_shell(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  out_json jsonb;
  caller uuid := auth.uid();
BEGIN
  IF NOT public.work_board_access(p_board_id, 'view') THEN
    RAISE EXCEPTION 'Board access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'status_view_projection_version', CASE WHEN private.wm_status_policy_ordinary_v1(b.id) OR private.wm_status_view_active_v1(b.id) THEN 1 ELSE 0 END, 'board', to_jsonb(b) || jsonb_build_object(
      'member_role', CASE WHEN public.is_platform_admin(caller) THEN 'owner' ELSE m.role END,
      'view_mode', coalesce(m.view_mode, 'table')
    ),
    'groups', coalesce((
      SELECT jsonb_agg(to_jsonb(g) ORDER BY g.position, g.id)
      FROM public.work_board_groups g
      WHERE g.board_id = b.id
    ), '[]'::jsonb),
    'members', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', bm.user_id,
          'role', bm.role,
          'display_name', p.display_name,
          'email', p.email
        ) ORDER BY p.display_name, p.email
      )
      FROM public.work_board_members bm
      JOIN public.profiles p ON p.id = bm.user_id
      WHERE bm.board_id = b.id
    ), '[]'::jsonb),
    'columns', coalesce((
      SELECT jsonb_agg(to_jsonb(c) ORDER BY c.position, c.id)
      FROM public.work_board_columns c
      WHERE c.board_id = b.id AND private.wm_status_can_view_v1(c.id)
    ), '[]'::jsonb)
  )
  INTO out_json
  FROM public.work_boards b
  LEFT JOIN public.work_board_members m
    ON m.board_id = b.id AND m.user_id = caller
  WHERE b.id = p_board_id;

  RETURN out_json;
END;
$function$;

CREATE OR REPLACE FUNCTION private.wm_r143c_base_legacy(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare out_json jsonb; caller uuid:=auth.uid();
begin
  if not public.work_board_access(p_board_id,'view') then raise exception 'Board access denied' using errcode='42501'; end if;
  select jsonb_build_object(
    'status_view_projection_version',CASE WHEN private.wm_status_policy_ordinary_v1(b.id) OR private.wm_status_view_active_v1(b.id) THEN 1 ELSE 0 END,'board',to_jsonb(b) || jsonb_build_object('member_role',case when public.is_platform_admin(caller) then 'owner' else m.role end,'view_mode',coalesce(m.view_mode,'table')),
    'groups',coalesce((select jsonb_agg(to_jsonb(g) order by g.position,g.id) from public.work_board_groups g where g.board_id=b.id),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(to_jsonb(i) order by i.position,i.id) from public.work_board_items i where i.board_id=b.id),'[]'::jsonb),
    'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',bm.user_id,'role',bm.role,'display_name',p.display_name,'email',p.email) order by p.display_name,p.email) from public.work_board_members bm join public.profiles p on p.id=bm.user_id where bm.board_id=b.id),'[]'::jsonb),
    'columns',coalesce((select jsonb_agg(to_jsonb(c) order by c.position,c.id) from public.work_board_columns c where c.board_id=b.id and private.wm_status_can_view_v1(c.id)),'[]'::jsonb),
    'values',coalesce((select jsonb_agg(jsonb_build_object('item_id',v.item_id,'column_id',v.column_id,'value',v.value,'updated_at',v.updated_at)) from public.work_board_item_values v join public.work_board_columns c on c.id=v.column_id where c.board_id=b.id and private.wm_status_can_view_v1(c.id)),'[]'::jsonb)
  ) into out_json
  from public.work_boards b left join public.work_board_members m on m.board_id=b.id and m.user_id=caller where b.id=p_board_id;
  return out_json;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_get_board_items_page(p_board_id uuid, p_after_position integer DEFAULT NULL::integer, p_after_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  out_json jsonb;
  v_counts jsonb := NULL;
  v_limit integer;
BEGIN
  IF (p_after_position IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Cursor position and id must both be supplied' USING ERRCODE = '22023';
  END IF;
  IF p_after_position < 0 THEN
    RAISE EXCEPTION 'Cursor position must be non-negative' USING ERRCODE = '22023';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 THEN
    RAISE EXCEPTION 'Page size must be between 1 and 500' USING ERRCODE = '22023';
  END IF;
  IF NOT public.work_board_access(p_board_id, 'view') THEN
    RAISE EXCEPTION 'Board access denied' USING ERRCODE = '42501';
  END IF;

  v_limit := p_limit;

  IF p_after_position IS NULL THEN
    WITH item_counts AS MATERIALIZED (
      SELECT i.group_id,
             count(*) AS total_count,
             count(*) FILTER (WHERE i.archived_at IS NULL) AS active_count,
             count(*) FILTER (WHERE i.archived_at IS NOT NULL) AS archived_count
      FROM public.work_board_items i
      WHERE i.board_id = p_board_id
      AND NOT private.wm_r143c_hidden_v1(i.group_id)
      GROUP BY i.group_id
    ), board_counts AS MATERIALIZED (
      SELECT coalesce(sum(total_count), 0)::bigint AS total_count,
             coalesce(sum(active_count), 0)::bigint AS active_count,
             coalesce(sum(archived_count), 0)::bigint AS archived_count
      FROM item_counts
    ), group_count_payload AS (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'group_id', group_id,
            'total_count', total_count,
            'active_count', active_count,
            'archived_count', archived_count
          ) ORDER BY group_id
        ),
        '[]'::jsonb
      ) AS groups
      FROM item_counts
    )
    SELECT jsonb_build_object(
      'total_count', board_counts.total_count,
      'active_count', board_counts.active_count,
      'archived_count', board_counts.archived_count,
      'groups', group_count_payload.groups
    )
    INTO v_counts
    FROM board_counts
    CROSS JOIN group_count_payload;
  END IF;

  WITH candidates AS MATERIALIZED (
    SELECT i.*
    FROM public.work_board_items i
    WHERE i.board_id = p_board_id
      AND NOT private.wm_r143c_hidden_v1(i.group_id)
      AND (
        p_after_position IS NULL
        OR (i.position, i.id) > (p_after_position, p_after_id)
      )
    ORDER BY i.position, i.id
    LIMIT v_limit + 1
  ), page AS MATERIALIZED (
    SELECT c.*
    FROM candidates c
    ORDER BY c.position, c.id
    LIMIT v_limit
  ), item_payload AS (
    SELECT coalesce(
      jsonb_agg(to_jsonb(p) ORDER BY p.position, p.id),
      '[]'::jsonb
    ) AS items
    FROM page p
  ), value_payload AS (
    SELECT coalesce(
      jsonb_agg(
        jsonb_build_object(
          'item_id', v.item_id,
          'column_id', v.column_id,
          'value', v.value,
          'updated_at', v.updated_at
        ) ORDER BY v.item_id, v.column_id
      ),
      '[]'::jsonb
    ) AS values_json
    FROM page p
    JOIN public.work_board_item_values v ON v.item_id = p.id
    JOIN public.work_board_columns c
      ON c.id = v.column_id AND c.board_id = p_board_id AND private.wm_status_can_view_v1(c.id)
  ), page_state AS (
    SELECT count(*) > v_limit AS has_more
    FROM candidates
  ), tail AS (
    SELECT p.position, p.id
    FROM page p
    ORDER BY p.position DESC, p.id DESC
    LIMIT 1
  )
  SELECT jsonb_build_object(
    'items', item_payload.items,
    'values', value_payload.values_json,
    'has_more', page_state.has_more,
    'next_cursor', CASE
      WHEN page_state.has_more AND tail.id IS NOT NULL
      THEN jsonb_build_object('position', tail.position, 'id', tail.id)
      ELSE NULL
    END,
    'counts', v_counts
  )
  INTO out_json
  FROM item_payload
  CROSS JOIN value_payload
  CROSS JOIN page_state
  LEFT JOIN tail ON true;

  RETURN out_json;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wm_board_column_descriptions_read(p_board_id uuid, p_expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b public.work_boards%ROWTYPE; v_descriptions jsonb;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before reading descriptions' USING ERRCODE='PT409'; END IF;
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('column_id',c.id,'description',d.description) ORDER BY c.id),'[]'::jsonb) INTO v_descriptions
 FROM public.work_board_columns c JOIN private.wm_column_descriptions d ON d.column_id=c.id
 WHERE c.board_id=b.id AND private.wm_status_can_view_v1(c.id) AND c.visible IS DISTINCT FROM false AND c.system_key IS NULL AND NOT c.required AND (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_');
 RETURN pg_catalog.jsonb_build_object('board_id',b.id,'descriptions',v_descriptions);
END; $function$;

CREATE OR REPLACE FUNCTION public.wm_import_extended_refs_read(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT private.wm_board_config_session_active() OR
    NOT public.work_board_access(p_board_id,'view') THEN
   RAISE EXCEPTION 'Board view access required' USING ERRCODE='42501';
 END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('item_id',r.item_id,
  'column_id',r.column_id,'value',to_jsonb(r.content)))
  FROM public.work_board_import_extended_refs r
  JOIN public.work_board_items i ON i.id=r.item_id AND i.board_id=p_board_id
  JOIN public.work_board_columns c ON c.id=r.column_id AND c.board_id=p_board_id
  WHERE r.board_id=p_board_id AND private.wm_status_can_view_v1(c.id) AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_list_board_events(p_board_id uuid, p_limit integer DEFAULT 80)
 RETURNS TABLE(id bigint, event_type text, message text, entity_type text, entity_id text, payload jsonb, created_at timestamp with time zone, actor_id uuid, actor_name text, actor_email text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select e.id,e.event_type,e.message,e.entity_type,e.entity_id,e.payload,e.created_at,e.actor_id,coalesce(p.display_name,p.email),p.email
  from public.work_board_events e join public.profiles p on p.id=e.actor_id
  where e.board_id=p_board_id and public.work_board_access(p_board_id,'view') AND NOT private.wm_status_board_has_hidden_v1(p_board_id)
  order by e.id desc limit least(greatest(coalesce(p_limit,80),1),200);
$function$;

CREATE OR REPLACE FUNCTION public.wm_get_board_item_workspace(p_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  bid uuid;
  can_edit boolean;
  can_manage boolean;
  result jsonb;
begin
  select board_id into bid from public.work_board_items where id=p_item_id;
  if bid is null or not public.work_board_access(bid,'view') then
    raise exception 'Board access denied' using errcode='42501';
  end if;
  can_edit := public.work_board_access(bid,'edit');
  can_manage := public.work_board_access(bid,'manage');

  select jsonb_build_object(
    'permissions',jsonb_build_object(
      'can_edit',can_edit,
      'can_comment',can_edit,
      'can_attach',can_edit,
      'can_manage',can_manage
    ),
    'updates',coalesce((select jsonb_agg(jsonb_build_object(
      'id',u.id,'body',u.body,'created_by',u.created_by,'author_id',u.created_by,'created_at',u.created_at,'updated_at',u.updated_at,
      'author_name',coalesce(p.display_name,p.email),'author_email',p.email,
      'can_delete',(can_edit and (u.created_by=auth.uid() or can_manage))
    ) order by u.created_at desc,u.id desc)
      from public.work_board_item_updates u
      join public.profiles p on p.id=u.created_by
      where u.item_id=p_item_id),'[]'::jsonb),
    'files',coalesce((select jsonb_agg(jsonb_build_object(
      'id',f.id,'file_name',f.file_name,'mime_type',f.mime_type,'size_bytes',f.size_bytes,'storage_path',f.storage_path,
      'created_by',f.created_by,'author_id',f.created_by,'created_at',f.created_at,
      'author_name',coalesce(p.display_name,p.email),'author_email',p.email,
      'can_delete',(can_edit and (f.created_by=auth.uid() or can_manage))
    ) order by f.created_at desc,f.id desc)
      from public.work_board_item_files f
      join public.profiles p on p.id=f.created_by
      where f.item_id=p_item_id),'[]'::jsonb),
    'activity',coalesce((select jsonb_agg(jsonb_build_object(
      'id',e.id,'event_type',e.event_type,'message',e.message,'payload',e.payload,'created_at',e.created_at,
      'actor_id',e.actor_id,'actor_name',coalesce(p.display_name,p.email),'actor_email',p.email
    ) order by e.id desc)
      from public.work_board_events e
      join public.profiles p on p.id=e.actor_id
      where e.board_id=bid and NOT private.wm_status_board_has_hidden_v1(bid) and e.entity_type='item' and e.entity_id=p_item_id::text),'[]'::jsonb)
  ) into result;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_board_item_workspace_v2(p_board_id uuid, p_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id
  AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item workspace view denied' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
  'canAttach',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'files',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',f.id,'file_name',f.file_name,'mime_type',f.mime_type,'size_bytes',f.size_bytes,'storage_path',f.storage_path,
   'created_at',f.created_at,'author_name',coalesce(nullif(p.display_name,''),'Board member'),
   'sha256',f.attachment_sha256,'update_id',u.id::text,'reply_id',f.reply_id
  ) ORDER BY f.created_at DESC,f.id DESC)
  FROM public.work_board_item_files f LEFT JOIN public.profiles p ON p.id=f.created_by
  LEFT JOIN private.wm_board_update_replies_v1 r ON r.id=f.reply_id
  LEFT JOIN public.work_board_item_updates u ON u.id=coalesce(f.update_id,r.update_id) AND u.board_id=f.board_id AND u.item_id=f.item_id
  WHERE f.board_id=p_board_id AND f.item_id=p_item_id),'[]'::jsonb),
  'activity',coalesce((WITH item_events AS (
    -- Existing item history, including metadata-only rows. Only an explicitly
    -- recorded pair is shown: neither current item values nor dates are inferred.
    SELECT e.id,e.event_type,e.message,e.created_at,e.actor_id,e.payload
    FROM public.work_board_events e WHERE e.board_id=p_board_id AND NOT private.wm_status_board_has_hidden_v1(p_board_id) AND e.entity_type='item' AND e.entity_id=p_item_id::text
    UNION ALL
    -- Bulk status already records a single board event. Project only this item's
    -- explicit participation, and only its own optional change pair. No audit fan-out.
    SELECT e.id,'item.cell_updated'::text,'Bulk status action recorded'::text,e.created_at,e.actor_id,
     jsonb_build_object('column_name',coalesce(ch.item->>'column_name','Status'),
       'group_name',ch.item->'group_name','activity_change',ch.item->'activity_change')
    FROM public.work_board_events e
    LEFT JOIN LATERAL (
      SELECT CASE WHEN count(*)=1 THEN jsonb_agg(x.value)->0 ELSE NULL END AS item
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(e.payload->'activity_changes')='array'
        THEN e.payload->'activity_changes' ELSE '[]'::jsonb END) x(value)
      WHERE x.value->>'item_id'=p_item_id::text
    ) ch ON true
    WHERE e.board_id=p_board_id AND NOT private.wm_status_board_has_hidden_v1(p_board_id) AND e.entity_type='board' AND e.entity_id=p_board_id::text
      AND e.event_type='items.bulk_status' AND jsonb_typeof(e.payload->'item_ids')='array'
      AND e.payload->'item_ids' @> jsonb_build_array(p_item_id::text)
   ), paired AS (
    SELECT e.*,CASE WHEN e.event_type IN ('item.cell_updated','item.updated')
      AND jsonb_typeof(e.payload->'activity_change')='object'
      AND (e.payload->'activity_change') ?& ARRAY['before','after']
      THEN e.payload->'activity_change' ELSE NULL END AS pair FROM item_events e
   ) SELECT jsonb_agg(jsonb_build_object('id',e.id::text,'event_type',e.event_type,'message',e.message,
    'created_at',e.created_at,'actor_id',e.actor_id,'actor_name',coalesce(nullif(p.display_name,''),'Board member'),
    'column_name',CASE WHEN e.event_type='item.cell_updated' AND jsonb_typeof(e.payload->'column_name')='string'
     THEN left(e.payload->>'column_name',240) ELSE NULL END,
    'group_name',CASE WHEN jsonb_typeof(e.payload->'group_name')='string' THEN left(e.payload->>'group_name',240) ELSE NULL END,
    'change',CASE WHEN e.pair IS NOT NULL THEN jsonb_build_object('before',e.pair->'before','after',e.pair->'after',
       'beforeJson',(e.pair->'before')::text,'afterJson',(e.pair->'after')::text) ELSE NULL END
   ) ORDER BY e.created_at DESC,e.id DESC) FROM paired e LEFT JOIN public.profiles p ON p.id=e.actor_id),'[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION private.wm_search_workspace_content_impl(p_query text, p_limit integer DEFAULT 40)
 RETURNS TABLE(board_id uuid, board_name text, board_status text, item_id uuid, item_title text, group_title text, item_status text, is_archived boolean, updated_at timestamp with time zone, match_field text, match_excerpt text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_workspace uuid;
  v_query text;
  v_limit integer;
  v_short_item_ids uuid[] := ARRAY[]::uuid[];
  v_short_cell_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'A signed-in workspace session is required.' USING ERRCODE = '28000';
  END IF;

  v_query := regexp_replace(lower(btrim(coalesce(p_query, ''))), '\s+', ' ', 'g');
  IF length(v_query) < 2 OR length(v_query) > 160 THEN
    RAISE EXCEPTION 'Search text must contain 2–160 characters.' USING ERRCODE = '22023';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 50 THEN
    RAISE EXCEPTION 'Search result limit must be between 1 and 50.' USING ERRCODE = '22023';
  END IF;
  v_limit := p_limit;

  v_workspace := public.current_workspace_id(v_actor);
  IF v_workspace IS NULL THEN
    RETURN;
  END IF;

  -- A dynamic custom plan lets PostgreSQL use the two-character prefix indexes.
  -- The generic cached plan for the multi-branch token join otherwise chose a scan.
  IF length(v_query) = 2 THEN
    EXECUTE $query$
      SELECT coalesce(array_agg(i.id), ARRAY[]::uuid[])
      FROM public.work_board_items i
      JOIN public.work_boards b ON b.id = i.board_id
      WHERE b.workspace_id = $1
        AND b.status IN ('active', 'archived')
        AND public.work_board_access(b.id, 'view')
        AND NOT private.wm_r143c_hidden_v1(i.group_id)
        AND left(lower(coalesce(i.title, '') || ' ' || coalesce(i.notes, '') || ' ' || coalesce(i.status, '')), 2) = $2
    $query$ INTO v_short_item_ids USING v_workspace, v_query;

    EXECUTE $query$
      SELECT coalesce(array_agg(DISTINCT v.item_id), ARRAY[]::uuid[])
      FROM public.work_board_item_values v
      JOIN public.work_board_items i ON i.id = v.item_id
      JOIN public.work_boards b ON b.id = i.board_id
      WHERE b.workspace_id = $1
        AND b.status IN ('active', 'archived')
        AND public.work_board_access(b.id, 'view')
        AND NOT private.wm_r143c_hidden_v1(i.group_id)
        AND private.wm_status_can_view_v1(v.column_id) AND left(lower(coalesce(v.value #>> '{}', v.value::text, '')), 2) = $2
    $query$ INTO v_short_cell_ids USING v_workspace, v_query;
  END IF;

  RETURN QUERY
  WITH tokens AS NOT MATERIALIZED (
    SELECT DISTINCT token.value,
      CASE WHEN length(token.value) < 3 THEN
        replace(replace(replace(token.value, chr(92), chr(92)||chr(92)), '%', chr(92)||'%'), '_', chr(92)||'_') || '%'
      ELSE '%' ||
        replace(replace(replace(token.value, chr(92), chr(92)||chr(92)), '%', chr(92)||'%'), '_', chr(92)||'_') || '%'
      END AS pattern
    FROM unnest(string_to_array(v_query, ' ')) AS token(value)
    WHERE token.value <> ''
  ), visible_boards AS MATERIALIZED (
    SELECT b.id, b.name, b.status
    FROM public.work_boards b
    WHERE b.workspace_id = v_workspace
      AND b.status IN ('active', 'archived')
      AND public.work_board_access(b.id, 'view')
  ), candidate_matches AS (
    SELECT t.value AS token, short_match.item_id
    FROM tokens t
    CROSS JOIN unnest(v_short_item_ids) AS short_match(item_id)
    WHERE length(v_query) = 2
    UNION
    SELECT t.value AS token, short_match.item_id
    FROM tokens t
    CROSS JOIN unnest(v_short_cell_ids) AS short_match(item_id)
    WHERE length(v_query) = 2
    UNION
    SELECT t.value AS token, i.id AS item_id
    FROM tokens t
    JOIN public.work_board_items i
      ON length(v_query) <> 2 AND length(t.value) < 3
      AND left(lower(coalesce(i.title, '') || ' ' || coalesce(i.notes, '') || ' ' || coalesce(i.status, '')), 2) = t.value
    JOIN visible_boards b ON b.id = i.board_id
    UNION
    SELECT t.value AS token, i.id AS item_id
    FROM tokens t
    JOIN public.work_board_items i
      ON length(t.value) >= 3
      AND lower(coalesce(i.title, '') || ' ' || coalesce(i.notes, '') || ' ' || coalesce(i.status, ''))
        LIKE t.pattern ESCAPE E'\\'
    JOIN visible_boards b ON b.id = i.board_id
    UNION
    SELECT t.value AS token, i.id AS item_id
    FROM tokens t
    JOIN public.work_board_items i
      ON position(t.value IN lower(coalesce(i.due_date::text, ''))) > 0
    JOIN visible_boards b ON b.id = i.board_id
    UNION
    SELECT t.value AS token, v.item_id
    FROM tokens t
    JOIN public.work_board_item_values v
      ON private.wm_status_can_view_v1(v.column_id) AND length(v_query) <> 2 AND length(t.value) < 3
      AND left(lower(coalesce(v.value #>> '{}', v.value::text, '')), 2) = t.value
    JOIN public.work_board_items i ON i.id = v.item_id
    JOIN visible_boards b ON b.id = i.board_id
    UNION
    SELECT t.value AS token, v.item_id
    FROM tokens t
    JOIN public.work_board_item_values v
      ON private.wm_status_can_view_v1(v.column_id) AND length(t.value) >= 3
      AND lower(coalesce(v.value #>> '{}', v.value::text, ''))
        LIKE t.pattern ESCAPE E'\\'
    JOIN public.work_board_items i ON i.id = v.item_id
    JOIN visible_boards b ON b.id = i.board_id
  ), matched_item_ids AS (
    SELECT c.item_id
    FROM candidate_matches c
    GROUP BY c.item_id
    HAVING count(*) = (SELECT count(*) FROM tokens)
  ), ranked_items AS (
    SELECT
      i.board_id,
      b.name AS board_name,
      b.status AS board_status,
      i.id AS item_id,
      coalesce(i.title, 'Untitled record') AS item_title,
      g.title AS group_title,
      i.status AS item_status,
      (i.archived_at IS NOT NULL) AS is_archived,
      i.updated_at,
      i.title AS raw_title,
      i.notes AS raw_notes,
      i.due_date::text AS raw_due_date
    FROM matched_item_ids m
    JOIN public.work_board_items i ON i.id = m.item_id
    JOIN visible_boards b ON b.id = i.board_id
    LEFT JOIN public.work_board_groups g
      ON g.id = i.group_id AND g.board_id = i.board_id
    WHERE NOT private.wm_r143c_hidden_v1(i.group_id)
    ORDER BY
      CASE
        WHEN lower(coalesce(i.title, '')) = v_query THEN 0
        WHEN position(v_query IN lower(coalesce(i.title, ''))) = 1 THEN 1
        ELSE 2
      END,
      i.updated_at DESC,
      b.name,
      i.id
    LIMIT v_limit
  )
  SELECT
    r.board_id,
    r.board_name,
    r.board_status,
    r.item_id,
    r.item_title,
    r.group_title,
    r.item_status,
    r.is_archived,
    r.updated_at,
    CASE
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.raw_title, ''))) > 0) THEN 'Record title'
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.raw_notes, ''))) > 0) THEN 'Notes'
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.item_status, ''))) > 0) THEN 'Status'
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.raw_due_date, ''))) > 0) THEN 'Due date'
      WHEN cell_match.column_name IS NOT NULL THEN cell_match.column_name
      ELSE 'Record'
    END AS match_field,
    CASE
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.raw_title, ''))) > 0)
        THEN left(r.raw_title, 160)
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.raw_notes, ''))) > 0)
        THEN substring(r.raw_notes FROM greatest(strpos(lower(r.raw_notes), (
          SELECT t.value FROM tokens t WHERE position(t.value IN lower(r.raw_notes)) > 0 LIMIT 1
        )) - 48, 1) FOR 160)
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.item_status, ''))) > 0)
        THEN left(r.item_status, 160)
      WHEN EXISTS (SELECT 1 FROM tokens t WHERE position(t.value IN lower(coalesce(r.raw_due_date, ''))) > 0)
        THEN r.raw_due_date
      WHEN cell_match.column_name IS NOT NULL
        THEN substring(cell_match.value_text FROM greatest(strpos(lower(cell_match.value_text), (
          SELECT t.value FROM tokens t WHERE position(t.value IN lower(cell_match.value_text)) > 0 LIMIT 1
        )) - 48, 1) FOR 160)
      ELSE left(r.item_title, 160)
    END AS match_excerpt
  FROM ranked_items r
  LEFT JOIN LATERAL (
    SELECT c.name AS column_name,
      coalesce(v.value #>> '{}', v.value::text, '') AS value_text
    FROM public.work_board_item_values v
    JOIN public.work_board_columns c
      ON c.id = v.column_id AND c.board_id = r.board_id
    WHERE v.item_id = r.item_id AND private.wm_status_can_view_v1(v.column_id)
      AND EXISTS (
        SELECT 1 FROM tokens t
        WHERE lower(coalesce(v.value #>> '{}', v.value::text, ''))
          LIKE t.pattern ESCAPE E'\\'
      )
    ORDER BY c.position, c.id
    LIMIT 1
  ) cell_match ON true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wm_board_status_notifications_v1(p_workspace_id uuid, p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid notification page size' USING ERRCODE='22023'; END IF;
 WITH visible AS MATERIALIZED (
  SELECT n.id,n.board_id,n.item_id,n.created_at,n.read_at,b.name AS board_name,c.name AS column_name,
   coalesce((SELECT l->>'name' FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=n.label_id LIMIT 1),'Status changed') AS label_name
  FROM private.wm_status_notification_v1 n JOIN public.work_boards b ON b.id=n.board_id
  JOIN public.work_board_columns c ON c.id=n.column_id AND c.board_id=b.id
  JOIN public.work_board_items i ON i.id=n.item_id AND i.board_id=b.id
  WHERE private.wm_status_can_view_v1(n.column_id) AND n.recipient_id=actor AND n.workspace_id=p_workspace_id AND b.workspace_id=p_workspace_id
  AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND public.work_board_access(b.id,'view') IS TRUE
 ), page AS (SELECT * FROM visible ORDER BY created_at DESC,id DESC LIMIT p_limit)
 SELECT jsonb_build_object('workspace_id',p_workspace_id,'unread_count',(SELECT count(*) FROM visible WHERE read_at IS NULL),
 'rows',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id DESC) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_status_notification_read_v1(p_workspace_id uuid, p_notification_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid();v private.wm_status_notification_v1%ROWTYPE;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 UPDATE private.wm_status_notification_v1 n SET read_at=coalesce(n.read_at,clock_timestamp())
 WHERE private.wm_status_can_view_v1(n.column_id) AND n.id=p_notification_id AND n.recipient_id=actor AND n.workspace_id=p_workspace_id
 AND EXISTS(SELECT 1 FROM public.work_boards b JOIN public.work_board_items i ON i.board_id=b.id
  WHERE b.id=n.board_id AND b.workspace_id=p_workspace_id AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
  AND i.id=n.item_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND public.work_board_access(b.id,'view') IS TRUE)
 RETURNING n.* INTO v;
 IF v.id IS NULL THEN RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',v.id,'workspace_id',v.workspace_id,'read_at',v.read_at);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  i public.work_board_items%rowtype;
  c public.work_board_columns%rowtype;
  current_value jsonb;
  next_title text;
  audit_payload jsonb;
begin
  -- Lock the item to serialize compare-and-set decisions for both system and
  -- custom cells belonging to this item.
  select * into i from public.work_board_items where id=p_item_id for update;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then
    raise exception 'Board edit access denied' using errcode='42501';
  end if;

  -- A NULL column id represents the intrinsic item title. Modern Boards may
  -- intentionally have an empty/custom-only schema, so title concurrency cannot
  -- depend on the presence of a legacy system title column.
  if p_column_id is not null then perform private.wm_status_assert_visible_v1(p_column_id); end if;
  if p_column_id is null then
    current_value:=to_jsonb(i.title);
  else
    select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
    if c.id is null then raise exception 'Column does not belong to this board'; end if;

    if c.system_key='title' then current_value:=to_jsonb(i.title);
    elsif c.system_key='status' then current_value:=coalesce(to_jsonb(i.status),'null'::jsonb);
    elsif c.system_key='assignee' then current_value:=coalesce(to_jsonb(i.assignee_id::text),'null'::jsonb);
    elsif c.system_key='due_date' then current_value:=coalesce(to_jsonb(i.due_date::text),'null'::jsonb);
    elsif c.system_key='notes' then current_value:=to_jsonb(coalesce(i.notes,''));
    else
      select value into current_value from public.work_board_item_values where item_id=i.id and column_id=c.id;
      current_value:=coalesce(current_value,'null'::jsonb);
    end if;
  end if;

  if current_value is distinct from coalesce(p_expected_value,'null'::jsonb) then
    raise exception 'This Board value changed in another session. Reload the latest value before saving.' using errcode='PT409';
  end if;

  if p_column_id is null then
    if p_value is null or jsonb_typeof(p_value)<>'string' then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    next_title:=btrim(p_value#>>'{}');
    if char_length(next_title) not between 1 and 240 then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    update public.work_board_items set title=next_title,updated_by=auth.uid(),updated_at=now() where id=i.id returning title into next_title;
    update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
    audit_payload:=jsonb_build_object('column_id',null,'column_name','Item','column_key','title');
    if private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at) then
      audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(i.board_id,i.group_id,current_value,to_jsonb(next_title));
    end if;
    perform public.work_board_log(i.board_id,'item.cell_updated','Item name updated','item',i.id::text,audit_payload);
  else
    perform public.wm_set_board_cell(p_item_id,p_column_id,p_value);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_set_board_cell(p_item_id uuid, p_column_id uuid, p_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare i public.work_board_items%rowtype; c public.work_board_columns%rowtype; v jsonb; t text; u uuid; d date;
  capture_history boolean:=false; before_value jsonb; after_value jsonb; audit_payload jsonb;
begin
  select * into i from public.work_board_items where id=p_item_id;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  -- Serialize ordinary Board writes against the same item lock as CAS. Do not
  -- change the write path or audit payload of a native/protected application.
  capture_history:=private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at);
  if capture_history then
    select * into i from public.work_board_items where id=p_item_id for update;
    if i.id is null or not public.work_board_access(i.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
    capture_history:=private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at);
  end if;
  select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
  if c.id is null then raise exception 'Column does not belong to this board'; end if;
  perform private.wm_status_assert_visible_v1(c.id);
  v:=public.work_board_validate_column_value(i.board_id,c.id,p_value);
  if capture_history then
    if c.system_key is not null then
      before_value:=case c.system_key when 'title' then to_jsonb(i.title) when 'status' then to_jsonb(i.status)
        when 'assignee' then to_jsonb(i.assignee_id::text) when 'due_date' then to_jsonb(i.due_date::text)
        when 'notes' then to_jsonb(i.notes) end;
    else
      select value into before_value from public.work_board_item_values where item_id=i.id and column_id=c.id for update;
    end if;
  end if;

  if c.system_key is not null then
    t:=case when v is null then null else v#>>'{}' end;
    case c.system_key
      when 'title' then
        if t is null or char_length(t) not between 1 and 240 then raise exception 'Item name must contain 1-240 characters'; end if;
        update public.work_board_items set title=t,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(title) into after_value;
      when 'status' then
        update public.work_board_items set status=t,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(status) into after_value;
      when 'assignee' then
        u:=case when t is null then null else t::uuid end;
        update public.work_board_items set assignee_id=u,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(assignee_id::text) into after_value;
      when 'due_date' then
        d:=case when t is null then null else t::date end;
        update public.work_board_items set due_date=d,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(due_date::text) into after_value;
      when 'notes' then
        update public.work_board_items set notes=coalesce(t,''),updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(notes) into after_value;
    end case;
  else
    if v is null then
      delete from public.work_board_item_values where item_id=i.id and column_id=c.id;
    else
      insert into public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
      values(i.id,c.id,v,auth.uid(),now())
      on conflict(item_id,column_id) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=now()
      returning value into after_value;
    end if;
  end if;
  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
  audit_payload:=jsonb_build_object('column_id',c.id,'column_name',c.name,'column_key',c.column_key);
  if capture_history then
    audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(i.board_id,i.group_id,before_value,after_value);
  end if;
  perform public.work_board_log(i.board_id,'item.cell_updated','Item column updated','item',i.id::text,audit_payload);
end $function$;

CREATE OR REPLACE FUNCTION public.work_board_validate_column_type(p_board_id uuid, p_column_id uuid, p_value jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c public.work_board_columns%rowtype;
  t text; u uuid; d date; start_d date; end_d date;
  is_empty boolean := false;
  raw jsonb; item jsonb; out_arr jsonb := '[]'::jsonb;
  max_people integer; resolved text;
begin
  perform private.wm_status_assert_visible_v1(p_column_id);
  select * into c from public.work_board_columns where id = p_column_id and board_id = p_board_id;
  if c.id is null then raise exception 'Column does not belong to board'; end if;

  if p_value is null or p_value = 'null'::jsonb then
    if c.required then raise exception '% is required', c.name; end if;
    return null;
  end if;

  ---------------------------------------------------------------- people
  -- Accepts a single uuid string (pre-multi-select data) or an array of them.
  if c.data_type = 'people' then
    if jsonb_typeof(p_value) = 'string' then
      t := btrim(p_value#>>'{}');
      raw := case when t = '' then '[]'::jsonb else jsonb_build_array(t) end;
    elsif jsonb_typeof(p_value) = 'array' then
      raw := p_value;
    else
      raise exception '% requires one or more board members', c.name;
    end if;
    if jsonb_array_length(raw) = 0 then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
    begin max_people := nullif(c.config->>'max','')::integer; exception when others then max_people := null; end;
    if max_people is not null and jsonb_array_length(raw) > max_people then
      raise exception '% allows at most % %', c.name, max_people,
        case when max_people = 1 then 'person' else 'people' end;
    end if;
    for item in select value from jsonb_array_elements(raw) loop
      if jsonb_typeof(item) <> 'string' then raise exception '% requires valid board members', c.name; end if;
      begin u := (item#>>'{}')::uuid; exception when others then
        raise exception '% requires a valid board member', c.name; end;
      -- Revision 145: until board invitations are in place, any active
      -- employee of the board's workspace can be assigned, as well as anyone
      -- invited to the board.
      if not exists(select 1 from public.work_board_members where board_id = p_board_id and user_id = u)
         and not exists(
           select 1
           from public.work_boards b
           join public.workspace_members m on m.workspace_id = b.workspace_id and m.user_id = u and m.active = true
           join public.profiles p on p.id = u and p.status = 'active'
           where b.id = p_board_id) then
        raise exception 'Assignee must be an active employee of this workspace';
      end if;
      if not exists(select 1 from jsonb_array_elements_text(out_arr) e(value) where e.value = u::text) then
        out_arr := out_arr || jsonb_build_array(u::text);
      end if;
    end loop;
    return out_arr;
  end if;

  ----------------------------------------------------------------- files
  -- Revision 147: a list of private files in the work-board-files bucket.
  -- Each object lives at <board>/<item>/file-<column>-<file id>; the column
  -- may be another column of this board when values were duplicated.
  if c.data_type = 'files' then
    if jsonb_typeof(p_value) <> 'array' then raise exception '% requires a list of files', c.name; end if;
    if jsonb_array_length(p_value) = 0 then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
    if jsonb_array_length(p_value) > 50 then raise exception '% holds at most 50 files', c.name; end if;
    for item in select value from jsonb_array_elements(p_value) loop
      if jsonb_typeof(item) <> 'object' then raise exception '% requires valid files', c.name; end if;
      begin u := (item->>'id')::uuid; exception when others then
        raise exception '% requires valid files', c.name; end;
      t := coalesce(item->>'path','');
      if split_part(t,'/',1) <> p_board_id::text
         or split_part(t,'/',2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         or split_part(t,'/',3) !~* ('^file-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-' || u::text || '$')
         or split_part(t,'/',4) <> '' then
        raise exception 'A file in % was not uploaded to this board', c.name;
      end if;
      if not wm_internal.work_board_item_belongs_to_board(split_part(t,'/',2)::uuid, p_board_id)
         or not exists(select 1 from public.work_board_columns oc
                       where oc.board_id = p_board_id and oc.id = substr(split_part(t,'/',3), 6, 36)::uuid) then
        raise exception 'A file in % was not uploaded to this board', c.name;
      end if;
      if not exists(select 1 from storage.objects o where o.bucket_id = 'work-board-files' and o.name = t) then
        raise exception 'A file in % has not finished uploading', c.name;
      end if;
      resolved := btrim(coalesce(item->>'name',''));
      if char_length(resolved) not between 1 and 240 or resolved ~ '[[:cntrl:]]' then
        raise exception 'File names in % must contain 1-240 characters', c.name;
      end if;
      if jsonb_typeof(item->'size') <> 'number' or (item->>'size') !~ '^[0-9]+$'
         or (item->>'size')::bigint > 20971520 then
        raise exception 'Files in % must be 20 MB or smaller', c.name;
      end if;
      if lower(coalesce(item->>'mime','')) !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
         or char_length(item->>'mime') > 160 then
        raise exception 'A file in % has an invalid type', c.name;
      end if;
      begin d := (item->>'uploaded_at')::timestamptz::date; perform (item->>'uploaded_by')::uuid;
      exception when others then raise exception 'A file in % has an invalid upload record', c.name; end;
      if not exists(select 1 from jsonb_array_elements(out_arr) e where e->>'id' = u::text) then
        out_arr := out_arr || jsonb_build_array(jsonb_build_object(
          'id', u::text, 'path', t, 'name', resolved, 'size', (item->>'size')::bigint,
          'mime', lower(item->>'mime'), 'uploaded_at', (item->>'uploaded_at')::timestamptz,
          'uploaded_by', (item->>'uploaded_by')::uuid));
      end if;
    end loop;
    return out_arr;
  end if;

  -------------------------------------------------------------- dropdown
  -- Accepts a single option (id or legacy label text) or an array of them.
  if c.data_type = 'dropdown' then
    if jsonb_typeof(p_value) = 'string' then
      t := btrim(p_value#>>'{}');
      raw := case when t = '' then '[]'::jsonb else jsonb_build_array(t) end;
    elsif jsonb_typeof(p_value) = 'array' then
      raw := p_value;
    else
      raise exception '% requires one or more options', c.name;
    end if;
    if jsonb_array_length(raw) = 0 then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
    if coalesce((c.config->>'limit_one')::boolean,false) and jsonb_array_length(raw) > 1 then
      raise exception '% allows only one option', c.name;
    end if;
    for item in select value from jsonb_array_elements(raw) loop
      if jsonb_typeof(item) <> 'string' then raise exception 'Select a valid option for %', c.name; end if;
      t := btrim(item#>>'{}');
      -- Match legacy strings using the existing browser's stable positional IDs.
      -- Fully configured options retain their original IDs and label compatibility.
      select case when jsonb_typeof(o) = 'string' then 'dd_local_'||(ord-1)::text
                  else o->>'id' end into resolved
        from jsonb_array_elements(c.config->'options') with ordinality as opts(o,ord)
        where (jsonb_typeof(o) = 'string' and
              (t = 'dd_local_'||(ord-1)::text or lower(btrim(o#>>'{}')) = lower(t)))
           or (jsonb_typeof(o) = 'object' and
              (o->>'id' = t or lower(o->>'label') = lower(t)))
        order by case when t = (case when jsonb_typeof(o) = 'string' then 'dd_local_'||(ord-1)::text else o->>'id' end)
                      then 0 else 1 end, ord
        limit 1;
      if resolved is null then raise exception 'Select a valid option for %', c.name; end if;
      if not exists(select 1 from jsonb_array_elements_text(out_arr) e(value) where e.value = resolved) then
        out_arr := out_arr || jsonb_build_array(resolved);
      end if;
    end loop;
    return out_arr;
  end if;

  ----------------------------------------------------------------- other
  if c.data_type in ('text','long_text','status','date','url','email') then
    if jsonb_typeof(p_value) <> 'string' then raise exception '% requires a text value', c.name; end if;
    t := btrim(p_value#>>'{}'); is_empty := (t = '');
    if is_empty then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
  end if;

  case c.data_type
    when 'text' then
      if char_length(t) > 1000 then raise exception '% is limited to 1000 characters', c.name; end if;
      return to_jsonb(t);
    when 'long_text' then
      if char_length(t) > 5000 then raise exception '% is limited to 5000 characters', c.name; end if;
      return to_jsonb(t);
    when 'number' then
      if jsonb_typeof(p_value) <> 'number' then raise exception '% requires a number', c.name; end if;
      return p_value;
    when 'checkbox' then
      if jsonb_typeof(p_value) <> 'boolean' then raise exception '% requires true or false', c.name; end if;
      return p_value;
    when 'status' then
      if not exists(select 1 from jsonb_array_elements(c.config->'labels') e where e->>'id' = t) then
        raise exception 'Select a valid status for %', c.name; end if;
      return to_jsonb(t);
    when 'date' then
      -- Optional wall-clock time is kept verbatim when the column enables it.
      if coalesce((c.config->>'include_time')::boolean,false)
         and t ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}$' then
        begin d := left(t,10)::date; exception when others then
          raise exception '% requires a valid date', c.name; end;
        return to_jsonb(d::text || 'T' || right(t,5));
      end if;
      begin d := t::date; exception when others then
        raise exception '% requires a valid date', c.name; end;
      return to_jsonb(d::text);
    when 'url' then
      if t !~* '^https?://[^[:space:]]+$' or char_length(t) > 2000 then
        raise exception '% requires a valid http(s) URL', c.name; end if;
      return to_jsonb(t);
    when 'email' then
      if t !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(t) > 320 then
        raise exception '% requires a valid email address', c.name; end if;
      return to_jsonb(lower(t));
    when 'timeline' then
      if jsonb_typeof(p_value) <> 'object' then raise exception '% requires a start/end date range', c.name; end if;
      if coalesce(p_value->>'start','') = '' and coalesce(p_value->>'end','') = '' then
        if c.required then raise exception '% is required', c.name; end if;
        return null;
      end if;
      begin start_d := (p_value->>'start')::date; end_d := (p_value->>'end')::date;
      exception when others then raise exception '% requires valid start and end dates', c.name; end;
      if end_d < start_d then raise exception '% end date cannot be before its start date', c.name; end if;
      return jsonb_build_object('start',start_d::text,'end',end_d::text);
    else raise exception 'Unsupported column type';
  end case;
end
$function$;

CREATE OR REPLACE FUNCTION public.work_board_validate_column_value(p_board_id uuid, p_column_id uuid, p_value jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c public.work_board_columns%rowtype;
  normalized jsonb;
  rules jsonb;
  rule jsonb;
  op text; rval text;
  size integer; amount numeric; txt text; d date;
  start_d date; end_d date;
begin
  perform private.wm_status_assert_visible_v1(p_column_id);
  select * into c from public.work_board_columns where id = p_column_id and board_id = p_board_id;
  if c.id is null then raise exception 'Column does not belong to board'; end if;

  normalized := public.work_board_validate_column_type(p_board_id, p_column_id, p_value);

  rules := c.config #> '{validation,rules}';
  if coalesce((c.config #>> '{validation,required}')::boolean, false)
     and (normalized is null or normalized = 'null'::jsonb) then
    raise exception '% is required', c.name;
  end if;
  if rules is null or jsonb_typeof(rules) <> 'array' or jsonb_array_length(rules) = 0 then
    return normalized;
  end if;

  -- An absent value has nothing to check beyond the required flag above.
  if normalized is null or normalized = 'null'::jsonb then
    if exists(select 1 from jsonb_array_elements(rules) e
              where e->>'operator' in ('not_empty','must_be_checked')) then
      raise exception '% cannot be empty', c.name;
    end if;
    return normalized;
  end if;

  for rule in select value from jsonb_array_elements(rules) loop
    op := rule->>'operator';
    rval := coalesce(rule->>'value','');

    if op = 'not_empty' then
      if jsonb_typeof(normalized) = 'array' and jsonb_array_length(normalized) = 0 then
        raise exception '% cannot be empty', c.name;
      end if;
      continue;
    end if;

    if op = 'must_be_checked' then
      if normalized <> 'true'::jsonb then raise exception '% must be checked', c.name; end if;
      continue;
    end if;

    if op in ('min_length','max_length','contains','starts_with') then
      txt := normalized #>> '{}';
      if op = 'min_length' and char_length(txt) < rval::numeric then
        raise exception '% must contain at least % characters', c.name, rval; end if;
      if op = 'max_length' and char_length(txt) > rval::numeric then
        raise exception '% must contain at most % characters', c.name, rval; end if;
      if op = 'contains' and position(lower(rval) in lower(txt)) = 0 then
        raise exception '% must contain "%"', c.name, rval; end if;
      if op = 'starts_with' and lower(left(txt, char_length(rval))) <> lower(rval) then
        raise exception '% must start with "%"', c.name, rval; end if;
      continue;
    end if;

    if op in ('min','max','not_zero') then
      amount := (normalized #>> '{}')::numeric;
      if op = 'min' and amount < rval::numeric then
        raise exception '% must be at least %', c.name, rval; end if;
      if op = 'max' and amount > rval::numeric then
        raise exception '% must be at most %', c.name, rval; end if;
      if op = 'not_zero' and amount = 0 then
        raise exception '% cannot be zero', c.name; end if;
      continue;
    end if;

    if op in ('on_or_after','on_or_before') then
      d := left(normalized #>> '{}', 10)::date;
      if op = 'on_or_after' and d < rval::date then
        raise exception '% must be on or after %', c.name, rval; end if;
      if op = 'on_or_before' and d > rval::date then
        raise exception '% must be on or before %', c.name, rval; end if;
      continue;
    end if;

    if op in ('min_items','max_items') then
      size := case when jsonb_typeof(normalized) = 'array'
                   then jsonb_array_length(normalized) else 1 end;
      if op = 'min_items' and size < rval::numeric then
        raise exception '% needs at least % entries', c.name, rval; end if;
      if op = 'max_items' and size > rval::numeric then
        raise exception '% allows at most % entries', c.name, rval; end if;
      continue;
    end if;

    if op in ('min_days','max_days') then
      start_d := (normalized->>'start')::date;
      end_d := (normalized->>'end')::date;
      size := (end_d - start_d) + 1;
      if op = 'min_days' and size < rval::numeric then
        raise exception '% must span at least % days', c.name, rval; end if;
      if op = 'max_days' and size > rval::numeric then
        raise exception '% must span at most % days', c.name, rval; end if;
      continue;
    end if;
  end loop;

  return normalized;
end
$function$;

CREATE OR REPLACE FUNCTION private.wm_r143c_base_dup_board(p_board_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare src public.work_boards%rowtype; new_id uuid; g record; i record; new_gid uuid; new_iid uuid; caller uuid:=auth.uid();
begin
  if not public.work_board_access(p_board_id,'view') then raise exception 'Board access denied' using errcode='42501'; end if;
  perform private.wm_status_assert_copy_safe_v1(p_board_id);
  select * into src from public.work_boards where id=p_board_id;
  insert into public.work_boards(workspace_id,name,description,created_by,updated_by) values(src.workspace_id,left(src.name||' copy',120),src.description,caller,caller) returning id into new_id;
  insert into public.work_board_members(board_id,user_id,role,added_by) values(new_id,caller,'owner',caller);
  insert into public.work_board_members(board_id,user_id,role,added_by)
    select new_id,bm.user_id,case when bm.role='owner' then 'editor' else bm.role end,caller from public.work_board_members bm where bm.board_id=p_board_id and bm.user_id<>caller
    on conflict(board_id,user_id) do nothing;
  insert into public.work_board_columns(board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by)
    select new_id,column_key,name,data_type,system_key,position,visible,required,config,caller,caller from public.work_board_columns where board_id=p_board_id order by position,id;
  for g in select * from public.work_board_groups where board_id=p_board_id order by position loop
    insert into public.work_board_groups(board_id,title,accent_color,position) values(new_id,g.title,coalesce(g.accent_color,'#5b7cfa'),g.position) returning id into new_gid;
    for i in select * from public.work_board_items where group_id=g.id and archived_at is null order by position,id loop
      insert into public.work_board_items(board_id,group_id,title,status,assignee_id,due_date,notes,position,created_by,updated_by)
      values(new_id,new_gid,i.title,i.status,i.assignee_id,i.due_date,i.notes,i.position,caller,caller) returning id into new_iid;
      insert into public.work_board_item_values(item_id,column_id,value,updated_by)
      select new_iid,nc.id,v.value,caller
      from public.work_board_item_values v
      join public.work_board_columns sc on sc.id=v.column_id
      join public.work_board_columns nc on nc.board_id=new_id and nc.column_key=sc.column_key
      where v.item_id=i.id;
    end loop;
  end loop;
  perform public.work_board_log(new_id,'board.created','Board duplicated','board',new_id::text,jsonb_build_object('source_board_id',p_board_id));
  return new_id;
end $function$;

CREATE OR REPLACE FUNCTION private.wm_r143c_base_dup_item(p_item_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare bid uuid; src public.work_board_items%rowtype; new_id uuid; pos integer; nm text;
begin
  select board_id into bid from public.work_board_items where id=p_item_id;
  if bid is null or not public.work_board_access(bid,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  perform private.wm_status_assert_copy_safe_v1(bid);
  perform pg_advisory_xact_lock(hashtextextended(bid::text,0));
  select * into src from public.work_board_items where id=p_item_id and board_id=bid for update;
  if src.id is null or not public.work_board_access(bid,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;

  if src.archived_at is null then
    pos:=src.position+1;
    update public.work_board_items set position=position+1,updated_at=now()
      where board_id=bid and group_id=src.group_id and id<>src.id and archived_at is null and position>=pos;
  else
    select count(*) into pos from public.work_board_items where board_id=bid and group_id=src.group_id and archived_at is null;
  end if;

  nm:=left(src.title||' copy',240);
  insert into public.work_board_items(board_id,group_id,title,status,assignee_id,due_date,notes,position,created_by,updated_by,archived_at)
  values(bid,src.group_id,nm,src.status,src.assignee_id,src.due_date,src.notes,pos,auth.uid(),auth.uid(),null)
  returning id into new_id;
  insert into public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
    select new_id,column_id,value,auth.uid(),now() from public.work_board_item_values where item_id=src.id;
  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=bid;
  perform public.work_board_log(bid,'item.duplicated','Item duplicated','item',new_id::text,jsonb_build_object('source_item_id',src.id,'title',nm,'position',pos));
  return new_id;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_duplicate_board_column(p_column_id uuid, p_with_values boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c public.work_board_columns%rowtype; new_id uuid; nm text; n integer:=1; v jsonb; item record;
begin
  select * into c from public.work_board_columns where id=p_column_id;
  if c.id is null or not public.work_board_access(c.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  perform private.wm_status_assert_copy_safe_v1(c.board_id);
  if (select count(*) from public.work_board_columns where board_id=c.board_id)>=30 then raise exception 'A board can contain at most 30 columns'; end if;
  nm:=left(c.name||' copy',80); while exists(select 1 from public.work_board_columns where board_id=c.board_id and lower(name)=lower(nm)) loop n:=n+1; nm:=left(c.name||' copy '||n,80); end loop;
  new_id:=public.wm_add_board_column_at(c.board_id,nm,c.data_type,c.config,c.position+1);
  if p_with_values then
    for item in select * from public.work_board_items where board_id=c.board_id loop
      if c.system_key='title' then v:=to_jsonb(item.title);
      elsif c.system_key='status' then v:=case when item.status is null then null else to_jsonb(item.status) end;
      elsif c.system_key='assignee' then v:=case when item.assignee_id is null then null else to_jsonb(item.assignee_id::text) end;
      elsif c.system_key='due_date' then v:=case when item.due_date is null then null else to_jsonb(item.due_date::text) end;
      elsif c.system_key='notes' then v:=case when item.notes='' then null else to_jsonb(item.notes) end;
      else select value into v from public.work_board_item_values where item_id=item.id and column_id=c.id; end if;
      if v is not null then insert into public.work_board_item_values(item_id,column_id,value,updated_by) values(item.id,new_id,public.work_board_validate_column_value(c.board_id,new_id,v),auth.uid()) on conflict(item_id,column_id) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=now(); end if;
      v:=null;
    end loop;
  end if;
  perform public.work_board_log(c.board_id,'column.duplicated','Column duplicated','column',new_id::text,jsonb_build_object('source_column_id',c.id,'with_values',p_with_values));
  return new_id;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_group_operation_v1(p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_destination_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); g public.work_board_groups%ROWTYPE;
 target uuid; new_group uuid; pos integer; mapping jsonb; reason text; v_move boolean:=p_action='move'; bid uuid; source_update record; new_update bigint; source_reply record; new_reply uuid;
BEGIN
 IF actor IS NULL OR p_action IS NULL OR p_action NOT IN ('items','updates','move') OR p_expected_updated_at IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR
 (v_move AND (p_destination_id IS NULL OR p_destination_id=p_board_id)) OR (NOT v_move AND p_destination_id IS NOT NULL) THEN RAISE EXCEPTION 'Invalid group operation' USING ERRCODE='22023'; END IF;
 target:=CASE WHEN v_move THEN p_destination_id ELSE p_board_id END;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 IF target<>p_board_id THEN PERFORM private.wm_status_assert_copy_safe_v1(target); END IF;
 -- Same advisory lock as existing group writers; deterministic order for two boards.
 FOR bid IN SELECT DISTINCT x FROM unnest(ARRAY[p_board_id,target]) AS t(x) ORDER BY x LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(bid::text,0));
  PERFORM 1 FROM public.work_boards WHERE id=bid FOR UPDATE;
 END LOOP;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied after locking' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM public.work_board_groups WHERE board_id=p_board_id AND id=p_group_id FOR UPDATE;
 IF NOT FOUND OR g.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Group changed; refresh before retrying' USING ERRCODE='40001'; END IF;
 IF private.wm_r143c_hidden_v1(p_group_id) THEN RAISE EXCEPTION 'Restore this group before copying or moving it' USING ERRCODE='55000'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE board_id IN (p_board_id,target) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id IN (p_board_id,target) ORDER BY board_id,user_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_items WHERE group_id=g.id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.work_board_columns WHERE board_id IN (p_board_id,target) ORDER BY id FOR UPDATE;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied after membership and schema locks' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id WHERE x.group_id=g.id FOR UPDATE OF v;
 PERFORM 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id FOR UPDATE OF u;
 PERFORM 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items x ON x.id=r.item_id WHERE x.group_id=g.id FOR UPDATE OF r;
 IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN EXECUTE 'SELECT 1 FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.group_id=$1 FOR UPDATE OF s' USING g.id; END IF;
 reason:=private.wm_r142_group_limit_reason_v1(g.id);
 IF reason IS NOT NULL THEN RAISE EXCEPTION '%',reason USING ERRCODE='54000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=g.id AND board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id JOIN public.work_board_columns c ON c.id=v.column_id WHERE x.group_id=g.id AND c.board_id<>p_board_id) THEN RAISE EXCEPTION 'Inconsistent group records' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id AND u.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items x ON x.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE x.group_id=g.id AND (r.board_id<>p_board_id OR c.board_id<>p_board_id)) THEN RAISE EXCEPTION 'Inconsistent group collaboration records' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items x ON x.id=f.item_id WHERE x.group_id=g.id) THEN RAISE EXCEPTION 'Groups with files require a separate reviewed transfer or copy' USING ERRCODE='0A000'; END IF;
 IF to_regprocedure('public.wm_r142_item_updates_read_v1(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'Signed update contract unavailable' USING ERRCODE='55000'; END IF;
 PERFORM private.wm_group_ops_dependencies_v1(g.id,v_move);
 IF v_move THEN
  IF private.wm_group_ops_compatible_v1(p_board_id,target) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Destination columns or membership are incompatible' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<=1 THEN RAISE EXCEPTION 'Source board must retain at least one group' USING ERRCODE='22023'; END IF;
  -- Preserve assignment semantics only with identical membership audiences; no silent owner loss.
  IF EXISTS((SELECT user_id,role FROM public.work_board_members WHERE board_id=p_board_id EXCEPT SELECT user_id,role FROM public.work_board_members WHERE board_id=target)
    UNION ALL (SELECT user_id,role FROM public.work_board_members WHERE board_id=target EXCEPT SELECT user_id,role FROM public.work_board_members WHERE board_id=p_board_id)) THEN RAISE EXCEPTION 'Destination membership differs; transfer requires reviewed access mapping' USING ERRCODE='42501'; END IF;
  SELECT coalesce(max(position),-1)+1 INTO pos FROM public.work_board_groups WHERE board_id=target;
  UPDATE public.work_board_groups SET board_id=target,position=pos,updated_at=clock_timestamp() WHERE id=g.id;
  UPDATE public.work_board_groups SET position=position-1,updated_at=clock_timestamp() WHERE board_id=p_board_id AND position>g.position;
  UPDATE public.work_board_items SET board_id=target,updated_by=actor,updated_at=clock_timestamp() WHERE group_id=g.id;
  UPDATE public.work_board_item_values v SET column_id=d.id,updated_by=actor,updated_at=clock_timestamp()
   FROM public.work_board_columns c JOIN public.work_board_columns d ON d.board_id=target AND lower(d.name)=lower(c.name)
   WHERE c.board_id=p_board_id AND v.column_id=c.id AND EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=v.item_id AND x.group_id=g.id);
  UPDATE public.work_board_import_extended_refs r SET board_id=target,column_id=d.id,updated_by=actor,updated_at=clock_timestamp()
   FROM public.work_board_columns c JOIN public.work_board_columns d ON d.board_id=target AND lower(d.name)=lower(c.name)
   WHERE c.board_id=p_board_id AND r.column_id=c.id AND EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=r.item_id AND x.group_id=g.id);
  UPDATE public.work_board_item_updates u SET board_id=target WHERE EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=u.item_id AND x.group_id=g.id);
  DELETE FROM public.wm_board_group_view_state WHERE board_id=p_board_id AND group_id=g.id;
  new_group:=g.id;
  PERFORM public.work_board_log(p_board_id,'group.transferred_out','Group moved to another board','group',g.id::text,jsonb_build_object('destination_id',target));
  PERFORM public.work_board_log(target,'group.transferred_in','Group received','group',g.id::text,jsonb_build_object('source_id',p_board_id));
 ELSE
  IF EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id=p_board_id AND config->'item_id_v1'='true'::jsonb) AND NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.work_board_items'::regclass AND tgname='wm_item_id_new_item' AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'Generated Item ID allocator unavailable' USING ERRCODE='55000'; END IF;
  -- Advance source revision as well so a repeated stale request cannot duplicate twice.
  UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g.id;
  UPDATE public.work_board_groups SET position=position+1,updated_at=clock_timestamp() WHERE board_id=p_board_id AND position>g.position;
  INSERT INTO public.work_board_groups(board_id,title,position,accent_color) VALUES(p_board_id,left('Duplicate of '||g.title,120),g.position+1,g.accent_color) RETURNING id INTO new_group;
  -- One bounded mapping, reused for set-based writes. Insert parents before dependents.
  SELECT coalesce(jsonb_agg(jsonb_build_object('old_id',id,'new_id',gen_random_uuid()) ORDER BY position,id),'[]'::jsonb) INTO mapping FROM public.work_board_items WHERE group_id=g.id AND archived_at IS NULL;
  INSERT INTO public.work_board_items(id,board_id,group_id,title,status,assignee_id,due_date,notes,position,created_by,updated_by)
   SELECT m.new_id,p_board_id,new_group,i.title,i.status,i.assignee_id,i.due_date,i.notes,i.position,actor,actor FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_items i ON i.id=m.old_id;
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
   SELECT m.new_id,v.column_id,v.value,actor,clock_timestamp() FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_values v ON v.item_id=m.old_id JOIN public.work_board_columns c ON c.id=v.column_id AND c.board_id=p_board_id WHERE c.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb;
  -- Extended references follow normal values so the cell-write override trigger cannot erase the new reference.
  INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by,updated_at)
   SELECT p_board_id,m.new_id,r.column_id,r.content,actor,clock_timestamp() FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_import_extended_refs r ON r.item_id=m.old_id WHERE r.board_id=p_board_id;
  IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN
   EXECUTE 'INSERT INTO private.wm_board_subitems_v1(parent_id,title,owner_id,status,due_date,due_time,created_by) SELECT m.new_id,s.title,s.owner_id,s.status,s.due_date,s.due_time,$2 FROM jsonb_to_recordset($1) AS m(old_id uuid,new_id uuid) JOIN private.wm_board_subitems_v1 s ON s.parent_id=m.old_id WHERE s.archived_at IS NULL ORDER BY s.created_at,s.id' USING mapping,actor;
  END IF;
  IF p_action='updates' THEN
   FOR source_update IN SELECT m.new_id,u.* FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_updates u ON u.item_id=m.old_id WHERE u.board_id=p_board_id ORDER BY u.created_at,u.id LOOP
    INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at,rich_content)
    VALUES(p_board_id,source_update.new_id,source_update.body,source_update.created_by,source_update.created_at,source_update.updated_at,source_update.rich_content) RETURNING id INTO new_update;
    INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id,created_at,notified)
    SELECT new_update,NULL,recipient_id,label,author_id,created_at,false FROM private.wm_board_update_mentions_v1 WHERE update_id=source_update.id AND reply_id IS NULL;
    FOR source_reply IN SELECT * FROM private.wm_board_update_replies_v1 WHERE update_id=source_update.id ORDER BY created_at,id LOOP
     INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,created_at,rich_content,mention_selection) VALUES(new_update,source_reply.author_id,source_reply.body,gen_random_uuid(),source_reply.created_at,source_reply.rich_content,source_reply.mention_selection) RETURNING id INTO new_reply;
     INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id,created_at,notified)
     SELECT new_update,new_reply,recipient_id,label,author_id,created_at,false FROM private.wm_board_update_mentions_v1 WHERE update_id=source_update.id AND reply_id=source_reply.id;
    END LOOP;
   END LOOP;
  END IF;
  PERFORM public.work_board_log(p_board_id,'group.duplicated','Group duplicated','group',new_group::text,jsonb_build_object('source_group_id',g.id,'include_updates',p_action='updates'));
 END IF;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id IN (p_board_id,target);
 RETURN jsonb_build_object('boardId',p_board_id,'sourceGroupId',g.id,'groupId',new_group,'destinationId',target,'action',p_action);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_restore_board_backup_v4(p_snapshot jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  caller uuid:=auth.uid();
  ws uuid;
  b jsonb:=coalesce(p_snapshot->'board','{}'::jsonb);
  target_board_id uuid;
  existing_ws uuid;
  member jsonb;
  grp jsonb;
  col jsonb;
  item jsonb;
  cell jsonb;
  old_user text;
  resolved_user uuid;
  assignee uuid;
  member_map jsonb:='{}'::jsonb;
  column_type text;
  column_config jsonb;
  cell_value jsonb;
  status_column uuid;
  status_value text;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  ws:=public.current_workspace_id(caller);
  if ws is null then raise exception 'Workspace membership required' using errcode='42501'; end if;
  if jsonb_typeof(p_snapshot)<>'object' then raise exception 'Board backup must be an object' using errcode='22023'; end if;
  if jsonb_typeof(coalesce(p_snapshot->'groups','[]'::jsonb))<>'array'
     or jsonb_typeof(coalesce(p_snapshot->'members','[]'::jsonb))<>'array'
     or jsonb_typeof(coalesce(p_snapshot->'columns','[]'::jsonb))<>'array'
     or jsonb_typeof(coalesce(p_snapshot->'items','[]'::jsonb))<>'array'
     or jsonb_typeof(coalesce(p_snapshot->'values','[]'::jsonb))<>'array' then
    raise exception 'Board backup collections must be arrays' using errcode='22023';
  end if;
  begin target_board_id:=(b->>'id')::uuid; exception when others then raise exception 'Board backup identifier is invalid' using errcode='22023'; end;
  if char_length(btrim(coalesce(b->>'name',''))) not between 1 and 120 then raise exception 'Board backup name is invalid' using errcode='22023'; end if;
  if coalesce(b->>'status','active') not in ('active','archived','trashed') then raise exception 'Board backup status is invalid' using errcode='22023'; end if;

  select workspace_id into existing_ws from public.work_boards where id=target_board_id;
  if existing_ws is not null and existing_ws<>ws then raise exception 'Board identifier belongs to another workspace' using errcode='42501'; end if;
  if existing_ws=ws and not public.work_board_access(target_board_id,'manage') then raise exception 'Board owner access is required to replace an existing board' using errcode='42501'; end if;
  if existing_ws=ws then perform private.wm_status_assert_copy_safe_v1(target_board_id); end if;
  if existing_ws=ws then delete from public.work_boards where id=target_board_id; end if;

  insert into public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,archived_at,trashed_at,created_at,updated_at)
  values(
    target_board_id,ws,btrim(b->>'name'),left(coalesce(b->>'description',''),1200),coalesce(b->>'status','active'),caller,caller,
    case when b->>'status'='archived' then now() else null end,
    case when b->>'status'='trashed' then now() else null end,
    now(),now()
  );

  -- Resolve member references by email in the current workspace instead of trusting
  -- user UUIDs from an imported file. The old UUID -> current UUID map is then used
  -- for assignees and People-column values.
  for member in select value from jsonb_array_elements(coalesce(p_snapshot->'members','[]'::jsonb)) loop
    old_user:=nullif(member->>'user_id','');
    select p.id into resolved_user
      from public.profiles p join public.workspace_members wm on wm.user_id=p.id and wm.workspace_id=ws and wm.active=true
      where p.status='active' and lower(p.email)=lower(btrim(coalesce(member->>'email','')))
      limit 1;
    if resolved_user is null then raise exception 'Board member % cannot be resolved in this workspace',coalesce(member->>'email',old_user,'unknown') using errcode='22023'; end if;
    if old_user is not null then member_map:=member_map||jsonb_build_object(old_user,resolved_user::text); end if;
    insert into public.work_board_members(board_id,user_id,role,view_mode,added_by)
    values(
      target_board_id,resolved_user,
      case when resolved_user=caller then 'owner' else case when member->>'role' in ('owner','editor','viewer') then member->>'role' else 'viewer' end end,
      case when resolved_user=caller and b->>'view_mode' in ('table','kanban') then b->>'view_mode' else 'table' end,
      caller
    ) on conflict(board_id,user_id) do update set role=excluded.role,view_mode=excluded.view_mode,updated_at=now();
  end loop;
  insert into public.work_board_members(board_id,user_id,role,view_mode,added_by)
  values(target_board_id,caller,'owner',case when b->>'view_mode' in ('table','kanban') then b->>'view_mode' else 'table' end,caller)
  on conflict(board_id,user_id) do update set role='owner',view_mode=excluded.view_mode,updated_at=now();

  for grp in select value from jsonb_array_elements(coalesce(p_snapshot->'groups','[]'::jsonb)) loop
    insert into public.work_board_groups(id,board_id,title,accent_color,position,created_at,updated_at)
    values(
      (grp->>'id')::uuid,target_board_id,btrim(grp->>'title'),coalesce(nullif(grp->>'accent_color',''),'#5b7cfa'),
      greatest(0,coalesce((grp->>'position')::integer,0)),now(),now()
    );
  end loop;

  for col in select value from jsonb_array_elements(coalesce(p_snapshot->'columns','[]'::jsonb)) loop
    column_type:=col->>'data_type';
    column_config:=public.work_board_normalize_column_config(column_type,coalesce(col->'config','{}'::jsonb));
    insert into public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
    values(
      (col->>'id')::uuid,target_board_id,btrim(col->>'column_key'),btrim(col->>'name'),column_type,nullif(col->>'system_key',''),
      greatest(0,coalesce((col->>'position')::integer,0)),coalesce((col->>'visible')::boolean,true),coalesce((col->>'required')::boolean,false),
      column_config,caller,caller,now(),now()
    );
  end loop;
  select id into status_column from public.work_board_columns where board_id=target_board_id and system_key='status' limit 1;

  for item in select value from jsonb_array_elements(coalesce(p_snapshot->'items','[]'::jsonb)) loop
    assignee:=null;
    if nullif(item->>'assignee_id','') is not null then
      begin assignee:=nullif(member_map->>(item->>'assignee_id'),'')::uuid; exception when others then assignee:=null; end;
      if assignee is null then raise exception 'Board item assignee cannot be resolved' using errcode='22023'; end if;
    end if;
    if not exists(
      select 1 from public.work_board_groups g where g.id=(item->>'group_id')::uuid and g.board_id=target_board_id
    ) then raise exception 'Board item references a group outside the restored board' using errcode='22023'; end if;
    status_value:=nullif(item->>'status','');
    if status_value is not null and status_column is null then
      raise exception 'Board item has a Status value but no system Status column exists' using errcode='22023';
    end if;
    if status_value is not null and status_column is not null then
      if not exists(
        select 1 from public.work_board_columns c, jsonb_array_elements(c.config->'labels') label
        where c.id=status_column and label->>'id'=status_value
      ) then raise exception 'Board item references an invalid Status label' using errcode='22023'; end if;
    end if;
    insert into public.work_board_items(id,board_id,group_id,title,status,assignee_id,due_date,notes,position,archived_at,created_by,updated_by,created_at,updated_at)
    values(
      (item->>'id')::uuid,target_board_id,(item->>'group_id')::uuid,btrim(item->>'title'),status_value,assignee,
      nullif(item->>'due_date','')::date,left(coalesce(item->>'notes',''),5000),greatest(0,coalesce((item->>'position')::integer,0)),
      case when coalesce((item->>'archived')::boolean,false) or nullif(item->>'archived_at','') is not null then now() else null end,
      caller,caller,now(),now()
    );
  end loop;

  for cell in select value from jsonb_array_elements(coalesce(p_snapshot->'values','[]'::jsonb)) loop
    if not exists(
      select 1 from public.work_board_items i where i.id=(cell->>'item_id')::uuid and i.board_id=target_board_id
    ) then raise exception 'Board cell references an item outside the restored board' using errcode='22023'; end if;
    select data_type into column_type from public.work_board_columns where id=(cell->>'column_id')::uuid and board_id=target_board_id;
    if column_type is null then raise exception 'Board cell references an unknown column' using errcode='22023'; end if;
    cell_value:=cell->'value';
    if column_type='people' and cell_value is not null and jsonb_typeof(cell_value)='string' then
      old_user:=cell_value#>>'{}';
      if nullif(old_user,'') is not null then
        if nullif(member_map->>old_user,'') is null then raise exception 'People column value cannot be resolved to a board member' using errcode='22023'; end if;
        cell_value:=to_jsonb(member_map->>old_user);
      end if;
    end if;
    cell_value:=public.work_board_validate_column_value(target_board_id,(cell->>'column_id')::uuid,cell_value);
    if cell_value is not null then
      insert into public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
      values((cell->>'item_id')::uuid,(cell->>'column_id')::uuid,cell_value,caller,now());
    end if;
  end loop;

  if jsonb_typeof(p_snapshot->'preferences')='object' then
    update public.work_board_members
      set preferences=public.work_board_validate_preferences(target_board_id,p_snapshot->'preferences'),updated_at=now()
      where board_id=target_board_id and user_id=caller;
  end if;

  perform public.work_board_log(target_board_id,'board.restored_from_backup','Board restored from Work Management backup','board',target_board_id::text,jsonb_build_object('backupVersion',4));
  return target_board_id;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_board_status_column_operation_v1(p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_target_type text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 b public.work_boards%ROWTYPE;
 c public.work_board_columns%ROWTYPE;
 v record;
 cfg jsonb;
 converted jsonb;
 validated jsonb;
 v_name text;
 suffix text;
 n integer:=1;
 new_id uuid;
 target_type text;
 value_rows integer:=0;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true
 OR auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Board management denied' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('duplicate-only','duplicate-values','convert')
 OR (p_action='convert' AND (p_target_type IS NULL OR p_target_type NOT IN ('text','long_text','dropdown')))
 OR (p_action IN ('duplicate-only','duplicate-values') AND p_target_type IS NOT NULL) THEN
  RAISE EXCEPTION 'Unsupported Status operation' USING ERRCODE='22023';
 END IF;
 -- Same per-board legacy import/group/item-create advisory key, plus the
 -- dedicated Status policy lock. NOWAIT means concurrent work is retried,
 -- not blocked on unrelated boards or tables.
 IF NOT pg_try_advisory_xact_lock(hashtextextended(p_board_id::text,0)) THEN
  RAISE EXCEPTION 'Board is busy; refresh before retrying' USING ERRCODE='PT409'; END IF;
 PERFORM private.wm_status_policy_lock_v1(p_board_id);
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 IF b.id IS NULL OR NOT private.wm_status_policy_ordinary_v1(b.id)
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Only ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF private.wm_r143c_board_has_recovery_v1(b.id) THEN
  RAISE EXCEPTION 'Restore recovered groups before changing columns' USING ERRCODE='PT409'; END IF;
 -- Ordinary single-cell/CAS writers lock items before reading column types.
 -- Import, group and item-create writers share the legacy advisory key.
 -- Limit interactive operations to prevent excessively long transactions.
 IF (SELECT count(*) FROM public.work_board_items WHERE board_id=b.id)>5000 THEN
  RAISE EXCEPTION 'Board exceeds interactive Status operation limit (5000 items)' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE board_id=b.id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_groups WHERE board_id=b.id ORDER BY id FOR SHARE NOWAIT;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN
  RAISE EXCEPTION 'Board changed; refresh before continuing' USING ERRCODE='PT409';
 END IF;
 PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE NOWAIT;
 IF c.id IS NULL OR c.data_type<>'status' OR c.system_key IS NOT NULL OR c.required
 OR NOT (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_') THEN
  RAISE EXCEPTION 'Only ordinary custom Status columns are supported' USING ERRCODE='42501';
 END IF;
 -- Fail on unknown metadata or references instead of silently dropping them.
 IF jsonb_typeof(c.config->'labels') IS DISTINCT FROM 'array'
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(c.config) k WHERE k NOT IN ('labels','default_label_id','validation'))
 OR EXISTS(SELECT 1 FROM public.work_board_item_values x LEFT JOIN public.work_board_items i ON i.id=x.item_id
           WHERE x.column_id=c.id AND i.board_id IS DISTINCT FROM b.id) THEN
  RAISE EXCEPTION 'Unexpected Status metadata or foreign item reference' USING ERRCODE='22023';
 END IF;
 IF p_action<>'duplicate-only' AND EXISTS(SELECT 1 FROM public.work_board_import_extended_refs WHERE column_id=c.id) THEN
  RAISE EXCEPTION 'Imported extended references require separate qualification' USING ERRCODE='PT409'; END IF;
 IF p_action='convert' AND EXISTS(SELECT 1 FROM private.wm_status_policy_v1 x WHERE x.column_id=c.id
 AND (x.required OR x.allowed_label_ids IS NOT NULL OR x.edit_allowed_user_ids IS NOT NULL OR cardinality(x.notification_recipient_ids)>0)) THEN
  RAISE EXCEPTION 'Remove active Status settings before converting this column' USING ERRCODE='42501'; END IF;
 -- The source label IDs and their mappings have to be valid and unique.
 cfg:=public.work_board_normalize_column_config('status',c.config);
 IF cfg->'labels' IS DISTINCT FROM c.config->'labels' OR cfg->>'default_label_id' IS DISTINCT FROM c.config->>'default_label_id' THEN
  RAISE EXCEPTION 'Status configuration requires separate qualification' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_values x WHERE x.column_id=c.id
  AND x.value IS NOT NULL AND x.value<>'null'::jsonb
  AND (jsonb_typeof(x.value)<>'string' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=x.value#>>'{}'))) THEN
  RAISE EXCEPTION 'Unknown Status cell value; no changes made' USING ERRCODE='22023';
 END IF;
 IF p_action IN ('duplicate-only','duplicate-values') THEN
  IF (SELECT count(*) FROM public.work_board_columns WHERE board_id=b.id)>=30 THEN
   RAISE EXCEPTION 'Board column limit reached' USING ERRCODE='22023';
  END IF;
  LOOP
   suffix:=CASE WHEN n=1 THEN ' copy' ELSE ' copy '||n::text END;
   v_name:=left(c.name,80-char_length(suffix))||suffix;
   EXIT WHEN NOT EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id=b.id AND lower(name)=lower(v_name));
   n:=n+1;
  END LOOP;
  INSERT INTO public.work_board_columns(board_id,column_key,name,data_type,position,config,visible,created_by,updated_by)
   VALUES(b.id,'custom:'||gen_random_uuid()::text,v_name,'status',
    (SELECT coalesce(max(position),-1)+1 FROM public.work_board_columns WHERE board_id=b.id),c.config,c.visible,auth.uid(),auth.uid())
   RETURNING id INTO new_id;
  -- Copy the exact existing rows (including explicit nulls and inactive but
  -- historically valid label IDs), not just the current loaded browser page.
  IF p_action='duplicate-values' THEN
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
   SELECT x.item_id,new_id,x.value,auth.uid(),clock_timestamp()
   FROM public.work_board_item_values x WHERE x.column_id=c.id;
  GET DIAGNOSTICS value_rows=ROW_COUNT;
  END IF;
  target_type:='status';
 ELSE
  new_id:=c.id;target_type:=p_target_type;
  IF target_type='dropdown' THEN
   SELECT public.work_board_normalize_column_config('dropdown',jsonb_build_object('options',
     jsonb_agg(jsonb_build_object('id',l->>'id','label',l->>'name','color',l->>'color') ORDER BY pos),
     'validation',coalesce(c.config->'validation','{}'::jsonb)))
    INTO cfg FROM jsonb_array_elements(c.config->'labels') WITH ORDINALITY AS a(l,pos);
  ELSE
   cfg:=public.work_board_normalize_column_config(target_type,jsonb_build_object('validation',coalesce(c.config->'validation','{}'::jsonb)));
  END IF;
  -- Keep exact source metadata and cell rows (including timestamps) for
  -- authorized recovery review. No public table or read RPC is exposed.
  INSERT INTO private.wm_status_conversion_snapshot_v1(board_id,column_id,converted_by,source_column,source_cells,target_type)
  SELECT b.id,c.id,auth.uid(),to_jsonb(c),
   coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.item_id) FROM public.work_board_item_values x WHERE x.column_id=c.id),'[]'::jsonb),target_type;
  -- In addition to stored null rows, do not convert missing cells into a
  -- column whose preserved existing validation requires nonempty values.
  IF (coalesce((cfg#>>'{validation,required}')::boolean,false)
      OR EXISTS(SELECT 1 FROM jsonb_array_elements(cfg#>'{validation,rules}') z WHERE z->>'operator'='not_empty'))
     AND EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.board_id=b.id AND NOT EXISTS(
      SELECT 1 FROM public.work_board_item_values x WHERE x.item_id=i.id AND x.column_id=c.id AND x.value IS NOT NULL AND x.value<>'null'::jsonb)) THEN
   RAISE EXCEPTION 'Existing blank cells conflict with preserved validation' USING ERRCODE='22023'; END IF;
  UPDATE public.work_board_columns SET data_type=target_type,config=cfg,updated_by=auth.uid(),updated_at=clock_timestamp()
   WHERE id=c.id;
  FOR v IN SELECT item_id,value FROM public.work_board_item_values WHERE column_id=c.id LOOP
   IF v.value IS NULL OR v.value='null'::jsonb THEN
    converted:=v.value;
    PERFORM public.work_board_validate_column_value(b.id,c.id,NULL);
   ELSE
    SELECT CASE WHEN target_type='dropdown' THEN jsonb_build_array(l->>'id') ELSE to_jsonb(l->>'name') END INTO converted FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=v.value#>>'{}';
    IF converted IS NULL THEN RAISE EXCEPTION 'Status mapping missing' USING ERRCODE='22023'; END IF;
    validated:=public.work_board_validate_column_value(b.id,c.id,converted);
    IF validated IS DISTINCT FROM converted THEN
     RAISE EXCEPTION 'Conversion would alter a label value' USING ERRCODE='22023';
    END IF;
   END IF;
   UPDATE public.work_board_item_values SET value=converted,updated_by=auth.uid(),updated_at=clock_timestamp()
    WHERE item_id=v.item_id AND column_id=c.id;
   value_rows:=value_rows+1;
  END LOOP;
 END IF;
 PERFORM public.work_board_log(b.id,CASE WHEN p_action='convert' THEN 'column.updated' ELSE 'column.duplicated' END,
  CASE WHEN p_action='convert' THEN 'Status type converted' ELSE 'Status column duplicated' END,
  'column',new_id::text,jsonb_build_object('source_column_id',c.id,'from_type','status','to_type',target_type,'value_rows',value_rows,'action',p_action));
 UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=clock_timestamp()
  WHERE id=b.id RETURNING updated_at INTO b.updated_at;
 RETURN jsonb_build_object('board_id',b.id,'source_column_id',c.id,'column_id',new_id,
  'action',p_action,'data_type',target_type,'value_rows',value_rows,'updated_at',b.updated_at);
END;
$function$;

CREATE OR REPLACE FUNCTION public.work_board_realtime_broadcast_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  row_data jsonb;
  old_data jsonb;
  board_id uuid;
  item_id uuid;
  entity text;
  entity_id text;
  actor_id uuid;
begin
  if pg_catalog.current_setting('apsyntra.realtime_suppress', true) = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  actor_id := auth.uid();
  row_data := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  old_data := case when tg_op='INSERT' then '{}'::jsonb else to_jsonb(old) end;

  if tg_table_name='work_board_members' and tg_op='UPDATE'
     and coalesce(row_data->>'role','') = coalesce(old_data->>'role','') then
    return new;
  end if;

  entity := case tg_table_name
    when 'work_boards' then 'board'
    when 'work_board_members' then 'member'
    when 'work_board_groups' then 'group'
    when 'work_board_items' then 'item'
    when 'work_board_columns' then 'column'
    when 'work_board_item_values' then 'cell'
    when 'work_board_item_updates' then 'update'
    when 'work_board_item_files' then 'file'
    else null
  end;
  if entity is null then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name='work_boards' then
    board_id := nullif(row_data->>'id','')::uuid;
  else
    board_id := nullif(row_data->>'board_id','')::uuid;
  end if;

  item_id := nullif(row_data->>'item_id','')::uuid;
  if tg_table_name='work_board_items' then item_id := nullif(row_data->>'id','')::uuid; end if;
  if board_id is null and item_id is not null then
    select i.board_id into board_id from public.work_board_items i where i.id=item_id;
  end if;
  if board_id is null then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;

  entity_id := case tg_table_name
    when 'work_boards' then row_data->>'id'
    when 'work_board_members' then row_data->>'user_id'
    when 'work_board_groups' then row_data->>'id'
    when 'work_board_items' then row_data->>'id'
    when 'work_board_columns' then row_data->>'id'
    when 'work_board_item_values' then concat_ws(':', row_data->>'item_id', row_data->>'column_id')
    when 'work_board_item_updates' then row_data->>'id'
    when 'work_board_item_files' then row_data->>'id'
    else null
  end;

  -- All subscribers share one board topic. Never publish sensitive cell/column IDs or actor details.
  IF private.wm_status_view_active_v1(board_id) THEN
   entity := 'board'; entity_id := board_id::text; item_id := NULL; actor_id := NULL;
  END IF;
  perform realtime.send(
    jsonb_build_object(
      'board_id', board_id,
      'entity', entity,
      'entity_id', nullif(entity_id,''),
      'item_id', item_id,
      'action', tg_op,
      'actor_id', actor_id,
      'occurred_at', clock_timestamp()
    ),
    'board-change',
    'board:' || board_id::text,
    true
  );

  if tg_op='DELETE' then return old; end if;
  return new;
end $function$;

-- Conservative schema guard: restricted Status settings cannot be copied,
-- retyped, moved between boards, or removed without explicit declassification.
CREATE FUNCTION private.wm_status_view_schema_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b uuid;
BEGIN
 b:=CASE WHEN TG_OP='DELETE' THEN OLD.board_id ELSE NEW.board_id END;
 IF private.wm_status_policy_ordinary_v1(b) OR private.wm_status_view_active_v1(b) THEN
  PERFORM private.wm_status_policy_lock_v1(b,true);
 END IF;
 IF TG_OP='INSERT' THEN
  IF private.wm_status_view_active_v1(b) AND NEW.data_type NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files') THEN
   RAISE EXCEPTION 'Remove view restrictions before creating dependent column types' USING ERRCODE='42501'; END IF;
  RETURN NEW;
 END IF;
 IF TG_OP='DELETE' THEN
  IF EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.column_id=OLD.id) THEN
   RAISE EXCEPTION 'Remove the column view restriction first' USING ERRCODE='42501'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.board_id IS DISTINCT FROM OLD.board_id AND
    (private.wm_status_view_active_v1(OLD.board_id) OR private.wm_status_view_active_v1(b)) THEN
  RAISE EXCEPTION 'Restricted board column move denied' USING ERRCODE='42501';
 END IF;
 IF private.wm_status_view_active_v1(b) AND NEW.data_type NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files') THEN
  RAISE EXCEPTION 'Remove view restrictions before creating dependent column types' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.column_id=OLD.id)
 AND (NEW.board_id IS DISTINCT FROM OLD.board_id OR NEW.data_type IS DISTINCT FROM OLD.data_type
 OR NEW.system_key IS DISTINCT FROM OLD.system_key OR NEW.column_key IS DISTINCT FROM OLD.column_key
 OR NEW.required IS DISTINCT FROM OLD.required OR NOT private.wm_status_can_view_v1(OLD.id)) THEN
  RAISE EXCEPTION 'Restricted column schema change denied' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wm_status_view_schema_guard_v1 BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_columns
 FOR EACH ROW EXECUTE FUNCTION private.wm_status_view_schema_guard_v1();
REVOKE ALL ON FUNCTION private.wm_status_view_schema_guard_v1() FROM PUBLIC,anon,authenticated;
-- Catch indirect writes from import/bulk and prevent remapping of governed
-- cells. Default seeding on item creation or restoration uses its existing
-- private token and is permitted without exposing the value to the actor.
CREATE FUNCTION private.wm_status_view_cell_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; iid uuid; b uuid; def text; seed boolean:=false;
BEGIN
 IF TG_OP='UPDATE' AND (OLD.column_id<>NEW.column_id OR OLD.item_id<>NEW.item_id)
 AND EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.column_id IN (OLD.column_id,NEW.column_id)) THEN
  RAISE EXCEPTION 'Restricted cell remapping denied' USING ERRCODE='42501';
 END IF;
 IF TG_OP='DELETE' THEN cid:=OLD.column_id;iid:=OLD.item_id;
 ELSE cid:=NEW.column_id;iid:=NEW.item_id; END IF;
 SELECT c.board_id,c.config->>'default_label_id' INTO b,def FROM public.work_board_columns c WHERE c.id=cid;
 IF b IS NOT NULL AND (private.wm_status_policy_ordinary_v1(b) OR private.wm_status_view_active_v1(b)) THEN
  PERFORM private.wm_status_policy_lock_v1(b,false);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 a WHERE a.column_id=cid) OR (TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=iid)) THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 PERFORM private.wm_status_policy_lock_v1(b,false);
 IF TG_OP<>'DELETE' THEN
  seed:=NEW.value=to_jsonb(def) AND EXISTS(SELECT 1 FROM private.wm_status_seed_v1 x
  WHERE x.tx_id=txid_current() AND x.column_id=cid);
 END IF;
 IF NOT coalesce(seed,false) THEN PERFORM private.wm_status_assert_visible_v1(cid); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER wm_status_view_cell_guard_v1 BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_values
 FOR EACH ROW EXECUTE FUNCTION private.wm_status_view_cell_guard_v1();
REVOKE ALL ON FUNCTION private.wm_status_view_cell_guard_v1() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.wm_status_view_board_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_status_view_active_v1(OLD.id) AND
 (NEW.workspace_id IS DISTINCT FROM OLD.workspace_id OR NEW.name IS DISTINCT FROM OLD.name
 OR NEW.description IS DISTINCT FROM OLD.description) THEN
  RAISE EXCEPTION 'Remove view restrictions before changing board identity or workspace' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wm_status_view_board_guard_v1 BEFORE UPDATE OF workspace_id,name,description ON public.work_boards
 FOR EACH ROW EXECUTE FUNCTION private.wm_status_view_board_guard_v1();
REVOKE ALL ON FUNCTION private.wm_status_view_board_guard_v1() FROM PUBLIC,anon,authenticated;

-- No sensitive filtered saved-view payload for excluded members.
CREATE OR REPLACE FUNCTION public.wm_board_views_read(p_board_id uuid)
 RETURNS SETOF work_board_views
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.* from public.work_board_views v
  where v.board_id = p_board_id and public.work_board_access(p_board_id, 'read') and NOT private.wm_status_board_has_hidden_v1(p_board_id)
  order by v.position, v.created_at;
$function$;
CREATE OR REPLACE FUNCTION public.wm_board_view_save(p_board_id uuid, p_view_id uuid, p_name text, p_filters jsonb, p_sort jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  nm text := btrim(coalesce(p_name, ''));
  target uuid;
  next_position integer;
begin
  IF private.wm_status_board_has_hidden_v1(p_board_id) THEN
   RAISE EXCEPTION 'Saved views unavailable for this projection' USING ERRCODE='42501'; END IF;
  if not public.work_board_access(p_board_id, 'edit') then
    raise exception 'Board edit access denied' using errcode = '42501';
  end if;
  if char_length(nm) not between 1 and 80 then
    raise exception 'A view name must contain 1-80 characters';
  end if;
  if coalesce(jsonb_typeof(p_filters), 'object') <> 'object' then
    raise exception 'View filters must be an object';
  end if;
  if coalesce(jsonb_typeof(p_sort), 'array') <> 'array' then
    raise exception 'View sort must be an array';
  end if;
  -- A board full of views is almost certainly a runaway client, not intent.
  if p_view_id is null and
     (select count(*) from public.work_board_views where board_id = p_board_id) >= 40 then
    raise exception 'A board can hold at most 40 saved views';
  end if;

  if p_view_id is null then
    select coalesce(max(position) + 1, 0) into next_position
    from public.work_board_views where board_id = p_board_id;
    insert into public.work_board_views(board_id, name, filters, sort, position, created_by, updated_by)
    values (p_board_id, nm, coalesce(p_filters, '{}'::jsonb), coalesce(p_sort, '[]'::jsonb),
            next_position, auth.uid(), auth.uid())
    returning id into target;
    perform public.work_board_log(p_board_id, 'view.created', 'Board view created',
      'view', target::text, jsonb_build_object('name', nm));
  else
    update public.work_board_views
    set name = nm,
        filters = coalesce(p_filters, '{}'::jsonb),
        sort = coalesce(p_sort, '[]'::jsonb),
        updated_by = auth.uid(),
        updated_at = now()
    where id = p_view_id and board_id = p_board_id
    returning id into target;
    if target is null then raise exception 'View does not belong to this board'; end if;
    perform public.work_board_log(p_board_id, 'view.updated', 'Board view updated',
      'view', target::text, jsonb_build_object('name', nm));
  end if;
  return target;
end
$function$;
CREATE OR REPLACE FUNCTION public.wm_board_view_delete(p_board_id uuid, p_view_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare removed text;
begin
  IF private.wm_status_board_has_hidden_v1(p_board_id) THEN
   RAISE EXCEPTION 'Saved views unavailable for this projection' USING ERRCODE='42501'; END IF;
  if not public.work_board_access(p_board_id, 'edit') then
    raise exception 'Board edit access denied' using errcode = '42501';
  end if;
  delete from public.work_board_views
  where id = p_view_id and board_id = p_board_id
  returning name into removed;
  if removed is null then raise exception 'View does not belong to this board'; end if;
  perform public.work_board_log(p_board_id, 'view.deleted', 'Board view deleted',
    'view', p_view_id::text, jsonb_build_object('name', removed));
end
$function$;
CREATE OR REPLACE FUNCTION public.wm_r143_column_history_v1(p_workspace_id uuid, p_tab text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
  actor uuid := auth.uid();
  ws uuid;
  result jsonb;
begin
  if actor is null or private.wm_board_config_session_active() is distinct from true then
    raise exception 'Signed active session required' using errcode = '42501';
  end if;
  ws := public.current_workspace_id(actor);
  if ws is null or ws is distinct from p_workspace_id
     or not exists(select 1 from public.profiles p where p.id = actor and p.status = 'active') then
    raise exception 'Active workspace required' using errcode = '42501';
  end if;
  -- Deleted columns are a trash concept only; the archive tab has none.
  if p_tab is null or p_tab not in ('archive', 'trash') then
    raise exception 'Invalid column history tab' using errcode = '22023';
  end if;
  if p_tab = 'archive' then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_at desc, r.id), '[]'::jsonb)
  into result
  from (
    select
      d.deletion_id                        as id,
      d.board_id                           as board_id,
      p_workspace_id                       as workspace_id,
      'Columns'::text                      as type,
      'trash'::text                        as tab,
      coalesce(d.column_snapshot->>'name', 'Column') as title,
      b.name                               as board_name,
      coalesce(pr.display_name, pr.email, '') as actor_name,
      d.value_count                        as value_count,
      d.removed_at                         as occurred_at,
      d.removed_at                         as updated_at,
      (d.removed_at + private.wm_recoverable_column_retention()) as expires_at,
      (public.work_board_access(d.board_id, 'manage') is true
        and b.status = 'active'
        and not private.wm_board_is_protected(d.board_id))       as can_restore,
      (public.work_board_access(d.board_id, 'manage') is true)   as can_delete
    from private.wm_recoverable_deleted_columns d
    join public.work_boards b on b.id = d.board_id
    left join public.profiles pr on pr.id = d.removed_by
    where b.workspace_id = p_workspace_id
      and d.restored_at is null
      and d.removed_at >= now() - private.wm_recoverable_column_retention()
      and public.work_board_access(d.board_id, 'view') is true AND NOT private.wm_status_board_has_hidden_v1(d.board_id)
  ) r;

  return result;
end
$function$;
CREATE OR REPLACE FUNCTION public.wm_import_board_items_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b public.work_boards%rowtype;
  current_item public.work_board_items%rowtype;
  r jsonb;
  pair record;
  gid uuid;
  iid uuid;
  requested_id uuid;
  cid uuid;
  item_name text;
  operation text;
  expected_item_updated_at timestamptz;
  pos integer;
  created_count integer := 0;
  updated_count integer := 0;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if jsonb_typeof(coalesce(p_rows,'null'::jsonb)) <> 'array' then raise exception 'Import rows must be a JSON array' using errcode='22023'; end if;
  if jsonb_array_length(p_rows) > 100000 then raise exception 'Import row limit exceeded' using errcode='54000'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
  select * into b from public.work_boards where id=p_board_id for update;
  if b.id is null or not public.work_board_access(p_board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'This Board changed after the import preview. Refresh and review the import again.' using errcode='40001';
  end if;

  perform 1 from public.work_board_groups where board_id=p_board_id for update;
  perform 1 from public.work_board_columns where board_id=p_board_id for update;
  perform 1 from public.work_board_items where board_id=p_board_id and archived_at is null for update;
  perform 1 from public.work_board_members where board_id=p_board_id for share;

  for r in select value from jsonb_array_elements(p_rows)
  loop
    if jsonb_typeof(r) <> 'object' then raise exception 'Every import row must be an object' using errcode='22023'; end if;
    operation := lower(btrim(coalesce(r->>'operation','create')));
    if operation not in ('create','update') then raise exception 'Import operation must be create or update' using errcode='22023'; end if;

    item_name := btrim(coalesce(r->>'item_name',''));
    if char_length(item_name) not between 1 and 240 then raise exception 'Item name must contain 1-240 characters' using errcode='22023'; end if;

    begin gid := (r->>'group_id')::uuid; exception when others then raise exception 'Import group identifier is invalid' using errcode='23503'; end;
    if not exists(select 1 from public.work_board_groups where id=gid and board_id=p_board_id) then
      raise exception 'Import group relationship no longer exists' using errcode='23503';
    end if;

    requested_id := null;
    if nullif(btrim(coalesce(r->>'item_id','')),'') is not null then
      begin requested_id := (r->>'item_id')::uuid; exception when others then raise exception 'Import item identifier is invalid' using errcode='22023'; end;
    end if;

    if operation='update' then
      if requested_id is null then raise exception 'Update import rows require Item ID' using errcode='22023'; end if;
      begin expected_item_updated_at := (r->>'expected_item_updated_at')::timestamptz; exception when others then raise exception 'Update import rows require a valid Item Updated At value' using errcode='22023'; end;
      select * into current_item from public.work_board_items where id=requested_id and board_id=p_board_id and archived_at is null for update;
      if current_item.id is null then raise exception 'The imported update item no longer exists on this Board' using errcode='40001'; end if;
      if current_item.updated_at is distinct from expected_item_updated_at then raise exception 'The imported item changed after export. Refresh/export and review the update again.' using errcode='40001'; end if;
      if exists(select 1 from public.work_board_items where board_id=p_board_id and group_id=gid and archived_at is null and id<>requested_id and lower(btrim(title))=lower(item_name)) then
        raise exception 'The imported update now conflicts with another item. Refresh and review the import again.' using errcode='40001';
      end if;

      iid := requested_id;
      if current_item.group_id is distinct from gid then
        select coalesce(max(position),-1)+1 into pos from public.work_board_items where board_id=p_board_id and group_id=gid and archived_at is null and id<>iid;
      else
        pos := current_item.position;
      end if;
      update public.work_board_items
         set group_id=gid,title=item_name,position=pos,updated_by=auth.uid(),updated_at=clock_timestamp()
       where id=iid;
      updated_count := updated_count + 1;
    else
      if exists(select 1 from public.work_board_items where board_id=p_board_id and group_id=gid and archived_at is null and lower(btrim(title))=lower(item_name)) then
        raise exception 'An imported item now conflicts with an existing item. Refresh and review the import again.' using errcode='40001';
      end if;
      if requested_id is not null and exists(select 1 from public.work_board_items where id=requested_id) then
        raise exception 'The requested imported Item ID is already in use. Refresh and reconcile the import.' using errcode='40001';
      end if;
      select count(*) into pos from public.work_board_items where board_id=p_board_id and group_id=gid and archived_at is null;
      if requested_id is null then
        insert into public.work_board_items(board_id,group_id,title,status,position,created_by,updated_by)
        values(p_board_id,gid,item_name,null,pos,auth.uid(),auth.uid()) returning id into iid;
      else
        insert into public.work_board_items(id,board_id,group_id,title,status,position,created_by,updated_by)
        values(requested_id,p_board_id,gid,item_name,null,pos,auth.uid(),auth.uid()) returning id into iid;
      end if;
      created_count := created_count + 1;
    end if;

    if jsonb_typeof(coalesce(r->'values','{}'::jsonb)) <> 'object' then raise exception 'Import row values must be an object' using errcode='22023'; end if;
    for pair in select key,value from jsonb_each(coalesce(r->'values','{}'::jsonb))
    loop
      select id into cid from public.work_board_columns
       where board_id=p_board_id and (column_key=pair.key or id::text=pair.key)
       order by case when column_key=pair.key then 0 else 1 end, position, id limit 1;
      if cid is null then raise exception 'Import column relationship no longer exists: %', pair.key using errcode='23503'; end if;
      perform public.wm_set_board_cell(iid,cid,pair.value);
      cid := null;
    end loop;
    expected_item_updated_at := null;
  end loop;

  update public.work_boards set updated_at=clock_timestamp(),updated_by=auth.uid() where id=p_board_id;
  perform public.work_board_log(
    p_board_id,
    'items.imported',
    'Board items imported',
    'board',
    p_board_id::text,
    jsonb_build_object('created',created_count,'updated',updated_count,'skipped',0,'rejected',0,'affected',created_count+updated_count)
  );
  return jsonb_build_object('created',created_count,'updated',updated_count,'skipped',0,'rejected',0,'affected',created_count+updated_count);
end $function$;
CREATE OR REPLACE FUNCTION public.wm_import_board_wizard_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := auth.uid();
  b public.work_boards%rowtype;
  target_group uuid;
  gp jsonb;
  match_policy jsonb;
  board_match boolean:=false;
  unchanged_value jsonb;
  unchanged_system_key text;
  unchanged_item_id uuid;
  behavior text;
  match_column_id text;
  match_source text;
  match_target uuid;
  match_type text;
  match_system_key text;
  match_value text;
  current_key text;
  known_keys text[] := array[]::text[];
  mapping jsonb;
  definition jsonb;
  record_row jsonb;
  mappings jsonb;
  new_columns jsonb;
  row_values jsonb;
  map_by_source jsonb := '{}'::jsonb;
  columns_by_source jsonb := '{}'::jsonb;
  source_name text;
  source_column_id uuid;
  source_column_type text;
  new_name text;
  new_type text;
  created_column uuid;
  item_name text;
  item_id uuid;
  version_expected timestamptz;
  matches_found integer;
  position_new integer;
  item_mapping_count integer := 0;
  created_items integer := 0;
  updated_items integer := 0;
  skipped_items integer := 0;
  created_columns integer := 0;
  created_groups integer := 0;
  row_count integer;
  column_count integer;
  mapped_value jsonb;
  col_name text;
  column_options jsonb;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if coalesce(jsonb_typeof(p_payload),'') <> 'object' or p_payload->>'contract' is distinct from 'm143-v1' then
    raise exception 'Unsupported wizard import contract' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(p_payload->'mappings'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'rows'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'newColumns'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'group'),'') <> 'object'
     or coalesce(jsonb_typeof(p_payload->'matches'),'') <> 'object' then
    raise exception 'Wizard import requires mappings, rows, group, columns and matching policy' using errcode = '22023';
  end if;
  row_count := jsonb_array_length(p_payload->'rows');
  if row_count not between 1 and 5000 then raise exception 'Wizard import must contain 1-5000 rows' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'mappings') not between 1 and 31 then
    raise exception 'Wizard mapping count must be 1-31' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload->'newColumns') > 30 then raise exception 'Too many new columns' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'newColumns')>0 then
    if not private.wm_board_config_session_active()
       or not public.work_board_access(p_board_id,'manage') then
      raise exception 'Board manage permission required for wizard-created columns'
        using errcode='42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text, 0));
  select * into b from public.work_boards where id=p_board_id for update;
  if b.id is null or b.status <> 'active' or not public.work_board_access(p_board_id,'edit') then
    raise exception 'Active Board edit access is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Board changed after preview; refresh and review before retry' using errcode = 'PT409';
  end if;
  perform 1 from public.work_board_groups where board_id=p_board_id for update;
  perform 1 from public.work_board_columns where board_id=p_board_id for update;
  perform 1 from public.work_board_items where board_id=p_board_id and archived_at is null for update;
  perform 1 from public.work_board_item_values v
    join public.work_board_items i on i.id=v.item_id
    where i.board_id=p_board_id and i.archived_at is null for update of v;
  perform 1 from public.work_board_members where board_id=p_board_id for share;

  -- Import writes are coalesced into one board invalidation below.
  perform pg_catalog.set_config('apsyntra.realtime_suppress', 'on', true);

  gp := p_payload->'group';
  if gp->>'action' = 'existing' then
    begin target_group := (gp->>'groupId')::uuid;
    exception when others then raise exception 'Invalid destination Group ID' using errcode = '22023'; end;
    if not exists (select 1 from public.work_board_groups where id=target_group and board_id=p_board_id) then
      raise exception 'Destination Group no longer belongs to this Board' using errcode = '23503';
    end if;
  elsif gp->>'action' = 'create' then
    new_name := btrim(coalesce(gp->>'name',''));
    if char_length(new_name) not between 1 and 120 then raise exception 'New Group name length is invalid' using errcode = '22023'; end if;
    if exists (select 1 from public.work_board_groups where board_id=p_board_id and lower(btrim(title))=lower(new_name)) then
      raise exception 'Group name now collides with an existing Group' using errcode = 'PT409';
    end if;
    target_group := public.wm_add_board_group(p_board_id,new_name);
    created_groups := 1;
  else
    raise exception 'Unsupported Group action' using errcode = '22023';
  end if;

  select count(*) into column_count from public.work_board_columns where board_id=p_board_id;
  if column_count + jsonb_array_length(p_payload->'newColumns') > 30 then
    raise exception 'The Board supports at most 30 columns' using errcode = '54000';
  end if;
  -- Source headers and destination targets are unique in this transaction.
  mappings := p_payload->'mappings';
  for mapping in select value from jsonb_array_elements(mappings) loop
    if coalesce(jsonb_typeof(mapping),'') <> 'object' then raise exception 'Invalid mapping object' using errcode = '22023'; end if;
    source_name := btrim(coalesce(mapping->>'source',''));
    if source_name='' or char_length(source_name)>240 or map_by_source ? source_name then
      raise exception 'Missing or repeated source header' using errcode = '22023';
    end if;
    if coalesce(mapping->>'action','') not in ('item','skip','existing','create') then
      raise exception 'Unsupported mapping action' using errcode = '22023';
    end if;
    if mapping->>'action' = 'item' then item_mapping_count := item_mapping_count + 1; end if;
    map_by_source := map_by_source || jsonb_build_object(source_name,mapping);
  end loop;
  if item_mapping_count<>1 then raise exception 'Map exactly one primary Item column' using errcode = '22023'; end if;

  new_columns := p_payload->'newColumns';
  for definition in select value from jsonb_array_elements(new_columns) loop
    if coalesce(jsonb_typeof(definition),'')<>'object' then raise exception 'Invalid new column definition' using errcode = '22023'; end if;
    source_name := btrim(coalesce(definition->>'source',''));
    new_name := btrim(coalesce(definition->>'name',''));
    new_type := definition->>'type';
    if char_length(new_name) not between 1 and 80 or source_name='' or columns_by_source ? source_name
       or coalesce(map_by_source->source_name->>'action','') <> 'create'
       or coalesce(map_by_source->source_name->>'name','') <> new_name
       or coalesce(map_by_source->source_name->>'columnType','') <> new_type then
      raise exception 'New column definition is inconsistent with the reviewed mapping' using errcode = '22023';
    end if;
    if coalesce(new_type,'') not in ('text','long_text','number','date','people','checkbox','timeline','email','url') then
      raise exception 'New choice/status columns require explicit configured option approval' using errcode = '22023';
    end if;
    if exists(select 1 from public.work_board_columns where board_id=p_board_id and lower(name)=lower(new_name)) then
      raise exception 'A proposed column name now conflicts' using errcode = 'PT409';
    end if;
    if coalesce(definition->'config','{}'::jsonb)<>'{}'::jsonb then
      raise exception 'Custom column configuration is not supported by contract m143-v1' using errcode = '22023';
    end if;
    created_column := public.wm_add_board_column(p_board_id,new_name,new_type,'{}'::jsonb);
    columns_by_source := columns_by_source || jsonb_build_object(source_name,created_column::text);
    created_columns := created_columns + 1;
  end loop;

  for mapping in select value from jsonb_array_elements(mappings) loop
    source_name := mapping->>'source';
    if mapping->>'action'='create' and not (columns_by_source ? source_name) then
      raise exception 'New column mapping lacks a column definition' using errcode = '22023';
    end if;
    if mapping->>'action'='existing' then
      begin source_column_id := (mapping->>'columnId')::uuid;
      exception when others then raise exception 'Invalid existing column identifier' using errcode = '22023'; end;
      select name, data_type into col_name, source_column_type
        from public.work_board_columns where id=source_column_id and board_id=p_board_id and system_key is distinct from 'title';
      if col_name is null then raise exception 'Existing destination column is not available' using errcode = '23503'; end if;
      if exists(select 1 from jsonb_each_text(columns_by_source) x where x.value=source_column_id::text) then
        raise exception 'Two source headers target one destination column' using errcode = '22023';
      end if;
      columns_by_source := columns_by_source || jsonb_build_object(source_name,source_column_id::text);
    end if;
  end loop;

  match_policy := p_payload->'matches';
  if coalesce(match_policy->>'scope','group') not in ('group','board') then
    raise exception 'Unsupported import matching scope' using errcode='22023';
  end if;
  board_match := coalesce(match_policy->>'scope','group')='board';
  behavior := match_policy->>'behavior';
  if coalesce(behavior,'') not in ('add-new','skip','update') then raise exception 'Unknown match policy' using errcode = '22023'; end if;
  match_column_id := match_policy->>'matchColumnId';
  if behavior <> 'add-new' then
    if coalesce(match_column_id,'')='' then raise exception 'Matching column is required' using errcode = '22023'; end if;
    if not board_match and gp->>'action'='create' and behavior='update' then raise exception 'Cannot update against a newly created Group' using errcode = '22023'; end if;
    if match_column_id<>'item' then
      begin match_target:=match_column_id::uuid;
      exception when others then raise exception 'Invalid match column identifier' using errcode = '22023'; end;
      select data_type,system_key into match_type,match_system_key
        from public.work_board_columns where id=match_target and board_id=p_board_id;
      if match_type not in ('text','email','url','dropdown','status')
         and not (board_match and match_type in ('number','phone')) then
        raise exception 'Matching currently supports Item, Text, Email, URL, Dropdown or Status only' using errcode = '22023';
      end if;
      select x.key into match_source from jsonb_each(columns_by_source) x where x.value#>>'{}'=match_target::text;
      if match_source is null then raise exception 'Match column must be included in the mapped import' using errcode = '22023'; end if;
    else
      select value->>'source' into match_source from jsonb_each(map_by_source) x(key,value) where value->>'action'='item';
    end if;
  end if;

  for record_row in select value from jsonb_array_elements(p_payload->'rows') loop
    if coalesce(jsonb_typeof(record_row),'')<>'object' or coalesce(jsonb_typeof(record_row->'values'),'')<>'object' then
      raise exception 'Invalid import row payload' using errcode='22023';
    end if;
    item_name := btrim(coalesce(record_row->>'title',''));
    if char_length(item_name) not between 1 and 240 then raise exception 'Imported Item name is invalid' using errcode='22023'; end if;
    row_values := record_row->'values';
    for source_name in select jsonb_object_keys(row_values) loop
      if not (columns_by_source ? source_name) then
        raise exception 'Imported values contain an unmapped column' using errcode='22023';
      end if;
    end loop;
    item_id := null;
    if behavior <> 'add-new' then
      if match_column_id = 'item' then match_value := lower(btrim(item_name));
      else match_value := lower(btrim(coalesce(row_values->match_source #>> '{}',''))); end if;
      if board_match and match_type='number' then
        if pg_catalog.jsonb_typeof(row_values->match_source) is distinct from 'number' then
          raise exception 'Numeric matching requires a numeric value' using errcode='22023';
        end if;
        match_value:=pg_catalog.trim_scale((row_values->>match_source)::numeric)::text;
      end if;
      if match_value is null or match_value='' then raise exception 'Matching value must not be empty' using errcode='22023'; end if;
      if match_value = any(known_keys) then raise exception 'Ambiguous repeated source match value' using errcode='PT409'; end if;
      known_keys := array_append(known_keys,match_value);
      if match_column_id='item' then
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(i.title))=match_value;
      elsif match_system_key='status' then
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(coalesce(i.status,'')))=match_value;
      else
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);
      end if;
      if matches_found>1 then raise exception 'Match is ambiguous in target Group' using errcode='PT409'; end if;
      if board_match and (
        not (record_row ? 'expected_item_id') or
        (record_row->>'expected_item_id') is distinct from item_id::text
      ) then
        raise exception 'Matching Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if (behavior='skip' and matches_found=1) or (not board_match and behavior='update' and matches_found=0) then
        skipped_items := skipped_items+1;
        continue;
      end if;
    end if;

    if behavior='update' and (not board_match or item_id is not null) then
      if item_id is null then raise exception 'Expected a unique matching Item' using errcode='PT409'; end if;
      if nullif(record_row->>'expected_item_updated_at','') is null then
        raise exception 'Update requires the current Item version from reviewed preview' using errcode='PT409';
      end if;
      begin version_expected := (record_row->>'expected_item_updated_at')::timestamptz;
      exception when others then raise exception 'Invalid expected Item version' using errcode='22023'; end;
      if not exists(select 1 from public.work_board_items
         where id=item_id and board_id=p_board_id and updated_at=version_expected and archived_at is null) then
        raise exception 'An Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if board_match and record_row->>'expected_unchanged'='true' then
        unchanged_item_id:=item_id;
        if not exists(select 1 from public.work_board_items i where i.id=unchanged_item_id and i.title=item_name) then
          raise exception 'Unchanged Item title differs from preview' using errcode='PT409';
        end if;
        for source_name in select jsonb_object_keys(row_values) loop
          source_column_id := (columns_by_source->>source_name)::uuid;
          select c.system_key into unchanged_system_key from public.work_board_columns c
           where c.id=source_column_id and c.board_id=p_board_id;
          mapped_value:=row_values->source_name;
          if pg_catalog.jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
            mapped_value:=pg_catalog.to_jsonb(mapped_value->>'__aps_extended_ref_v1');
          end if;
          if unchanged_system_key='status' then
            select pg_catalog.to_jsonb(i.status) into unchanged_value from public.work_board_items i where i.id=unchanged_item_id;
          else
            select v.value into unchanged_value from public.work_board_item_values v
             where v.item_id=unchanged_item_id and v.column_id=source_column_id;
            if false then
              select coalesce((select pg_catalog.to_jsonb(r.content) from public.work_board_import_extended_refs r
                       where r.board_id=p_board_id and r.item_id=unchanged_item_id and r.column_id=source_column_id),unchanged_value)
               into unchanged_value;
            end if;
          end if;
          if coalesce(unchanged_value,'null'::jsonb) is distinct from coalesce(mapped_value,'null'::jsonb) then
            raise exception 'Unchanged Item cell differs from preview' using errcode='PT409';
          end if;
        end loop;
        skipped_items:=skipped_items+1;
        continue;
      end if;
      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=(select matched.group_id from public.work_board_items matched where matched.id=item_id) and archived_at is null
        and id<>item_id and lower(btrim(title))=lower(btrim(item_name))) then
        raise exception 'Update would collide with an existing Item title' using errcode='PT409';
      end if;
      update public.work_board_items
         set title=item_name,updated_by=actor,updated_at=clock_timestamp()
       where id=item_id;
      updated_items := updated_items+1;
    else
      select coalesce(max(position),-1)+1 into position_new from public.work_board_items
        where board_id=p_board_id and group_id=target_group and archived_at is null;
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into item_id;
      created_items := created_items+1;
    end if;
    -- Empty imported cells preserve existing values on update (non-destructive).
    for mapping in select value from jsonb_array_elements(mappings) loop
      source_name := mapping->>'source';
      if mapping->>'action' not in ('existing','create') then continue; end if;
      mapped_value := row_values->source_name;
      -- Missing keys are blanks. Only explicit JSON null in the board-wide
      -- contract means clear, through the unchanged authoritative validator.
      if mapped_value is null or (not board_match and mapped_value='null'::jsonb) then continue; end if;
      if mapped_value='null'::jsonb then mapped_value:=NULL; end if;
      source_column_id := (columns_by_source->>source_name)::uuid;
      perform public.wm_set_board_cell(item_id,source_column_id,mapped_value);
    end loop;
  end loop;

  update public.work_boards set updated_at=clock_timestamp(),updated_by=actor where id=p_board_id;
  perform public.work_board_log(p_board_id,'items.imported.wizard','Wizard import committed','board',p_board_id::text,
    jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'columns_created',created_columns,'groups_created',created_groups));
  if created_items + updated_items + created_columns + created_groups > 0 then
    perform realtime.send(
      pg_catalog.jsonb_build_object(
        'board_id', p_board_id,
        'entity', 'board',
        'entity_id', p_board_id::text,
        'item_id', null,
        'action', 'BULK_IMPORT',
        'actor_id', actor,
        'occurred_at', clock_timestamp(),
        'change_count', created_items + updated_items + created_columns + created_groups
      ),
      'board-change',
      'board:' || p_board_id::text,
      true
    );
  end if;

  return jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'rejected',0,
    'affected',created_items+updated_items,'columnsCreated',created_columns,'groupsCreated',created_groups);
end $function$;
CREATE OR REPLACE FUNCTION public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := auth.uid();
  b public.work_boards%rowtype;
  target_group uuid;
  gp jsonb;
  match_policy jsonb;
  board_match boolean:=false;
  unchanged_value jsonb;
  unchanged_system_key text;
  unchanged_item_id uuid;
  behavior text;
  match_column_id text;
  match_source text;
  match_target uuid;
  match_type text;
  match_system_key text;
  match_value text;
  current_key text;
  known_keys text[] := array[]::text[];
  mapping jsonb;
  definition jsonb;
  record_row jsonb;
  mappings jsonb;
  new_columns jsonb;
  row_values jsonb;
  map_by_source jsonb := '{}'::jsonb;
  columns_by_source jsonb := '{}'::jsonb;
  column_meta_by_source jsonb := '{}'::jsonb;
  column_meta jsonb;
  source_column_system_key text;
  source_column_key text;
  source_name text;
  source_column_id uuid;
  source_column_type text;
  new_name text;
  new_type text;
  created_column uuid;
  item_name text;
  v_import_item_id uuid;
  version_expected timestamptz;
  matches_found integer;
  position_new integer;
  item_mapping_count integer := 0;
  created_items integer := 0;
  updated_items integer := 0;
  skipped_items integer := 0;
  created_columns integer := 0;
  created_groups integer := 0;
  row_count integer;
  column_count integer;
  mapped_value jsonb;
  col_name text;
  column_options jsonb;
  extended_text text;
  extended_type text;
  extended_limit integer;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
  if actor is null or not private.wm_board_config_session_active() then
    raise exception 'Active signed board session required' using errcode = '42501';
  end if;
  if coalesce(jsonb_typeof(p_payload),'') <> 'object' or p_payload->>'contract' is distinct from 'm143-v2' then
    raise exception 'Unsupported wizard import contract' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(p_payload->'mappings'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'rows'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'newColumns'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'group'),'') <> 'object'
     or coalesce(jsonb_typeof(p_payload->'matches'),'') <> 'object' then
    raise exception 'Wizard import requires mappings, rows, group, columns and matching policy' using errcode = '22023';
  end if;
  row_count := jsonb_array_length(p_payload->'rows');
  if row_count not between 1 and 5000 then raise exception 'Wizard import must contain 1-5000 rows' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'mappings') not between 1 and 31 then
    raise exception 'Wizard mapping count must be 1-31' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload->'newColumns') > 30 then raise exception 'Too many new columns' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'newColumns')>0 then
    if not private.wm_board_config_session_active()
       or not public.work_board_access(p_board_id,'manage') then
      raise exception 'Board manage permission required for wizard-created columns'
        using errcode='42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text, 0));
  select * into b from public.work_boards where id=p_board_id for update;
  if b.id is null or b.status <> 'active' or not public.work_board_access(p_board_id,'edit') then
    raise exception 'Active Board edit access is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Board changed after preview; refresh and review before retry' using errcode = 'PT409';
  end if;
  perform 1 from public.work_board_groups where board_id=p_board_id for update;
  perform 1 from public.work_board_columns where board_id=p_board_id for update;
  perform 1 from public.work_board_items where board_id=p_board_id and archived_at is null for update;
  perform 1 from public.work_board_item_values v
    join public.work_board_items i on i.id=v.item_id
    where i.board_id=p_board_id and i.archived_at is null for update of v;
  perform 1 from public.work_board_members where board_id=p_board_id for share;

  -- Import writes are coalesced into one board invalidation below.
  perform pg_catalog.set_config('apsyntra.realtime_suppress', 'on', true);

  gp := p_payload->'group';
  if gp->>'action' = 'existing' then
    begin target_group := (gp->>'groupId')::uuid;
    exception when others then raise exception 'Invalid destination Group ID' using errcode = '22023'; end;
    if not exists (select 1 from public.work_board_groups where id=target_group and board_id=p_board_id) then
      raise exception 'Destination Group no longer belongs to this Board' using errcode = '23503';
    end if;
  elsif gp->>'action' = 'create' then
    new_name := btrim(coalesce(gp->>'name',''));
    if char_length(new_name) not between 1 and 120 then raise exception 'New Group name length is invalid' using errcode = '22023'; end if;
    if exists (select 1 from public.work_board_groups where board_id=p_board_id and lower(btrim(title))=lower(new_name)) then
      raise exception 'Group name now collides with an existing Group' using errcode = 'PT409';
    end if;
    target_group := public.wm_add_board_group(p_board_id,new_name);
    created_groups := 1;
  else
    raise exception 'Unsupported Group action' using errcode = '22023';
  end if;

  select count(*) into column_count from public.work_board_columns where board_id=p_board_id;
  if column_count + jsonb_array_length(p_payload->'newColumns') > 30 then
    raise exception 'The Board supports at most 30 columns' using errcode = '54000';
  end if;
  -- Source headers and destination targets are unique in this transaction.
  mappings := p_payload->'mappings';
  for mapping in select value from jsonb_array_elements(mappings) loop
    if coalesce(jsonb_typeof(mapping),'') <> 'object' then raise exception 'Invalid mapping object' using errcode = '22023'; end if;
    source_name := btrim(coalesce(mapping->>'source',''));
    if source_name='' or char_length(source_name)>240 or map_by_source ? source_name then
      raise exception 'Missing or repeated source header' using errcode = '22023';
    end if;
    if coalesce(mapping->>'action','') not in ('item','skip','existing','create') then
      raise exception 'Unsupported mapping action' using errcode = '22023';
    end if;
    if mapping->>'action' = 'item' then item_mapping_count := item_mapping_count + 1; end if;
    map_by_source := map_by_source || jsonb_build_object(source_name,mapping);
  end loop;
  if item_mapping_count<>1 then raise exception 'Map exactly one primary Item column' using errcode = '22023'; end if;

  new_columns := p_payload->'newColumns';
  for definition in select value from jsonb_array_elements(new_columns) loop
    if coalesce(jsonb_typeof(definition),'')<>'object' then raise exception 'Invalid new column definition' using errcode = '22023'; end if;
    source_name := btrim(coalesce(definition->>'source',''));
    new_name := btrim(coalesce(definition->>'name',''));
    new_type := definition->>'type';
    if char_length(new_name) not between 1 and 80 or source_name='' or columns_by_source ? source_name
       or coalesce(map_by_source->source_name->>'action','') <> 'create'
       or coalesce(map_by_source->source_name->>'name','') <> new_name
       or coalesce(map_by_source->source_name->>'columnType','') <> new_type then
      raise exception 'New column definition is inconsistent with the reviewed mapping' using errcode = '22023';
    end if;
    if coalesce(new_type,'') not in ('text','long_text','number','date','people','checkbox','timeline','email','url') then
      raise exception 'New choice/status columns require explicit configured option approval' using errcode = '22023';
    end if;
    if exists(select 1 from public.work_board_columns where board_id=p_board_id and lower(name)=lower(new_name)) then
      raise exception 'A proposed column name now conflicts' using errcode = 'PT409';
    end if;
    if coalesce(definition->'config','{}'::jsonb)<>'{}'::jsonb then
      raise exception 'Custom column configuration is not supported by contract m143-v1' using errcode = '22023';
    end if;
    created_column := public.wm_add_board_column(p_board_id,new_name,new_type,'{}'::jsonb);
    select c.name, c.data_type, c.system_key, c.column_key
      into col_name, source_column_type, source_column_system_key, source_column_key
      from public.work_board_columns c
     where c.id=created_column and c.board_id=p_board_id;
    if col_name is null then
      raise exception 'Created import column could not be re-read' using errcode = '23503';
    end if;
    columns_by_source := columns_by_source || jsonb_build_object(source_name,created_column::text);
    column_meta_by_source := column_meta_by_source || jsonb_build_object(source_name,
      jsonb_build_object('id',created_column,'name',col_name,'data_type',source_column_type,
        'system_key',source_column_system_key,'column_key',source_column_key));
    created_columns := created_columns + 1;
  end loop;

  for mapping in select value from jsonb_array_elements(mappings) loop
    source_name := mapping->>'source';
    if mapping->>'action'='create' and not (columns_by_source ? source_name) then
      raise exception 'New column mapping lacks a column definition' using errcode = '22023';
    end if;
    if mapping->>'action'='existing' then
      begin source_column_id := (mapping->>'columnId')::uuid;
      exception when others then raise exception 'Invalid existing column identifier' using errcode = '22023'; end;
      select c.name, c.data_type, c.system_key, c.column_key
        into col_name, source_column_type, source_column_system_key, source_column_key
        from public.work_board_columns c
       where c.id=source_column_id and c.board_id=p_board_id and c.system_key is distinct from 'title';
      if col_name is null then raise exception 'Existing destination column is not available' using errcode = '23503'; end if;
      if exists(select 1 from jsonb_each_text(columns_by_source) x where x.value=source_column_id::text) then
        raise exception 'Two source headers target one destination column' using errcode = '22023';
      end if;
      columns_by_source := columns_by_source || jsonb_build_object(source_name,source_column_id::text);
      column_meta_by_source := column_meta_by_source || jsonb_build_object(source_name,
        jsonb_build_object('id',source_column_id,'name',col_name,'data_type',source_column_type,
          'system_key',source_column_system_key,'column_key',source_column_key));
    end if;
  end loop;

  match_policy := p_payload->'matches';
  if coalesce(match_policy->>'scope','group') not in ('group','board') then
    raise exception 'Unsupported import matching scope' using errcode='22023';
  end if;
  board_match := coalesce(match_policy->>'scope','group')='board';
  behavior := match_policy->>'behavior';
  if coalesce(behavior,'') not in ('add-new','skip','update') then raise exception 'Unknown match policy' using errcode = '22023'; end if;
  match_column_id := match_policy->>'matchColumnId';
  if behavior <> 'add-new' then
    if coalesce(match_column_id,'')='' then raise exception 'Matching column is required' using errcode = '22023'; end if;
    if not board_match and gp->>'action'='create' and behavior='update' then raise exception 'Cannot update against a newly created Group' using errcode = '22023'; end if;
    if match_column_id<>'item' then
      begin match_target:=match_column_id::uuid;
      exception when others then raise exception 'Invalid match column identifier' using errcode = '22023'; end;
      select data_type,system_key into match_type,match_system_key
        from public.work_board_columns where id=match_target and board_id=p_board_id;
      if match_type not in ('text','email','url','dropdown','status')
         and not (board_match and match_type in ('number','phone')) then
        raise exception 'Matching currently supports Item, Text, Email, URL, Dropdown or Status only' using errcode = '22023';
      end if;
      select x.key into match_source from jsonb_each(columns_by_source) x where x.value#>>'{}'=match_target::text;
      if match_source is null then raise exception 'Match column must be included in the mapped import' using errcode = '22023'; end if;
    else
      select value->>'source' into match_source from jsonb_each(map_by_source) x(key,value) where value->>'action'='item';
    end if;
  end if;

  if behavior <> 'update' then
    select coalesce(max(position),-1)+1 into position_new
      from public.work_board_items
      where board_id=p_board_id and group_id=target_group and archived_at is null;
  end if;

  for record_row in select value from jsonb_array_elements(p_payload->'rows') loop
    if coalesce(jsonb_typeof(record_row),'')<>'object' or coalesce(jsonb_typeof(record_row->'values'),'')<>'object' then
      raise exception 'Invalid import row payload' using errcode='22023';
    end if;
    item_name := btrim(coalesce(record_row->>'title',''));
    if char_length(item_name) not between 1 and 240 then raise exception 'Imported Item name is invalid' using errcode='22023'; end if;
    row_values := record_row->'values';
    for source_name in select jsonb_object_keys(row_values) loop
      if not (columns_by_source ? source_name) then
        raise exception 'Imported values contain an unmapped column' using errcode='22023';
      end if;
    end loop;
    v_import_item_id := null;
    if behavior <> 'add-new' then
      if match_column_id = 'item' then match_value := lower(btrim(item_name));
      else match_value := lower(btrim(coalesce(row_values->match_source #>> '{}',''))); end if;
      if board_match and match_type='number' then
        if pg_catalog.jsonb_typeof(row_values->match_source) is distinct from 'number' then
          raise exception 'Numeric matching requires a numeric value' using errcode='22023';
        end if;
        match_value:=pg_catalog.trim_scale((row_values->>match_source)::numeric)::text;
      end if;
      if match_value is null or match_value='' then raise exception 'Matching value must not be empty' using errcode='22023'; end if;
      if match_value = any(known_keys) then raise exception 'Ambiguous repeated source match value' using errcode='PT409'; end if;
      known_keys := array_append(known_keys,match_value);
      if match_column_id='item' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(i.title))=match_value;
      elsif match_system_key='status' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(coalesce(i.status,'')))=match_value;
      else
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);
      end if;
      if matches_found>1 then raise exception 'Match is ambiguous in target Group' using errcode='PT409'; end if;
      if board_match and (
        not (record_row ? 'expected_item_id') or
        (record_row->>'expected_item_id') is distinct from v_import_item_id::text
      ) then
        raise exception 'Matching Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if (behavior='skip' and matches_found=1) or (not board_match and behavior='update' and matches_found=0) then
        skipped_items := skipped_items+1;
        continue;
      end if;
    end if;

    if behavior='update' and (not board_match or v_import_item_id is not null) then
      if v_import_item_id is null then raise exception 'Expected a unique matching Item' using errcode='PT409'; end if;
      if nullif(record_row->>'expected_item_updated_at','') is null then
        raise exception 'Update requires the current Item version from reviewed preview' using errcode='PT409';
      end if;
      begin version_expected := (record_row->>'expected_item_updated_at')::timestamptz;
      exception when others then raise exception 'Invalid expected Item version' using errcode='22023'; end;
      if not exists(select 1 from public.work_board_items
         where id=v_import_item_id and board_id=p_board_id and updated_at=version_expected and archived_at is null) then
        raise exception 'An Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if board_match and record_row->>'expected_unchanged'='true' then
        unchanged_item_id:=v_import_item_id;
        if not exists(select 1 from public.work_board_items i where i.id=unchanged_item_id and i.title=item_name) then
          raise exception 'Unchanged Item title differs from preview' using errcode='PT409';
        end if;
        for source_name in select jsonb_object_keys(row_values) loop
          source_column_id := (columns_by_source->>source_name)::uuid;
          select c.system_key into unchanged_system_key from public.work_board_columns c
           where c.id=source_column_id and c.board_id=p_board_id;
          mapped_value:=row_values->source_name;
          if pg_catalog.jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
            mapped_value:=pg_catalog.to_jsonb(mapped_value->>'__aps_extended_ref_v1');
          end if;
          if unchanged_system_key='status' then
            select pg_catalog.to_jsonb(i.status) into unchanged_value from public.work_board_items i where i.id=unchanged_item_id;
          else
            select v.value into unchanged_value from public.work_board_item_values v
             where v.item_id=unchanged_item_id and v.column_id=source_column_id;
            if true then
              select coalesce((select pg_catalog.to_jsonb(r.content) from public.work_board_import_extended_refs r
                       where r.board_id=p_board_id and r.item_id=unchanged_item_id and r.column_id=source_column_id),unchanged_value)
               into unchanged_value;
            end if;
          end if;
          if coalesce(unchanged_value,'null'::jsonb) is distinct from coalesce(mapped_value,'null'::jsonb) then
            raise exception 'Unchanged Item cell differs from preview' using errcode='PT409';
          end if;
        end loop;
        skipped_items:=skipped_items+1;
        continue;
      end if;
      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=(select matched.group_id from public.work_board_items matched where matched.id=v_import_item_id) and archived_at is null
        and id<>v_import_item_id and lower(btrim(title))=lower(btrim(item_name))) then
        raise exception 'Update would collide with an existing Item title' using errcode='PT409';
      end if;
      update public.work_board_items
         set title=item_name,updated_by=actor,updated_at=clock_timestamp()
       where id=v_import_item_id;
      updated_items := updated_items+1;
    else
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into v_import_item_id;
      position_new := position_new + 1;
      created_items := created_items+1;
    end if;
    -- Empty imported cells preserve existing values on update (non-destructive).
    for mapping in select value from jsonb_array_elements(mappings) loop
      source_name := mapping->>'source';
      if mapping->>'action' not in ('existing','create') then continue; end if;
      mapped_value := row_values->source_name;
      -- Missing keys are blanks. Only explicit JSON null in the board-wide
      -- contract means clear, through the unchanged authoritative validator.
      if mapped_value is null or (not board_match and mapped_value='null'::jsonb) then continue; end if;
      if mapped_value='null'::jsonb then mapped_value:=NULL; end if;
      source_column_id := (columns_by_source->>source_name)::uuid;
      column_meta := column_meta_by_source->source_name;
      if coalesce(jsonb_typeof(column_meta),'') <> 'object'
         or column_meta->>'id' is distinct from source_column_id::text
         or column_meta->>'name' is null
         or column_meta->>'data_type' is null then
        raise exception 'Import destination column metadata is unavailable' using errcode = '23503';
      end if;
      if jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
        extended_text := mapped_value->>'__aps_extended_ref_v1';
        if column_meta->>'system_key' is not null then
          raise exception 'Extended references require a custom column' using errcode = '22023';
        end if;
        extended_type := column_meta->>'data_type';
        if extended_type not in ('text','long_text','url') or
           jsonb_typeof(mapped_value->'__aps_extended_ref_v1')<>'string' or
           char_length(extended_text)>131072 or char_length(extended_text)<1 then
          raise exception 'Invalid extended reference value or destination type'
            using errcode='22023';
        end if;
        extended_limit:=case extended_type when 'text' then 1000
          when 'url' then 2000 else 5000 end;
        if char_length(extended_text)<=extended_limit then
          raise exception 'Extended reference marker is unnecessary for this value'
            using errcode='22023';
        end if;
        if extended_type='url' and extended_text !~* '^https?://[^[:space:]]+$' then
          raise exception 'Extended URL requires a valid HTTP(S) reference'
            using errcode='22023';
        end if;
        delete from public.work_board_item_values v
          where v.item_id=v_import_item_id and v.column_id=source_column_id;
        insert into public.work_board_import_extended_refs(
          board_id,item_id,column_id,content,updated_by)
        values (p_board_id,v_import_item_id,source_column_id,extended_text,actor)
        on conflict(item_id,column_id) do update set
          content=excluded.content,updated_by=excluded.updated_by,
          updated_at=clock_timestamp();
      else
        delete from public.work_board_import_extended_refs r
          where r.item_id=v_import_item_id and r.column_id=source_column_id;
        perform private.wm_import_set_board_cell_cached(p_board_id,v_import_item_id,source_column_id,mapped_value,column_meta->>'system_key',column_meta->>'name',column_meta->>'column_key');
      end if;
    end loop;
  end loop;

  update public.work_boards set updated_at=clock_timestamp(),updated_by=actor where id=p_board_id;
  perform public.work_board_log(p_board_id,'items.imported.wizard','Wizard import committed','board',p_board_id::text,
    jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'columns_created',created_columns,'groups_created',created_groups));
  if created_items + updated_items + created_columns + created_groups > 0 then
    perform realtime.send(
      pg_catalog.jsonb_build_object(
        'board_id', p_board_id,
        'entity', 'board',
        'entity_id', p_board_id::text,
        'item_id', null,
        'action', 'BULK_IMPORT',
        'actor_id', actor,
        'occurred_at', clock_timestamp(),
        'change_count', created_items + updated_items + created_columns + created_groups
      ),
      'board-change',
      'board:' || p_board_id::text,
      true
    );
  end if;

  return jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'rejected',0,
    'affected',created_items+updated_items,'columnsCreated',created_columns,'groupsCreated',created_groups);
end $function$;
CREATE OR REPLACE FUNCTION public.wm_import_board_wizard_groups_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  section jsonb;
  row_value jsonb;
  proposed jsonb;
  mapping jsonb;
  remapped jsonb := '[]'::jsonb;
  shared jsonb;
  subpayload jsonb;
  answer jsonb;
  result jsonb;
  item jsonb;
  board_version timestamptz;
  v_target_id uuid;
  count_groups int;
  expected_rows int;
  rows_seen int := 0;
  created_total int := 0;
  updated_total int := 0;
  skipped_total int := 0;
  rejected_total int := 0;
  columns_total int := 0;
  groups_total int := 0;
  seen_rows int[] := array[]::int[];
  group_names text[] := array[]::text[];
  target_groups text[] := array[]::text[];
  proposed_names text[] := array[]::text[];
  section_key text;
  section_name text;
  proposed_name text;
  source_row int;
  first_pass boolean := true;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if coalesce(jsonb_typeof(p_payload),'') <> 'object' or p_payload->>'contract' <> 'm14417-v1' then
    raise exception 'Unsupported grouped Board Import contract' using errcode='22023';
  end if;
  if coalesce(jsonb_typeof(p_payload->'groups'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'rows'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'mappings'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'newColumns'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'matches'),'') <> 'object' then
    raise exception 'Grouped import requires groups, rows, mappings and matching policy' using errcode='22023';
  end if;
  count_groups := jsonb_array_length(p_payload->'groups');
  expected_rows := jsonb_array_length(p_payload->'rows');
  if count_groups not between 2 and 25 or expected_rows not between 1 and 5000 then
    raise exception 'Grouped import limits: 2-25 groups and 1-5000 rows' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text, 0));
  select b.updated_at into board_version from public.work_boards b
    where b.id=p_board_id and b.status='active' for update;
  if board_version is null or not public.work_board_access(p_board_id,'edit') then
    raise exception 'Active Board edit access is required' using errcode='42501';
  end if;
  if p_expected_updated_at is null or board_version is distinct from p_expected_updated_at then
    raise exception 'Board changed since grouped import preview' using errcode='PT409';
  end if;
  -- Before ANY write, require distinct group targets and a bijection of source rows.
  for section in select value from jsonb_array_elements(p_payload->'groups') loop
    if coalesce(jsonb_typeof(section),'') <> 'object'
       or coalesce(jsonb_typeof(section->'group'),'') <> 'object'
       or coalesce(jsonb_typeof(section->'rows'),'') <> 'array' then
      raise exception 'Malformed source group' using errcode='22023';
    end if;
    section_name := btrim(coalesce(section->>'name',''));
    if char_length(section_name) not between 1 and 120
       or coalesce(section->>'heading_row','') !~ '^[0-9]+$' then
      raise exception 'Invalid source group name or heading position' using errcode='22023';
    end if;
    if lower(section_name)=any(group_names) then raise exception 'Duplicate source group names' using errcode='22023'; end if;
    group_names := array_append(group_names,lower(section_name));
    if jsonb_array_length(section->'rows')=0 then raise exception 'Every source group must contain items' using errcode='22023'; end if;
    if section->'group'->>'action'='create' then
      proposed_name := lower(btrim(coalesce(section->'group'->>'name','')));
      if proposed_name='' or char_length(proposed_name)>120
         or proposed_name=any(proposed_names) then
        raise exception 'Ambiguous target group name' using errcode='22023';
      end if;
      proposed_names := array_append(proposed_names,proposed_name);
      if exists(select 1 from public.work_board_groups g where g.board_id=p_board_id and lower(btrim(g.title))=proposed_name) then
        raise exception 'The destination group name already exists' using errcode='PT409';
      end if;
    elsif section->'group'->>'action'='existing' then
      begin v_target_id := (section->'group'->>'groupId')::uuid;
      exception when others then raise exception 'Invalid destination group ID' using errcode='22023'; end;
      if not exists(select 1 from public.work_board_groups g where g.id=v_target_id and g.board_id=p_board_id) then
        raise exception 'Destination group is not on this Board' using errcode='23503';
      end if;
      if v_target_id::text=any(target_groups) then raise exception 'Different source groups share a destination' using errcode='22023'; end if;
      target_groups := array_append(target_groups,v_target_id::text);
    else
      raise exception 'Unsupported target group action' using errcode='22023';
    end if;
    for row_value in select value from jsonb_array_elements(section->'rows') loop
      if coalesce(jsonb_typeof(row_value),'') <> 'object' or coalesce(row_value->>'source_row','') !~ '^[0-9]+$' then
        raise exception 'Invalid source row in group' using errcode='22023';
      end if;
      source_row := (row_value->>'source_row')::int;
      if source_row=any(seen_rows) then raise exception 'Source row occurs in more than one group' using errcode='22023'; end if;
      seen_rows := array_append(seen_rows,source_row);
      rows_seen := rows_seen+1;
    end loop;
  end loop;
  if rows_seen<>expected_rows then raise exception 'Unassigned source rows in grouped import' using errcode='22023'; end if;
  -- Root rows are a second, independently supplied proof of group coverage.
  for row_value in select value from jsonb_array_elements(p_payload->'rows') loop
    if (row_value->>'source_row')::int <> all(seen_rows) then
      raise exception 'A root source row is absent from the grouped sections' using errcode='22023';
    end if;
  end loop;
  shared := jsonb_build_object('contract','m143-v1','worksheet',p_payload->'worksheet',
    'mappings',p_payload->'mappings','newColumns',p_payload->'newColumns','matches',p_payload->'matches');
  for section in select value from jsonb_array_elements(p_payload->'groups') loop
    select b.updated_at into board_version from public.work_boards b where b.id=p_board_id for update;
    subpayload := shared || jsonb_build_object('group',section->'group','rows',section->'rows');
    if not first_pass then
      -- The first reviewed M143 call created the proposed columns. Convert all
      -- subsequent sections to mappings of those exact columns, not duplicates.
      remapped := '[]'::jsonb;
      for mapping in select value from jsonb_array_elements(p_payload->'mappings') loop
        if mapping->>'action'='create' then
          select c.id into v_target_id from public.work_board_columns c
            where c.board_id=p_board_id and lower(btrim(c.name))=lower(btrim(mapping->>'name'));
          if v_target_id is null then raise exception 'Created column is missing in subsequent group' using errcode='PT409'; end if;
          mapping := jsonb_build_object('source',mapping->>'source','action','existing','columnId',v_target_id::text);
        end if;
        remapped := remapped || jsonb_build_array(mapping);
      end loop;
      subpayload := subpayload || jsonb_build_object('mappings',remapped,'newColumns','[]'::jsonb);
    end if;
    result := public.wm_import_board_wizard_atomic(p_board_id,board_version,subpayload);
    created_total := created_total + coalesce((result->>'created')::int,0);
    updated_total := updated_total + coalesce((result->>'updated')::int,0);
    skipped_total := skipped_total + coalesce((result->>'skipped')::int,0);
    rejected_total := rejected_total + coalesce((result->>'rejected')::int,0);
    columns_total := columns_total + coalesce((result->>'columnsCreated')::int,0);
    groups_total := groups_total + coalesce((result->>'groupsCreated')::int,0);
    first_pass := false;
  end loop;
  if created_total+updated_total+skipped_total+rejected_total<>expected_rows then
    raise exception 'Grouped import summary mismatch; rolling back' using errcode='22023';
  end if;
  return jsonb_build_object('created',created_total,'updated',updated_total,'skipped',skipped_total,
    'rejected',rejected_total,'affected',created_total+updated_total,
    'columnsCreated',columns_total,'groupsCreated',groups_total);
end $function$;
CREATE OR REPLACE FUNCTION public.wm_spreadsheet_board_batch_once(p_request_id uuid, p_workspace_id uuid, p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid:=auth.uid(); prior private.wm_spreadsheet_board_intents%ROWTYPE;
 key_digest text; result jsonb;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
   OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
   OR p_request_id IS NULL OR p_board_id IS NULL OR public.work_board_access(p_board_id,'edit') IS DISTINCT FROM TRUE
   OR private.wm_board_is_protected(p_board_id) IS TRUE THEN
   RAISE EXCEPTION 'Signed Board access required' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
  AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
   RAISE EXCEPTION 'Board no longer available' USING ERRCODE='42501';
 END IF;
 IF p_expected_updated_at IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR p_payload->'matches'->>'behavior' IS DISTINCT FROM 'add-new'
   OR coalesce(p_payload->>'contract','') NOT IN ('m143-v1','m143-v2') THEN
   RAISE EXCEPTION 'Invalid reviewed import batch' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0));
 SELECT * INTO prior FROM private.wm_spreadsheet_board_intents
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF NOT FOUND OR prior.board_id IS DISTINCT FROM p_board_id THEN
   RAISE EXCEPTION 'Spreadsheet request is not authorized for this Board' USING ERRCODE='42501';
 END IF;
 key_digest:=encode(sha256(convert_to(jsonb_build_array(p_expected_updated_at,p_payload)::text,'UTF8')),'hex');
 SELECT receipt INTO result FROM private.wm_spreadsheet_board_batches
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id AND batch_key=key_digest;
 IF FOUND THEN RETURN result; END IF;
 IF p_payload->>'contract'='m143-v2' THEN
   result:=public.wm_import_board_wizard_extended_atomic(p_board_id,p_expected_updated_at,p_payload);
 ELSE
   result:=public.wm_import_board_wizard_atomic(p_board_id,p_expected_updated_at,p_payload);
 END IF;
 INSERT INTO private.wm_spreadsheet_board_batches(actor_id,workspace_id,request_id,batch_key,receipt)
 VALUES(actor,p_workspace_id,p_request_id,key_digest,result);
 RETURN result;
END $function$;
CREATE OR REPLACE FUNCTION public.wm_restore_board_column_recoverable(p_board_id uuid, p_deletion_id uuid, p_expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_board public.work_boards%ROWTYPE;
 v_snapshot private.wm_recoverable_deleted_columns%ROWTYPE;
 v_name text;
 v_cell_count integer;
 v_inserted integer;
 v_updated timestamptz;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
 IF NOT private.wm_board_config_session_active()
 OR NOT public.work_board_access(p_board_id,'manage') THEN
  RAISE EXCEPTION 'COL_RESTORE_AUTHORIZATION_DENIED' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM private.wm_recoverable_column_activation
  WHERE id IS TRUE AND restore_enabled IS TRUE FOR SHARE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'COL_RESTORE_NOT_ACTIVATED' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_board FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF v_board.id IS NULL THEN
  RAISE EXCEPTION 'COL_RESTORE_BOARD_NOT_FOUND' USING ERRCODE='42501';
 END IF;
 IF v_board.status IS DISTINCT FROM 'active'
  OR private.wm_board_is_protected(p_board_id) THEN
  RAISE EXCEPTION 'COL_RESTORE_PROTECTED_BOARD' USING ERRCODE='42501';
 END IF;
 IF p_expected_updated_at IS NULL
 OR v_board.updated_at IS DISTINCT FROM p_expected_updated_at THEN
  RAISE EXCEPTION 'COL_RESTORE_STALE_BOARD_REVISION' USING ERRCODE='40001';
 END IF;
 SELECT * INTO v_snapshot FROM private.wm_recoverable_deleted_columns
 WHERE deletion_id=p_deletion_id AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND OR v_snapshot.restored_at IS NOT NULL THEN
  RAISE EXCEPTION 'COL_RESTORE_SNAPSHOT_UNAVAILABLE' USING ERRCODE='42501';
 END IF;
 IF v_snapshot.column_snapshot->>'id' IS DISTINCT FROM v_snapshot.column_id::text
 OR v_snapshot.column_snapshot->>'board_id' IS DISTINCT FROM p_board_id::text
 OR v_snapshot.column_snapshot->>'system_key' IS NOT NULL
 OR NOT ((v_snapshot.column_snapshot->>'column_key' LIKE 'custom:%')
   OR (v_snapshot.column_snapshot->>'column_key' LIKE 'custom_%')) THEN
  RAISE EXCEPTION 'COL_RESTORE_SNAPSHOT_INTEGRITY' USING ERRCODE='42501';
 END IF;
 IF EXISTS (SELECT 1 FROM public.work_board_columns c
  WHERE c.board_id=p_board_id AND c.id=v_snapshot.column_id) THEN
  RAISE EXCEPTION 'COL_RESTORE_COLUMN_ALREADY_EXISTS' USING ERRCODE='23505';
 END IF;
 IF (SELECT count(*) FROM public.work_board_columns WHERE board_id=p_board_id)>=30 THEN
  RAISE EXCEPTION 'COL_RESTORE_COLUMN_LIMIT' USING ERRCODE='23505';
 END IF;
 v_name:=v_snapshot.column_snapshot->>'name';
 IF EXISTS (SELECT 1 FROM public.work_board_columns c WHERE
  c.board_id=p_board_id AND pg_catalog.lower(c.name)=pg_catalog.lower(v_name)) THEN
  RAISE EXCEPTION 'COL_RESTORE_NAME_CONFLICT' USING ERRCODE='23505';
 END IF;
 IF EXISTS (SELECT 1 FROM private.wm_recoverable_deleted_cells v
  LEFT JOIN public.work_board_items i ON i.id=v.item_id
  WHERE v.deletion_id=p_deletion_id
   AND (i.id IS NULL OR i.board_id IS DISTINCT FROM p_board_id)) THEN
  RAISE EXCEPTION 'COL_RESTORE_ITEM_DEPENDENCY_MISSING' USING ERRCODE='23503';
 END IF;
 SELECT count(*) INTO v_cell_count
 FROM private.wm_recoverable_deleted_cells WHERE deletion_id=p_deletion_id;
 IF v_cell_count<>v_snapshot.value_count THEN
  RAISE EXCEPTION 'COL_RESTORE_BACKUP_COUNT_MISMATCH' USING ERRCODE='23503';
 END IF;
 INSERT INTO public.work_board_columns
 SELECT (pg_catalog.jsonb_populate_record(
   NULL::public.work_board_columns,v_snapshot.column_snapshot)).*;
 INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
 SELECT c.item_id,v_snapshot.column_id,c.value,c.updated_by,c.updated_at
 FROM private.wm_recoverable_deleted_cells c
 WHERE c.deletion_id=p_deletion_id;
 GET DIAGNOSTICS v_inserted=ROW_COUNT;
 IF v_inserted<>v_snapshot.value_count THEN
  RAISE EXCEPTION 'COL_RESTORE_INCOMPLETE' USING ERRCODE='40001';
 END IF;
 IF v_snapshot.previous_ui_label IS NOT NULL
 AND pg_catalog.jsonb_typeof(v_snapshot.previous_ui_label)='string' THEN
  UPDATE public.wm_board_ui_settings s
  SET column_labels=s.column_labels||pg_catalog.jsonb_build_object(
     v_snapshot.column_id::text,v_snapshot.previous_ui_label#>>'{}'),
      revision=revision+1,updated_by=auth.uid(),
      updated_at=pg_catalog.clock_timestamp()
  WHERE board_id=p_board_id
   AND NOT (column_labels ? v_snapshot.column_id::text);
 END IF;
 UPDATE private.wm_recoverable_deleted_columns
 SET restored_by=auth.uid(),restored_at=now()
 WHERE deletion_id=p_deletion_id;
 PERFORM public.work_board_log(p_board_id,'column.restored',
  'Custom column and archived item values restored','column',
  v_snapshot.column_id::text,pg_catalog.jsonb_build_object(
   'deletion_id',p_deletion_id,'column_name',v_name,
   'value_rows',v_cell_count));
 UPDATE public.work_boards
 SET updated_by=auth.uid(),updated_at=pg_catalog.clock_timestamp()
 WHERE id=p_board_id RETURNING updated_at INTO v_updated;
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id,
  'column_id',v_snapshot.column_id,'deletion_id',p_deletion_id,
  'action','restore-recoverable','value_rows',v_cell_count,
  'updated_at',v_updated);
END;
$function$;
CREATE OR REPLACE FUNCTION public.wm_board_status_template_save_v1(p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); b public.work_boards%ROWTYPE;c public.work_board_columns%ROWTYPE;cfg jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true
 OR NOT private.wm_status_policy_ordinary_v1(p_board_id) THEN
  RAISE EXCEPTION 'Status template management denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR SHARE NOWAIT;
 IF b.id IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at
 OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'Board changed; refresh' USING ERRCODE='PT409'; END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=b.id FOR SHARE NOWAIT;
 IF c.id IS NULL OR c.data_type<>'status' OR c.system_key IS NOT NULL OR c.required
 OR NOT (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
 OR public.work_board_access(b.id,'manage') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Only ordinary custom Status columns can be saved as templates' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 cfg:=public.work_board_normalize_column_config('status',c.config-'validation')-'validation';
 INSERT INTO private.wm_status_template_v1(workspace_id,user_id,name,config,revision) VALUES(b.workspace_id,actor,c.name,cfg,1)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET name=excluded.name,config=excluded.config,
 revision=wm_status_template_v1.revision+1,updated_at=clock_timestamp();
 RETURN public.wm_board_status_template_read_v1(b.workspace_id);
END $function$;

CREATE FUNCTION public.wm_board_status_view_policy_read_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; a uuid[];
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE
 OR private.wm_status_policy_ordinary_v1(p_board_id) IS DISTINCT FROM TRUE
 OR NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.id=p_column_id AND c.board_id=p_board_id
   AND c.data_type='status' AND c.system_key IS NULL AND NOT c.required
   AND (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')) THEN
  RAISE EXCEPTION 'Status view policy access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN
  RAISE EXCEPTION 'Board changed; refresh' USING ERRCODE='PT409'; END IF;
 SELECT allowed_user_ids INTO a FROM private.wm_status_view_acl_v1 WHERE column_id=p_column_id AND board_id=p_board_id;
 RETURN jsonb_build_object('board_id',b.id,'column_id',p_column_id,'updated_at',b.updated_at,
  'view_restriction_supported',private.wm_status_view_eligible_v1(b.id) OR a IS NOT NULL,
  'restricted',a IS NOT NULL,'allowed_user_ids',a);
END $$;
CREATE FUNCTION public.wm_board_status_view_policy_set_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_allowed_user_ids uuid[]) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_status_view_policy_set_v1(p_board_id,p_column_id,p_expected_updated_at,p_allowed_user_ids)
$$;
REVOKE ALL ON FUNCTION public.wm_board_status_view_policy_read_v1(uuid,uuid,timestamptz),public.wm_board_status_view_policy_set_v1(uuid,uuid,timestamptz,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_view_policy_read_v1(uuid,uuid,timestamptz),public.wm_board_status_view_policy_set_v1(uuid,uuid,timestamptz,uuid[]) TO authenticated;

CREATE FUNCTION private.wm_status_policy_indicators_v2(p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM true
 OR private.wm_status_policy_ordinary_v1(p_board_id) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Ordinary board view denied' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_build_object('board_id',b.id,'updated_at',b.updated_at,
 'view_restriction_supported',private.wm_status_view_eligible_v1(b.id),
 'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('column_id',c.id,
  'required',coalesce(s.required,false),'editing_restricted',s.edit_allowed_user_ids IS NOT NULL,
  'view_restricted',a.column_id IS NOT NULL) ORDER BY c.id)
 FROM public.work_board_columns c
 LEFT JOIN private.wm_status_policy_v1 s ON c.id=s.column_id AND c.board_id=s.board_id
 LEFT JOIN private.wm_status_view_acl_v1 a ON c.id=a.column_id AND c.board_id=a.board_id
 WHERE c.board_id=b.id AND private.wm_status_can_view_v1(c.id) AND c.data_type='status' AND c.system_key IS NULL AND NOT c.required
 AND (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
 AND (coalesce(s.required,false) OR s.edit_allowed_user_ids IS NOT NULL OR a.column_id IS NOT NULL)), '[]'::jsonb))
 INTO result FROM public.work_boards b WHERE b.id=p_board_id;
 IF result IS NULL THEN RAISE EXCEPTION 'Ordinary board view denied' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION private.wm_status_policy_indicators_v2(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.wm_status_policy_indicators_v1(p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb:=private.wm_status_policy_indicators_v2(p_board_id);
BEGIN
 RETURN jsonb_build_object('board_id',r->'board_id','updated_at',r->'updated_at','view_restriction_supported',false,
  'rows',coalesce((SELECT jsonb_agg(x-'view_restricted') FROM jsonb_array_elements(r->'rows') x
  WHERE (x->>'required')::boolean OR (x->>'editing_restricted')::boolean),'[]'::jsonb));
END $$;
CREATE FUNCTION public.wm_board_status_policy_indicators_v2(p_board_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_status_policy_indicators_v2(p_board_id)
$$;
REVOKE ALL ON FUNCTION public.wm_board_status_policy_indicators_v2(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_policy_indicators_v2(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.work_board_validate_preferences(p_board_id uuid, p_preferences jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p jsonb:=coalesce(p_preferences,'{}'::jsonb);
  clean_filters jsonb:='{}'::jsonb;
  clean_wrap jsonb:='[]'::jsonb;
  clean_widths jsonb:='{}'::jsonb;
  clean_collapsed jsonb:='[]'::jsonb;
  k text; val jsonb; cid uuid; gid uuid; width integer;
  sort_id uuid:=null;
  identity_width integer:=280;
begin
  if jsonb_typeof(p)<>'object' then p:='{}'::jsonb; end if;
  begin
    identity_width:=coalesce(nullif(p->>'item_name_width','')::integer,280);
  exception when others then
    identity_width:=280;
  end;
  begin
    sort_id:=nullif(p->>'sort_column_id','')::uuid;
  exception when others then
    sort_id:=null;
  end;

  if jsonb_typeof(p->'column_filters')='object' then
    for k,val in select key,value from jsonb_each(p->'column_filters') loop
      begin cid:=k::uuid; exception when others then continue; end;
      if exists(select 1 from public.work_board_columns where id=cid and board_id=p_board_id AND private.wm_status_can_view_v1(id))
         and jsonb_typeof(val)='string' and char_length(val#>>'{}')<=240 then
        clean_filters:=clean_filters||jsonb_build_object(k,val);
      end if;
    end loop;
  end if;

  if jsonb_typeof(p->'wrap_columns')='array' then
    select coalesce(jsonb_agg(to_jsonb(x.id::text)),'[]'::jsonb) into clean_wrap
    from public.work_board_columns x
    where x.board_id=p_board_id AND private.wm_status_can_view_v1(x.id) and x.id::text in (select value from jsonb_array_elements_text(p->'wrap_columns'));
  end if;

  if jsonb_typeof(p->'column_widths')='object' then
    for k,val in select key,value from jsonb_each(p->'column_widths') loop
      begin cid:=k::uuid; exception when others then continue; end;
      if not exists(select 1 from public.work_board_columns where id=cid and board_id=p_board_id AND private.wm_status_can_view_v1(id)) then continue; end if;
      begin width:=(val#>>'{}')::integer; exception when others then continue; end;
      width:=greatest(96,least(width,720));
      clean_widths:=clean_widths||jsonb_build_object(k,width);
    end loop;
  end if;

  if jsonb_typeof(p->'collapsed_groups')='array' then
    select coalesce(jsonb_agg(to_jsonb(g.id::text)),'[]'::jsonb) into clean_collapsed
    from public.work_board_groups g
    where g.board_id=p_board_id and g.id::text in (select value from jsonb_array_elements_text(p->'collapsed_groups'));
  end if;

  identity_width:=greatest(180,least(coalesce(identity_width,280),720));

  return jsonb_build_object(
    'sort_column_id',case when sort_id is not null and exists(select 1 from public.work_board_columns where id=sort_id and board_id=p_board_id AND private.wm_status_can_view_v1(id)) then sort_id::text else null end,
    'sort_direction',case when p->>'sort_direction' in ('asc','desc') then p->>'sort_direction' else null end,
    'column_filters',clean_filters,
    'wrap_columns',clean_wrap,
    'column_widths',clean_widths,
    'item_name_width',identity_width,
    'collapsed_groups',clean_collapsed
  );
exception when others then
  -- Preference corruption must never break the board. Return a sanitized baseline while
  -- preserving any portions that were safely validated before the malformed value.
  return jsonb_build_object(
    'sort_column_id',null,
    'sort_direction',null,
    'column_filters',clean_filters,
    'wrap_columns',clean_wrap,
    'column_widths',clean_widths,
    'item_name_width',greatest(180,least(coalesce(identity_width,280),720)),
    'collapsed_groups',clean_collapsed
  );
end $function$;
