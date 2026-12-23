-- Extend only the explicitly marked disposable Board recovery test schema.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('apsyntra.fixture',true) IS DISTINCT FROM 'team-board-recovery-local'
    OR to_regclass('private.fixture_events') IS NULL
    OR to_regprocedure('public.wm_r142_item_updates_read_v1(uuid,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'Expected isolated Board fixture'; END IF;
END $guard$;
ALTER TABLE public.work_board_items ADD COLUMN archived_at timestamptz;
ALTER TABLE public.work_board_item_updates
 ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 ADD COLUMN created_by uuid REFERENCES public.profiles(id),
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
COMMIT;
