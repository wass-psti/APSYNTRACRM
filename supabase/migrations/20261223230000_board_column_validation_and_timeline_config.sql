-- Revision 141: column validation rules and Timeline column settings.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).
--
-- The existing per-type shaping is cloned under a new name rather than
-- restated, so proven logic is not duplicated. Run after the Revision 140
-- normalizer migration.
do $clone$
declare src text;
begin
  select pg_get_functiondef(p.oid) into src
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'work_board_normalize_column_config';
  if src is null then raise exception 'normalizer missing'; end if;
  src := replace(src, 'work_board_normalize_column_config', 'work_board_normalize_column_shape');
  execute src;
end
$clone$;

create or replace function public.work_board_normalize_column_config(p_type text, p_config jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $fn$
declare
  cfg jsonb := coalesce(p_config, '{}'::jsonb);
  base jsonb;
  raw_validation jsonb;
  raw_rules jsonb;
  clean_rules jsonb := '[]'::jsonb;
  rule jsonb;
  op text; rid text; rval text;
  allowed text[];
  required boolean;
  reminder integer;
  duration text;
begin
  base := public.work_board_normalize_column_shape(p_type, cfg);

  if p_type = 'timeline' then
    begin reminder := nullif(cfg->>'reminder_days','')::integer;
    exception when others then reminder := null; end;
    if reminder is not null and (reminder < 0 or reminder > 365) then reminder := null; end if;
    duration := nullif(btrim(coalesce(cfg->>'duration_column_id','')),'');
    if duration is not null and duration !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then duration := null; end if;
    base := jsonb_build_object(
      'show_as_milestone', coalesce((cfg->>'show_as_milestone')::boolean, false),
      'include_weekends',  coalesce((cfg->>'include_weekends')::boolean, true),
      'deadline',          coalesce((cfg->>'deadline')::boolean, false),
      'duration_column_id', duration,
      'reminder_days',      reminder);
  end if;

  -- Operators are restricted per type so every stored rule is one the value
  -- validator can actually enforce.
  allowed := case
    when p_type in ('text','long_text','url','email') then array['not_empty','min_length','max_length','contains','starts_with']
    when p_type = 'number'                            then array['not_empty','min','max','not_zero']
    when p_type = 'date'                              then array['not_empty','on_or_after','on_or_before']
    when p_type in ('people','dropdown')              then array['not_empty','min_items','max_items']
    when p_type = 'timeline'                          then array['not_empty','min_days','max_days']
    when p_type = 'status'                            then array['not_empty']
    when p_type = 'checkbox'                          then array['must_be_checked']
    else array['not_empty']
  end;

  raw_validation := cfg->'validation';
  if raw_validation is null or jsonb_typeof(raw_validation) <> 'object' then
    raw_validation := '{}'::jsonb;
  end if;
  required := coalesce((raw_validation->>'required')::boolean, false);

  raw_rules := raw_validation->'rules';
  if raw_rules is not null and jsonb_typeof(raw_rules) = 'array' then
    if jsonb_array_length(raw_rules) > 10 then
      raise exception 'A column can hold at most 10 validation rules';
    end if;
    for rule in select value from jsonb_array_elements(raw_rules) loop
      if jsonb_typeof(rule) <> 'object' then raise exception 'Validation rules must be objects'; end if;
      op := lower(btrim(coalesce(rule->>'operator','')));
      if not (op = any(allowed)) then
        raise exception 'Operator % is not available for a % column', op, p_type;
      end if;
      rid := btrim(coalesce(nullif(rule->>'id',''), 'rule_'||substr(md5(op||coalesce(rule->>'value','')),1,16)));
      if rid !~ '^[A-Za-z0-9_:-]{1,96}$' then raise exception 'Validation rule IDs must be alphanumeric'; end if;
      rval := btrim(coalesce(rule->>'value',''));
      if char_length(rval) > 240 then raise exception 'Validation rule values are limited to 240 characters'; end if;
      if op in ('min_length','max_length','min','max','min_items','max_items','min_days','max_days') then
        if rval = '' or rval !~ '^-?[0-9]+(\.[0-9]+)?$' then
          raise exception 'Operator % needs a numeric value', op;
        end if;
      end if;
      if op in ('contains','starts_with','on_or_after','on_or_before') and rval = '' then
        raise exception 'Operator % needs a value', op;
      end if;
      if op in ('on_or_after','on_or_before') then
        begin perform rval::date; exception when others then
          raise exception 'Operator % needs a valid date', op; end;
      end if;
      if exists(select 1 from jsonb_array_elements(clean_rules) e where e->>'id' = rid) then
        raise exception 'Validation rule IDs must be unique';
      end if;
      clean_rules := clean_rules || jsonb_build_array(
        jsonb_build_object('id', rid, 'operator', op, 'value', rval));
    end loop;
  end if;

  return base || jsonb_build_object('validation',
    jsonb_build_object('required', required, 'rules', clean_rules));
end
$fn$;
