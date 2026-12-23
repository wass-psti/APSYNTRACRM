-- Disposable fixture only: complete the columns used by the exact production group operation.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('apsyntra.fixture',true) IS DISTINCT FROM 'team-board-recovery-local'
 OR to_regclass('private.fixture_events') IS NULL OR to_regprocedure('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'Expected isolated Board fixture'; END IF;
END $guard$;
ALTER TABLE public.work_board_groups ALTER COLUMN id SET DEFAULT gen_random_uuid(), ADD COLUMN position integer NOT NULL DEFAULT 0;
ALTER TABLE public.work_board_items ADD COLUMN status text, ADD COLUMN assignee_id uuid, ADD COLUMN due_date date,
 ADD COLUMN notes text, ADD COLUMN position integer DEFAULT 0, ADD COLUMN updated_by uuid, ADD COLUMN updated_at timestamptz DEFAULT now();
ALTER TABLE public.work_board_import_extended_refs ADD COLUMN content jsonb, ADD COLUMN updated_by uuid, ADD COLUMN updated_at timestamptz DEFAULT now();
ALTER TABLE private.wm_board_subitems_v1 ALTER COLUMN id SET DEFAULT gen_random_uuid(),
 ADD COLUMN owner_id uuid, ADD COLUMN status text, ADD COLUMN due_date date, ADD COLUMN due_time time,
 ADD COLUMN created_by uuid, ADD COLUMN archived_at timestamptz, ADD COLUMN created_at timestamptz DEFAULT now();
CREATE TABLE public.wm_board_group_view_state(board_id uuid,group_id uuid);
-- Model only the existing fixture's two actors and compatible empty-column Boards.
-- The actual production group operation and its guarded rich-copy modification
-- are installed verbatim by the test, not mocked.
CREATE FUNCTION private.wm_group_ops_board_v1(uuid,text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT private.wm_r142_ordinary_board_v1($1,$2) $$;
CREATE FUNCTION private.wm_group_ops_compatible_v1(uuid,uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id IN ($1,$2))
 $$;
CREATE FUNCTION private.wm_r142_group_limit_reason_v1(uuid) RETURNS text
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT NULL::text $$;
CREATE FUNCTION private.wm_group_ops_dependencies_v1(uuid,boolean) RETURNS void
 LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT private.wm_r143c_check_links_v1($1) $$;
COMMIT;
