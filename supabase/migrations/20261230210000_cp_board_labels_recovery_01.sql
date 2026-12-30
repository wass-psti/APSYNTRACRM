-- CP-BOARD-LABELS-RECOVERY-01: edit column labels while a deleted group can still be restored.
--
-- A board that has an archived or trashed group refused every Status label change with
-- "Restore recovered groups before changing column schema". Dropdown labels already had a
-- narrow exception. A label or display change cannot harm a group that comes back, as long
-- as every value stored in the column still has its label. This allows, on custom columns
-- and with the column type unchanged:
--   * Status: add, rename, recolour, reorder, describe or (de)activate labels, and delete a
--     label that no cell uses, including cells in archived and trashed groups;
--   * Number, Date and Timeline: display settings, with the validation rules unchanged.
-- Everything else keeps the guard: deleting a column, changing its type, validation rules,
-- and the existing Dropdown rule. Re-runnable. No column, label or value is changed.
BEGIN;
DO $check$
BEGIN
 IF to_regprocedure('private.wm_r143c_column_guard_v1()') IS NULL
  OR to_regprocedure('private.wm_r143c_board_has_recovery_v1(uuid)') IS NULL
  OR to_regprocedure('public.work_board_normalize_column_config(text,jsonb)') IS NULL THEN
  RAISE EXCEPTION 'CP-BOARD-LABELS-RECOVERY-01 prerequisites missing (group recovery and column config normalizer)' USING ERRCODE='55000';
 END IF;
END $check$;

CREATE OR REPLACE FUNCTION private.wm_board_column_recovery_safe_v1(p_old public.work_board_columns, p_new public.work_board_columns)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT coalesce(
  p_old.data_type=p_new.data_type
  AND p_old.system_key IS NULL
  AND (p_old.column_key LIKE 'custom:%' OR p_old.column_key LIKE 'custom\_%')
  AND (to_jsonb(p_new)-ARRAY['position','name','visible','updated_at','updated_by','config']::text[])
      IS NOT DISTINCT FROM (to_jsonb(p_old)-ARRAY['position','name','visible','updated_at','updated_by','config']::text[])
  -- Validation rules could make a restored value invalid, so they stay as they were.
  AND coalesce(public.work_board_normalize_column_config(p_new.data_type,p_new.config)->'validation','{}'::jsonb)
      = coalesce(public.work_board_normalize_column_config(p_old.data_type,p_old.config)->'validation','{}'::jsonb)
  AND CASE p_new.data_type
   WHEN 'status' THEN jsonb_typeof(p_new.config->'labels')='array'
    AND NOT EXISTS (
     SELECT 1 FROM public.work_board_item_values v
     WHERE v.column_id=p_old.id AND v.value IS NOT NULL AND v.value<>'null'::jsonb
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_old.config->'labels') l WHERE l->>'id'=v.value#>>'{}')
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_new.config->'labels') l WHERE l->>'id'=v.value#>>'{}'))
   WHEN 'number' THEN true
   WHEN 'date' THEN true
   WHEN 'timeline' THEN true
   ELSE false END,false);
$f$;
REVOKE ALL ON FUNCTION private.wm_board_column_recovery_safe_v1(public.work_board_columns,public.work_board_columns)
 FROM PUBLIC,anon,authenticated,service_role;

-- Same guard as before, with the check above added ahead of the Dropdown exception.
CREATE OR REPLACE FUNCTION private.wm_r143c_column_guard_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 PERFORM 1 FROM public.work_boards WHERE id=OLD.board_id FOR SHARE;
 IF private.wm_r143c_board_has_recovery_v1(OLD.board_id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Restore recovered groups before deleting board columns' USING ERRCODE='55000'; END IF;
  IF (to_jsonb(NEW)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['position','name','visible','updated_at','updated_by']::text[])
     AND NOT private.wm_board_column_recovery_safe_v1(OLD,NEW) THEN
   -- A canonical, additive Dropdown label update preserves all prior IDs and
   -- labels, including strings saved before typed options were introduced.
   -- Keep the recovery guards for deletion, type/validation/limit changes,
   -- removal/rename of prior labels, and changes to other column fields.
   IF (OLD.data_type='dropdown' AND NEW.data_type='dropdown'
       AND OLD.system_key IS NULL
       AND (OLD.column_key LIKE 'custom:%' OR OLD.column_key LIKE 'custom_%')
       AND (to_jsonb(NEW)-ARRAY['position','name','visible','updated_at','updated_by','config']::text[])
          IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['position','name','visible','updated_at','updated_by','config']::text[])
       AND jsonb_typeof(OLD.config->'options')='array'
       AND jsonb_typeof(NEW.config->'options')='array') IS NOT TRUE THEN
    RAISE EXCEPTION 'Restore recovered groups before changing column schema' USING ERRCODE='55000';
   END IF;
   IF (
      NEW.config = public.work_board_normalize_column_config('dropdown',NEW.config)
      AND (NEW.config-'options') = (public.work_board_normalize_column_config('dropdown',OLD.config)-'options')
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(OLD.config->'options') WITH ORDINALITY AS prior(o,ord)
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(NEW.config->'options') n
          WHERE n->>'id' = CASE WHEN jsonb_typeof(o)='string' THEN 'dd_local_'||(ord-1)::text ELSE o->>'id' END
            AND n->>'label' = CASE WHEN jsonb_typeof(o)='string' THEN btrim(o#>>'{}') ELSE o->>'label' END
            AND (jsonb_typeof(o)='string' OR n->>'color' = o->>'color')
        )
      )
   ) IS NOT TRUE THEN
    RAISE EXCEPTION 'Restore recovered groups before changing column schema' USING ERRCODE='55000';
   END IF;
  END IF;
 END IF;
 IF TG_OP='UPDATE' AND NEW.board_id IS DISTINCT FROM OLD.board_id THEN
  PERFORM 1 FROM public.work_boards WHERE id=NEW.board_id FOR SHARE;
  IF private.wm_r143c_board_has_recovery_v1(NEW.board_id) THEN RAISE EXCEPTION 'Restore recovered groups before changing board columns' USING ERRCODE='55000'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION private.wm_r143c_column_guard_v1() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
