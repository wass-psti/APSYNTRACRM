-- Legacy dropdowns and additive label changes on boards with recoverable groups.
-- No table data, memberships, recovery rows, grants or policies are changed.
BEGIN;
DO $patch$
DECLARE
  src text;
  old_lookup text := $old$select o->>'id' into resolved from jsonb_array_elements(c.config->'options') o
        where o->>'id' = t or lower(o->>'label') = lower(t) limit 1;$old$;
  new_lookup text := $new$-- Match legacy strings using the existing browser's stable positional IDs.
      -- Fully configured options retain their original IDs and label compatibility.
      select case when jsonb_typeof(o) = 'string' then 'dd_local_'||(ord-1)::text
                  else o->>'id' end into resolved
        from jsonb_array_elements(c.config->'options') with ordinality as opts(o,ord)
        where (jsonb_typeof(o) = 'string' and
              (t = 'dd_local_'||(ord-1)::text or lower(btrim(o#>>'{}')) = lower(t)))
           or (jsonb_typeof(o) = 'object' and
              (o->>'id' = t or lower(o->>'label') = lower(t)))
        order by case when t = (case when jsonb_typeof(o) = 'string' then 'dd_local_'||(ord-1)::text else o->>'id' end)
                      then 0 else 1 end, ord
        limit 1;$new$;
  old_guard text := $old$IF (to_jsonb(NEW)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) THEN RAISE EXCEPTION 'Restore recovered groups before changing column schema' USING ERRCODE='55000'; END IF;$old$;
  new_guard text := $new$IF (to_jsonb(NEW)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['position','name','visible','updated_at','updated_by']::text[]) THEN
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
  END IF;$new$;
BEGIN
  src := replace(pg_get_functiondef('public.work_board_validate_column_type(uuid,uuid,jsonb)'::regprocedure), E'\r\n', E'\n');
  IF strpos(src,old_lookup)=0 OR length(src)-length(replace(src,old_lookup,''))<>length(old_lookup) THEN
    RAISE EXCEPTION 'Dropdown validator source drift; no changes applied';
  END IF;
  EXECUTE replace(src,old_lookup,new_lookup);
  src := replace(pg_get_functiondef('private.wm_r143c_column_guard_v1()'::regprocedure), E'\r\n', E'\n');
  IF strpos(src,old_guard)=0 OR length(src)-length(replace(src,old_guard,''))<>length(old_guard) THEN
    RAISE EXCEPTION 'Recovery guard source drift; no changes applied';
  END IF;
  EXECUTE replace(src,old_guard,new_guard);
END $patch$;
COMMIT;
