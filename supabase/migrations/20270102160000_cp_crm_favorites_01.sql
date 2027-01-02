-- CP-CRM-FAVORITES-01: pinned ("favorite") applications and boards, per signed-in account.
-- One row per pin, so two devices of the same person never overwrite each other.
-- The shared OJT login is one account, so its interns share one set of pins.
-- Presentation only: a pin never grants access. Each screen shows a pin only
-- when the person's own access still lists that application or board.
--
-- A pin is a reference: 'app:#/time-tracker' or 'board:<work_boards.id>'.
-- Safe to run twice.
BEGIN;

CREATE TABLE IF NOT EXISTS private.apsyntra_user_favorites (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 ref text NOT NULL CHECK (
  ref ~ '^app:#/[a-z0-9][a-z0-9/_-]{0,79}$' OR
  ref ~ '^board:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (workspace_id, user_id, ref)
);
ALTER TABLE private.apsyntra_user_favorites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_user_favorites FROM PUBLIC, anon, authenticated;

-- The caller's own pins, oldest first. Nobody can read another account's pins.
CREATE OR REPLACE FUNCTION public.apsyntra_favorites_read(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := private.apsyntra_app_order_member(p_workspace_id);
BEGIN
 RETURN jsonb_build_object(
  'contract', 'apsyntra-favorites-v1',
  'workspaceId', p_workspace_id,
  'userId', actor,
  'items', coalesce((
   SELECT jsonb_agg(f.ref ORDER BY f.created_at, f.ref)
   FROM private.apsyntra_user_favorites f
   WHERE f.workspace_id = p_workspace_id AND f.user_id = actor), '[]'::jsonb)
 );
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_favorites_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_favorites_read(uuid) TO authenticated;

-- Pins or unpins one item for the caller. Repeating a call changes nothing.
CREATE OR REPLACE FUNCTION public.apsyntra_favorite_set(p_workspace_id uuid, p_ref text, p_pinned boolean)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := private.apsyntra_app_order_member(p_workspace_id);
BEGIN
 IF private.ws01_signed_actor_session() IS NULL THEN
  RAISE EXCEPTION 'A signed session is required' USING ERRCODE = '42501';
 END IF;
 IF p_pinned IS NULL OR p_ref IS NULL OR NOT (
   p_ref ~ '^app:#/[a-z0-9][a-z0-9/_-]{0,79}$' OR
   p_ref ~ '^board:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') THEN
  RAISE EXCEPTION 'Invalid favorite' USING ERRCODE = '22023';
 END IF;
 IF p_pinned THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('apsyntra_favorites:' || p_workspace_id::text || ':' || actor::text, 0));
  IF (SELECT count(*) FROM private.apsyntra_user_favorites f
      WHERE f.workspace_id = p_workspace_id AND f.user_id = actor AND f.ref <> p_ref) >= 100 THEN
   RAISE EXCEPTION 'You can have up to 100 favorites' USING ERRCODE = '54000';
  END IF;
  INSERT INTO private.apsyntra_user_favorites (workspace_id, user_id, ref)
  VALUES (p_workspace_id, actor, p_ref)
  ON CONFLICT (workspace_id, user_id, ref) DO NOTHING;
 ELSE
  DELETE FROM private.apsyntra_user_favorites f
  WHERE f.workspace_id = p_workspace_id AND f.user_id = actor AND f.ref = p_ref;
 END IF;
 RETURN public.apsyntra_favorites_read(p_workspace_id);
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_favorite_set(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_favorite_set(uuid, text, boolean) TO authenticated;

COMMIT;
