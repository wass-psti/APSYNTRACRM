-- Revision 141: enforces each column's validation rules in the write path.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).
do $clone$
declare src text;
begin
  select pg_get_functiondef(p.oid) into src
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'work_board_validate_column_value';
  if src is null then raise exception 'validator missing'; end if;
  src := replace(src, 'work_board_validate_column_value', 'work_board_validate_column_type');
  execute src;
end
$clone$;

create or replace function public.work_board_validate_column_value(p_board_id uuid, p_column_id uuid, p_value jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  c public.work_board_columns%rowtype;
  normalized jsonb;
  rules jsonb;
  rule jsonb;
  op text; rval text;
  size integer; amount numeric; txt text; d date;
  start_d date; end_d date;
begin
  select * into c from public.work_board_columns where id = p_column_id and board_id = p_board_id;
  if c.id is null then raise exception 'Column does not belong to board'; end if;

  normalized := public.work_board_validate_column_type(p_board_id, p_column_id, p_value);

  rules := c.config #> '{validation,rules}';
  if coalesce((c.config #>> '{validation,required}')::boolean, false)
     and (normalized is null or normalized = 'null'::jsonb) then
    raise exception '% is required', c.name;
  end if;
  if rules is null or jsonb_typeof(rules) <> 'array' or jsonb_array_length(rules) = 0 then
    return normalized;
  end if;

  -- An absent value has nothing to check beyond the required flag above.
  if normalized is null or normalized = 'null'::jsonb then
    if exists(select 1 from jsonb_array_elements(rules) e
              where e->>'operator' in ('not_empty','must_be_checked')) then
      raise exception '% cannot be empty', c.name;
    end if;
    return normalized;
  end if;

  for rule in select value from jsonb_array_elements(rules) loop
    op := rule->>'operator';
    rval := coalesce(rule->>'value','');

    if op = 'not_empty' then
      if jsonb_typeof(normalized) = 'array' and jsonb_array_length(normalized) = 0 then
        raise exception '% cannot be empty', c.name;
      end if;
      continue;
    end if;

    if op = 'must_be_checked' then
      if normalized <> 'true'::jsonb then raise exception '% must be checked', c.name; end if;
      continue;
    end if;

    if op in ('min_length','max_length','contains','starts_with') then
      txt := normalized #>> '{}';
      if op = 'min_length' and char_length(txt) < rval::numeric then
        raise exception '% must contain at least % characters', c.name, rval; end if;
      if op = 'max_length' and char_length(txt) > rval::numeric then
        raise exception '% must contain at most % characters', c.name, rval; end if;
      if op = 'contains' and position(lower(rval) in lower(txt)) = 0 then
        raise exception '% must contain "%"', c.name, rval; end if;
      if op = 'starts_with' and lower(left(txt, char_length(rval))) <> lower(rval) then
        raise exception '% must start with "%"', c.name, rval; end if;
      continue;
    end if;

    if op in ('min','max','not_zero') then
      amount := (normalized #>> '{}')::numeric;
      if op = 'min' and amount < rval::numeric then
        raise exception '% must be at least %', c.name, rval; end if;
      if op = 'max' and amount > rval::numeric then
        raise exception '% must be at most %', c.name, rval; end if;
      if op = 'not_zero' and amount = 0 then
        raise exception '% cannot be zero', c.name; end if;
      continue;
    end if;

    if op in ('on_or_after','on_or_before') then
      d := left(normalized #>> '{}', 10)::date;
      if op = 'on_or_after' and d < rval::date then
        raise exception '% must be on or after %', c.name, rval; end if;
      if op = 'on_or_before' and d > rval::date then
        raise exception '% must be on or before %', c.name, rval; end if;
      continue;
    end if;

    if op in ('min_items','max_items') then
      size := case when jsonb_typeof(normalized) = 'array'
                   then jsonb_array_length(normalized) else 1 end;
      if op = 'min_items' and size < rval::numeric then
        raise exception '% needs at least % entries', c.name, rval; end if;
      if op = 'max_items' and size > rval::numeric then
        raise exception '% allows at most % entries', c.name, rval; end if;
      continue;
    end if;

    if op in ('min_days','max_days') then
      start_d := (normalized->>'start')::date;
      end_d := (normalized->>'end')::date;
      size := (end_d - start_d) + 1;
      if op = 'min_days' and size < rval::numeric then
        raise exception '% must span at least % days', c.name, rval; end if;
      if op = 'max_days' and size > rval::numeric then
        raise exception '% must span at most % days', c.name, rval; end if;
      continue;
    end if;
  end loop;

  return normalized;
end
$fn$;
