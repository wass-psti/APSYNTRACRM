-- CP-FT-UI-28: Station Manager "Decals & PTU" documents + Raymund Perez as L2.
--
-- 1. private.fueltrans_station_documents accepts two more kinds, 'decal' and
--    'ptu' (Permit To Use), and Word files (.doc/.docx) next to PDF and images.
--    Canva designs are stored as https:// links (already supported). Existing
--    rows, functions, grants and the 1.5 MB / 40-documents limits are unchanged.
-- 2. Raymund Roy M. Perez (profile d551ff6b-f770-49e1-be95-463b0408ba40) becomes
--    FuelTrans L2 Escalation ('local_l2_support') in the APSYNTRA workspace, only
--    if he is still an active workspace member and his FuelTrans membership is
--    absent or a non-admin internal role. Admins and client accounts are never
--    touched. Later changes are made in Shift Handover → Manage roles.
--
-- One transaction; safe to re-run. Apply by hand in the Supabase SQL Editor.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
 IF to_regclass('private.fueltrans_station_documents') IS NULL OR to_regclass('public.fueltrans_memberships') IS NULL THEN
  RAISE EXCEPTION 'Apply 20261205093000_cp_ft_stations_01_station_manager.sql first.' USING ERRCODE = '55000';
 END IF;
END
$preflight$;

ALTER TABLE private.fueltrans_station_documents DROP CONSTRAINT IF EXISTS fueltrans_station_documents_kind_check;
ALTER TABLE private.fueltrans_station_documents ADD CONSTRAINT fueltrans_station_documents_kind_check
 CHECK (kind IN ('deployment', 'permit', 'decal', 'ptu'));

ALTER TABLE private.fueltrans_station_documents DROP CONSTRAINT IF EXISTS fueltrans_station_documents_mime_check;
ALTER TABLE private.fueltrans_station_documents ADD CONSTRAINT fueltrans_station_documents_mime_check
 CHECK (mime IS NULL OR mime IN ('application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));

-- Word files belong to Decal / PTU only.
ALTER TABLE private.fueltrans_station_documents DROP CONSTRAINT IF EXISTS fueltrans_station_documents_word_kind_check;
ALTER TABLE private.fueltrans_station_documents ADD CONSTRAINT fueltrans_station_documents_word_kind_check
 CHECK (mime IS NULL OR mime NOT IN ('application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  OR kind IN ('decal', 'ptu'));

DO $seed$
DECLARE
 v_user constant uuid := 'd551ff6b-f770-49e1-be95-463b0408ba40';
 v_ws constant uuid := '00000000-0000-4000-8000-000000000001';
 v_name text; v_email text; v_role text;
BEGIN
 SELECT coalesce(nullif(btrim(p.display_name), ''), split_part(p.email, '@', 1)), p.email INTO v_name, v_email
 FROM public.workspace_members w JOIN public.profiles p ON p.id = w.user_id
 WHERE w.workspace_id = v_ws AND w.user_id = v_user AND w.active AND p.status = 'active';
 IF NOT FOUND THEN
  RAISE NOTICE 'Raymund Perez: not an active workspace member; skipped.';
  RETURN;
 END IF;
 SELECT m.role INTO v_role FROM public.fueltrans_memberships m
 WHERE m.workspace_id = v_ws AND m.user_id = v_user AND m.client_code IS NULL;
 IF v_role = 'local_l2_support' THEN
  RAISE NOTICE 'Raymund Perez: already L2 Escalation; left as is.';
 ELSIF v_role IS NOT NULL AND v_role NOT IN ('viewer', 'fueltrans', 'watchdog_employee', 'global_l1_support', 'call_center_specialist') THEN
  RAISE NOTICE 'Raymund Perez: FuelTrans role % is protected here; skipped.', v_role;
 ELSE
  INSERT INTO public.fueltrans_memberships (workspace_id, user_id, role, enabled, status, display_name, email, created_at, updated_at)
  VALUES (v_ws, v_user, 'local_l2_support', true, 'active', v_name, v_email, clock_timestamp(), clock_timestamp())
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'local_l2_support', enabled = true, status = 'active', updated_at = clock_timestamp()
  WHERE public.fueltrans_memberships.client_code IS NULL;
  RAISE NOTICE 'Raymund Perez: FuelTrans role set to L2 Escalation (was %).', coalesce(v_role, 'none');
 END IF;
END
$seed$;

NOTIFY pgrst, 'reload schema';
COMMIT;
