-- R142-A CANDIDATE ONLY. Run on a disposable copy, never db push. Requires verified R141 deployment.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $r141_guard$
DECLARE f record;
BEGIN
 FOR f IN SELECT * FROM (VALUES
 ('private.wm_group_ops_board_v1(uuid,text)', 'f0c994647569c103a417c0cc99cc6ae5', false),
 ('private.wm_group_ops_compatible_v1(uuid,uuid)', '24d89fbc4daefa11a519923a0b22b1dd', false),
 ('private.wm_group_ops_dependencies_v1(uuid,boolean)', '6328f83a2bf59d48822bacca9f815355', false),
 ('public.wm_group_destinations_v1(uuid,uuid)', '29599282a9357b658294a4825242df1e', true),
 ('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)', '1c1221b9f5955887a3f3762e42ff9576', true)
 ) v(signature, expected_md5, allow_authenticated) LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(f.signature)
    AND md5(replace(p.prosrc,E'\r\n',E'\n'))=f.expected_md5 AND p.prosecdef
    AND EXISTS(SELECT 1 FROM unnest(p.proconfig) c(setting) WHERE c.setting IN ('search_path=""','search_path='))
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')=f.allow_authenticated
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')) THEN
    RAISE EXCEPTION 'Unexpected function definition or privileges: %',f.signature;
  END IF;
 END LOOP;
END $r141_guard$;

CREATE OR REPLACE FUNCTION private.wm_r142_ordinary_board_v1(p_id uuid,p_required text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_board_config_session_active() IS TRUE
 AND public.work_board_access(p_id,p_required) IS TRUE
 AND NOT private.wm_board_is_protected(p_id)
 AND EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_id AND b.status='active'
  AND b.archived_at IS NULL AND b.trashed_at IS NULL
  AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
  AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99')
  AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs'));
$$;
REVOKE ALL ON FUNCTION private.wm_r142_ordinary_board_v1(uuid,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.wm_r142_group_appearance_v1(p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_title text,p_accent_color text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g public.work_board_groups%ROWTYPE; cleaned text:=btrim(p_title); color text:=lower(p_accent_color);
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group appearance edit denied' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR cleaned IS NULL OR char_length(cleaned) NOT BETWEEN 1 AND 120 OR color IS NULL OR color !~ '^#[0-9a-f]{6}$' THEN RAISE EXCEPTION 'Invalid group appearance' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT * INTO g FROM public.work_board_groups WHERE id=p_group_id AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group appearance edit denied' USING ERRCODE='42501'; END IF;
 IF g.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Group changed; refresh before retrying' USING ERRCODE='40001'; END IF;
 UPDATE public.work_board_groups SET title=cleaned,accent_color=color,updated_at=clock_timestamp() WHERE id=g.id RETURNING * INTO g;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
 PERFORM public.work_board_log(p_board_id,'group.color_updated','Group appearance saved','group',g.id::text,jsonb_build_object('title',g.title,'accent_color',g.accent_color));
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',g.id,'title',g.title,'accentColor',g.accent_color,'updatedAt',g.updated_at);
END $$;

CREATE OR REPLACE FUNCTION public.wm_r142_item_updates_read_v1(p_board_id uuid,p_item_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL) THEN RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at) ORDER BY u.created_at DESC,u.id DESC),'[]'::jsonb) INTO rows
 FROM (SELECT id,body,created_by,created_at FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id ORDER BY created_at DESC,id DESC LIMIT 50) u;
 SELECT EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id OFFSET 50 LIMIT 1) INTO more;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'canPost',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,'hasMore',more,'updates',rows);
END $$;

CREATE OR REPLACE FUNCTION public.wm_r142_item_update_post_v1(p_board_id uuid,p_item_id uuid,p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g uuid; u public.work_board_item_updates%ROWTYPE; cleaned text:=btrim(p_body);
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Item update edit denied' USING ERRCODE='42501'; END IF;
 IF cleaned IS NULL OR char_length(cleaned) NOT BETWEEN 1 AND 5000 OR cleaned !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Update must contain 1-5000 characters' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT group_id INTO g FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item update edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item group is inconsistent' USING ERRCODE='55000'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND group_id=g AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Item update edit denied' USING ERRCODE='42501'; END IF;
 INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by) VALUES(p_board_id,p_item_id,cleaned,auth.uid()) RETURNING * INTO u;
 UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
 PERFORM public.work_board_log(p_board_id,'item.update_added','Update posted','item',p_item_id::text,jsonb_build_object('update_id',u.id));
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at);
END $$;

REVOKE ALL ON FUNCTION public.wm_r142_group_appearance_v1(uuid,uuid,timestamptz,text,text),public.wm_r142_item_updates_read_v1(uuid,uuid),public.wm_r142_item_update_post_v1(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r142_group_appearance_v1(uuid,uuid,timestamptz,text,text),public.wm_r142_item_updates_read_v1(uuid,uuid),public.wm_r142_item_update_post_v1(uuid,uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
