-- CP-NATIVE-ACCESS-SPLIT-02D.3: INACTIVE CANDIDATE. Requires exact-source approval.
-- Extends the existing canonical viewer/provenance lifecycle for four currently
-- empty application boards. No Material Request Hub or generic edit grants.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $preflight$
DECLARE v record;
BEGIN
 IF md5(pg_get_functiondef('private.crm_native_board_sync(uuid,text)'::regprocedure)) IS DISTINCT FROM '5b91602a09f7f9c556d119dea8b33227'
 OR md5(pg_get_functiondef('private.crm_native_board_workspace_trigger()'::regprocedure)) IS DISTINCT FROM '7257684c021330565e156c0a5cdb59ae'
 OR md5(pg_get_functiondef('public.apsyntra_charter_current_role(uuid,uuid)'::regprocedure)) IS DISTINCT FROM 'a566a2b81e27e713851910c7a159fce5'
 THEN RAISE EXCEPTION 'Existing contract changed' USING ERRCODE='55000'; END IF;
 FOR v IN SELECT * FROM (VALUES ('toolbox-issues','e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid,'Toolbox Issues'),
  ('aps-aims','991d8263-fc7d-49f0-9207-387edd51d299'::uuid,'APS AIMS'),
  ('employee-eval','d1593528-36a6-4644-82f9-58873d3c136b'::uuid,'Employee Evaluation'),
  ('charter-navigator','8219a2a9-be85-479e-af0c-e4a399495f58'::uuid,'Charter Navigator')) AS target(module_id,board_id,name)
 LOOP
  IF NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=v.board_id
   AND b.workspace_id='00000000-0000-4000-8000-000000000001'::uuid
   AND b.name=v.name AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL)
  OR EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.board_id=v.board_id)
  OR EXISTS(SELECT 1 FROM public.work_board_item_files i WHERE i.board_id=v.board_id)
  OR EXISTS(SELECT 1 FROM public.work_board_item_updates i WHERE i.board_id=v.board_id)
  THEN RAISE EXCEPTION 'Canonical empty application board changed: %',v.module_id USING ERRCODE='55000'; END IF;
 END LOOP;
END $preflight$;
ALTER TABLE private.crm_native_board_provision
 DROP CONSTRAINT crm_native_board_provision_module_id_check,
 ADD CONSTRAINT crm_native_board_provision_module_id_check
 CHECK (module_id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink','fueltrans','toolbox-issues','aps-aims','employee-eval','charter-navigator'));
CREATE OR REPLACE FUNCTION private.crm_native_board_sync(p_user_id uuid, p_module_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_board uuid;
  v_name text;
  v_workspace uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_existing public.work_board_members%ROWTYPE;
  v_provision private.crm_native_board_provision%ROWTYPE;
  v_enabled boolean := false;
  v_scoped_enabled boolean;
  v_scoped_role text;
  v_role text;
BEGIN
  v_board := CASE p_module_id
    WHEN 'time-tracker' THEN '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid
    WHEN 'fund-released-tracker' THEN 'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid
    WHEN 'fueltrack-plus' THEN '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid
    WHEN 'tradelink' THEN '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
    WHEN 'fueltrans' THEN 'b520cefe-6abb-446a-abec-ae5589329a99'::uuid
    WHEN 'toolbox-issues' THEN 'e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid
    WHEN 'aps-aims' THEN '991d8263-fc7d-49f0-9207-387edd51d299'::uuid
    WHEN 'employee-eval' THEN 'd1593528-36a6-4644-82f9-58873d3c136b'::uuid
    WHEN 'charter-navigator' THEN '8219a2a9-be85-479e-af0c-e4a399495f58'::uuid
    ELSE NULL
  END;
  v_name := CASE p_module_id
    WHEN 'time-tracker' THEN 'TimeTracker Attendance'
    WHEN 'fund-released-tracker' THEN 'Fund Released Tracker'
    WHEN 'fueltrack-plus' THEN 'FuelTrack+ v3'
    WHEN 'tradelink' THEN 'TradeLink'
    WHEN 'fueltrans' THEN 'FuelTrans Standalone'
    WHEN 'toolbox-issues' THEN 'Toolbox Issues'
    WHEN 'aps-aims' THEN 'APS AIMS'
    WHEN 'employee-eval' THEN 'Employee Evaluation'
    WHEN 'charter-navigator' THEN 'Charter Navigator'
    ELSE NULL END;
  IF v_board IS NULL OR p_user_id IS NULL THEN RETURN; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('crm-native:'||v_board::text||':'||p_user_id::text,0));

  -- Never select a similarly named, archived, trashed or foreign-workspace board.
  IF NOT EXISTS (SELECT 1 FROM public.work_boards b
      WHERE b.id=v_board AND b.workspace_id=v_workspace AND b.name=v_name
        AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL)
  THEN RETURN; END IF;

  SELECT * INTO v_existing FROM public.work_board_members
    WHERE board_id=v_board AND user_id=p_user_id FOR UPDATE;
  SELECT * INTO v_provision FROM private.crm_native_board_provision
    WHERE board_id=v_board AND user_id=p_user_id FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.profiles p
      JOIN public.workspace_members wm ON wm.user_id=p.id
        AND wm.workspace_id=v_workspace AND wm.active IS TRUE
      WHERE p.id=p_user_id AND p.status='active')
    AND (p_module_id IN ('fueltrans','toolbox-issues')
      OR (p_module_id IN ('aps-aims','employee-eval') AND EXISTS (
       SELECT 1 FROM public.apsyntra_workspace_module_roles s
       WHERE s.workspace_id=v_workspace AND s.user_id=p_user_id AND s.module_id=p_module_id))
      OR (p_module_id='charter-navigator' AND EXISTS (
       SELECT 1 FROM public.apsyntra_charter_workspace_roles s
       WHERE s.workspace_id=v_workspace AND s.user_id=p_user_id))
      OR (SELECT count(*) FROM public.workspace_members w
       WHERE w.user_id=p_user_id AND w.active IS TRUE)=1)
    AND NOT public.is_platform_admin(p_user_id)
    AND NOT EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id=p_user_id)
  THEN
    SELECT m.enabled, m.role INTO v_enabled, v_role
    FROM public.module_role_assignments m
    WHERE m.user_id=p_user_id AND m.module_id=p_module_id;
    v_enabled := coalesce(v_enabled,false);

    -- An explicit workspace-scoped assignment overrides the legacy global row.
    SELECT s.enabled, s.role INTO v_scoped_enabled, v_scoped_role
    FROM public.apsyntra_workspace_module_roles s
    WHERE s.workspace_id=v_workspace AND s.user_id=p_user_id
      AND s.module_id=p_module_id;
    IF FOUND THEN
      v_enabled:=coalesce(v_scoped_enabled,false);
      v_role:=v_scoped_role;
    END IF;

    -- The FRT workspace membership is authoritative when present, even if disabled.
    IF p_module_id='fund-released-tracker' THEN
      SELECT f.enabled AND f.status='active', f.role
      INTO v_scoped_enabled,v_scoped_role
      FROM public.frt_memberships f
      WHERE f.workspace_id=v_workspace AND f.user_id=p_user_id;
      IF FOUND THEN
        v_enabled:=coalesce(v_scoped_enabled,false);
        v_role:=v_scoped_role;
      END IF;
    END IF;

    -- FuelTrans is workspace scoped, not a legacy global grant.
    IF p_module_id='fueltrans' THEN
      v_role:=public.apsyntra_scoped_module_role('fueltrans',p_user_id,v_workspace);
      v_enabled:=v_role IS NOT NULL;
    END IF;

    -- Reuse the effective source, including disabled/absent rows. Legacy
    -- fallback retains the existing single-active-workspace boundary.
    IF p_module_id IN ('toolbox-issues','aps-aims','employee-eval') THEN
      v_role:=public.apsyntra_scoped_module_role(p_module_id,p_user_id,v_workspace);
      v_enabled:=v_role IS NOT NULL;
    ELSIF p_module_id='charter-navigator' THEN
      v_role:=public.apsyntra_charter_current_role(p_user_id,v_workspace);
      v_enabled:=v_role IS NOT NULL;
    END IF;

    -- Existing CRM role ceiling is not replaced or broadened.
    IF v_enabled AND public.apsyntra_crm_explicit_role(p_user_id,v_workspace) IS NOT NULL
       AND (public.apsyntra_crm_module_role_rank(p_module_id,v_role) IS NULL
         OR public.apsyntra_crm_module_role_rank(p_module_id,v_role) >
            public.apsyntra_crm_role_rank(
              public.apsyntra_crm_effective_role(p_user_id,v_workspace)))
    THEN v_enabled:=false; END IF;
  END IF;

  IF v_enabled THEN
    IF v_existing.user_id IS NULL THEN
      INSERT INTO public.work_board_members(board_id,user_id,role,added_by,updated_at)
      VALUES(v_board,p_user_id,'viewer',NULL,clock_timestamp())
      ON CONFLICT(board_id,user_id) DO NOTHING
      RETURNING * INTO v_existing;
      IF v_existing.user_id IS NOT NULL THEN
        INSERT INTO private.crm_native_board_provision(
          board_id,user_id,workspace_id,module_id,membership_updated_at)
        VALUES(v_board,p_user_id,v_workspace,p_module_id,v_existing.updated_at)
        ON CONFLICT(board_id,user_id) DO NOTHING;
      END IF;
    END IF;
  ELSIF v_provision.user_id IS NOT NULL THEN
    -- A manual edit/regrant changes membership revision; never revoke that grant.
    IF v_existing.role='viewer'
       AND v_existing.updated_at=v_provision.membership_updated_at THEN
      DELETE FROM public.work_board_members
      WHERE board_id=v_board AND user_id=p_user_id
        AND role='viewer' AND updated_at=v_provision.membership_updated_at;
    END IF;
    DELETE FROM private.crm_native_board_provision
      WHERE board_id=v_board AND user_id=p_user_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION private.crm_native_board_workspace_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_module text;
BEGIN
  IF NEW.workspace_id='00000000-0000-4000-8000-000000000001'::uuid THEN
    FOREACH v_module IN ARRAY ARRAY[
      'time-tracker','fund-released-tracker','fueltrack-plus','tradelink','fueltrans','toolbox-issues','aps-aims','employee-eval','charter-navigator'] LOOP
      PERFORM private.crm_native_board_sync(NEW.user_id,v_module);
    END LOOP;
  END IF;
  RETURN NULL;
END;
$function$;

-- A single existing-workspace trigger pattern for the two native sources
-- not covered by the existing global/scoped assignment triggers.
CREATE FUNCTION private.crm_native_board_additional_source_trigger()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $trigger$
DECLARE v_module text;
BEGIN
 IF TG_TABLE_NAME='toolbox_issues_memberships' THEN v_module:='toolbox-issues';
 ELSIF TG_TABLE_NAME='apsyntra_charter_workspace_roles' THEN v_module:='charter-navigator';
 ELSE RAISE EXCEPTION 'Unsupported native board source'; END IF;
 IF (CASE WHEN TG_OP='DELETE' THEN OLD.workspace_id ELSE NEW.workspace_id END)
    ='00000000-0000-4000-8000-000000000001'::uuid THEN
  PERFORM private.crm_native_board_sync(
   CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END,v_module);
 END IF;
 RETURN NULL;
END $trigger$;
REVOKE ALL ON FUNCTION private.crm_native_board_additional_source_trigger() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER crm_native_toolbox_assignment_sync
 AFTER INSERT OR UPDATE OR DELETE ON public.toolbox_issues_memberships
 FOR EACH ROW EXECUTE FUNCTION private.crm_native_board_additional_source_trigger();
CREATE TRIGGER crm_native_charter_assignment_sync
 AFTER INSERT OR UPDATE OR DELETE ON public.apsyntra_charter_workspace_roles
 FOR EACH ROW EXECUTE FUNCTION private.crm_native_board_additional_source_trigger();

DO $backfill$
DECLARE v record;
BEGIN
 FOR v IN SELECT w.user_id,m.module_id FROM public.workspace_members w
 CROSS JOIN (VALUES ('toolbox-issues'),('aps-aims'),('employee-eval'),('charter-navigator')) AS m(module_id)
 WHERE w.workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND w.active IS TRUE
 ORDER BY w.user_id,m.module_id
 LOOP
  PERFORM private.crm_native_board_sync(v.user_id,v.module_id);
 END LOOP;
END $backfill$;
COMMIT;
