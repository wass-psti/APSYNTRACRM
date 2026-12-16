-- Revision 135 STAGING CANDIDATE ONLY. Not registered in active migration manifest.
-- Separate child table; ordinary board items and existing RPC contracts are unchanged.
BEGIN;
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
 SELECT private.wm_board_config_session_active() IS TRUE
 AND public.work_board_access(p_board_id,p_access) IS TRUE
 AND NOT private.wm_board_is_protected(p_board_id)
 AND EXISTS (SELECT 1 FROM public.work_boards b JOIN public.work_board_items i ON i.board_id=b.id
  WHERE b.id=p_board_id AND b.status='active' AND i.id=p_parent_id AND i.archived_at IS NULL
  AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
  AND b.name NOT IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub'));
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
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
 RETURN public.wm_board_subitems_read_v1(p_board_id,p_parent_id);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_subitems_read_v1(uuid,uuid),public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_subitems_read_v1(uuid,uuid),public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb) TO authenticated;
COMMIT;
