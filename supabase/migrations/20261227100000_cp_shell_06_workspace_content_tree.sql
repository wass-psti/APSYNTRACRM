-- CP-SHELL-06: one workspace-wide "Content" tree in the sidebar.
-- Applications and boards are listed together and can be filed into folders
-- (folders may hold both, and other folders). Presentation only: the tree never
-- grants or hides anything. Each member still sees only the applications and
-- boards their own access allows, arranged in this order.
--
-- Read:   every active member of the workspace.
-- Write:  only the signed effective CRM administrator (public.apsyntra_role_is_admin()),
--         the same gate as the existing application order (CP-SHELL-04).
-- Place:  the owner of a board may file that board into a folder once, when it
--         is not yet anywhere in the tree (a board created from a folder's menu).
--
-- Tree format (jsonb array, at most 1000 nodes, 5 folder levels, 64 KiB):
--   {"k":"app","r":"#/time-tracker"}
--   {"k":"board","id":"<work_boards.id>"}
--   {"k":"folder","id":"<uuid>","name":"HR","color":"#E2445C"|null,"children":[...]}
BEGIN;

CREATE TABLE IF NOT EXISTS private.apsyntra_workspace_content_tree (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 tree jsonb NOT NULL CHECK (jsonb_typeof(tree) = 'array' AND pg_column_size(tree) <= 65536),
 revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.apsyntra_workspace_content_tree ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_workspace_content_tree FROM PUBLIC, anon, authenticated;

-- True when p_tree is a well-formed content tree. Never raises.
CREATE OR REPLACE FUNCTION private.apsyntra_content_tree_valid(p_tree jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
 bad int;
 total int;
 deepest int;
 refs int;
 distinct_refs int;
BEGIN
 IF p_tree IS NULL OR jsonb_typeof(p_tree) <> 'array' OR octet_length(p_tree::text) > 65536 THEN
  RETURN false;
 END IF;
 WITH RECURSIVE n(node, depth) AS (
  SELECT e, 1 FROM jsonb_array_elements(p_tree) e
  UNION ALL
  SELECT c, n.depth + 1
  FROM n, jsonb_array_elements(
   CASE WHEN jsonb_typeof(n.node) = 'object' AND n.node->>'k' = 'folder'
         AND jsonb_typeof(n.node->'children') = 'array'
        THEN n.node->'children' ELSE '[]'::jsonb END) c
  WHERE n.depth < 7
 )
 SELECT
  count(*) FILTER (WHERE NOT (
   jsonb_typeof(node) = 'object' AND CASE node->>'k'
    WHEN 'app' THEN
     (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(node) k) = ARRAY['k','r']
     AND jsonb_typeof(node->'r') = 'string'
     AND node->>'r' ~ '^#/[a-z0-9][a-z0-9/_-]{0,79}$'
    WHEN 'board' THEN
     (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(node) k) = ARRAY['id','k']
     AND jsonb_typeof(node->'id') = 'string'
     AND node->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    WHEN 'folder' THEN
     (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(node) k) = ARRAY['children','color','id','k','name']
     AND jsonb_typeof(node->'id') = 'string'
     AND node->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND jsonb_typeof(node->'name') = 'string'
     AND char_length(btrim(node->>'name')) BETWEEN 1 AND 60
     AND node->>'name' !~ '[[:cntrl:]]'
     AND (jsonb_typeof(node->'color') = 'null'
          OR (jsonb_typeof(node->'color') = 'string' AND node->>'color' ~ '^#[0-9A-Fa-f]{6}$'))
     AND jsonb_typeof(node->'children') = 'array'
    ELSE false END)),
  count(*),
  coalesce(max(depth) FILTER (WHERE node->>'k' = 'folder'), 0),
  count(*) FILTER (WHERE jsonb_typeof(node) = 'object'),
  count(DISTINCT (node->>'k') || ':' || coalesce(node->>'r', node->>'id'))
   FILTER (WHERE jsonb_typeof(node) = 'object')
 INTO bad, total, deepest, refs, distinct_refs
 FROM n;
 RETURN bad = 0 AND total <= 1000 AND deepest <= 5 AND refs = distinct_refs;
EXCEPTION WHEN OTHERS THEN
 RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION private.apsyntra_content_tree_valid(jsonb) FROM PUBLIC, anon, authenticated;

-- jsonb path of the children array of folder p_folder in p_tree, or NULL.
CREATE OR REPLACE FUNCTION private.apsyntra_content_folder_children_path(p_tree jsonb, p_folder uuid)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
 WITH RECURSIVE f(node, path) AS (
  SELECT e, ARRAY[(o - 1)::text] FROM jsonb_array_elements(p_tree) WITH ORDINALITY t(e, o)
  UNION ALL
  SELECT c, f.path || ARRAY['children', (o - 1)::text]
  FROM f, jsonb_array_elements(
   CASE WHEN f.node->>'k' = 'folder' AND jsonb_typeof(f.node->'children') = 'array'
        THEN f.node->'children' ELSE '[]'::jsonb END) WITH ORDINALITY t(c, o)
  WHERE cardinality(f.path) < 15
 )
 SELECT path || ARRAY['children'] FROM f
 WHERE node->>'k' = 'folder' AND node->>'id' = p_folder::text
 LIMIT 1;
$$;
REVOKE ALL ON FUNCTION private.apsyntra_content_folder_children_path(jsonb, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_content_tree_read(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := private.apsyntra_app_order_member(p_workspace_id);
 row_tree private.apsyntra_workspace_content_tree%ROWTYPE;
BEGIN
 SELECT * INTO row_tree FROM private.apsyntra_workspace_content_tree WHERE workspace_id = p_workspace_id;
 RETURN jsonb_build_object(
  'contract', 'apsyntra-content-tree-v1',
  'workspaceId', p_workspace_id,
  'tree', coalesce(row_tree.tree, '[]'::jsonb),
  'revision', coalesce(row_tree.revision, 0),
  'canEdit', public.apsyntra_role_is_admin() IS TRUE,
  'updatedAt', row_tree.updated_at
 );
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_content_tree_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_content_tree_read(uuid) TO authenticated;

-- Replaces the whole tree. p_revision is the revision the editor started from
-- (0 when no tree was saved yet); a stale revision is refused so two admins
-- cannot silently overwrite each other. An empty array resets to the default.
CREATE OR REPLACE FUNCTION public.apsyntra_content_tree_set(p_workspace_id uuid, p_tree jsonb, p_revision bigint)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := private.apsyntra_app_order_member(p_workspace_id);
 current_revision bigint;
BEGIN
 IF private.ws01_signed_actor_session() IS NULL OR public.apsyntra_role_is_admin() IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Only a workspace administrator can arrange the sidebar' USING ERRCODE = '42501';
 END IF;
 IF NOT private.apsyntra_content_tree_valid(p_tree) THEN
  RAISE EXCEPTION 'Invalid sidebar content' USING ERRCODE = '22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('apsyntra_content_tree:' || p_workspace_id::text, 0));
 SELECT revision INTO current_revision
 FROM private.apsyntra_workspace_content_tree WHERE workspace_id = p_workspace_id FOR UPDATE;
 IF coalesce(current_revision, 0) IS DISTINCT FROM coalesce(p_revision, -1) THEN
  RAISE EXCEPTION 'The sidebar was changed by someone else. Refresh and try again.' USING ERRCODE = '40001';
 END IF;
 IF jsonb_array_length(p_tree) = 0 THEN
  DELETE FROM private.apsyntra_workspace_content_tree WHERE workspace_id = p_workspace_id;
 ELSE
  INSERT INTO private.apsyntra_workspace_content_tree (workspace_id, tree, revision, updated_by, updated_at)
  VALUES (p_workspace_id, p_tree, coalesce(current_revision, 0) + 1, actor, clock_timestamp())
  ON CONFLICT (workspace_id) DO UPDATE
   SET tree = EXCLUDED.tree, revision = EXCLUDED.revision,
       updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at;
 END IF;
 RETURN public.apsyntra_content_tree_read(p_workspace_id);
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_content_tree_set(uuid, jsonb, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_content_tree_set(uuid, jsonb, bigint) TO authenticated;

-- Files a board into a folder. Allowed for a workspace administrator, or for an
-- owner of the board while the board is not yet placed anywhere in the tree.
-- A board that is already placed is left where it is (idempotent).
CREATE OR REPLACE FUNCTION public.apsyntra_content_place_board(p_workspace_id uuid, p_board_id uuid, p_folder_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := private.apsyntra_app_order_member(p_workspace_id);
 row_tree private.apsyntra_workspace_content_tree%ROWTYPE;
 children_path text[];
 next_tree jsonb;
BEGIN
 IF private.ws01_signed_actor_session() IS NULL THEN
  RAISE EXCEPTION 'A signed session is required' USING ERRCODE = '42501';
 END IF;
 IF p_board_id IS NULL OR p_folder_id IS NULL OR NOT EXISTS (
   SELECT 1 FROM public.work_boards b
   WHERE b.id = p_board_id AND b.workspace_id = p_workspace_id
     AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
  RAISE EXCEPTION 'Board not found in this workspace' USING ERRCODE = '22023';
 END IF;
 IF public.apsyntra_role_is_admin() IS DISTINCT FROM TRUE AND NOT EXISTS (
   SELECT 1 FROM public.work_board_members m
   WHERE m.board_id = p_board_id AND m.user_id = actor AND m.role = 'owner') THEN
  RAISE EXCEPTION 'Only the board owner can file this board' USING ERRCODE = '42501';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('apsyntra_content_tree:' || p_workspace_id::text, 0));
 SELECT * INTO row_tree FROM private.apsyntra_workspace_content_tree
 WHERE workspace_id = p_workspace_id FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Folder not found' USING ERRCODE = '22023';
 END IF;
 IF jsonb_path_exists(row_tree.tree, '$.** ? (@.k == "board" && @.id == $id)',
     jsonb_build_object('id', p_board_id::text)) THEN
  RETURN public.apsyntra_content_tree_read(p_workspace_id);
 END IF;
 children_path := private.apsyntra_content_folder_children_path(row_tree.tree, p_folder_id);
 IF children_path IS NULL THEN
  RAISE EXCEPTION 'Folder not found' USING ERRCODE = '22023';
 END IF;
 next_tree := jsonb_set(row_tree.tree, children_path,
  (row_tree.tree #> children_path) || jsonb_build_array(jsonb_build_object('k', 'board', 'id', p_board_id::text)));
 IF NOT private.apsyntra_content_tree_valid(next_tree) THEN
  RAISE EXCEPTION 'The folder cannot hold more content' USING ERRCODE = '22023';
 END IF;
 UPDATE private.apsyntra_workspace_content_tree
 SET tree = next_tree, revision = revision + 1, updated_by = actor, updated_at = clock_timestamp()
 WHERE workspace_id = p_workspace_id;
 RETURN public.apsyntra_content_tree_read(p_workspace_id);
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_content_place_board(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_content_place_board(uuid, uuid, uuid) TO authenticated;

COMMIT;
