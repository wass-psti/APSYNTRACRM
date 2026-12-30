-- CP-BOARD-COLLABORATION-10. Review/rehearse before running on production.
-- Existing saved-view records are retained; no automatic data migration.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='45s';

-- The old views reader used the unsupported permission name 'read'.
-- Keep current APIs compatible, and use the same projection guard used by
-- the generic column-access migration. The new v2 writes are session-scoped.
CREATE OR REPLACE FUNCTION public.wm_board_views_read(p_board_id uuid)
RETURNS SETOF public.work_board_views
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT v.* FROM public.work_board_views v
 WHERE v.board_id=p_board_id
 AND private.wm_board_config_session_active()
 AND public.work_board_access(p_board_id,'view')
 AND NOT private.wm_status_board_has_hidden_v1(p_board_id)
 ORDER BY v.position,v.created_at,v.id
$$;
REVOKE ALL ON FUNCTION public.wm_board_views_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_views_read(uuid) TO authenticated;
-- Legacy direct-table access cannot use the new snapshot guard on INSERT.
-- Existing clients use RPCs; make this table RPC-only.
REVOKE ALL ON public.work_board_views FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_collaboration_guard_v1(p_board_id uuid,p_permission text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF p_permission NOT IN ('view','edit','manage') OR
    private.wm_board_config_session_active() IS DISTINCT FROM true OR
    public.work_board_access(p_board_id,p_permission) IS DISTINCT FROM true OR
    private.wm_board_is_protected(p_board_id) IS DISTINCT FROM false OR
    private.wm_status_board_has_hidden_v1(p_board_id) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Signed ordinary board access required' USING ERRCODE='42501'; END IF;
END
$$;
REVOKE ALL ON FUNCTION private.wm_board_collaboration_guard_v1(uuid,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_saved_views_read_v2(p_board_id uuid)
RETURNS SETOF public.work_board_views LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'view');
 RETURN QUERY SELECT v.* FROM public.work_board_views v WHERE v.board_id=p_board_id ORDER BY v.position,v.created_at,v.id;
END
$$;
CREATE OR REPLACE FUNCTION public.wm_board_saved_view_save_v2(p_board_id uuid,p_name text,p_filters jsonb,p_sort jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'edit');
 IF p_filters IS NULL OR jsonb_typeof(p_filters)<>'object' OR octet_length(p_filters::text)>65536 OR
    p_sort IS NULL OR jsonb_typeof(p_sort)<>'array' OR octet_length(p_sort::text)>16384 OR jsonb_array_length(p_sort)>20
 THEN RAISE EXCEPTION 'Invalid saved view configuration' USING ERRCODE='22023'; END IF;
 -- Serialize the existing 40-view capacity and ordering checks.
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'edit');
 RETURN public.wm_board_view_save(p_board_id,NULL,p_name,p_filters,p_sort);
END
$$;
CREATE OR REPLACE FUNCTION public.wm_board_saved_view_delete_v2(p_board_id uuid,p_view_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'edit');
 PERFORM public.wm_board_view_delete(p_board_id,p_view_id);
END
$$;
REVOKE ALL ON FUNCTION public.wm_board_saved_views_read_v2(uuid),public.wm_board_saved_view_save_v2(uuid,text,jsonb,jsonb),public.wm_board_saved_view_delete_v2(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_saved_views_read_v2(uuid),public.wm_board_saved_view_save_v2(uuid,text,jsonb,jsonb),public.wm_board_saved_view_delete_v2(uuid,uuid) TO authenticated;

-- Dedicated private board-wide discussion, not a fake item update.
CREATE TABLE IF NOT EXISTS private.wm_board_discussion_messages_v1(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 parent_id uuid,
 author_id uuid NOT NULL,
 request_id uuid NOT NULL,
 body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 12000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 deleted_at timestamptz,
 UNIQUE(board_id,id),
 UNIQUE(board_id,author_id,request_id),
 FOREIGN KEY(board_id,parent_id) REFERENCES private.wm_board_discussion_messages_v1(board_id,id) ON DELETE CASCADE,
 CHECK(parent_id IS NULL OR parent_id<>id)
);
ALTER TABLE private.wm_board_discussion_messages_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_discussion_messages_v1 FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS wm_board_discussion_thread_v1 ON private.wm_board_discussion_messages_v1(board_id,parent_id,created_at DESC,id DESC) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.wm_board_discussion_read_v1(p_board_id uuid,p_before uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE cursor_time timestamptz; result jsonb;
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'view');
 IF p_before IS NOT NULL THEN
  SELECT created_at INTO cursor_time FROM private.wm_board_discussion_messages_v1
  WHERE board_id=p_board_id AND id=p_before AND parent_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid discussion cursor' USING ERRCODE='22023'; END IF;
 END IF;
 WITH candidates AS (
  SELECT m.* FROM private.wm_board_discussion_messages_v1 m
  WHERE m.board_id=p_board_id AND m.parent_id IS NULL AND m.deleted_at IS NULL
  AND (p_before IS NULL OR (m.created_at,m.id)<(cursor_time,p_before))
  ORDER BY m.created_at DESC,m.id DESC LIMIT 51
 ), page AS (SELECT * FROM candidates ORDER BY created_at DESC,id DESC LIMIT 50)
 SELECT jsonb_build_object('can_post',public.work_board_access(p_board_id,'edit'),
 'next_before',CASE WHEN (SELECT count(*) FROM candidates)>50 THEN (SELECT id FROM page ORDER BY created_at,id LIMIT 1) END,
 'posts',coalesce(jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'author_id',m.author_id,
 'author_name',coalesce(p.display_name,'Member'),'created_at',m.created_at,'updated_at',m.updated_at,
 'replies',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'body',r.body,'author_id',r.author_id,
 'author_name',coalesce(rp.display_name,'Member'),'created_at',r.created_at,'updated_at',r.updated_at)
 ORDER BY r.created_at,r.id) FROM private.wm_board_discussion_messages_v1 r
 LEFT JOIN public.profiles rp ON rp.id=r.author_id WHERE r.board_id=p_board_id AND r.parent_id=m.id AND r.deleted_at IS NULL),'[]'::jsonb))
 ORDER BY m.created_at DESC,m.id DESC),'[]'::jsonb)) INTO result
 FROM page m LEFT JOIN public.profiles p ON p.id=m.author_id;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.wm_board_discussion_create_v1(p_board_id uuid,p_body text,p_parent_id uuid,p_request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE actor uuid:=auth.uid(); found_row private.wm_board_discussion_messages_v1%ROWTYPE; new_id uuid; body_text text:=btrim(p_body);
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'edit');
 IF p_request_id IS NULL OR body_text IS NULL OR char_length(body_text) NOT BETWEEN 1 AND 12000 THEN
  RAISE EXCEPTION 'Invalid discussion message' USING ERRCODE='22023'; END IF;
 SELECT * INTO found_row FROM private.wm_board_discussion_messages_v1 m WHERE m.board_id=p_board_id AND m.author_id=actor AND m.request_id=p_request_id;
 IF FOUND THEN
  IF found_row.parent_id IS DISTINCT FROM p_parent_id OR found_row.body IS DISTINCT FROM body_text OR found_row.deleted_at IS NOT NULL THEN
   RAISE EXCEPTION 'Request ID was already used' USING ERRCODE='23505'; END IF;
  RETURN found_row.id;
 END IF;
 IF p_parent_id IS NOT NULL THEN
  PERFORM 1 FROM private.wm_board_discussion_messages_v1 WHERE board_id=p_board_id AND id=p_parent_id AND parent_id IS NULL AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Discussion thread unavailable' USING ERRCODE='42501'; END IF;
  IF (SELECT count(*) FROM private.wm_board_discussion_messages_v1 WHERE board_id=p_board_id AND parent_id=p_parent_id AND deleted_at IS NULL)>=100
  THEN RAISE EXCEPTION 'Thread has reached 100 replies' USING ERRCODE='22023'; END IF;
 END IF;
 INSERT INTO private.wm_board_discussion_messages_v1(board_id,parent_id,author_id,request_id,body)
 VALUES(p_board_id,p_parent_id,actor,p_request_id,body_text)
 ON CONFLICT(board_id,author_id,request_id) DO NOTHING RETURNING id INTO new_id;
 IF new_id IS NULL THEN
  SELECT * INTO found_row FROM private.wm_board_discussion_messages_v1 WHERE board_id=p_board_id AND author_id=actor AND request_id=p_request_id;
  IF found_row.parent_id IS DISTINCT FROM p_parent_id OR found_row.body IS DISTINCT FROM body_text OR found_row.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Request ID was already used' USING ERRCODE='23505'; END IF;
  RETURN found_row.id;
 END IF;
 PERFORM public.work_board_log(p_board_id,'discussion.created','Board discussion message created','discussion',new_id::text,'{}'::jsonb);
 RETURN new_id;
END
$$;
CREATE OR REPLACE FUNCTION public.wm_board_discussion_edit_v1(p_board_id uuid,p_message_id uuid,p_body text,p_expected_updated_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE target uuid; body_text text:=btrim(p_body);
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'edit');
 IF body_text IS NULL OR char_length(body_text) NOT BETWEEN 1 AND 12000 OR p_expected_updated_at IS NULL
 THEN RAISE EXCEPTION 'Invalid discussion edit' USING ERRCODE='22023'; END IF;
 UPDATE private.wm_board_discussion_messages_v1 m SET body=body_text,updated_at=clock_timestamp()
 WHERE m.board_id=p_board_id AND m.id=p_message_id AND m.author_id=auth.uid() AND m.deleted_at IS NULL
 AND m.updated_at=p_expected_updated_at AND (m.parent_id IS NULL OR EXISTS(SELECT 1 FROM private.wm_board_discussion_messages_v1 parent WHERE parent.board_id=p_board_id AND parent.id=m.parent_id AND parent.deleted_at IS NULL)) RETURNING m.id INTO target;
 IF target IS NULL THEN RAISE EXCEPTION 'Message unavailable or changed; refresh discussion' USING ERRCODE='42501'; END IF;
 PERFORM public.work_board_log(p_board_id,'discussion.edited','Board discussion message edited','discussion',target::text,'{}'::jsonb);
 RETURN target;
END
$$;
CREATE OR REPLACE FUNCTION public.wm_board_discussion_delete_v1(p_board_id uuid,p_message_id uuid,p_expected_updated_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE target uuid;
BEGIN
 PERFORM private.wm_board_collaboration_guard_v1(p_board_id,'edit');
 UPDATE private.wm_board_discussion_messages_v1 m SET deleted_at=clock_timestamp(),updated_at=clock_timestamp()
 WHERE m.board_id=p_board_id AND m.id=p_message_id AND m.author_id=auth.uid() AND m.deleted_at IS NULL AND m.updated_at=p_expected_updated_at
 RETURNING m.id INTO target;
 IF target IS NULL THEN RAISE EXCEPTION 'Message unavailable or changed; refresh discussion' USING ERRCODE='42501'; END IF;
 PERFORM public.work_board_log(p_board_id,'discussion.deleted','Board discussion message deleted','discussion',target::text,'{}'::jsonb);
 RETURN target;
END
$$;
REVOKE ALL ON FUNCTION public.wm_board_discussion_read_v1(uuid,uuid),public.wm_board_discussion_create_v1(uuid,text,uuid,uuid),public.wm_board_discussion_edit_v1(uuid,uuid,text,timestamptz),public.wm_board_discussion_delete_v1(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_discussion_read_v1(uuid,uuid),public.wm_board_discussion_create_v1(uuid,text,uuid,uuid),public.wm_board_discussion_edit_v1(uuid,uuid,text,timestamptz),public.wm_board_discussion_delete_v1(uuid,uuid,timestamptz) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
