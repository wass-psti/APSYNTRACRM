-- CP-SHELL-04: workspace-wide sidebar/dashboard application order.
-- One order per workspace, readable by every active member of that workspace,
-- writable only by the signed effective CRM administrator of the active
-- workspace (public.apsyntra_role_is_admin()). Presentation only: the order
-- never grants or hides an application; each user still sees only the
-- applications their own access allows, arranged in this order.
BEGIN;

CREATE TABLE IF NOT EXISTS private.apsyntra_workspace_app_order (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 app_routes text[] NOT NULL CHECK (cardinality(app_routes) BETWEEN 1 AND 200),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.apsyntra_workspace_app_order ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_workspace_app_order FROM PUBLIC, anon, authenticated;

-- Active member of the caller's current workspace (no role required to read).
CREATE OR REPLACE FUNCTION private.apsyntra_app_order_member(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE actor uuid := auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL
   OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
   OR NOT EXISTS (
     SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id = wm.user_id
     WHERE wm.workspace_id = p_workspace_id AND wm.user_id = actor
       AND wm.active IS TRUE AND p.status = 'active')
 THEN RAISE EXCEPTION 'Active workspace membership required' USING ERRCODE = '42501';
 END IF;
 RETURN actor;
END;
$$;
REVOKE ALL ON FUNCTION private.apsyntra_app_order_member(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_app_order_read(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := private.apsyntra_app_order_member(p_workspace_id);
 row_order private.apsyntra_workspace_app_order%ROWTYPE;
BEGIN
 SELECT * INTO row_order FROM private.apsyntra_workspace_app_order WHERE workspace_id = p_workspace_id;
 RETURN jsonb_build_object(
  'contract', 'apsyntra-app-order-v1',
  'workspaceId', p_workspace_id,
  'order', coalesce(to_jsonb(row_order.app_routes), '[]'::jsonb),
  'canEdit', public.apsyntra_role_is_admin() IS TRUE,
  'updatedAt', row_order.updated_at
 );
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_app_order_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_app_order_read(uuid) TO authenticated;

-- p_routes: hash routes such as '#/time-tracker'. An empty array resets to the
-- default (host) order for everyone in the workspace.
CREATE OR REPLACE FUNCTION public.apsyntra_app_order_set(p_workspace_id uuid, p_routes text[])
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE actor uuid := private.apsyntra_app_order_member(p_workspace_id);
BEGIN
 IF private.ws01_signed_actor_session() IS NULL OR public.apsyntra_role_is_admin() IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Only a workspace administrator can change the app order' USING ERRCODE = '42501';
 END IF;
 IF p_routes IS NULL OR cardinality(p_routes) > 200
   OR EXISTS (SELECT 1 FROM unnest(p_routes) r WHERE r IS NULL OR r !~ '^#/[a-z0-9][a-z0-9/_-]{0,79}$')
   OR (SELECT count(DISTINCT r) FROM unnest(p_routes) r) <> cardinality(p_routes)
 THEN RAISE EXCEPTION 'Invalid application order' USING ERRCODE = '22023';
 END IF;
 IF cardinality(p_routes) = 0 THEN
  DELETE FROM private.apsyntra_workspace_app_order WHERE workspace_id = p_workspace_id;
 ELSE
  INSERT INTO private.apsyntra_workspace_app_order (workspace_id, app_routes, updated_by, updated_at)
  VALUES (p_workspace_id, p_routes, actor, clock_timestamp())
  ON CONFLICT (workspace_id) DO UPDATE
   SET app_routes = EXCLUDED.app_routes, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at;
 END IF;
 RETURN public.apsyntra_app_order_read(p_workspace_id);
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_app_order_set(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_app_order_set(uuid, text[]) TO authenticated;

COMMIT;
