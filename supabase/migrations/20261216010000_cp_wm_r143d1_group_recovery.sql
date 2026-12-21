-- R143D1 consolidated candidate; do not execute directly on a live project.
-- R142-A CANDIDATE ONLY. Run on a disposable copy, never db push. Requires verified R141 deployment.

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
-- Revision 142 optional subitem STAGING CANDIDATE ONLY. Install after R142-A, before R142-B, in an isolated database. Not registered in active migration manifest.
-- Separate child table; ordinary board items and existing RPC contracts are unchanged.

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
CREATE TABLE private.wm_board_subitems_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 parent_id uuid NOT NULL REFERENCES public.work_board_items(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 240),
 owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'none' CHECK (status IN ('none','working','done','stuck')),
 due_date date CHECK (due_date BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
 due_time time(0) CHECK (due_date IS NOT NULL OR due_time IS NULL),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 archived_at timestamptz
);
CREATE INDEX wm_board_subitems_v1_parent_idx ON private.wm_board_subitems_v1(parent_id,created_at,id) WHERE archived_at IS NULL;
ALTER TABLE private.wm_board_subitems_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_subitems_v1 FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.wm_subitem_scope_v1(p_board_id uuid,p_parent_id uuid,p_access text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_r142_ordinary_board_v1(p_board_id,p_access) IS TRUE
 AND EXISTS (SELECT 1 FROM public.work_board_items i WHERE i.board_id=p_board_id AND i.id=p_parent_id AND i.archived_at IS NULL);
$$;
REVOKE ALL ON FUNCTION private.wm_subitem_scope_v1(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.wm_board_subitems_read_v1(p_board_id uuid,p_parent_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb;
BEGIN
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'view') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem view denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.created_at,s.id),'[]'::jsonb) INTO rows FROM private.wm_board_subitems_v1 s WHERE s.parent_id=p_parent_id AND s.archived_at IS NULL;
 RETURN jsonb_build_object('board_id',p_board_id,'parent_id',p_parent_id,'items',rows,'editable',private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit'));
END $$;
CREATE FUNCTION public.wm_board_subitems_mutate_v1(p_board_id uuid,p_parent_id uuid,p_action text,p_id uuid,p_expected_updated_at timestamptz,p_patch jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_board_subitems_v1%ROWTYPE; b public.work_boards%ROWTYPE; v_title text; v_owner uuid; v_status text; v_date date; v_time time(0); v_id uuid;
BEGIN
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem edit denied' USING ERRCODE='42501'; END IF;
 -- Serialize with board structure operations; recheck after obtaining locks.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_items WHERE id=p_parent_id AND board_id=p_board_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem edit denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','update','archive','delete') OR jsonb_typeof(p_patch) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_patch) AS k(key) WHERE key NOT IN ('title','owner_id','status','due_date','due_time')) THEN RAISE EXCEPTION 'Invalid subitem request' USING ERRCODE='22023'; END IF;
 IF p_action='create' THEN
  IF p_id IS NOT NULL OR p_expected_updated_at IS NOT NULL OR (SELECT count(*) FROM private.wm_board_subitems_v1 WHERE parent_id=p_parent_id AND archived_at IS NULL)>=200 THEN RAISE EXCEPTION 'Invalid creation or 200 active subitems reached' USING ERRCODE='22023'; END IF;
  s.status:='none';
 ELSE
  SELECT * INTO s FROM private.wm_board_subitems_v1 WHERE id=p_id AND parent_id=p_parent_id AND archived_at IS NULL FOR UPDATE;
  IF s.id IS NULL OR p_expected_updated_at IS NULL OR s.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Subitem changed; reopen before editing' USING ERRCODE='40001'; END IF;
 END IF;
 IF p_action IN ('archive','delete') THEN
  IF s.created_by IS DISTINCT FROM auth.uid() AND public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem removal denied' USING ERRCODE='42501'; END IF;
  v_id:=s.id;
  IF p_action='archive' THEN UPDATE private.wm_board_subitems_v1 SET archived_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=v_id;
  ELSE DELETE FROM private.wm_board_subitems_v1 WHERE id=v_id; END IF;
 ELSE
  v_title:=CASE WHEN p_patch?'title' THEN btrim(p_patch->>'title') ELSE s.title END;
  v_owner:=CASE WHEN p_patch?'owner_id' THEN (p_patch->>'owner_id')::uuid ELSE s.owner_id END;
  v_status:=CASE WHEN p_patch?'status' THEN p_patch->>'status' ELSE s.status END;
  v_date:=CASE WHEN p_patch?'due_date' THEN (p_patch->>'due_date')::date ELSE s.due_date END;
  v_time:=CASE WHEN p_patch?'due_time' THEN (p_patch->>'due_time')::time(0) ELSE s.due_time END;
  IF v_title IS NULL OR char_length(v_title) NOT BETWEEN 1 AND 240 OR v_status IS NULL OR v_status NOT IN ('none','working','done','stuck') OR (v_date IS NULL AND v_time IS NOT NULL) THEN RAISE EXCEPTION 'Invalid subitem fields' USING ERRCODE='22023'; END IF;
  IF p_patch?'owner_id' AND v_owner IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.work_board_members m JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=b.workspace_id AND w.active JOIN public.profiles p ON p.id=m.user_id AND p.status='active' WHERE m.board_id=p_board_id AND m.user_id=v_owner) THEN RAISE EXCEPTION 'Owner must be an active direct board member' USING ERRCODE='42501'; END IF;
  IF p_action='create' THEN
   INSERT INTO private.wm_board_subitems_v1(parent_id,title,owner_id,status,due_date,due_time,created_by) VALUES(p_parent_id,v_title,v_owner,v_status,v_date,v_time,auth.uid()) RETURNING id INTO v_id;
  ELSE
   UPDATE private.wm_board_subitems_v1 SET title=v_title,owner_id=v_owner,status=v_status,due_date=v_date,due_time=v_time,updated_at=clock_timestamp() WHERE id=s.id RETURNING id INTO v_id;
  END IF;
 END IF;
 PERFORM public.work_board_log(p_board_id,'subitem.'||p_action,'Subitem '||p_action,'subitem',v_id::text,jsonb_build_object('parent_id',p_parent_id));
 UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=(SELECT group_id FROM public.work_board_items WHERE id=p_parent_id);
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
 RETURN public.wm_board_subitems_read_v1(p_board_id,p_parent_id);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_subitems_read_v1(uuid,uuid),public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_subitems_read_v1(uuid,uuid),public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb) TO authenticated;
-- R142-B CANDIDATE ONLY. Requires R142-A; optional R135 table may be installed ONLY in disposable test environment.
-- Do not execute in production until signed positive/negative, concurrency and load tests pass.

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
DO $$ BEGIN
 IF to_regprocedure('private.wm_r142_ordinary_board_v1(uuid,text)') IS NULL OR to_regprocedure('public.wm_r142_item_updates_read_v1(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'R142-A must be installed first'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.board_id<>u.board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE i.board_id<>r.board_id OR c.board_id<>r.board_id) THEN RAISE EXCEPTION 'Existing collaboration board mismatch; investigate before continuing'; END IF;
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_subitems_contract_v1() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE t regclass:=to_regclass('private.wm_board_subitems_v1');
BEGIN
 IF t IS NULL THEN RETURN TRUE; END IF;
 RETURN EXISTS(SELECT 1 FROM pg_class WHERE oid=t AND relkind='r' AND relrowsecurity)
 AND NOT has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE')
 AND (SELECT array_agg(attname::text||':'||format_type(atttypid,atttypmod) ORDER BY attname) FROM pg_attribute WHERE attrelid=t AND attnum>0 AND NOT attisdropped)=ARRAY['archived_at:timestamp with time zone','created_at:timestamp with time zone','created_by:uuid','due_date:date','due_time:time(0) without time zone','id:uuid','owner_id:uuid','parent_id:uuid','status:text','title:text','updated_at:timestamp with time zone']::text[]
 AND EXISTS(SELECT 1 FROM pg_constraint k JOIN pg_attribute p ON p.attrelid=k.conrelid AND p.attnum=k.conkey[1] JOIN pg_attribute i ON i.attrelid=k.confrelid AND i.attnum=k.confkey[1] WHERE k.conrelid=t AND k.contype='f' AND k.confrelid='public.work_board_items'::regclass AND cardinality(k.conkey)=1 AND cardinality(k.confkey)=1 AND p.attname='parent_id' AND i.attname='id' AND k.confdeltype='c')
 AND to_regprocedure('public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb)') IS NOT NULL;
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_group_limit_reason_v1(p_group uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE n bigint; b bigint;
BEGIN
 IF (SELECT count(*) FROM public.work_board_items WHERE group_id=p_group)>500 THEN RETURN 'Group exceeds the candidate limit of 500 items'; END IF;
 SELECT count(*),coalesce(sum(octet_length(u.body)),0) INTO n,b FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group;
 IF n>2000 OR b>8388608 THEN RETURN 'Group exceeds the text update budget (2,000 updates or 8 MiB)'; END IF;
 SELECT count(*),coalesce(sum(octet_length(v.value::text)),0) INTO n,b FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id WHERE i.group_id=p_group;
 IF n>25000 OR b>16777216 THEN RETURN 'Group exceeds the custom cell budget (25,000 values or 16 MiB)'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_item_values v ON v.item_id=r.item_id AND v.column_id=r.column_id WHERE i.group_id=p_group) THEN RETURN 'Group contains ambiguous ordinary and extended cell values'; END IF;
 SELECT coalesce(sum(octet_length(r.content)),0) INTO b FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id WHERE i.group_id=p_group;
 IF b>8388608 THEN RETURN 'Group exceeds the extended reference budget (8 MiB)'; END IF;
 IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN
  EXECUTE 'SELECT count(*) FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.group_id=$1' INTO n USING p_group;
  IF n>2000 THEN RETURN 'Group exceeds the candidate limit of 2,000 subitems'; END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION private.wm_group_ops_board_v1(p_id uuid,p_required text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_r142_ordinary_board_v1(p_id,p_required) IS TRUE
 AND private.wm_r142_subitems_contract_v1() IS TRUE
 AND NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_id AND c.config->'item_id_v1'='true'::jsonb);
$$;
CREATE OR REPLACE FUNCTION private.wm_group_ops_dependencies_v1(p_group uuid,p_move boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE dep record; present boolean; relation_name text;
BEGIN
 -- Archived parents and attachment records remain outside this candidate.
 IF EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.group_id=p_group AND i.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Group contains archived items' USING ERRCODE='0A000'; END IF;
 -- No reviewed mapping exists for child-of-update or child-of-subitem dependencies.
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.work_board_item_updates'::regclass,'public.work_board_import_extended_refs'::regclass,to_regclass('private.wm_board_subitems_v1'))) THEN RAISE EXCEPTION 'Unreviewed collaboration dependency' USING ERRCODE='0A000'; END IF;
 FOR dep IN SELECT k.conrelid,k.confrelid,k.conkey,k.confkey,n.nspname,c.relname,a.attname
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 WHERE k.contype='f' AND k.confrelid IN ('public.work_board_items'::regclass,'public.work_board_groups'::regclass)
 LOOP
  relation_name:=dep.nspname||'.'||dep.relname;
  IF (cardinality(dep.conkey)=1 AND cardinality(dep.confkey)=1 AND (SELECT attname FROM pg_attribute WHERE attrelid=dep.confrelid AND attnum=dep.confkey[1])='id') AND (
   (dep.confrelid='public.work_board_groups'::regclass AND dep.attname='group_id' AND relation_name IN ('public.work_board_items','public.wm_board_group_view_state')) OR
   (dep.confrelid='public.work_board_items'::regclass AND dep.attname='item_id' AND relation_name IN ('public.work_board_item_values','public.work_board_item_updates','public.work_board_import_extended_refs')) OR
   (dep.confrelid='public.work_board_items'::regclass AND dep.attname='parent_id' AND relation_name='private.wm_board_subitems_v1') OR
   (NOT p_move AND dep.confrelid='public.work_board_items'::regclass AND dep.attname='item_id' AND relation_name='private.wm_item_id_registry')) THEN CONTINUE; END IF;
  IF cardinality(dep.conkey)<>1 OR cardinality(dep.confkey)<>1 OR
     (SELECT attname FROM pg_attribute WHERE attrelid=dep.confrelid AND attnum=dep.confkey[1])<>'id' THEN
   RAISE EXCEPTION 'Unreviewed composite group dependency' USING ERRCODE='0A000'; END IF;
  IF dep.confrelid='public.work_board_items'::regclass THEN
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d JOIN public.work_board_items i ON d.%I=i.id WHERE i.group_id=$1)',dep.nspname,dep.relname,dep.attname) INTO present USING p_group;
  ELSE
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d WHERE d.%I=$1)',dep.nspname,dep.relname,dep.attname) INTO present USING p_group;
  END IF;
  IF present THEN RAISE EXCEPTION 'Group contains attachments or unsupported linked records' USING ERRCODE='0A000'; END IF;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.wm_group_destinations_v1(p_board_id uuid,p_group_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE ids jsonb; reason text;
BEGIN
 IF private.wm_group_ops_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE board_id=p_board_id AND id=p_group_id) THEN RAISE EXCEPTION 'Group transfer denied' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<=1 THEN reason:='Source board must retain at least one group';
 ELSE
  reason:=private.wm_r142_group_limit_reason_v1(p_group_id);
  IF reason IS NULL THEN
   BEGIN PERFORM private.wm_group_ops_dependencies_v1(p_group_id,TRUE);
   EXCEPTION WHEN feature_not_supported THEN reason:='Group contains archived items, files or an unsupported linked record'; END;
  END IF;
 END IF;
 IF reason IS NOT NULL THEN RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'destinations','[]'::jsonb,'reason',reason); END IF;
 SELECT coalesce(jsonb_agg(b.id ORDER BY b.name),'[]'::jsonb) INTO ids FROM public.work_boards b
 JOIN public.work_boards s ON s.id=p_board_id AND s.workspace_id=b.workspace_id
 WHERE b.id<>s.id AND b.status='active' AND private.wm_group_ops_board_v1(b.id,'manage') AND private.wm_group_ops_compatible_v1(s.id,b.id);
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'destinations',ids,'reason',CASE WHEN jsonb_array_length(ids)=0 THEN 'No authorized board has the same workspace, members and supported column configuration' ELSE NULL END);
END $$;
CREATE OR REPLACE FUNCTION public.wm_group_operation_v1(p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text,p_destination_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); g public.work_board_groups%ROWTYPE;
 target uuid; new_group uuid; pos integer; mapping jsonb; reason text; v_move boolean:=p_action='move'; bid uuid;
BEGIN
 IF actor IS NULL OR p_action IS NULL OR p_action NOT IN ('items','updates','move') OR p_expected_updated_at IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR
 (v_move AND (p_destination_id IS NULL OR p_destination_id=p_board_id)) OR (NOT v_move AND p_destination_id IS NOT NULL) THEN RAISE EXCEPTION 'Invalid group operation' USING ERRCODE='22023'; END IF;
 target:=CASE WHEN v_move THEN p_destination_id ELSE p_board_id END;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied' USING ERRCODE='42501'; END IF;
 -- Same advisory lock as existing group writers; deterministic order for two boards.
 FOR bid IN SELECT DISTINCT x FROM unnest(ARRAY[p_board_id,target]) AS t(x) ORDER BY x LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(bid::text,0));
  PERFORM 1 FROM public.work_boards WHERE id=bid FOR UPDATE;
 END LOOP;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied after locking' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM public.work_board_groups WHERE board_id=p_board_id AND id=p_group_id FOR UPDATE;
 IF NOT FOUND OR g.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Group changed; refresh before retrying' USING ERRCODE='40001'; END IF;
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
   INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at)
    SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_updates u ON u.item_id=m.old_id WHERE u.board_id=p_board_id ORDER BY u.created_at,u.id;
  END IF;
  PERFORM public.work_board_log(p_board_id,'group.duplicated','Group duplicated','group',new_group::text,jsonb_build_object('source_group_id',g.id,'include_updates',p_action='updates'));
 END IF;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id IN (p_board_id,target);
 RETURN jsonb_build_object('boardId',p_board_id,'sourceGroupId',g.id,'groupId',new_group,'destinationId',target,'action',p_action);
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_update_scope_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item update board mismatch' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_reference_scope_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Extended reference item board mismatch' USING ERRCODE='23503'; END IF;
 PERFORM 1 FROM public.work_board_columns WHERE id=NEW.column_id AND board_id=NEW.board_id FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Extended reference column board mismatch' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.wm_r142_update_scope_guard_v1(),private.wm_r142_reference_scope_guard_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER wm_r142_update_scope_guard BEFORE INSERT OR UPDATE OF board_id,item_id ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_r142_update_scope_guard_v1();
CREATE TRIGGER wm_r142_reference_scope_guard BEFORE INSERT OR UPDATE OF board_id,item_id,column_id ON public.work_board_import_extended_refs FOR EACH ROW EXECUTE FUNCTION private.wm_r142_reference_scope_guard_v1();
REVOKE ALL ON FUNCTION private.wm_r142_subitems_contract_v1(),private.wm_r142_group_limit_reason_v1(uuid),private.wm_group_ops_board_v1(uuid,text),private.wm_group_ops_dependencies_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_group_destinations_v1(uuid,uuid),public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_group_destinations_v1(uuid,uuid),public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) TO authenticated;
DO $$ BEGIN IF private.wm_r142_subitems_contract_v1() IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Unreviewed subitem schema'; END IF; END $$;
-- V14A STAGED ONLY. No production execution authorization.

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
-- Revision 117 candidate: metadata only; test against staging before production.
CREATE TABLE private.wm_column_descriptions (
 column_id uuid PRIMARY KEY REFERENCES public.work_board_columns(id) ON DELETE CASCADE,
 description text NOT NULL CHECK (pg_catalog.char_length(description) BETWEEN 1 AND 500)
);
ALTER TABLE private.wm_column_descriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.wm_column_descriptions FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.wm_board_column_description(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_action text,p_description text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; v_text text; v_previous text;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board management denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','save') THEN RAISE EXCEPTION 'Invalid description action' USING ERRCODE='22023'; END IF;
 IF p_action='save' THEN SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 ELSE SELECT * INTO b FROM public.work_boards WHERE id=p_board_id; END IF;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before editing' USING ERRCODE='40001'; END IF;
 IF p_action='save' THEN SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE;
 ELSE SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id; END IF;
 IF c.id IS NULL OR c.system_key IS NOT NULL OR c.required OR NOT (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_') THEN RAISE EXCEPTION 'Protected or missing custom column' USING ERRCODE='42501'; END IF;
 SELECT description INTO v_previous FROM private.wm_column_descriptions WHERE column_id=c.id;
 v_previous:=coalesce(v_previous,'');v_text:=v_previous;
 IF p_action='save' THEN
  IF p_description IS NULL OR pg_catalog.char_length(p_description)>500 THEN RAISE EXCEPTION 'Description must be 500 characters or fewer' USING ERRCODE='22023'; END IF;
  v_text:=p_description;
  IF v_text IS DISTINCT FROM v_previous THEN
   IF v_text='' THEN DELETE FROM private.wm_column_descriptions WHERE column_id=c.id;
   ELSE INSERT INTO private.wm_column_descriptions(column_id,description) VALUES(c.id,v_text) ON CONFLICT(column_id) DO UPDATE SET description=excluded.description; END IF;
   PERFORM public.work_board_log(p_board_id,'column.updated','Column description updated','column',c.id::text,pg_catalog.jsonb_build_object('description_changed',true));
   UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=pg_catalog.clock_timestamp() WHERE id=p_board_id RETURNING updated_at INTO b.updated_at;
  END IF;
 END IF;
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id,'column_id',c.id,'action',p_action,'description',v_text,'updated_at',b.updated_at);
END; $$;
REVOKE ALL ON FUNCTION public.wm_board_column_description(uuid,uuid,timestamptz,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_column_description(uuid,uuid,timestamptz,text,text) TO authenticated;
-- Revision 118 candidate. Requires the validated Revision 117 migration first.
-- Metadata read only; test in staging before moving into the deployment ledger.
CREATE FUNCTION public.wm_board_column_descriptions_read(p_board_id uuid,p_expected_updated_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; v_descriptions jsonb;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before reading descriptions' USING ERRCODE='40001'; END IF;
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('column_id',c.id,'description',d.description) ORDER BY c.id),'[]'::jsonb) INTO v_descriptions
 FROM public.work_board_columns c JOIN private.wm_column_descriptions d ON d.column_id=c.id
 WHERE c.board_id=b.id AND c.visible IS DISTINCT FROM false AND c.system_key IS NULL AND NOT c.required AND (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_');
 RETURN pg_catalog.jsonb_build_object('board_id',b.id,'descriptions',v_descriptions);
END; $$;
REVOKE ALL ON FUNCTION public.wm_board_column_descriptions_read(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_column_descriptions_read(uuid,timestamptz) TO authenticated;
-- R143B local-only: original Revision 55 history contract plus recoverable empty groups.
-- Execute on disposable local PostgreSQL only, never on a linked project.

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path=pg_catalog,public;
DO $pre$
DECLARE f record; found_r55 oid:=to_regprocedure('public.wm_board_recovery_history(text,timestamptz,timestamptz)');
BEGIN
 FOR f IN SELECT * FROM (VALUES
 ('private.wm_board_config_session_active()','a56f98bfe3c2ac0e74f76eb3f504323f',false),
 ('private.wm_board_is_protected(uuid)','bc4f112cc3dc2afc398743c48bdd315e',false),
 ('public.work_board_access(uuid,text)','79aa1b9eb09cbb6809e051319be859e4',true),
 ('public.work_board_log(uuid,text,text,text,text,jsonb)','335066dd8d09e2f7d0a70b2e810313b5',false),
 ('private.wm_r142_ordinary_board_v1(uuid,text)','1473b1c5247eb82edfe5b0373836e423',false)
 ) v(signature,body_md5,auth_allowed) LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_proc r WHERE r.oid=to_regprocedure(f.signature)
 AND md5(replace(r.prosrc,E'\r\n',E'\n'))=f.body_md5 AND r.prosecdef AND r.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)
 AND has_function_privilege('authenticated',r.oid,'EXECUTE')=f.auth_allowed AND NOT has_function_privilege('anon',r.oid,'EXECUTE')
 AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(r.proacl,acldefault('f',r.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE'))
 THEN RAISE EXCEPTION 'Missing or changed reviewed prerequisite: %',f.signature USING ERRCODE='55000'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_proc r JOIN pg_namespace n ON n.oid=r.pronamespace WHERE n.nspname='public' AND r.proname='wm_board_recovery_history' AND r.oid IS DISTINCT FROM found_r55)
 OR (found_r55 IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pg_proc r WHERE r.oid=found_r55 AND md5(replace(r.prosrc,E'\r\n',E'\n'))='bd91a2553c0420da72f1ca678a532ec9'
  AND r.prosecdef AND r.provolatile='s' AND r.prorettype='jsonb'::regtype AND r.proargnames=ARRAY['p_tab','p_from','p_to']::text[]
  AND r.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)))
 THEN RAISE EXCEPTION 'Unexpected existing Revision 55 function; no overwrite performed' USING ERRCODE='55000'; END IF;
 IF to_regclass('private.wm_r143_empty_group_recovery') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_proc r JOIN pg_namespace n ON n.oid=r.pronamespace WHERE n.nspname IN ('public','private') AND r.proname IN ('wm_r143_empty_group_history_v1','wm_r143_empty_group_lifecycle_v1','wm_r143_empty_group_contract_v1'))
 THEN RAISE EXCEPTION 'R143B objects already present; do not replay candidate' USING ERRCODE='55000'; END IF;
 IF (SELECT array_agg(attname::text ORDER BY attname::text) FROM pg_attribute WHERE attrelid=to_regclass('public.work_board_groups') AND attnum>0 AND NOT attisdropped)
 IS DISTINCT FROM ARRAY['accent_color','board_id','created_at','id','position','title','updated_at']::text[]
 OR (SELECT array_agg(attname::text ORDER BY attname::text) FROM pg_attribute WHERE attrelid=to_regclass('public.wm_board_group_view_state') AND attnum>0 AND NOT attisdropped)
 IS DISTINCT FROM ARRAY['board_id','collapsed','group_id','revision','updated_at','user_id']::text[]
 THEN RAISE EXCEPTION 'Group metadata schema changed; no installation' USING ERRCODE='55000'; END IF;
END $pre$;
-- Revision 55: read-only recovery inventory; no change to existing RPC contracts or writes.
CREATE OR REPLACE FUNCTION public.wm_board_recovery_history(p_tab text,p_from timestamptz,p_to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE actor uuid:=auth.uid(); ws uuid; result jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed active session required' USING ERRCODE='42501';
 END IF;
 ws:=public.current_workspace_id(actor);
 IF ws IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active') THEN
  RAISE EXCEPTION 'Active workspace required' USING ERRCODE='42501';
 END IF;
 IF p_tab IS NULL OR p_tab NOT IN ('archive','trash') OR p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to-p_from>interval '32 days' THEN
  RAISE EXCEPTION 'Invalid recovery history period' USING ERRCODE='22023';
 END IF;
 WITH visible AS MATERIALIZED (
  SELECT b.id,b.name,b.status,b.updated_at,b.archived_at,b.trashed_at
  FROM public.work_boards b
  WHERE b.workspace_id=ws AND public.work_board_access(b.id,'view') IS TRUE
 ), records AS (
  SELECT b.id,b.id AS board_id,b.name AS title,b.name AS board_name,'Boards'::text AS type,
   CASE WHEN p_tab='archive' THEN b.archived_at ELSE b.trashed_at END AS occurred_at,
   b.updated_at,
   (NOT private.wm_board_is_protected(b.id) AND public.work_board_access(b.id,'manage') IS TRUE) AS can_restore
  FROM visible b WHERE b.status=CASE WHEN p_tab='archive' THEN 'archived' ELSE 'trashed' END
  UNION ALL
  SELECT i.id,b.id,i.title,b.name,'Items'::text,i.archived_at,i.updated_at,
   public.work_board_access(b.id,'edit') IS TRUE
  FROM visible b JOIN public.work_board_items i ON i.board_id=b.id
  WHERE p_tab='archive' AND b.status='active' AND i.archived_at IS NOT NULL
   AND NOT private.wm_board_is_protected(b.id)
 )
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) ORDER BY r.occurred_at DESC,r.id),'[]'::jsonb)
 INTO result FROM records r WHERE r.occurred_at>=p_from AND r.occurred_at<p_to;
 RETURN result;
END;
$fn$;
REVOKE ALL ON FUNCTION public.wm_board_recovery_history(text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_recovery_history(text,timestamptz,timestamptz) TO authenticated;
-- R143B local-only candidate. Recoverable EMPTY groups only. No existing records
-- with items (including archived items) can be removed by this contract.
-- This file is incorporated in the guarded, atomic local installer.
CREATE TABLE private.wm_r143_empty_group_recovery (
 group_id uuid PRIMARY KEY,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 group_title text NOT NULL,
 accent_color text NOT NULL,
 original_position integer NOT NULL,
 original_created_at timestamptz NOT NULL,
 original_updated_at timestamptz NOT NULL,
 lifecycle text NOT NULL CHECK (lifecycle IN ('archive','trash')),
 occurred_at timestamptz NOT NULL,
 actor_id uuid NOT NULL,
 view_state jsonb NOT NULL CHECK (jsonb_typeof(view_state)='array')
);
CREATE INDEX wm_r143_empty_group_recovery_board_idx ON private.wm_r143_empty_group_recovery(board_id,lifecycle,occurred_at);
ALTER TABLE private.wm_r143_empty_group_recovery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_r143_empty_group_recovery FROM PUBLIC,anon,authenticated;
-- Check the complete inbound FK and non-internal trigger set, not merely item count.
-- Future dependent tables or altered triggers require explicit review.
CREATE FUNCTION private.wm_r143_empty_group_contract_v1() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $contract$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_constraint c
  WHERE c.contype='f' AND c.confrelid='public.work_board_groups'::regclass AND NOT (
   c.convalidated AND c.confdeltype='c' AND
   c.confkey=ARRAY[(SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid=c.confrelid AND attname='id')]::smallint[] AND
   c.conkey=ARRAY[(SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid=c.conrelid AND attname='group_id')]::smallint[] AND
   ((c.conrelid='public.work_board_items'::regclass AND c.conname='work_board_items_group_id_fkey') OR
    (c.conrelid='public.wm_board_group_view_state'::regclass AND c.conname='wm_board_group_view_state_group_id_fkey'))))
 OR (SELECT count(*) FROM pg_catalog.pg_constraint c WHERE c.contype='f' AND c.confrelid='public.work_board_groups'::regclass)<>2
 OR EXISTS(SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.contype='f' AND c.confrelid='public.wm_board_group_view_state'::regclass)
 OR EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid
   WHERE NOT t.tgisinternal AND t.tgrelid IN ('public.work_board_groups'::regclass,'public.wm_board_group_view_state'::regclass)
   AND NOT (t.tgrelid='public.work_board_groups'::regclass AND t.tgname='work_board_groups_realtime_change'
    AND t.tgfoid=to_regprocedure('public.work_board_realtime_broadcast_change()') AND t.tgenabled='O'
    AND md5(replace(p.prosrc,E'\r\n',E'\n'))='a473d43eb92c436c709f1bab4053279e'))
 THEN RAISE EXCEPTION 'Unreviewed group recovery dependency; no group changed' USING ERRCODE='55000'; END IF;
END $contract$;
REVOKE ALL ON FUNCTION private.wm_r143_empty_group_contract_v1() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.wm_r143_empty_group_history_v1(p_workspace_id uuid,p_tab text,p_from timestamptz,p_to timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $history$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR p_workspace_id IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
 OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active')
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=p_workspace_id AND m.user_id=actor AND m.active)
 THEN RAISE EXCEPTION 'Signed workspace required' USING ERRCODE='42501'; END IF;
 IF p_tab IS NULL OR p_tab NOT IN ('archive','trash') OR
 (p_tab='archive' AND (p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to-p_from>interval '32 days')) OR
 (p_tab='trash' AND (p_from IS NOT NULL OR p_to IS NOT NULL))
 THEN RAISE EXCEPTION 'Invalid group history period' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.group_id,'board_id',b.id,'workspace_id',b.workspace_id,
  'title',r.group_title,'board_name',b.name,'type','Groups','tab',r.lifecycle,'occurred_at',r.occurred_at,
  'updated_at',r.occurred_at,'can_restore',private.wm_r142_ordinary_board_v1(b.id,'manage') IS TRUE,'can_delete',false)
  ORDER BY r.occurred_at DESC,r.group_id),'[]'::jsonb) INTO result
 FROM private.wm_r143_empty_group_recovery r JOIN public.work_boards b ON b.id=r.board_id
 WHERE b.workspace_id=p_workspace_id AND r.lifecycle=p_tab
 AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE
 AND (p_tab='trash' OR (r.occurred_at>=p_from AND r.occurred_at<p_to));
 RETURN result;
END $history$;
REVOKE ALL ON FUNCTION public.wm_r143_empty_group_history_v1(uuid,text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143_empty_group_history_v1(uuid,text,timestamptz,timestamptz) TO authenticated;
CREATE FUNCTION public.wm_r143_empty_group_lifecycle_v1(p_workspace_id uuid,p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $lifecycle$
DECLARE actor uuid:=auth.uid(); b public.work_boards%ROWTYPE; g public.work_board_groups%ROWTYPE;
 saved private.wm_r143_empty_group_recovery%ROWTYPE; prefs jsonb; revised timestamptz; new_position integer;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR p_board_id IS NULL OR p_group_id IS NULL
 OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
 OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Signed ordinary board management required' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('archive','trash','restore') OR p_expected_updated_at IS NULL
 THEN RAISE EXCEPTION 'Invalid lifecycle request' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_board_id::text,0));
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 -- Recheck after acquiring the same locks as existing board group operations.
 IF b.id IS NULL OR b.workspace_id IS DISTINCT FROM p_workspace_id
 OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
 OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE
 OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active')
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=p_workspace_id AND m.user_id=actor AND m.active)
 THEN RAISE EXCEPTION 'Board scope or permission changed' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_r143_empty_group_contract_v1();
 IF p_action='restore' THEN
  SELECT * INTO saved FROM private.wm_r143_empty_group_recovery WHERE group_id=p_group_id AND board_id=p_board_id FOR UPDATE;
  IF NOT FOUND OR saved.occurred_at IS DISTINCT FROM p_expected_updated_at
  THEN RAISE EXCEPTION 'Recovery record changed; reload' USING ERRCODE='40001'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_groups WHERE id=p_group_id)
  THEN RAISE EXCEPTION 'Original group identity occupied; no restore performed' USING ERRCODE='40001'; END IF;
  new_position:=saved.original_position;
  IF EXISTS(SELECT 1 FROM public.work_board_groups WHERE board_id=p_board_id AND position=new_position) THEN
   SELECT coalesce(max(position),-1)+1 INTO new_position FROM public.work_board_groups WHERE board_id=p_board_id;
  END IF;
  revised:=clock_timestamp();
  INSERT INTO public.work_board_groups(id,board_id,title,accent_color,position,created_at,updated_at)
  VALUES(saved.group_id,p_board_id,saved.group_title,saved.accent_color,new_position,saved.original_created_at,revised);
  -- Restore only preferences belonging to users still in this workspace; no membership changes.
  INSERT INTO public.wm_board_group_view_state(user_id,board_id,group_id,collapsed,revision,updated_at)
  SELECT s.user_id,p_board_id,p_group_id,s.collapsed,s.revision+1,revised
  FROM jsonb_to_recordset(saved.view_state) AS s(user_id uuid,collapsed boolean,revision bigint)
  JOIN auth.users u ON u.id=s.user_id
  JOIN public.workspace_members m ON m.user_id=s.user_id AND m.workspace_id=p_workspace_id AND m.active
  ON CONFLICT(user_id,board_id,group_id) DO NOTHING;
  DELETE FROM private.wm_r143_empty_group_recovery WHERE group_id=p_group_id AND board_id=p_board_id;
  PERFORM public.work_board_log(p_board_id,'group.restored','Empty group restored','group',p_group_id::text,
    jsonb_build_object('title',saved.group_title,'from',saved.lifecycle,'position',new_position));
 ELSE
  SELECT * INTO g FROM public.work_board_groups WHERE id=p_group_id AND board_id=p_board_id FOR UPDATE;
  IF NOT FOUND OR g.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Group changed; reload' USING ERRCODE='40001'; END IF;
  IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<=1 THEN RAISE EXCEPTION 'Keep at least one active group' USING ERRCODE='22023'; END IF;
  -- The locked group row fences concurrent FK inserts. Count ALL children,
  -- even if an unexpected record belongs to another board or is archived.
  IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=p_group_id) THEN RAISE EXCEPTION 'Populated group recovery is not supported yet' USING ERRCODE='23503'; END IF;
  IF EXISTS(SELECT 1 FROM public.wm_board_group_view_state WHERE group_id=p_group_id AND board_id<>p_board_id)
  THEN RAISE EXCEPTION 'Group preference scope mismatch' USING ERRCODE='55000'; END IF;
  PERFORM 1 FROM public.wm_board_group_view_state WHERE group_id=p_group_id ORDER BY user_id FOR UPDATE;
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',s.user_id,'collapsed',s.collapsed,'revision',s.revision) ORDER BY s.user_id),'[]'::jsonb) INTO prefs
   FROM public.wm_board_group_view_state s WHERE s.group_id=p_group_id AND s.board_id=p_board_id;
  revised:=clock_timestamp();
  INSERT INTO private.wm_r143_empty_group_recovery(group_id,board_id,group_title,accent_color,original_position,original_created_at,original_updated_at,lifecycle,occurred_at,actor_id,view_state)
  VALUES(g.id,b.id,g.title,g.accent_color,g.position,g.created_at,g.updated_at,p_action,revised,actor,prefs);
  -- No child item or file deletion is possible after the checks above. The only
  -- allowed cascade is view preferences already recorded in the private snapshot.
  DELETE FROM public.work_board_groups WHERE id=g.id AND board_id=b.id;
  PERFORM public.work_board_log(b.id,CASE WHEN p_action='archive' THEN 'group.archived' ELSE 'group.trashed' END,
   'Empty group moved to recovery','group',g.id::text,jsonb_build_object('title',g.title,'position',g.position));
 END IF;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board_id;
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'action',p_action,'updatedAt',revised);
END $lifecycle$;
REVOKE ALL ON FUNCTION public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text) TO authenticated;
SELECT private.wm_r143_empty_group_contract_v1();
DO $post$
DECLARE sig text; oid_ oid;
BEGIN
 FOREACH sig IN ARRAY ARRAY['public.wm_board_recovery_history(text,timestamptz,timestamptz)','public.wm_r143_empty_group_history_v1(uuid,text,timestamptz,timestamptz)','public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text)'] LOOP
  oid_:=to_regprocedure(sig);
  IF oid_ IS NULL OR NOT has_function_privilege('authenticated',oid_,'EXECUTE') OR has_function_privilege('anon',oid_,'EXECUTE')
   OR EXISTS(SELECT 1 FROM pg_proc r CROSS JOIN LATERAL aclexplode(coalesce(r.proacl,acldefault('f',r.proowner))) a WHERE r.oid=oid_ AND a.grantee=0 AND a.privilege_type='EXECUTE')
  THEN RAISE EXCEPTION 'Unsafe recovery RPC grants: %',sig; END IF;
 END LOOP;
 IF has_table_privilege('authenticated','private.wm_r143_empty_group_recovery','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('anon','private.wm_r143_empty_group_recovery','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Unsafe recovery table grants'; END IF;
END $post$;
-- R143C candidate only. Disposable Supabase; no production deployment.

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path=pg_catalog,public;
DO $pre$
DECLARE x record; p oid; def text; clone_name text;
BEGIN
 IF to_regclass('private.wm_r143_group_recovery_v2') IS NOT NULL THEN RAISE EXCEPTION 'R143C already present'; END IF;
 IF EXISTS(SELECT 1 FROM private.wm_r143_empty_group_recovery) THEN RAISE EXCEPTION 'Restore existing R143B groups before upgrading; nothing changed' USING ERRCODE='55000'; END IF;
 PERFORM private.wm_r143_empty_group_contract_v1();
 FOR x IN SELECT * FROM (VALUES
 ('public.wm_get_board_shell(uuid)','515901304de54ad6408aa4f86074cbc2','wm_get_board_shell','shell'),
 ('public.wm_list_boards(text)','0d2e907d2e75791800bdd93d37cd80ac','wm_list_boards','list'),
 ('public.wm_get_board(uuid)','b185f02614f9c1f54bedf46713d4ec01','wm_get_board','legacy'),
 ('public.wm_duplicate_board(uuid)','a48a358f3d4ea4087bd33c7e53edf008','wm_duplicate_board','dup_board'),
 ('public.wm_duplicate_board_item(uuid)','fdd1790516f46ae410f3480bc1414c19','wm_duplicate_board_item','dup_item'),
 ('public.wm_get_board_items_page(uuid,integer,uuid,integer)','7c100d067ccb5d83df03d977f1920509',NULL,NULL),
 ('public.wm_import_extended_refs_read(uuid)','9a93c05647d5d8e19912e5f5cfb31630',NULL,NULL),
 ('public.wm_board_recovery_history(text,timestamptz,timestamptz)','bd91a2553c0420da72f1ca678a532ec9',NULL,NULL),
 ('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)','608ab565aeb8214199f4409c6dee65c1',NULL,NULL),
 ('public.wm_board_group_view_read(uuid)','2ee8cb949de304788b9b4b9581f86188',NULL,NULL),
 ('public.wm_board_group_view_set_all(uuid,boolean)','de796bfc512326de3ce2a4e4049bfab0',NULL,NULL),
 ('public.wm_r143_empty_group_history_v1(uuid,text,timestamptz,timestamptz)','515b1f4f2251b8cb05b88eb40cf4a313',NULL,NULL),
 ('public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text)','7ab0f23e4fec46c5f076395afbc6f986',NULL,NULL)
 ) AS v(sig,body_md5,base_name,clone_suffix) LOOP
  p:=to_regprocedure(x.sig);
  IF NOT EXISTS(SELECT 1 FROM pg_proc f WHERE f.oid=p AND md5(replace(f.prosrc,E'\r\n',E'\n'))=x.body_md5 AND f.prosecdef AND f.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) AND has_function_privilege('authenticated',f.oid,'EXECUTE') AND NOT has_function_privilege('anon',f.oid,'EXECUTE') AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')) THEN
   RAISE EXCEPTION 'R143C prerequisite fingerprint or permission changed: %',x.sig USING ERRCODE='55000'; END IF;
  IF x.base_name IS NOT NULL THEN
   clone_name:='wm_r143c_base_'||x.clone_suffix;
   IF EXISTS(SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname='private' AND f.proname=clone_name) THEN RAISE EXCEPTION 'Unexpected private clone'; END IF;
   def:=pg_get_functiondef(p);
   IF position('CREATE OR REPLACE FUNCTION public.'||x.base_name||'(' IN def)<>1 THEN RAISE EXCEPTION 'Unexpected function definition: %',x.sig; END IF;
   EXECUTE replace(def,'CREATE OR REPLACE FUNCTION public.'||x.base_name||'(','CREATE FUNCTION private.'||clone_name||'(');
   EXECUTE format('REVOKE ALL ON FUNCTION private.%I(%s) FROM PUBLIC,anon,authenticated',clone_name,oidvectortypes((SELECT proargtypes FROM pg_proc WHERE oid=p)));
  END IF;
 END LOOP;
 IF to_regclass('private.wm_board_subitems_v1') IS NULL OR private.wm_r142_subitems_contract_v1() IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitems contract not qualified'; END IF;
END $pre$;
CREATE TABLE private.wm_r143_group_recovery_v2 (
 group_id uuid PRIMARY KEY REFERENCES public.work_board_groups(id) ON DELETE RESTRICT,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE RESTRICT,
 lifecycle text NOT NULL CHECK(lifecycle IN ('archive','trash')),
 occurred_at timestamptz NOT NULL,
 actor_id uuid NOT NULL,
 item_count bigint NOT NULL CHECK(item_count>=0)
);
CREATE INDEX wm_r143c_recovery_board_idx ON private.wm_r143_group_recovery_v2(board_id,lifecycle,occurred_at);
ALTER TABLE private.wm_r143_group_recovery_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_r143_group_recovery_v2 FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.wm_r143c_hidden_v1(p_group uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group);
$$;
CREATE FUNCTION private.wm_r143c_board_has_recovery_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE board_id=p_board);
$$;
-- A row lock serializes writes with archive/restore. The lifecycle updates the
-- group's revision even though it never deletes or relocates a child.
CREATE FUNCTION private.wm_r143c_assert_group_mutable_v1(p_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_group IS NULL THEN RETURN; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=p_group FOR SHARE;
 IF private.wm_r143c_hidden_v1(p_group) THEN RAISE EXCEPTION 'Restore the group before changing its contents' USING ERRCODE='55000'; END IF;
END $$;
CREATE FUNCTION private.wm_r143c_assert_item_mutable_v1(p_item uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE gid uuid;
BEGIN
 SELECT group_id INTO gid FROM public.work_board_items WHERE id=p_item FOR SHARE;
 PERFORM private.wm_r143c_assert_group_mutable_v1(gid);
END $$;
CREATE FUNCTION private.wm_r143c_group_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_r143c_hidden_v1(OLD.id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Restore the group before deleting it' USING ERRCODE='55000'; END IF;
  IF (to_jsonb(NEW)-ARRAY['position','updated_at']::text[]) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['position','updated_at']::text[]) THEN RAISE EXCEPTION 'Restore the group before changing it' USING ERRCODE='55000'; END IF;
 END IF;
 IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND NEW.board_id IS DISTINCT FROM OLD.board_id) THEN
  PERFORM 1 FROM public.work_boards WHERE id=OLD.board_id FOR UPDATE;
  IF private.wm_r143c_board_has_recovery_v1(OLD.board_id) AND NOT EXISTS(SELECT 1 FROM public.work_board_groups g WHERE g.board_id=OLD.board_id AND g.id<>OLD.id AND NOT private.wm_r143c_hidden_v1(g.id)) THEN RAISE EXCEPTION 'Keep at least one active group' USING ERRCODE='22023'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER wm_r143c_group_guard BEFORE UPDATE OR DELETE ON public.work_board_groups FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_group_guard_v1();
CREATE FUNCTION private.wm_r143c_item_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN PERFORM private.wm_r143c_assert_group_mutable_v1(OLD.group_id); END IF;
 IF TG_OP<>'DELETE' THEN PERFORM private.wm_r143c_assert_group_mutable_v1(NEW.group_id); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER wm_r143c_item_guard BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_items FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_item_guard_v1();
CREATE TRIGGER wm_r143c_preference_guard BEFORE INSERT OR UPDATE ON public.wm_board_group_view_state FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_item_guard_v1();
CREATE FUNCTION private.wm_r143c_child_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN PERFORM private.wm_r143c_assert_item_mutable_v1((to_jsonb(OLD)->>TG_ARGV[0])::uuid); END IF;
 IF TG_OP<>'DELETE' THEN PERFORM private.wm_r143c_assert_item_mutable_v1((to_jsonb(NEW)->>TG_ARGV[0])::uuid); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_values FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1('item_id');
CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1('item_id');
CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_files FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1('item_id');
CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_import_extended_refs FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1('item_id');
CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON private.wm_board_subitems_v1 FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1('parent_id');
DO $$ BEGIN
 IF to_regclass('private.wm_item_id_registry') IS NOT NULL THEN EXECUTE 'CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON private.wm_item_id_registry FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1(''item_id'')'; END IF;
END $$;
-- Preserve column definitions and prevent parent-board lifecycle changes while
-- recovery entries exist. Ordinary editing of other active items is allowed.
CREATE FUNCTION private.wm_r143c_column_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.work_boards WHERE id=OLD.board_id FOR SHARE;
 IF private.wm_r143c_board_has_recovery_v1(OLD.board_id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Restore recovered groups before deleting board columns' USING ERRCODE='55000'; END IF;
  IF (to_jsonb(NEW)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) THEN RAISE EXCEPTION 'Restore recovered groups before changing column schema' USING ERRCODE='55000'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND NEW.board_id IS DISTINCT FROM OLD.board_id THEN
  PERFORM 1 FROM public.work_boards WHERE id=NEW.board_id FOR SHARE;
  IF private.wm_r143c_board_has_recovery_v1(NEW.board_id) THEN RAISE EXCEPTION 'Restore recovered groups before changing board columns' USING ERRCODE='55000'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER wm_r143c_column_guard BEFORE UPDATE OR DELETE ON public.work_board_columns FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_column_guard_v1();
CREATE FUNCTION private.wm_r143c_board_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_r143c_board_has_recovery_v1(OLD.id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Restore recovered groups before deleting the board' USING ERRCODE='55000'; END IF;
  IF (NEW.status,NEW.workspace_id,NEW.name,NEW.description) IS DISTINCT FROM (OLD.status,OLD.workspace_id,OLD.name,OLD.description) THEN RAISE EXCEPTION 'Restore recovered groups before changing board lifecycle or identity' USING ERRCODE='55000'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER wm_r143c_board_guard BEFORE UPDATE OR DELETE ON public.work_boards FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_board_guard_v1();
-- Storage API uses the object's path; restrict only mutations on the existing
-- work-board-files bucket. No object is moved, copied, uploaded or removed.
CREATE FUNCTION public.wm_r143c_storage_writable_v1(p_bucket text,p_name text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE gid uuid; bid uuid; iid uuid;
BEGIN
 IF p_bucket IS DISTINCT FROM 'work-board-files' THEN RETURN TRUE; END IF;
 IF split_part(p_name,'/',1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR split_part(p_name,'/',2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN FALSE; END IF;
 bid:=split_part(p_name,'/',1)::uuid; iid:=split_part(p_name,'/',2)::uuid;
 IF public.work_board_access(bid,'view') IS DISTINCT FROM TRUE THEN RETURN FALSE; END IF;
 SELECT group_id INTO gid FROM public.work_board_items WHERE id=iid AND board_id=bid FOR SHARE;
 IF gid IS NULL THEN RETURN TRUE; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=gid FOR SHARE;
 RETURN NOT private.wm_r143c_hidden_v1(gid);
END $$;
REVOKE ALL ON FUNCTION public.wm_r143c_storage_writable_v1(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143c_storage_writable_v1(text,text) TO authenticated;
CREATE POLICY wm_r143c_storage_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING (public.wm_r143c_storage_writable_v1(bucket_id,name));
CREATE POLICY wm_r143c_storage_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.wm_r143c_storage_writable_v1(bucket_id,name)) WITH CHECK (public.wm_r143c_storage_writable_v1(bucket_id,name));
CREATE POLICY wm_r143c_storage_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.wm_r143c_storage_writable_v1(bucket_id,name));
-- Reject current native/unreviewed linked records. No cross-application objects
-- are changed or copied by group lifecycle. Only single-column item FKs may be inspected.
CREATE FUNCTION private.wm_r143c_check_links_v1(p_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d record; present boolean;
BEGIN
 FOR d IN SELECT k.conkey,k.confkey,k.convalidated,n.nspname,c.relname,a.attname,(SELECT attname FROM pg_attribute WHERE attrelid=k.confrelid AND attnum=k.confkey[1]) AS target
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 WHERE k.contype='f' AND k.confrelid='public.work_board_items'::regclass LOOP
  IF NOT d.convalidated OR cardinality(d.conkey)<>1 OR cardinality(d.confkey)<>1 OR d.target<>'id' THEN RAISE EXCEPTION 'Unreviewed item dependency; group unchanged' USING ERRCODE='0A000'; END IF;
  IF (d.nspname='public' AND d.relname IN ('work_board_item_values','work_board_item_updates','work_board_item_files','work_board_import_extended_refs') AND d.attname='item_id') OR (d.nspname='private' AND d.relname='wm_board_subitems_v1' AND d.attname='parent_id') OR (d.nspname='private' AND d.relname='wm_item_id_registry' AND d.attname='item_id') THEN CONTINUE; END IF;
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d JOIN public.work_board_items i ON i.id=d.%I WHERE i.group_id=$1)',d.nspname,d.relname,d.attname) INTO present USING p_group;
  IF present THEN RAISE EXCEPTION 'Group contains native or unreviewed linked records' USING ERRCODE='0A000'; END IF;
 END LOOP;
END $$;
CREATE FUNCTION public.wm_r143_group_lifecycle_v2(p_workspace_id uuid,p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text,p_expected_item_count bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); b public.work_boards%ROWTYPE; g public.work_board_groups%ROWTYPE; saved private.wm_r143_group_recovery_v2%ROWTYPE; n bigint; revised timestamptz;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Signed ordinary board management required' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('archive','trash','restore') OR p_expected_updated_at IS NULL OR (p_action='restore' AND p_expected_item_count IS NOT NULL) OR (p_action<>'restore' AND (p_expected_item_count IS NULL OR p_expected_item_count<0)) THEN RAISE EXCEPTION 'Invalid lifecycle request' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 IF b.id IS NULL OR b.workspace_id IS DISTINCT FROM p_workspace_id OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active') OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=p_workspace_id AND m.user_id=actor AND m.active) THEN RAISE EXCEPTION 'Board scope or permission changed' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM public.work_board_groups WHERE id=p_group_id AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Group changed; refresh' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE group_id=p_group_id ORDER BY id FOR UPDATE;
 SELECT count(*) INTO n FROM public.work_board_items WHERE group_id=p_group_id;
 SELECT * INTO saved FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group_id FOR UPDATE;
 revised:=clock_timestamp();
 IF p_action='restore' THEN
  IF saved.group_id IS NULL OR saved.board_id IS DISTINCT FROM p_board_id OR saved.occurred_at IS DISTINCT FROM p_expected_updated_at OR saved.item_count<>n THEN RAISE EXCEPTION 'Recovery record changed; refresh' USING ERRCODE='40001'; END IF;
  DELETE FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group_id;
  UPDATE public.work_board_groups SET updated_at=revised WHERE id=p_group_id;
 ELSE
  IF saved.group_id IS NOT NULL OR g.updated_at IS DISTINCT FROM p_expected_updated_at OR n<>p_expected_item_count THEN RAISE EXCEPTION 'Group or item count changed; refresh' USING ERRCODE='40001'; END IF;
  IF (SELECT count(*) FROM public.work_board_groups x WHERE x.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(x.id))<=1 THEN RAISE EXCEPTION 'Keep at least one active group' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=p_group_id AND board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items i ON i.id=f.item_id WHERE i.group_id=p_group_id AND (f.board_id<>p_board_id OR f.storage_path NOT LIKE p_board_id::text||'/'||i.id::text||'/%')) THEN RAISE EXCEPTION 'Group or file scope mismatch' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id JOIN public.work_board_columns c ON c.id=v.column_id WHERE i.group_id=p_group_id AND c.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group_id AND u.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE i.group_id=p_group_id AND (r.board_id<>p_board_id OR c.board_id<>p_board_id)) THEN RAISE EXCEPTION 'Group collaboration scope mismatch' USING ERRCODE='55000'; END IF;
  PERFORM private.wm_r143c_check_links_v1(p_group_id);
  UPDATE public.work_board_groups SET updated_at=revised WHERE id=p_group_id;
  INSERT INTO private.wm_r143_group_recovery_v2 VALUES(p_group_id,p_board_id,p_action,revised,actor,n);
 END IF;
 PERFORM public.work_board_log(p_board_id,CASE p_action WHEN 'restore' THEN 'group.restored' WHEN 'trash' THEN 'group.trashed' ELSE 'group.archived' END,'Group lifecycle updated','group',p_group_id::text,jsonb_build_object('title',g.title,'action',p_action,'item_count',n));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board_id;
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'action',p_action,'updatedAt',revised,'itemCount',n);
END $$;
CREATE FUNCTION public.wm_r143_group_history_v2(p_workspace_id uuid,p_tab text,p_from timestamptz,p_to timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE checked jsonb; result jsonb;
BEGIN
 -- Reuse the qualified signed-workspace and date-window validator. The upgrade
 -- requires the old recovery table to be empty, and disables the old writer.
 checked:=public.wm_r143_empty_group_history_v1(p_workspace_id,p_tab,p_from,p_to);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.group_id,'board_id',b.id,'workspace_id',b.workspace_id,'title',g.title,'board_name',b.name,'type','Groups','tab',r.lifecycle,'occurred_at',r.occurred_at,'updated_at',r.occurred_at,'can_restore',private.wm_r142_ordinary_board_v1(b.id,'manage') IS TRUE,'can_delete',false,'item_count',r.item_count) ORDER BY r.occurred_at DESC,r.group_id),'[]'::jsonb) INTO result
 FROM private.wm_r143_group_recovery_v2 r JOIN public.work_boards b ON b.id=r.board_id JOIN public.work_board_groups g ON g.id=r.group_id AND g.board_id=b.id
 WHERE b.workspace_id=p_workspace_id AND r.lifecycle=p_tab AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE AND (p_tab='trash' OR (r.occurred_at>=p_from AND r.occurred_at<p_to));
 RETURN checked||result;
END $$;
REVOKE ALL ON FUNCTION public.wm_r143_group_history_v2(uuid,text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143_group_history_v2(uuid,text,timestamptz,timestamptz),public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.wm_get_board_shell(p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE raw jsonb:=private.wm_r143c_base_shell(p_board_id); groups jsonb; n bigint;
BEGIN
 IF NOT private.wm_r143c_board_has_recovery_v1(p_board_id) THEN RETURN raw; END IF;
 SELECT coalesce(jsonb_agg(x.value ORDER BY x.ordinality),'[]'::jsonb) INTO groups FROM jsonb_array_elements(raw->'groups') WITH ORDINALITY AS x(value,ordinality) WHERE NOT private.wm_r143c_hidden_v1((x.value->>'id')::uuid);
 SELECT count(*) INTO n FROM public.work_board_items i WHERE i.board_id=p_board_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id);
 RETURN jsonb_set(jsonb_set(raw,'{groups}',groups,false),'{board,item_count}',to_jsonb(n),false);
END $$;
CREATE OR REPLACE FUNCTION public.wm_list_boards(p_status text DEFAULT 'active'::text)
RETURNS TABLE(id uuid,name text,description text,status text,member_role text,item_count bigint,updated_at timestamptz,created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public' AS $$
 SELECT b.id,b.name,b.description,b.status,b.member_role,CASE WHEN private.wm_r143c_board_has_recovery_v1(b.id) THEN (SELECT count(*) FROM public.work_board_items i WHERE i.board_id=b.id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)) ELSE b.item_count END,b.updated_at,b.created_at FROM private.wm_r143c_base_list(p_status) b;
$$;
-- Legacy unpaged read and whole-board copy cannot safely represent recovery
-- semantics. Refuse them only while this board has inactive groups.
CREATE OR REPLACE FUNCTION public.wm_get_board(p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
BEGIN
 IF public.work_board_access(p_board_id,'view') IS TRUE AND private.wm_r143c_board_has_recovery_v1(p_board_id) THEN RAISE EXCEPTION 'Use paged board reads while groups are in recovery' USING ERRCODE='0A000'; END IF;
 RETURN private.wm_r143c_base_legacy(p_board_id);
END $$;
CREATE OR REPLACE FUNCTION public.wm_duplicate_board(p_board_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
BEGIN
 IF public.work_board_access(p_board_id,'view') IS TRUE THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
  PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR SHARE;
  IF private.wm_r143c_board_has_recovery_v1(p_board_id) THEN RAISE EXCEPTION 'Restore groups before duplicating the board' USING ERRCODE='55000'; END IF;
 END IF;
 RETURN private.wm_r143c_base_dup_board(p_board_id);
END $$;
CREATE OR REPLACE FUNCTION public.wm_duplicate_board_item(p_item_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.work_board_items WHERE id=p_item_id AND public.work_board_access(board_id,'edit') IS TRUE) THEN PERFORM private.wm_r143c_assert_item_mutable_v1(p_item_id); END IF;
 RETURN private.wm_r143c_base_dup_item(p_item_id);
END $$;
CREATE OR REPLACE FUNCTION public.wm_get_board_items_page(
  p_board_id uuid,
  p_after_position integer DEFAULT NULL::integer,
  p_after_id uuid DEFAULT NULL::uuid,
  p_limit integer DEFAULT 200
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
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
      ON c.id = v.column_id AND c.board_id = p_board_id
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
CREATE OR REPLACE FUNCTION public.wm_import_extended_refs_read(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public'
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
  WHERE r.board_id=p_board_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)), '[]'::jsonb);
END $function$;
CREATE OR REPLACE FUNCTION public.wm_board_recovery_history(p_tab text,p_from timestamptz,p_to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE actor uuid:=auth.uid(); ws uuid; result jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed active session required' USING ERRCODE='42501';
 END IF;
 ws:=public.current_workspace_id(actor);
 IF ws IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active') THEN
  RAISE EXCEPTION 'Active workspace required' USING ERRCODE='42501';
 END IF;
 IF p_tab IS NULL OR p_tab NOT IN ('archive','trash') OR p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to-p_from>interval '32 days' THEN
  RAISE EXCEPTION 'Invalid recovery history period' USING ERRCODE='22023';
 END IF;
 WITH visible AS MATERIALIZED (
  SELECT b.id,b.name,b.status,b.updated_at,b.archived_at,b.trashed_at
  FROM public.work_boards b
  WHERE b.workspace_id=ws AND public.work_board_access(b.id,'view') IS TRUE
 ), records AS (
  SELECT b.id,b.id AS board_id,b.name AS title,b.name AS board_name,'Boards'::text AS type,
   CASE WHEN p_tab='archive' THEN b.archived_at ELSE b.trashed_at END AS occurred_at,
   b.updated_at,
   (NOT private.wm_board_is_protected(b.id) AND public.work_board_access(b.id,'manage') IS TRUE) AS can_restore
  FROM visible b WHERE b.status=CASE WHEN p_tab='archive' THEN 'archived' ELSE 'trashed' END
  UNION ALL
  SELECT i.id,b.id,i.title,b.name,'Items'::text,i.archived_at,i.updated_at,
   public.work_board_access(b.id,'edit') IS TRUE
  FROM visible b JOIN public.work_board_items i ON i.board_id=b.id
  WHERE p_tab='archive' AND b.status='active' AND i.archived_at IS NOT NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
   AND NOT private.wm_board_is_protected(b.id)
 )
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) ORDER BY r.occurred_at DESC,r.id),'[]'::jsonb)
 INTO result FROM records r WHERE r.occurred_at>=p_from AND r.occurred_at<p_to;
 RETURN result;
END;
$fn$;
REVOKE ALL ON FUNCTION public.wm_board_recovery_history(text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_recovery_history(text,timestamptz,timestamptz) TO authenticated;
CREATE OR REPLACE FUNCTION public.wm_group_operation_v1(p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text,p_destination_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); g public.work_board_groups%ROWTYPE;
 target uuid; new_group uuid; pos integer; mapping jsonb; reason text; v_move boolean:=p_action='move'; bid uuid;
BEGIN
 IF actor IS NULL OR p_action IS NULL OR p_action NOT IN ('items','updates','move') OR p_expected_updated_at IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR
 (v_move AND (p_destination_id IS NULL OR p_destination_id=p_board_id)) OR (NOT v_move AND p_destination_id IS NOT NULL) THEN RAISE EXCEPTION 'Invalid group operation' USING ERRCODE='22023'; END IF;
 target:=CASE WHEN v_move THEN p_destination_id ELSE p_board_id END;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied' USING ERRCODE='42501'; END IF;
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
   INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at)
    SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_updates u ON u.item_id=m.old_id WHERE u.board_id=p_board_id ORDER BY u.created_at,u.id;
  END IF;
  PERFORM public.work_board_log(p_board_id,'group.duplicated','Group duplicated','group',new_group::text,jsonb_build_object('source_group_id',g.id,'include_updates',p_action='updates'));
 END IF;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id IN (p_board_id,target);
 RETURN jsonb_build_object('boardId',p_board_id,'sourceGroupId',g.id,'groupId',new_group,'destinationId',target,'action',p_action);
END $$;
CREATE OR REPLACE FUNCTION public.wm_board_group_view_read(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $read$
DECLARE actor uuid:=auth.uid(); group_count int; first_visit boolean;
 workspace_id uuid; payload jsonb;
BEGIN
 IF actor IS NULL OR p_board_id IS NULL OR
    NOT private.wm_board_config_session_active() OR
    NOT public.work_board_access(p_board_id,'view') THEN
  RAISE EXCEPTION 'Board group preference view denied' USING ERRCODE='42501';
 END IF;
 SELECT b.workspace_id INTO workspace_id FROM public.work_boards b
  WHERE b.id=p_board_id AND b.status='active';
 IF workspace_id IS NULL THEN
  RAISE EXCEPTION 'Active Board unavailable' USING ERRCODE='42501';
 END IF;
 -- Serialize first-use defaults for the same signed actor and board. A new
 -- group added after initialization must always start expanded.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(actor::text||':'||p_board_id::text,0));
 SELECT NOT EXISTS(
  SELECT 1 FROM public.wm_board_group_view_initialization
   WHERE user_id=actor AND board_id=p_board_id) INTO first_visit;
 IF first_visit THEN
  INSERT INTO public.wm_board_group_view_initialization(user_id,board_id)
   VALUES(actor,p_board_id) ON CONFLICT DO NOTHING;
 END IF;
 SELECT count(*) INTO group_count FROM public.work_board_groups g
   WHERE g.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(g.id);
 WITH ordered AS (
  SELECT g.id,pg_catalog.row_number() OVER(ORDER BY g.position,g.id) AS ordinal
   FROM public.work_board_groups g WHERE g.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(g.id)
 )
 INSERT INTO public.wm_board_group_view_state(user_id,board_id,group_id,collapsed)
 SELECT actor,p_board_id,o.id,(first_visit AND group_count>5 AND o.ordinal>1)
 FROM ordered o ON CONFLICT(user_id,board_id,group_id) DO NOTHING;
 SELECT COALESCE(
  pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'group_id',s.group_id::text,'collapsed',s.collapsed,'revision',s.revision)
    ORDER BY g.position,g.id),'[]'::jsonb)
 INTO payload
 FROM public.wm_board_group_view_state s
 JOIN public.work_board_groups g ON g.id=s.group_id AND g.board_id=s.board_id
 WHERE s.user_id=actor AND s.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(g.id);
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id::text,'groups',payload);
END;
$read$;
CREATE OR REPLACE FUNCTION public.wm_board_group_view_set_all(
 p_board_id uuid,p_collapsed boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $all$
DECLARE actor uuid:=auth.uid(); payload jsonb;
BEGIN
 IF actor IS NULL OR p_board_id IS NULL OR p_collapsed IS NULL OR
    NOT private.wm_board_config_session_active() OR
    NOT public.work_board_access(p_board_id,'view') THEN
  RAISE EXCEPTION 'Board group preference bulk mutation denied' USING ERRCODE='42501';
 END IF;
 PERFORM public.wm_board_group_view_read(p_board_id);
 UPDATE public.wm_board_group_view_state s
 SET collapsed=p_collapsed,revision=s.revision+1,updated_at=pg_catalog.clock_timestamp()
 WHERE s.user_id=actor AND s.board_id=p_board_id AND EXISTS(
  SELECT 1 FROM public.work_board_groups g WHERE g.id=s.group_id AND g.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(g.id));
 SELECT COALESCE(
  pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'group_id',s.group_id::text,'collapsed',s.collapsed,'revision',s.revision)
   ORDER BY g.position,g.id),'[]'::jsonb)
 INTO payload FROM public.wm_board_group_view_state s
 JOIN public.work_board_groups g ON g.id=s.group_id AND g.board_id=p_board_id
 WHERE s.user_id=actor AND s.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(g.id);
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id::text,'groups',payload);
END;
$all$;
-- No direct execution on private helper or clone functions.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid,n.nspname,p.proname,oidvectortypes(p.proargtypes) AS args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname LIKE 'wm_r143c_%' LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC,anon,authenticated',f.nspname,f.proname,f.args);
 END LOOP;
END $$;
-- R143D1: reviewed compatibility patch, after R143C. Local qualification only.

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path=pg_catalog,public;
DO $d1_before$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
('private.wm_search_workspace_content_impl(text,integer)','1eb89378f6208a7b35a6ca7c8fa4f007'),
('public.wm_r143c_storage_writable_v1(text,text)','d0af01a3341ddeda1fedeb9f509c1e8a'),
('public.fueltrack_v3_receipt_storage_upload_allowed(text,jsonb)','10553d78fd0364c71f4d1e27a71d8373'),
('private.fueltrack_v3_receipt_storage_read_allowed(text)','01bcb900e099bf0dacbfb21cd04ca2c1')
 ) v(signature,expected_md5) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature) AND md5(replace(p.prosrc,E'\r\n',E'\n'))=x.expected_md5 AND p.prosecdef AND pg_get_userbyid(p.proowner)=current_user AND has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')) THEN
   RAISE EXCEPTION 'R143D1 unexpected function fingerprint/ACL: %',x.signature USING ERRCODE='55000';
  END IF;
 END LOOP;
END $d1_before$;
CREATE OR REPLACE FUNCTION private.wm_search_workspace_content_impl(
  p_query text,
  p_limit integer DEFAULT 40
)
RETURNS TABLE (
  board_id uuid,
  board_name text,
  board_status text,
  item_id uuid,
  item_title text,
  group_title text,
  item_status text,
  is_archived boolean,
  updated_at timestamp with time zone,
  match_field text,
  match_excerpt text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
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
        AND left(lower(coalesce(v.value #>> '{}', v.value::text, '')), 2) = $2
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
      ON length(v_query) <> 2 AND length(t.value) < 3
      AND left(lower(coalesce(v.value #>> '{}', v.value::text, '')), 2) = t.value
    JOIN public.work_board_items i ON i.id = v.item_id
    JOIN visible_boards b ON b.id = i.board_id
    UNION
    SELECT t.value AS token, v.item_id
    FROM tokens t
    JOIN public.work_board_item_values v
      ON length(t.value) >= 3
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
    WHERE v.item_id = r.item_id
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
CREATE OR REPLACE FUNCTION public.wm_r143c_storage_writable_v1(p_bucket text,p_name text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE gid uuid; bid uuid; iid uuid;
BEGIN
 IF p_bucket IS DISTINCT FROM 'work-board-files' THEN RETURN TRUE; END IF;
 IF auth.uid() IS NULL OR p_name IS NULL THEN RETURN FALSE; END IF;
 IF split_part(p_name,'/',1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR split_part(p_name,'/',2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN FALSE; END IF;
 bid:=split_part(p_name,'/',1)::uuid; iid:=split_part(p_name,'/',2)::uuid;
 -- The canonical FuelTrack+ board is categorically excluded from the R142
 -- ordinary-board predicate. Its native receipt policy owns authorization.
 -- This restrictive policy grants no access by itself. Still fail closed if
 -- the recovery invariant is unexpectedly violated for this protected board.
 IF bid='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid THEN
  RETURN NOT private.wm_r143c_board_has_recovery_v1(bid);
 END IF;
 IF public.work_board_access(bid,'view') IS DISTINCT FROM TRUE THEN RETURN FALSE; END IF;
 SELECT group_id INTO gid FROM public.work_board_items WHERE id=iid AND board_id=bid FOR SHARE;
 IF gid IS NULL THEN RETURN TRUE; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=gid FOR SHARE;
 RETURN NOT private.wm_r143c_hidden_v1(gid);
END $$;
DO $d1_after$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
('private.wm_search_workspace_content_impl(text,integer)','5b1c17c2d84e6c1a08b9225124d21f85'),
('public.wm_r143c_storage_writable_v1(text,text)','00b6695697c7a1a6547155d86f25b333'),
('public.fueltrack_v3_receipt_storage_upload_allowed(text,jsonb)','10553d78fd0364c71f4d1e27a71d8373'),
('private.fueltrack_v3_receipt_storage_read_allowed(text)','01bcb900e099bf0dacbfb21cd04ca2c1')
 ) v(signature,expected_md5) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature) AND md5(replace(p.prosrc,E'\r\n',E'\n'))=x.expected_md5 AND p.prosecdef AND pg_get_userbyid(p.proowner)=current_user AND has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')) THEN
   RAISE EXCEPTION 'R143D1 unexpected function fingerprint/ACL: %',x.signature USING ERRCODE='55000';
  END IF;
 END LOOP;
END $d1_after$;
DO $d1_final$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
('private.wm_r142_ordinary_board_v1(uuid,text)','1473b1c5247eb82edfe5b0373836e423',false),
('public.wm_r142_group_appearance_v1(uuid,uuid,timestamptz,text,text)','18c9bf8f1526f7583a7e3177d84e713f',true),
('public.wm_r142_item_update_post_v1(uuid,uuid,text)','639b40cb22b932aeef7f10eb3f456f06',true),
('public.wm_r142_item_updates_read_v1(uuid,uuid)','5d1d202a25f415d9b6a01941ab92e219',true),
('private.wm_subitem_scope_v1(uuid,uuid,text)','257327100d9e1b5ad2f02d90ae884408',false),
('public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb)','9eabf05996c94ffde42cc7b4a4f953fb',true),
('public.wm_board_subitems_read_v1(uuid,uuid)','8b51278a9461ab89f529a20b51694bb4',true),
('private.wm_group_ops_board_v1(uuid,text)','2eb9df958286e06b5f125def8ebc3ccb',false),
('private.wm_group_ops_dependencies_v1(uuid,boolean)','b0ae5d50708cd4aa0b0cf9a09ca26b03',false),
('private.wm_r142_group_limit_reason_v1(uuid)','e14dd3db8ee017c144d97acb10aeaff6',false),
('private.wm_r142_reference_scope_guard_v1()','07f577c8f5cd93352dd9fefcd7a4a217',false),
('private.wm_r142_subitems_contract_v1()','07754c7226e7396f2d28488d235fe08b',false),
('private.wm_r142_update_scope_guard_v1()','648676ec4ab0a038416d8ad86a1b94ea',false),
('public.wm_group_destinations_v1(uuid,uuid)','133ce2713da1ae681b2df8215e95e531',true),
('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)','efac2d43abbb9fabb328b04acce490ed',true),
('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)','22b43794c7722798d63bd22a178f62bf',true),
('public.wm_board_column_descriptions_read(uuid,timestamptz)','88c8822e0407810b989c12cd6b3837d2',true),
('private.wm_r143_empty_group_contract_v1()','2c45d76099dcd213880f5de8fc4e3498',false),
('public.wm_board_recovery_history(text,timestamptz,timestamptz)','6d2de38b12f0edce4ad3e76355aaf949',true),
('public.wm_r143_empty_group_history_v1(uuid,text,timestamptz,timestamptz)','515b1f4f2251b8cb05b88eb40cf4a313',true),
('public.wm_r143_empty_group_lifecycle_v1(uuid,uuid,uuid,timestamptz,text)','7ab0f23e4fec46c5f076395afbc6f986',false),
('private.wm_r143c_assert_group_mutable_v1(uuid)','0471d23fb5fda33ecdd8217028af00f2',false),
('private.wm_r143c_assert_item_mutable_v1(uuid)','fa17799a150fe31f002872981d9b1229',false),
('private.wm_r143c_board_guard_v1()','ac5adb5d88bd9ae037f69c157c0b56c5',false),
('private.wm_r143c_board_has_recovery_v1(uuid)','8ebae04b1f1b63edef3e1883e6667ab5',false),
('private.wm_r143c_check_links_v1(uuid)','05afca2231a045ec281201f5b658c891',false),
('private.wm_r143c_child_guard_v1()','127435aba88e4ca8e68c3963403b8471',false),
('private.wm_r143c_column_guard_v1()','1d84a7f1e03dd9614dfb1be077240a7c',false),
('private.wm_r143c_group_guard_v1()','2a459336b899f58722e92435292f7c3a',false),
('private.wm_r143c_hidden_v1(uuid)','25023dbfa7881a2f120a79dd158311de',false),
('private.wm_r143c_item_guard_v1()','4346352fad641cbbfb98e0b3349aa8b1',false),
('public.wm_board_group_view_read(uuid)','20e0f064dd3a3695b0d1ef62b5a7c4c0',true),
('public.wm_board_group_view_set_all(uuid,boolean)','08db9d00a536c808089eb0a50b1dc741',true),
('public.wm_duplicate_board_item(uuid)','802233d799c9a4809d8891754fe1c0ee',true),
('public.wm_duplicate_board(uuid)','dd2d7af57e99c64d2b4b84a521abcebc',true),
('public.wm_get_board_items_page(uuid,integer,uuid,integer)','d54dcf66e8be806e7e1478317433fdcd',true),
('public.wm_get_board_shell(uuid)','ce3ed97f047dcbf2eb7ca6ae4134b998',true),
('public.wm_get_board(uuid)','63efe27ee0576f135acc6e742717aa4f',true),
('public.wm_import_extended_refs_read(uuid)','735849b1bcd72f08ac78fc476794f0f7',true),
('public.wm_list_boards(text)','8b0f1455bda96eaf0096f1c4856020b2',true),
('public.wm_r143_group_history_v2(uuid,text,timestamptz,timestamptz)','4a3add1d3256ff1f91788043916e6532',true),
('public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)','633df86a1d4358eabb8c04a96d37d123',true),
('public.wm_r143c_storage_writable_v1(text,text)','00b6695697c7a1a6547155d86f25b333',true),
('private.wm_search_workspace_content_impl(text,integer)','5b1c17c2d84e6c1a08b9225124d21f85',true)
 ) v(signature,expected_md5,auth_expected) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature) AND md5(replace(p.prosrc,E'\r\n',E'\n'))=x.expected_md5 AND p.prosecdef AND pg_get_userbyid(p.proowner)=current_user AND has_function_privilege('authenticated',p.oid,'EXECUTE')=x.auth_expected AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')) THEN RAISE EXCEPTION 'Final function mismatch: %',x.signature; END IF;
 END LOOP;
 FOR x IN SELECT unnest(ARRAY['private.wm_board_subitems_v1','private.wm_column_descriptions','private.wm_r143_empty_group_recovery','private.wm_r143_group_recovery_v2']) AS rel LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class c WHERE c.oid=to_regclass(x.rel) AND c.relrowsecurity AND pg_get_userbyid(c.relowner)=current_user AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee=0)) THEN RAISE EXCEPTION 'Final private table ACL mismatch: %',x.rel; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2) OR EXISTS(SELECT 1 FROM private.wm_r143_empty_group_recovery) THEN RAISE EXCEPTION 'Unexpected recovery row during deployment'; END IF;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('wm_r143c_storage_delete_guard','wm_r143c_storage_update_guard','wm_r143c_storage_insert_guard') AND permissive='RESTRICTIVE' AND roles=ARRAY['authenticated']::name[])<>3 THEN RAISE EXCEPTION 'Storage guard policies missing'; END IF;
END $d1_final$;
NOTIFY pgrst,'reload schema';
