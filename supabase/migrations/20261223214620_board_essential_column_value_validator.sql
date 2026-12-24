-- Revision 140: Essential board columns (Status, Text, Numbers, Date,
-- People, Dropdown) brought to Monday-parity behaviour.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).

-- Validates cell values. People and Dropdown now accept an array, and still
-- accept the single value written before this revision. Date accepts an
-- optional wall-clock time when the column enables it.

CREATE OR REPLACE FUNCTION public.work_board_validate_column_value(p_board_id uuid, p_column_id uuid, p_value jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c public.work_board_columns%rowtype;
  t text; u uuid; d date; start_d date; end_d date;
  is_empty boolean := false;
  raw jsonb; item jsonb; out_arr jsonb := '[]'::jsonb;
  max_people integer; resolved text;
begin
  select * into c from public.work_board_columns where id = p_column_id and board_id = p_board_id;
  if c.id is null then raise exception 'Column does not belong to board'; end if;

  if p_value is null or p_value = 'null'::jsonb then
    if c.required then raise exception '% is required', c.name; end if;
    return null;
  end if;

  ---------------------------------------------------------------- people
  -- Accepts a single uuid string (pre-multi-select data) or an array of them.
  if c.data_type = 'people' then
    if jsonb_typeof(p_value) = 'string' then
      t := btrim(p_value#>>'{}');
      raw := case when t = '' then '[]'::jsonb else jsonb_build_array(t) end;
    elsif jsonb_typeof(p_value) = 'array' then
      raw := p_value;
    else
      raise exception '% requires one or more board members', c.name;
    end if;
    if jsonb_array_length(raw) = 0 then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
    begin max_people := nullif(c.config->>'max','')::integer; exception when others then max_people := null; end;
    if max_people is not null and jsonb_array_length(raw) > max_people then
      raise exception '% allows at most % %', c.name, max_people,
        case when max_people = 1 then 'person' else 'people' end;
    end if;
    for item in select value from jsonb_array_elements(raw) loop
      if jsonb_typeof(item) <> 'string' then raise exception '% requires valid board members', c.name; end if;
      begin u := (item#>>'{}')::uuid; exception when others then
        raise exception '% requires a valid board member', c.name; end;
      if not exists(select 1 from public.work_board_members where board_id = p_board_id and user_id = u) then
        raise exception 'Assignee must be a board member';
      end if;
      if not exists(select 1 from jsonb_array_elements_text(out_arr) e(value) where e.value = u::text) then
        out_arr := out_arr || jsonb_build_array(u::text);
      end if;
    end loop;
    return out_arr;
  end if;

  -------------------------------------------------------------- dropdown
  -- Accepts a single option (id or legacy label text) or an array of them.
  if c.data_type = 'dropdown' then
    if jsonb_typeof(p_value) = 'string' then
      t := btrim(p_value#>>'{}');
      raw := case when t = '' then '[]'::jsonb else jsonb_build_array(t) end;
    elsif jsonb_typeof(p_value) = 'array' then
      raw := p_value;
    else
      raise exception '% requires one or more options', c.name;
    end if;
    if jsonb_array_length(raw) = 0 then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
    if coalesce((c.config->>'limit_one')::boolean,false) and jsonb_array_length(raw) > 1 then
      raise exception '% allows only one option', c.name;
    end if;
    for item in select value from jsonb_array_elements(raw) loop
      if jsonb_typeof(item) <> 'string' then raise exception 'Select a valid option for %', c.name; end if;
      t := btrim(item#>>'{}');
      select o->>'id' into resolved from jsonb_array_elements(c.config->'options') o
        where o->>'id' = t or lower(o->>'label') = lower(t) limit 1;
      if resolved is null then raise exception 'Select a valid option for %', c.name; end if;
      if not exists(select 1 from jsonb_array_elements_text(out_arr) e(value) where e.value = resolved) then
        out_arr := out_arr || jsonb_build_array(resolved);
      end if;
    end loop;
    return out_arr;
  end if;

  ----------------------------------------------------------------- other
  if c.data_type in ('text','long_text','status','date','url','email') then
    if jsonb_typeof(p_value) <> 'string' then raise exception '% requires a text value', c.name; end if;
    t := btrim(p_value#>>'{}'); is_empty := (t = '');
    if is_empty then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
  end if;

  case c.data_type
    when 'text' then
      if char_length(t) > 1000 then raise exception '% is limited to 1000 characters', c.name; end if;
      return to_jsonb(t);
    when 'long_text' then
      if char_length(t) > 5000 then raise exception '% is limited to 5000 characters', c.name; end if;
      return to_jsonb(t);
    when 'number' then
      if jsonb_typeof(p_value) <> 'number' then raise exception '% requires a number', c.name; end if;
      return p_value;
    when 'checkbox' then
      if jsonb_typeof(p_value) <> 'boolean' then raise exception '% requires true or false', c.name; end if;
      return p_value;
    when 'status' then
      if not exists(select 1 from jsonb_array_elements(c.config->'labels') e where e->>'id' = t) then
        raise exception 'Select a valid status for %', c.name; end if;
      return to_jsonb(t);
    when 'date' then
      -- Optional wall-clock time is kept verbatim when the column enables it.
      if coalesce((c.config->>'include_time')::boolean,false)
         and t ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}$' then
        begin d := left(t,10)::date; exception when others then
          raise exception '% requires a valid date', c.name; end;
        return to_jsonb(d::text || 'T' || right(t,5));
      end if;
      begin d := t::date; exception when others then
        raise exception '% requires a valid date', c.name; end;
      return to_jsonb(d::text);
    when 'url' then
      if t !~* '^https?://[^[:space:]]+$' or char_length(t) > 2000 then
        raise exception '% requires a valid http(s) URL', c.name; end if;
      return to_jsonb(t);
    when 'email' then
      if t !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(t) > 320 then
        raise exception '% requires a valid email address', c.name; end if;
      return to_jsonb(lower(t));
    when 'timeline' then
      if jsonb_typeof(p_value) <> 'object' then raise exception '% requires a start/end date range', c.name; end if;
      if coalesce(p_value->>'start','') = '' and coalesce(p_value->>'end','') = '' then
        if c.required then raise exception '% is required', c.name; end if;
        return null;
      end if;
      begin start_d := (p_value->>'start')::date; end_d := (p_value->>'end')::date;
      exception when others then raise exception '% requires valid start and end dates', c.name; end;
      if end_d < start_d then raise exception '% end date cannot be before its start date', c.name; end if;
      return jsonb_build_object('start',start_d::text,'end',end_d::text);
    else raise exception 'Unsupported column type';
  end case;
end
$function$
;
