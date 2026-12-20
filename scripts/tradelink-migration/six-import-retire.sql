-- After verified readback/replay: remove temporary action and private staging.
-- Do not delete native documents or their permanent evidence.
BEGIN;
DROP FUNCTION IF EXISTS public.tl03_six_import_action(boolean);
DROP FUNCTION IF EXISTS private.tl03_six_import_action(boolean);
DROP TABLE IF EXISTS private.tl03_six_import_stage;
COMMIT;
