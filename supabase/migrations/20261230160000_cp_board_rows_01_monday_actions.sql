-- CP-BOARD-ROWS-01: Monday-style board and row actions, 2026-12-30.
--
-- Boards (board owners only: work_board_access(board,'manage') = owner or platform admin;
-- Admins and System Admins are owners of every board since CP-BOARD-ADMIN-OWNERS):
--  * public.wm_board_lifecycle_v2(board, action, expected_status)
--      archive  active          -> archived
--      trash    active|archived -> trashed   (no typed board name, as in Monday)
--      restore  archived|trashed -> active   (Undo, Archive and Trash)
--    Application and system boards stay protected (private.wm_board_is_protected).
--
-- Rows (selected items; editors of an ordinary board):
--  * public.wm_board_rows_v1(board, action, item_ids, options)
--      duplicate   "<title> (copy)" under each original, with its values and subitems
--      archive / unarchive
--      trash       recoverable delete: the item is archived and marked in
--                  private.wm_board_item_trash_v1. It leaves every board read at once.
--      restore     back from Trash (Undo or the Trash page), to its old place
--      purge       permanent delete of trashed items (files must be removed first)
--      move_group  to another group of the same board, at the end
--      move_board  to a group of another board in the same workspace. Values go to the
--                  destination column with the same name and type (status and dropdown
--                  also need the same labels). The caller passes the number of values
--                  that will be dropped, from wm_board_rows_move_preview_v1; a different
--                  number at write time refuses the move (40001).
--  * public.wm_board_rows_move_preview_v1(board, item_ids, destination_board)
--  * public.wm_board_rows_export_v1(board, item_ids, updates, subitems)
--  * public.wm_board_rows_history_v1(board, tab, from, to)  archived and trashed items
--  * public.wm_board_trash_item_view_v1(item)                 read-only "View" in Trash
--
-- Read paths: wm_get_board_items_page leaves trashed items out of pages and counts.
-- wm_board_recovery_history leaves them out of Archive and lists them in Trash.
-- wm_set_board_item_archived refuses to unarchive a trashed item.
--
-- Retention: a daily pg_cron job (apsyntra-board-trash-purge) permanently deletes items
-- and boards that have been in Trash for 30 days. Anything that cannot be deleted safely
-- (files, module records, audit references) is kept and logged as purge_blocked.
--
-- Apply by hand, in one transaction. Requires pg_cron and CP-WM-R143C (group recovery).
BEGIN;

DO $rows01_preflight$
BEGIN
 IF to_regprocedure('public.work_board_access(uuid,text)') IS NULL
  OR to_regprocedure('public.work_board_log(uuid,text,text,text,text,jsonb)') IS NULL
  OR to_regprocedure('private.wm_board_config_session_active()') IS NULL
  OR to_regprocedure('private.wm_board_is_protected(uuid)') IS NULL
  OR to_regprocedure('private.wm_r142_ordinary_board_v1(uuid,text)') IS NULL
  OR to_regprocedure('private.wm_r143c_hidden_v1(uuid)') IS NULL
  OR to_regprocedure('private.wm_r143c_assert_group_mutable_v1(uuid)') IS NULL
  OR to_regprocedure('private.wm_status_assert_copy_safe_v1(uuid)') IS NULL
  OR to_regprocedure('private.wm_status_can_view_v1(uuid)') IS NULL
  OR to_regprocedure('public.wm_set_board_item_archived(uuid,boolean)') IS NULL
  OR to_regprocedure('public.wm_move_board_item(uuid,uuid,integer,text)') IS NULL
  OR to_regprocedure('public.wm_get_board_items_page(uuid,integer,uuid,integer)') IS NULL
  OR to_regprocedure('public.wm_board_recovery_history(text,timestamp with time zone,timestamp with time zone)') IS NULL
  OR to_regprocedure('public.current_workspace_id(uuid)') IS NULL
  OR to_regclass('private.wm_board_subitems_v1') IS NULL
  OR to_regclass('public.work_board_import_extended_refs') IS NULL
  OR to_regnamespace('cron') IS NULL
 THEN
  RAISE EXCEPTION 'CP-BOARD-ROWS-01 prerequisites missing (board recovery, subitems, status policy and pg_cron are required)'
   USING ERRCODE = '42501';
 END IF;
END $rows01_preflight$;

-- ---------------------------------------------------------------------------
-- Item Trash marker (server-only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.wm_board_item_trash_v1 (
 item_id uuid PRIMARY KEY REFERENCES public.work_board_items(id) ON DELETE CASCADE,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 group_id uuid NOT NULL,
 position integer NOT NULL,
 was_archived_at timestamptz,
 trashed_by uuid NOT NULL,
 trashed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 purge_status text NOT NULL DEFAULT 'pending' CHECK (purge_status IN ('pending','blocked')),
 purge_error text
);
CREATE INDEX IF NOT EXISTS wm_board_item_trash_v1_board_idx ON private.wm_board_item_trash_v1 (board_id, trashed_at DESC);
CREATE INDEX IF NOT EXISTS wm_board_item_trash_v1_due_idx ON private.wm_board_item_trash_v1 (trashed_at);
REVOKE ALL ON TABLE private.wm_board_item_trash_v1 FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.wm_board_trash_purge_log_v1 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 entity_type text NOT NULL CHECK (entity_type IN ('item','board')),
 entity_id uuid NOT NULL,
 board_id uuid,
 title text,
 outcome text NOT NULL CHECK (outcome IN ('purged','purge_blocked')),
 reason text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON TABLE private.wm_board_trash_purge_log_v1 FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.wm_item_trashed_v1(p_item uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT EXISTS(SELECT 1 FROM private.wm_board_item_trash_v1 t WHERE t.item_id = p_item); $$;
REVOKE ALL ON FUNCTION private.wm_item_trashed_v1(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Read paths: trashed items leave pages and counts
-- (same body as the live definition, plus the trash predicate in both places)
-- ---------------------------------------------------------------------------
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
      AND NOT EXISTS (SELECT 1 FROM private.wm_board_item_trash_v1 t WHERE t.item_id = i.id)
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
      AND NOT EXISTS (SELECT 1 FROM private.wm_board_item_trash_v1 t WHERE t.item_id = i.id)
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

CREATE OR REPLACE FUNCTION public.wm_board_recovery_history(p_tab text, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   AND NOT EXISTS (SELECT 1 FROM private.wm_board_item_trash_v1 t WHERE t.item_id=i.id)
  UNION ALL
  SELECT i.id,b.id,i.title,b.name,'Items'::text,t.trashed_at,i.updated_at,
   public.work_board_access(b.id,'edit') IS TRUE
  FROM visible b JOIN public.work_board_items i ON i.board_id=b.id
  JOIN private.wm_board_item_trash_v1 t ON t.item_id=i.id
  WHERE p_tab='trash' AND b.status='active' AND NOT private.wm_r143c_hidden_v1(i.group_id)
   AND NOT private.wm_board_is_protected(b.id)
 )
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) ORDER BY r.occurred_at DESC,r.id),'[]'::jsonb)
 INTO result FROM records r WHERE r.occurred_at>=p_from AND r.occurred_at<p_to;
 RETURN result;
END;
$function$;

-- Same body as the live definition, plus: a trashed item is restored from Trash, not unarchived.
CREATE OR REPLACE FUNCTION public.wm_set_board_item_archived(p_item_id uuid, p_archived boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare bid uuid; i public.work_board_items%rowtype; target integer;
begin
  select board_id into bid from public.work_board_items where id=p_item_id;
  if bid is null or not public.work_board_access(bid,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(bid::text,0));
  select * into i from public.work_board_items where id=p_item_id and board_id=bid for update;
  if i.id is null or not public.work_board_access(bid,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  if private.wm_item_trashed_v1(i.id) then raise exception 'Restore this item from Trash first' using errcode='55000'; end if;

  if p_archived and i.archived_at is not null then return; end if;
  if not p_archived and i.archived_at is null then return; end if;

  if p_archived then
    update public.work_board_items set archived_at=now(),updated_by=auth.uid(),updated_at=now() where id=i.id;
    update public.work_board_items set position=position-1,updated_at=now()
      where board_id=bid and group_id=i.group_id and archived_at is null and id<>i.id and position>i.position;
    target:=i.position;
  else
    select count(*) into target from public.work_board_items where board_id=bid and group_id=i.group_id and archived_at is null and id<>i.id;
    update public.work_board_items set archived_at=null,position=target,updated_by=auth.uid(),updated_at=now() where id=i.id;
  end if;

  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=bid;
  perform public.work_board_log(bid,case when p_archived then 'item.archived' else 'item.restored' end,case when p_archived then 'Item archived' else 'Item restored' end,'item',i.id::text,jsonb_build_object('group_id',i.group_id,'position',target));
end $function$;

-- ---------------------------------------------------------------------------
-- Board archive / delete / restore (owners)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_board_lifecycle_v2(p_board_id uuid, p_action text, p_expected_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
 b public.work_boards%ROWTYPE;
 v_action text := pg_catalog.btrim(coalesce(p_action,''));
 v_next text;
 v_at timestamptz := pg_catalog.clock_timestamp();
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
    OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Only board owners can archive, delete or restore this board' USING ERRCODE='42501';
 END IF;
 IF v_action NOT IN ('archive','trash','restore') OR p_expected_status NOT IN ('active','archived','trashed') THEN
  RAISE EXCEPTION 'Unsupported board action' USING ERRCODE='22023';
 END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF b.id IS NULL OR private.wm_board_is_protected(b.id) THEN
  RAISE EXCEPTION 'Application and system boards cannot be archived or deleted' USING ERRCODE='42501';
 END IF;
 IF public.work_board_access(b.id,'manage') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Only board owners can archive, delete or restore this board' USING ERRCODE='42501';
 END IF;
 IF b.status IS DISTINCT FROM p_expected_status THEN
  RAISE EXCEPTION 'This board changed. Refresh and try again.' USING ERRCODE='40001';
 END IF;

 IF v_action='archive' THEN
  IF b.status<>'active' THEN RAISE EXCEPTION 'Only active boards can be archived' USING ERRCODE='22023'; END IF;
  v_next:='archived';
  UPDATE public.work_boards SET status='archived',archived_at=v_at,trashed_at=NULL,updated_by=auth.uid(),updated_at=v_at WHERE id=b.id;
  PERFORM public.work_board_log(b.id,'board.archived','Board archived','board',b.id::text,
   pg_catalog.jsonb_build_object('name',b.name,'reversible',true));
 ELSIF v_action='trash' THEN
  IF b.status NOT IN ('active','archived') THEN RAISE EXCEPTION 'This board is already in Trash' USING ERRCODE='22023'; END IF;
  v_next:='trashed';
  UPDATE public.work_boards SET status='trashed',archived_at=NULL,trashed_at=v_at,updated_by=auth.uid(),updated_at=v_at WHERE id=b.id;
  PERFORM public.work_board_log(b.id,'board.trashed','Board moved to recoverable trash','board',b.id::text,
   pg_catalog.jsonb_build_object('name',b.name,'reversible',true,'from_status',b.status));
 ELSE
  IF b.status NOT IN ('archived','trashed') THEN RAISE EXCEPTION 'Only archived or deleted boards can be restored' USING ERRCODE='22023'; END IF;
  v_next:='active';
  UPDATE public.work_boards SET status='active',archived_at=NULL,trashed_at=NULL,updated_by=auth.uid(),updated_at=v_at WHERE id=b.id;
  PERFORM public.work_board_log(b.id,'board.restored','Board restored to active','board',b.id::text,
   pg_catalog.jsonb_build_object('from_status',b.status));
 END IF;

 RETURN pg_catalog.jsonb_build_object('boardId',b.id::text,'action',v_action,'previousStatus',b.status,
  'status',v_next,'updatedAt',v_at);
END
$function$;
REVOKE ALL ON FUNCTION public.wm_board_lifecycle_v2(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_lifecycle_v2(uuid,text,text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Row helpers (server-only)
-- ---------------------------------------------------------------------------

-- Selected ids: 1-100, distinct, all on this board, locked in a stable order.
CREATE OR REPLACE FUNCTION private.wm_rows_lock_v1(p_board_id uuid, p_item_ids uuid[])
RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE ids uuid[]; n integer;
BEGIN
 IF p_item_ids IS NULL OR cardinality(p_item_ids) NOT BETWEEN 1 AND 100 OR array_position(p_item_ids,NULL) IS NOT NULL THEN
  RAISE EXCEPTION 'Select between 1 and 100 items' USING ERRCODE='22023';
 END IF;
 SELECT array_agg(DISTINCT x) INTO ids FROM unnest(p_item_ids) AS t(x);
 IF cardinality(ids)<>cardinality(p_item_ids) THEN
  RAISE EXCEPTION 'The selection has repeated items' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.work_board_items WHERE id=ANY(ids) ORDER BY id FOR UPDATE;
 SELECT count(*) INTO n FROM public.work_board_items WHERE id=ANY(ids) AND board_id=p_board_id;
 IF n<>cardinality(ids) THEN
  RAISE EXCEPTION 'Some selected items are no longer on this board. Refresh and try again.' USING ERRCODE='40001';
 END IF;
 RETURN ids;
END $function$;
REVOKE ALL ON FUNCTION private.wm_rows_lock_v1(uuid,uuid[]) FROM PUBLIC, anon, authenticated;

-- Renumber the active items of the given groups 0..n-1 in their current order.
CREATE OR REPLACE FUNCTION private.wm_rows_compact_v1(p_board_id uuid, p_group_ids uuid[])
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $function$
 UPDATE public.work_board_items i SET position=r.rn-1,updated_at=pg_catalog.clock_timestamp()
 FROM (SELECT x.id,row_number() OVER (PARTITION BY x.group_id ORDER BY x.position,x.id) AS rn
       FROM public.work_board_items x
       WHERE x.board_id=p_board_id AND x.group_id=ANY(p_group_ids) AND x.archived_at IS NULL) r
 WHERE i.id=r.id AND i.position IS DISTINCT FROM r.rn-1;
$function$;
REVOKE ALL ON FUNCTION private.wm_rows_compact_v1(uuid,uuid[]) FROM PUBLIC, anon, authenticated;

-- Rows of other tables that point at these items and that no reviewed path carries.
CREATE OR REPLACE FUNCTION private.wm_rows_foreign_dependents_v1(p_item_ids uuid[])
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE dep record; present boolean;
BEGIN
 FOR dep IN
  SELECT n.nspname,c.relname,a.attname
  FROM pg_catalog.pg_constraint k
  JOIN pg_catalog.pg_class c ON c.oid=k.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
  WHERE k.contype='f' AND k.confrelid='public.work_board_items'::regclass AND cardinality(k.conkey)=1
 LOOP
  CONTINUE WHEN (dep.nspname||'.'||dep.relname) IN (
   'public.work_board_item_values','public.work_board_item_updates','public.work_board_item_files',
   'public.work_board_import_extended_refs','private.wm_board_subitems_v1',
   'private.wm_status_notification_v1','private.wm_board_item_trash_v1');
  EXECUTE pg_catalog.format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I = ANY($1))',dep.nspname,dep.relname,dep.attname)
   INTO present USING p_item_ids;
  IF present THEN RETURN dep.nspname||'.'||dep.relname; END IF;
 END LOOP;
 RETURN NULL;
END $function$;
REVOKE ALL ON FUNCTION private.wm_rows_foreign_dependents_v1(uuid[]) FROM PUBLIC, anon, authenticated;

-- Destination column for each source column: same name (case and spaces ignored) and
-- type; status and dropdown also need identical labels or options. One source column
-- per destination column (the leftmost wins).
CREATE OR REPLACE FUNCTION private.wm_rows_column_map_v1(p_source uuid, p_target uuid)
RETURNS TABLE(source_id uuid, target_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT DISTINCT ON (m.target_id) m.source_id,m.target_id
 FROM (
  SELECT c.id AS source_id,c.position AS source_position,
   (SELECT d.id FROM public.work_board_columns d
     WHERE d.board_id=p_target
       AND pg_catalog.lower(pg_catalog.btrim(d.name))=pg_catalog.lower(pg_catalog.btrim(c.name))
       AND d.data_type=c.data_type
       AND d.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb
       AND (c.data_type NOT IN ('status','dropdown')
            OR (c.data_type='status' AND coalesce(d.config->'labels','[]'::jsonb)=coalesce(c.config->'labels','[]'::jsonb))
            OR (c.data_type='dropdown' AND coalesce(d.config->'options','[]'::jsonb)=coalesce(c.config->'options','[]'::jsonb)))
     ORDER BY d.position,d.id LIMIT 1) AS target_id
  FROM public.work_board_columns c
  WHERE c.board_id=p_source AND c.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb
 ) m
 WHERE m.target_id IS NOT NULL
 ORDER BY m.target_id,m.source_position,m.source_id;
$function$;
REVOKE ALL ON FUNCTION private.wm_rows_column_map_v1(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.wm_rows_move_summary_v1(p_board_id uuid, p_item_ids uuid[], p_target uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 WITH map AS (SELECT * FROM private.wm_rows_column_map_v1(p_board_id,p_target)),
 dropped AS (
  SELECT c.id,c.name,count(*) AS n
  FROM public.work_board_item_values v
  JOIN public.work_board_columns c ON c.id=v.column_id AND c.board_id=p_board_id
  WHERE v.item_id=ANY(p_item_ids) AND v.value IS NOT NULL
    AND v.value NOT IN ('null'::jsonb,'""'::jsonb,'[]'::jsonb,'{}'::jsonb)
    AND NOT EXISTS (SELECT 1 FROM map WHERE map.source_id=c.id)
  GROUP BY c.id,c.name,c.position ORDER BY c.position
 ),
 dropped_refs AS (
  SELECT count(*) AS n FROM public.work_board_import_extended_refs r
  WHERE r.item_id=ANY(p_item_ids) AND NOT EXISTS (SELECT 1 FROM map WHERE map.source_id=r.column_id)
 )
 SELECT pg_catalog.jsonb_build_object(
  'droppedValues',(SELECT coalesce(sum(n),0) FROM dropped)::integer+(SELECT n FROM dropped_refs)::integer,
  'droppedColumns',coalesce((SELECT pg_catalog.jsonb_agg(name) FROM dropped),'[]'::jsonb),
  'matchedColumns',coalesce((SELECT pg_catalog.jsonb_agg(c.name ORDER BY c.position) FROM map JOIN public.work_board_columns c ON c.id=map.source_id),'[]'::jsonb),
  'itemsWithFiles',(SELECT count(DISTINCT f.item_id) FROM public.work_board_item_files f WHERE f.item_id=ANY(p_item_ids))::integer);
$function$;
REVOKE ALL ON FUNCTION private.wm_rows_move_summary_v1(uuid,uuid[],uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row actions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_board_rows_v1(p_board_id uuid, p_action text, p_item_ids uuid[], p_options jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
 actor uuid := auth.uid();
 v_action text := pg_catalog.btrim(coalesce(p_action,''));
 opts jsonb := coalesce(p_options,'{}'::jsonb);
 ids uuid[];
 src public.work_board_items%ROWTYPE;
 t private.wm_board_item_trash_v1%ROWTYPE;
 new_id uuid;
 created uuid[] := ARRAY[]::uuid[];
 changed integer := 0;
 pos integer;
 n integer;
 v_now timestamptz := pg_catalog.clock_timestamp();
 target_board uuid;
 target_group uuid;
 groups uuid[];
 dep text;
 summary jsonb;
 status_col public.work_board_columns%ROWTYPE;
 bid uuid;
BEGIN
 IF actor IS NULL OR v_action NOT IN ('duplicate','archive','unarchive','trash','restore','purge','move_group','move_board') THEN
  RAISE EXCEPTION 'Unsupported row action' USING ERRCODE='22023';
 END IF;
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'You need edit access to an ordinary board to change these items' USING ERRCODE='42501';
 END IF;

 IF v_action='move_board' THEN
  target_board := (opts->>'destinationBoardId')::uuid;
  target_group := (opts->>'destinationGroupId')::uuid;
  IF target_board IS NULL OR target_group IS NULL OR target_board=p_board_id THEN
   RAISE EXCEPTION 'Choose another board and one of its groups' USING ERRCODE='22023';
  END IF;
  IF private.wm_r142_ordinary_board_v1(target_board,'edit') IS DISTINCT FROM TRUE
     OR NOT EXISTS(SELECT 1 FROM public.work_boards s JOIN public.work_boards d ON d.workspace_id=s.workspace_id
                   WHERE s.id=p_board_id AND d.id=target_board) THEN
   RAISE EXCEPTION 'You need edit access to the destination board' USING ERRCODE='42501';
  END IF;
  -- Two boards: same advisory lock as other board writers, in a stable order.
  FOR bid IN SELECT x FROM unnest(ARRAY[p_board_id,target_board]) AS t(x) ORDER BY x LOOP
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(bid::text,0));
   PERFORM 1 FROM public.work_boards WHERE id=bid FOR UPDATE;
  END LOOP;
 ELSE
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_board_id::text,0));
  PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 END IF;
 -- Recheck after the locks: membership may have changed while waiting.
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'You need edit access to an ordinary board to change these items' USING ERRCODE='42501';
 END IF;

 ids := private.wm_rows_lock_v1(p_board_id,p_item_ids);

 IF v_action IN ('duplicate','archive','unarchive','move_group','move_board') AND EXISTS(
   SELECT 1 FROM private.wm_board_item_trash_v1 x WHERE x.item_id=ANY(ids)) THEN
  RAISE EXCEPTION 'Some selected items are in Trash' USING ERRCODE='55000';
 END IF;

 IF v_action='duplicate' THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
  IF EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id=p_board_id AND config->'item_id_v1'='true'::jsonb)
     AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.work_board_items'::regclass AND tgname='wm_item_id_new_item' AND tgenabled IN ('O','A')) THEN
   RAISE EXCEPTION 'Generated Item ID allocator unavailable' USING ERRCODE='55000';
  END IF;
  FOR src IN SELECT * FROM public.work_board_items WHERE id=ANY(ids) ORDER BY group_id,position,id LOOP
   -- Re-read: earlier copies in the same group moved later rows down by one.
   SELECT * INTO src FROM public.work_board_items WHERE id=src.id;
   IF src.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Restore archived items before duplicating them' USING ERRCODE='55000';
   END IF;
   PERFORM private.wm_r143c_assert_group_mutable_v1(src.group_id);
   pos := src.position+1;
   UPDATE public.work_board_items SET position=position+1,updated_at=v_now
    WHERE board_id=p_board_id AND group_id=src.group_id AND archived_at IS NULL AND id<>src.id AND position>=pos;
   new_id := gen_random_uuid();
   INSERT INTO public.work_board_items(id,board_id,group_id,title,status,assignee_id,due_date,notes,position,created_by,updated_by)
   VALUES(new_id,p_board_id,src.group_id,left(src.title||' (copy)',240),src.status,src.assignee_id,src.due_date,src.notes,pos,actor,actor);
   INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
    SELECT new_id,v.column_id,v.value,actor,v_now FROM public.work_board_item_values v
    JOIN public.work_board_columns c ON c.id=v.column_id AND c.board_id=p_board_id
    WHERE v.item_id=src.id AND c.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb
    ON CONFLICT DO NOTHING;
   INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by,updated_at)
    SELECT p_board_id,new_id,r.column_id,r.content,actor,v_now FROM public.work_board_import_extended_refs r
    WHERE r.item_id=src.id AND r.board_id=p_board_id
    ON CONFLICT DO NOTHING;
   INSERT INTO private.wm_board_subitems_v1(parent_id,title,owner_id,status,due_date,due_time,created_by)
    SELECT new_id,s.title,s.owner_id,s.status,s.due_date,s.due_time,actor FROM private.wm_board_subitems_v1 s
    WHERE s.parent_id=src.id AND s.archived_at IS NULL ORDER BY s.created_at,s.id;
   PERFORM public.work_board_log(p_board_id,'item.duplicated','Item duplicated','item',new_id::text,
    pg_catalog.jsonb_build_object('source_item_id',src.id,'position',pos));
   created := created||new_id; changed := changed+1;
  END LOOP;

 ELSIF v_action IN ('archive','unarchive') THEN
  FOR src IN SELECT * FROM public.work_board_items WHERE id=ANY(ids) ORDER BY group_id,position DESC,id LOOP
   IF (v_action='archive' AND src.archived_at IS NULL) OR (v_action='unarchive' AND src.archived_at IS NOT NULL) THEN
    PERFORM public.wm_set_board_item_archived(src.id,v_action='archive');
    changed := changed+1;
   END IF;
  END LOOP;

 ELSIF v_action='trash' THEN
  FOR src IN SELECT * FROM public.work_board_items WHERE id=ANY(ids) ORDER BY group_id,position DESC,id LOOP
   CONTINUE WHEN private.wm_item_trashed_v1(src.id);
   PERFORM private.wm_r143c_assert_group_mutable_v1(src.group_id);
   INSERT INTO private.wm_board_item_trash_v1(item_id,board_id,group_id,position,was_archived_at,trashed_by,trashed_at)
   VALUES(src.id,p_board_id,src.group_id,src.position,src.archived_at,actor,v_now);
   IF src.archived_at IS NULL THEN
    UPDATE public.work_board_items SET archived_at=v_now,updated_by=actor,updated_at=v_now WHERE id=src.id;
    UPDATE public.work_board_items SET position=position-1,updated_at=v_now
     WHERE board_id=p_board_id AND group_id=src.group_id AND archived_at IS NULL AND id<>src.id AND position>src.position;
   END IF;
   PERFORM public.work_board_log(p_board_id,'item.trashed','Item moved to Trash','item',src.id::text,
    pg_catalog.jsonb_build_object('title',src.title,'group_id',src.group_id,'position',src.position,'reversible',true));
   changed := changed+1;
  END LOOP;

 ELSIF v_action='restore' THEN
  -- Original order, so several rows of one group land back where they were.
  FOR t IN SELECT x.* FROM private.wm_board_item_trash_v1 x WHERE x.item_id=ANY(ids) ORDER BY x.group_id,x.position,x.item_id LOOP
   SELECT * INTO src FROM public.work_board_items WHERE id=t.item_id;
   PERFORM private.wm_r143c_assert_group_mutable_v1(src.group_id);
   DELETE FROM private.wm_board_item_trash_v1 WHERE item_id=t.item_id;
   IF t.was_archived_at IS NULL THEN
    SELECT count(*) INTO n FROM public.work_board_items
     WHERE board_id=p_board_id AND group_id=src.group_id AND archived_at IS NULL AND id<>src.id;
    pos := greatest(0,least(CASE WHEN src.group_id=t.group_id THEN t.position ELSE n END,n));
    UPDATE public.work_board_items SET position=position+1,updated_at=v_now
     WHERE board_id=p_board_id AND group_id=src.group_id AND archived_at IS NULL AND id<>src.id AND position>=pos;
    UPDATE public.work_board_items SET archived_at=NULL,position=pos,updated_by=actor,updated_at=v_now WHERE id=src.id;
   ELSE
    UPDATE public.work_board_items SET archived_at=t.was_archived_at,updated_by=actor,updated_at=v_now WHERE id=src.id;
   END IF;
   PERFORM public.work_board_log(p_board_id,'item.restored','Item restored from Trash','item',src.id::text,
    pg_catalog.jsonb_build_object('title',src.title,'group_id',src.group_id));
   changed := changed+1;
  END LOOP;
  IF changed<>cardinality(ids) THEN
   RAISE EXCEPTION 'Some selected items are not in Trash. Refresh and try again.' USING ERRCODE='40001';
  END IF;

 ELSIF v_action='purge' THEN
  IF EXISTS(SELECT 1 FROM unnest(ids) AS x(id) WHERE NOT private.wm_item_trashed_v1(x.id)) THEN
   RAISE EXCEPTION 'Only items in Trash can be deleted permanently' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_files WHERE item_id=ANY(ids))
     OR EXISTS(SELECT 1 FROM storage.objects o, unnest(ids) AS x(id)
               WHERE o.bucket_id='work-board-files' AND o.name LIKE p_board_id::text||'/'||x.id::text||'/%') THEN
   RAISE EXCEPTION 'Remove the item files before deleting permanently' USING ERRCODE='55000';
  END IF;
  dep := private.wm_rows_foreign_dependents_v1(ids);
  IF dep IS NOT NULL THEN
   RAISE EXCEPTION 'An item has linked application records and cannot be deleted permanently' USING ERRCODE='55000';
  END IF;
  FOR src IN SELECT * FROM public.work_board_items WHERE id=ANY(ids) LOOP
   PERFORM public.work_board_log(p_board_id,'item.deleted','Item permanently deleted','item',src.id::text,
    pg_catalog.jsonb_build_object('title',src.title,'group_id',src.group_id,'from_trash',true));
  END LOOP;
  DELETE FROM public.work_board_items WHERE id=ANY(ids);
  GET DIAGNOSTICS changed = ROW_COUNT;

 ELSIF v_action='move_group' THEN
  target_group := (opts->>'groupId')::uuid;
  IF target_group IS NULL OR NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE id=target_group AND board_id=p_board_id) THEN
   RAISE EXCEPTION 'Choose a group of this board' USING ERRCODE='22023';
  END IF;
  PERFORM private.wm_r143c_assert_group_mutable_v1(target_group);
  FOR src IN SELECT * FROM public.work_board_items WHERE id=ANY(ids) ORDER BY group_id,position,id LOOP
   CONTINUE WHEN src.group_id=target_group OR src.archived_at IS NOT NULL;
   PERFORM public.wm_move_board_item(src.id,target_group,NULL,NULL);
   changed := changed+1;
  END LOOP;

 ELSE -- move_board
  IF NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE id=target_group AND board_id=target_board) THEN
   RAISE EXCEPTION 'Choose a group of the destination board' USING ERRCODE='22023';
  END IF;
  PERFORM private.wm_r143c_assert_group_mutable_v1(target_group);
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
  PERFORM private.wm_status_assert_copy_safe_v1(target_board);
  IF EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id IN (p_board_id,target_board) AND config->'item_id_v1'='true'::jsonb) THEN
   RAISE EXCEPTION 'Boards with an Item ID column cannot move items to another board yet' USING ERRCODE='0A000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_items WHERE id=ANY(ids) AND archived_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Restore archived items before moving them' USING ERRCODE='55000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_files WHERE item_id=ANY(ids)) THEN
   RAISE EXCEPTION 'Items with files cannot move to another board yet' USING ERRCODE='0A000';
  END IF;
  dep := private.wm_rows_foreign_dependents_v1(ids);
  IF dep IS NOT NULL THEN
   RAISE EXCEPTION 'An item has linked application records and cannot move to another board' USING ERRCODE='0A000';
  END IF;
  PERFORM 1 FROM public.work_board_columns WHERE board_id IN (p_board_id,target_board) ORDER BY id FOR SHARE;
  PERFORM 1 FROM public.work_board_item_values WHERE item_id=ANY(ids) ORDER BY item_id,column_id FOR UPDATE;
  summary := private.wm_rows_move_summary_v1(p_board_id,ids,target_board);
  IF opts->'expectedDroppedValues' IS NULL OR (opts->>'expectedDroppedValues')::integer IS DISTINCT FROM (summary->>'droppedValues')::integer THEN
   RAISE EXCEPTION 'The columns changed since you reviewed this move. Review it again.' USING ERRCODE='40001';
  END IF;
  SELECT array_agg(DISTINCT group_id) INTO groups FROM public.work_board_items WHERE id=ANY(ids);
  SELECT * INTO status_col FROM public.work_board_columns
   WHERE board_id=target_board AND system_key='status' AND data_type='status' ORDER BY position,id LIMIT 1;
  SELECT count(*) INTO pos FROM public.work_board_items WHERE board_id=target_board AND group_id=target_group AND archived_at IS NULL;

  -- Values first, while the items still belong to the source board.
  DELETE FROM public.work_board_item_values v WHERE v.item_id=ANY(ids)
   AND NOT EXISTS(SELECT 1 FROM private.wm_rows_column_map_v1(p_board_id,target_board) m WHERE m.source_id=v.column_id);
  DELETE FROM public.work_board_import_extended_refs r WHERE r.item_id=ANY(ids)
   AND NOT EXISTS(SELECT 1 FROM private.wm_rows_column_map_v1(p_board_id,target_board) m WHERE m.source_id=r.column_id);

  UPDATE public.work_board_items i SET board_id=target_board,group_id=target_group,
    position=pos+o.rn-1,
    status=CASE WHEN i.status IS NULL THEN NULL
                WHEN status_col.id IS NOT NULL THEN CASE WHEN EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(coalesce(status_col.config->'labels','[]'::jsonb)) e WHERE e->>'id'=i.status) THEN i.status ELSE NULL END
                WHEN i.status IN ('not_started','in_progress','blocked','done') THEN i.status ELSE NULL END,
    updated_by=actor,updated_at=v_now
  FROM (SELECT x.id,row_number() OVER (ORDER BY x.group_id,x.position,x.id) AS rn FROM public.work_board_items x WHERE x.id=ANY(ids)) o
  WHERE i.id=o.id;

  -- Status policy may have seeded defaults on the destination columns when the items
  -- changed board. A carried value replaces such a default.
  DELETE FROM public.work_board_item_values v
   USING private.wm_rows_column_map_v1(p_board_id,target_board) m
   WHERE v.item_id=ANY(ids) AND v.column_id=m.target_id
     AND EXISTS(SELECT 1 FROM public.work_board_item_values s WHERE s.item_id=v.item_id AND s.column_id=m.source_id);
  UPDATE public.work_board_item_values v SET column_id=m.target_id,updated_by=actor,updated_at=v_now
   FROM private.wm_rows_column_map_v1(p_board_id,target_board) m WHERE v.item_id=ANY(ids) AND v.column_id=m.source_id;
  DELETE FROM public.work_board_import_extended_refs r
   USING private.wm_rows_column_map_v1(p_board_id,target_board) m
   WHERE r.item_id=ANY(ids) AND r.column_id=m.target_id
     AND EXISTS(SELECT 1 FROM public.work_board_import_extended_refs s WHERE s.item_id=r.item_id AND s.column_id=m.source_id);
  UPDATE public.work_board_import_extended_refs r SET board_id=target_board,column_id=m.target_id,updated_by=actor,updated_at=v_now
   FROM private.wm_rows_column_map_v1(p_board_id,target_board) m WHERE r.item_id=ANY(ids) AND r.column_id=m.source_id;
  UPDATE public.work_board_item_updates u SET board_id=target_board WHERE u.item_id=ANY(ids);
  UPDATE private.wm_status_notification_v1 s SET board_id=target_board WHERE s.item_id=ANY(ids);

  PERFORM private.wm_rows_compact_v1(p_board_id,groups);
  FOR src IN SELECT * FROM public.work_board_items WHERE id=ANY(ids) LOOP
   PERFORM public.work_board_log(p_board_id,'item.transferred_out','Item moved to another board','item',src.id::text,
    pg_catalog.jsonb_build_object('title',src.title,'destination_id',target_board));
   PERFORM public.work_board_log(target_board,'item.transferred_in','Item received from another board','item',src.id::text,
    pg_catalog.jsonb_build_object('title',src.title,'source_id',p_board_id,'group_id',target_group));
  END LOOP;
  UPDATE public.work_boards SET updated_at=v_now,updated_by=actor WHERE id=target_board;
  changed := cardinality(ids);
 END IF;

 UPDATE public.work_boards SET updated_at=v_now,updated_by=actor WHERE id=p_board_id;
 RETURN pg_catalog.jsonb_build_object('boardId',p_board_id::text,'action',v_action,'changed',changed,
  'itemIds',pg_catalog.to_jsonb(ids),'createdIds',pg_catalog.to_jsonb(created),
  'destinationBoardId',target_board,'destinationGroupId',target_group,
  'droppedValues',coalesce((summary->>'droppedValues')::integer,0),'updatedAt',v_now);
END
$function$;
REVOKE ALL ON FUNCTION public.wm_board_rows_v1(uuid,text,uuid[],jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_rows_v1(uuid,text,uuid[],jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_rows_move_preview_v1(p_board_id uuid, p_item_ids uuid[], p_destination_board_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE ids uuid[]; summary jsonb; blocked text;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE
    OR p_destination_board_id IS NULL OR p_destination_board_id=p_board_id
    OR private.wm_r142_ordinary_board_v1(p_destination_board_id,'edit') IS DISTINCT FROM TRUE
    OR NOT EXISTS(SELECT 1 FROM public.work_boards s JOIN public.work_boards d ON d.workspace_id=s.workspace_id
                  WHERE s.id=p_board_id AND d.id=p_destination_board_id) THEN
  RAISE EXCEPTION 'You need edit access to both boards' USING ERRCODE='42501';
 END IF;
 IF p_item_ids IS NULL OR cardinality(p_item_ids) NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Select between 1 and 100 items' USING ERRCODE='22023';
 END IF;
 SELECT array_agg(DISTINCT x) INTO ids FROM unnest(p_item_ids) AS t(x) WHERE x IS NOT NULL;
 IF cardinality(ids)<>cardinality(p_item_ids) OR (SELECT count(*) FROM public.work_board_items WHERE id=ANY(ids) AND board_id=p_board_id)<>cardinality(ids) THEN
  RAISE EXCEPTION 'Some selected items are no longer on this board. Refresh and try again.' USING ERRCODE='40001';
 END IF;
 summary := private.wm_rows_move_summary_v1(p_board_id,ids,p_destination_board_id);
 blocked := CASE
  WHEN EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id IN (p_board_id,p_destination_board_id) AND config->'item_id_v1'='true'::jsonb)
   THEN 'Boards with an Item ID column cannot move items to another board yet.'
  WHEN (summary->>'itemsWithFiles')::integer>0 THEN 'Items with files cannot move to another board yet.'
  WHEN EXISTS(SELECT 1 FROM public.work_board_items WHERE id=ANY(ids) AND archived_at IS NOT NULL) THEN 'Restore archived items before moving them.'
  WHEN private.wm_rows_foreign_dependents_v1(ids) IS NOT NULL THEN 'An item has linked application records and cannot move to another board.'
  ELSE NULL END;
 RETURN summary||pg_catalog.jsonb_build_object('boardId',p_board_id,'destinationBoardId',p_destination_board_id,'blocked',blocked);
END $function$;
REVOKE ALL ON FUNCTION public.wm_board_rows_move_preview_v1(uuid,uuid[],uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_rows_move_preview_v1(uuid,uuid[],uuid) TO authenticated;

-- Updates and subitems of selected items for "Export to Excel" (board viewers).
CREATE OR REPLACE FUNCTION public.wm_board_rows_export_v1(p_board_id uuid, p_item_ids uuid[], p_updates boolean, p_subitems boolean)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE ids uuid[];
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
    OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board access denied' USING ERRCODE='42501';
 END IF;
 IF p_item_ids IS NULL OR cardinality(p_item_ids) NOT BETWEEN 1 AND 2000 THEN
  RAISE EXCEPTION 'Export between 1 and 2,000 items' USING ERRCODE='22023';
 END IF;
 SELECT array_agg(i.id) INTO ids FROM public.work_board_items i
 WHERE i.id=ANY(p_item_ids) AND i.board_id=p_board_id AND NOT private.wm_item_trashed_v1(i.id);
 RETURN pg_catalog.jsonb_build_object(
  'boardId',p_board_id,
  'updates',CASE WHEN p_updates IS TRUE THEN coalesce((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('itemId',u.item_id,'createdAt',u.created_at,
      'author',coalesce(p.display_name,'Former member'),'body',u.body) ORDER BY u.item_id,u.created_at,u.id)
    FROM public.work_board_item_updates u LEFT JOIN public.profiles p ON p.id=u.created_by
    WHERE u.item_id=ANY(ids) AND u.board_id=p_board_id),'[]'::jsonb) ELSE '[]'::jsonb END,
  'subitems',CASE WHEN p_subitems IS TRUE THEN coalesce((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('parentId',s.parent_id,'title',s.title,'status',s.status,
      'owner',p.display_name,'dueDate',s.due_date,'dueTime',s.due_time) ORDER BY s.parent_id,s.created_at,s.id)
    FROM private.wm_board_subitems_v1 s LEFT JOIN public.profiles p ON p.id=s.owner_id
    WHERE s.parent_id=ANY(ids) AND s.archived_at IS NULL),'[]'::jsonb) ELSE '[]'::jsonb END);
END $function$;
REVOKE ALL ON FUNCTION public.wm_board_rows_export_v1(uuid,uuid[],boolean,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_rows_export_v1(uuid,uuid[],boolean,boolean) TO authenticated;

-- Archived and trashed items of one board, in the shape of the recovery dialog.
-- Trash is not month-bound (p_from/p_to may be null), as in Monday.
CREATE OR REPLACE FUNCTION public.wm_board_rows_history_v1(p_board_id uuid, p_tab text, p_from timestamptz, p_to timestamptz)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE b public.work_boards%ROWTYPE; can_edit boolean;
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
    OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board access denied' USING ERRCODE='42501';
 END IF;
 IF p_tab NOT IN ('archive','trash') OR (p_tab='archive' AND (p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to-p_from>interval '32 days')) THEN
  RAISE EXCEPTION 'Invalid recovery history period' USING ERRCODE='22023';
 END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 can_edit := private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE;
 RETURN coalesce((
  SELECT pg_catalog.jsonb_agg(r ORDER BY (r->>'occurred_at')::timestamptz DESC,(r->>'id'))
  FROM (
   SELECT pg_catalog.jsonb_build_object('id',i.id,'board_id',b.id,'workspace_id',b.workspace_id,'type','Items','tab',p_tab,
     'title',i.title,'board_name',b.name,'group_title',g.title,'group_color',g.accent_color,
     'occurred_at',coalesce(t.trashed_at,i.archived_at),'updated_at',i.updated_at,
     'actor_name',coalesce((SELECT p.display_name FROM public.profiles p WHERE p.id=coalesce(t.trashed_by,i.updated_by)),''),
     'can_restore',can_edit,'can_delete',can_edit AND p_tab='trash') AS r
   FROM public.work_board_items i
   JOIN public.work_board_groups g ON g.id=i.group_id
   LEFT JOIN private.wm_board_item_trash_v1 t ON t.item_id=i.id
   WHERE i.board_id=p_board_id AND i.archived_at IS NOT NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
     AND ((p_tab='trash' AND t.item_id IS NOT NULL)
       OR (p_tab='archive' AND t.item_id IS NULL AND i.archived_at>=p_from AND i.archived_at<p_to))
   LIMIT 1000
  ) x),'[]'::jsonb);
END $function$;
REVOKE ALL ON FUNCTION public.wm_board_rows_history_v1(uuid,text,timestamptz,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_rows_history_v1(uuid,text,timestamptz,timestamptz) TO authenticated;

-- Read-only "View" of an archived or trashed item.
CREATE OR REPLACE FUNCTION public.wm_board_trash_item_view_v1(p_item_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE i public.work_board_items%ROWTYPE; b public.work_boards%ROWTYPE; g public.work_board_groups%ROWTYPE;
BEGIN
 SELECT * INTO i FROM public.work_board_items WHERE id=p_item_id;
 IF i.id IS NULL OR auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
    OR public.work_board_access(i.board_id,'view') IS DISTINCT FROM TRUE OR i.archived_at IS NULL THEN
  RAISE EXCEPTION 'Item not available' USING ERRCODE='42501';
 END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=i.board_id;
 SELECT * INTO g FROM public.work_board_groups WHERE id=i.group_id;
 RETURN pg_catalog.jsonb_build_object('id',i.id,'boardId',b.id,'boardName',b.name,'title',i.title,
  'groupTitle',g.title,'groupColor',g.accent_color,'status',i.status,'dueDate',i.due_date,
  'columns',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',c.id,'name',c.name,'dataType',c.data_type,
     'systemKey',c.system_key,'config',c.config,'value',v.value) ORDER BY c.position,c.id)
   FROM public.work_board_columns c LEFT JOIN public.work_board_item_values v ON v.column_id=c.id AND v.item_id=i.id
   WHERE c.board_id=b.id AND c.visible AND private.wm_status_can_view_v1(c.id)),'[]'::jsonb));
END $function$;
REVOKE ALL ON FUNCTION public.wm_board_trash_item_view_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_trash_item_view_v1(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 30-day retention
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.wm_board_trash_purge_due_v1()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE t record; b record; purged integer := 0; reason text;
BEGIN
 FOR t IN SELECT x.*,i.title FROM private.wm_board_item_trash_v1 x JOIN public.work_board_items i ON i.id=x.item_id
          WHERE x.trashed_at<pg_catalog.clock_timestamp()-interval '30 days' AND x.purge_status='pending'
          ORDER BY x.trashed_at LIMIT 500 LOOP
  BEGIN
   IF EXISTS(SELECT 1 FROM public.work_board_item_files WHERE item_id=t.item_id) THEN
    RAISE EXCEPTION 'item has files' USING ERRCODE='55000';
   END IF;
   reason := private.wm_rows_foreign_dependents_v1(ARRAY[t.item_id]);
   IF reason IS NOT NULL THEN RAISE EXCEPTION 'linked records in %',reason USING ERRCODE='55000'; END IF;
   INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
   VALUES(t.board_id,t.trashed_by,'item.deleted','Item permanently deleted after 30 days in Trash','item',t.item_id::text,
          pg_catalog.jsonb_build_object('title',t.title,'retention',true));
   DELETE FROM public.work_board_items WHERE id=t.item_id;
   INSERT INTO private.wm_board_trash_purge_log_v1(entity_type,entity_id,board_id,title,outcome)
   VALUES('item',t.item_id,t.board_id,t.title,'purged');
   purged := purged+1;
  EXCEPTION WHEN object_not_in_prerequisite_state OR foreign_key_violation OR restrict_violation OR insufficient_privilege THEN
   UPDATE private.wm_board_item_trash_v1 SET purge_status='blocked',purge_error=left(SQLERRM,500) WHERE item_id=t.item_id;
   INSERT INTO private.wm_board_trash_purge_log_v1(entity_type,entity_id,board_id,title,outcome,reason)
   VALUES('item',t.item_id,t.board_id,t.title,'purge_blocked',left(SQLERRM,500));
  END;
 END LOOP;

 FOR b IN SELECT w.id,w.name FROM public.work_boards w
          WHERE w.status='trashed' AND w.trashed_at<pg_catalog.clock_timestamp()-interval '30 days'
            AND NOT EXISTS(SELECT 1 FROM private.wm_board_trash_purge_log_v1 l
                           WHERE l.entity_type='board' AND l.entity_id=w.id AND l.outcome='purge_blocked'
                             AND l.created_at>w.trashed_at)
          ORDER BY w.trashed_at LIMIT 50 LOOP
  BEGIN
   IF private.wm_board_is_protected(b.id) THEN RAISE EXCEPTION 'protected board' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT 1 FROM public.work_board_item_files WHERE board_id=b.id)
      OR EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND left(o.name,length(b.id::text)+1)=b.id::text||'/') THEN
    RAISE EXCEPTION 'board has files' USING ERRCODE='55000';
   END IF;
   -- Module records and audit references use RESTRICT / NO ACTION keys: the delete fails
   -- and the board stays in Trash.
   DELETE FROM public.work_boards WHERE id=b.id AND status='trashed';
   INSERT INTO private.wm_board_trash_purge_log_v1(entity_type,entity_id,board_id,title,outcome)
   VALUES('board',b.id,NULL,b.name,'purged');
   purged := purged+1;
  EXCEPTION WHEN object_not_in_prerequisite_state OR foreign_key_violation OR restrict_violation OR insufficient_privilege THEN
   INSERT INTO private.wm_board_trash_purge_log_v1(entity_type,entity_id,board_id,title,outcome,reason)
   VALUES('board',b.id,b.id,b.name,'purge_blocked',left(SQLERRM,500));
  END;
 END LOOP;
 RETURN purged;
END $function$;
REVOKE ALL ON FUNCTION private.wm_board_trash_purge_due_v1() FROM PUBLIC, anon, authenticated;

DO $schedule$
BEGIN
 PERFORM cron.unschedule(j.jobid) FROM cron.job j WHERE j.jobname='apsyntra-board-trash-purge';
 PERFORM cron.schedule('apsyntra-board-trash-purge','37 3 * * *','select private.wm_board_trash_purge_due_v1()');
END $schedule$;

COMMIT;
