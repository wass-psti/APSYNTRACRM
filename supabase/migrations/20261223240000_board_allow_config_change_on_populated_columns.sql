-- Revision 143a: a column that holds values may have its configuration
-- changed, as long as its type does not change.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).
--
-- The previous guard rejected every config edit on a populated column. That
-- blocked the Numbers, People, Date, Dropdown, Timeline and validation
-- settings panels, which are exactly the columns most likely to hold data.
-- Type conversion with values stays blocked, and stored values are still
-- re-validated by work_board_validate_column_value on their next write.
--
-- Patches the live definition in place so the rest of the RPC is untouched.
do $patch$
declare src text;
begin
  select pg_get_functiondef(p.oid) into src
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'wm_board_schema_mutate';
  if src is null then raise exception 'wm_board_schema_mutate missing'; end if;

  if position('configuration change requires validation' in src) = 0 then
    raise exception 'config guard not found; migration needs review';
  end if;

  src := replace(src,
$old$   IF p_config IS DISTINCT FROM v_column.config AND v_value_rows>0 THEN
    RAISE EXCEPTION 'Column contains values; configuration change requires validation'
     USING ERRCODE='23503';
   END IF;
$old$,
$new$   -- Configuration may change on a populated column; only a type change is
   -- refused, because that would reinterpret every stored value.
$new$);

  if position('configuration change requires validation' in src) <> 0 then
    raise exception 'config guard replacement did not apply';
  end if;
  execute src;
end
$patch$;
