-- Revision 147: Files column type for team boards.
--
-- * Allows the 'files' column type in the table check and the column shape
--   normaliser (a Files column has no configuration of its own).
-- * Validates Files cell values: a list (at most 50) of private files that were
--   uploaded to this board's folder of the existing work-board-files bucket,
--   each at <board>/<item>/file-<column>-<file id>, at most 20 MB. The existing
--   bucket policies already restrict uploads to board editors and reads to
--   board viewers; nothing about storage access changes here.
--
-- Both functions below are the live definitions with only the Revision 147
-- additions. Apply by hand, after 20261224150000_board_people_all_employees.

alter table public.work_board_columns drop constraint if exists work_board_columns_data_type_check;
alter table public.work_board_columns add constraint work_board_columns_data_type_check
  check (data_type = any (array['text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','files']));

CREATE OR REPLACE FUNCTION public.work_board_normalize_column_shape(p_type text, p_config jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
-- Revision 147: Files columns (no configuration of their own).
declare
  cfg jsonb := coalesce(p_config,'{}'::jsonb);
  options jsonb; clean jsonb := '[]'::jsonb; x jsonb;
  label text; id text; color text; active boolean; description text;
  pos integer := 0; default_id text;
  palette text[] := array['#037f4c','#9cd326','#cab641','#ffcb00','#ff642e','#ff7575','#bb3354','#e50073',
                          '#ff5ac4','#a25ddc','#784bd1','#401694','#5559df','#225091','#579bfc','#4ecdc4',
                          '#66ccff','#75b7cb','#a1b1c3','#808080','#805344','#e484b7','#c1a88a','#9de1ed'];
  unit_symbol text; unit_position text; decimals text; separator text; fn text;
  max_people integer; limit_one boolean; include_time boolean; first_day text;
begin
  if p_type not in ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','files') then
    raise exception 'Unsupported column type';
  end if;

  if p_type = 'status' then
    options := cfg->'labels';
    if options is null or jsonb_typeof(options) <> 'array' or jsonb_array_length(options) = 0 then
      if jsonb_typeof(cfg->'options') = 'array' and jsonb_array_length(cfg->'options') > 0 then
        options := '[]'::jsonb; pos := 0;
        for label in select value from jsonb_array_elements_text(cfg->'options') loop
          options := options || jsonb_build_array(jsonb_build_object(
            'id','status_'||substr(md5(lower(btrim(label))),1,20),
            'name',btrim(label),
            'color',(array['#7f8a9a','#4f7df3','#e64f70','#23b784','#6d5bd0','#2a9bb8','#d9a227','#d54a9c'])[(pos % 8)+1],
            'active',true,'description',''));
          pos := pos + 1;
        end loop;
        pos := 0;
      else
        options := jsonb_build_array(
          jsonb_build_object('id','done','name','Done','color','#00c875','active',true,'description',''),
          jsonb_build_object('id','in_progress','name','Working on it','color','#fdab3d','active',true,'description',''),
          jsonb_build_object('id','blocked','name','Stuck','color','#e2445c','active',true,'description',''),
          jsonb_build_object('id','mb107_default','name','Default Label','color','#c4c4c4','active',true,'description',''));
      end if;
    end if;
    if jsonb_array_length(options) > 50 then raise exception 'A Status column can contain at most 50 labels'; end if;
    for x in select value from jsonb_array_elements(options) loop
      if jsonb_typeof(x) <> 'object' then raise exception 'Status labels must be objects'; end if;
      id := btrim(coalesce(x->>'id',''));
      label := btrim(coalesce(x->>'name', x->>'label',''));
      color := lower(btrim(coalesce(x->>'color','#7f8a9a')));
      description := left(btrim(coalesce(x->>'description','')),240);
      active := coalesce((x->>'active')::boolean,true);
      if char_length(id) not between 1 and 96 or id !~ '^[A-Za-z0-9_:-]+$' then
        raise exception 'Status label IDs must contain only letters, numbers, underscore, colon, or hyphen'; end if;
      if char_length(label) not between 1 and 80 then raise exception 'Status label names must contain 1-80 characters'; end if;
      if color !~ '^#[0-9a-f]{6}$' then raise exception 'Status label colors must use six-digit hex values'; end if;
      if exists(select 1 from jsonb_array_elements(clean) e where lower(e->>'name')=lower(label)) then
        raise exception 'Status label names must be unique'; end if;
      if exists(select 1 from jsonb_array_elements(clean) e where e->>'id'=id) then
        raise exception 'Status label IDs must be unique'; end if;
      clean := clean || jsonb_build_array(jsonb_build_object(
        'id',id,'name',label,'color',color,'active',active,'description',description,'position',pos));
      pos := pos + 1;
    end loop;
    if not exists(select 1 from jsonb_array_elements(clean) e where coalesce((e->>'active')::boolean,true)) then
      raise exception 'Keep at least one active status label'; end if;
    default_id := nullif(btrim(coalesce(cfg->>'default_label_id','')),'');
    if default_id is null or not exists(select 1 from jsonb_array_elements(clean) e
        where e->>'id'=default_id and coalesce((e->>'active')::boolean,true)) then
      select e->>'id' into default_id from jsonb_array_elements(clean) e
        where coalesce((e->>'active')::boolean,true) limit 1;
    end if;
    return jsonb_build_object('labels',clean,'default_label_id',default_id);

  elsif p_type = 'dropdown' then
    options := cfg->'options';
    -- Revision 144: monday.com starts a Dropdown with no labels and lets the
    -- last one be removed. An explicit empty list is kept; the two starter
    -- options are only filled in when no list is supplied at all.
    if options is null or jsonb_typeof(options) <> 'array' then
      options := jsonb_build_array(
        jsonb_build_object('id','opt_1','label','Option 1','color','#579bfc'),
        jsonb_build_object('id','opt_2','label','Option 2','color','#a25ddc'));
    end if;
    if jsonb_array_length(options) > 50 then raise exception 'A Dropdown column can contain at most 50 options'; end if;
    for x in select value from jsonb_array_elements(options) loop
      if jsonb_typeof(x) = 'string' then
        label := btrim(x#>>'{}');
        id    := 'dd_'||substr(md5(lower(label)),1,20);
        color := palette[(pos % array_length(palette,1))+1];
      elsif jsonb_typeof(x) = 'object' then
        label := btrim(coalesce(x->>'label', x->>'name',''));
        id    := btrim(coalesce(nullif(x->>'id',''), 'dd_'||substr(md5(lower(label)),1,20)));
        color := lower(btrim(coalesce(nullif(x->>'color',''), palette[(pos % array_length(palette,1))+1])));
      else
        raise exception 'Dropdown options must be text or objects';
      end if;
      if char_length(label) not between 1 and 80 then raise exception 'Dropdown options must contain 1-80 characters'; end if;
      if id !~ '^[A-Za-z0-9_:-]{1,96}$' then raise exception 'Dropdown option IDs must contain only letters, numbers, underscore, colon, or hyphen'; end if;
      if color !~ '^#[0-9a-f]{6}$' then raise exception 'Dropdown option colors must use six-digit hex values'; end if;
      if exists(select 1 from jsonb_array_elements(clean) e where lower(e->>'label')=lower(label)) then
        raise exception 'Dropdown options must be unique'; end if;
      if exists(select 1 from jsonb_array_elements(clean) e where e->>'id'=id) then
        raise exception 'Dropdown option IDs must be unique'; end if;
      clean := clean || jsonb_build_array(jsonb_build_object('id',id,'label',label,'color',color,'position',pos));
      pos := pos + 1;
    end loop;
    limit_one := coalesce((cfg->>'limit_one')::boolean,false);
    return jsonb_build_object('options',clean,'limit_one',limit_one);

  elsif p_type = 'number' then
    unit_symbol   := left(btrim(coalesce(cfg#>>'{unit,symbol}', cfg->>'unit_symbol','')),8);
    unit_position := lower(coalesce(nullif(cfg#>>'{unit,position}',''), nullif(cfg->>'unit_position',''),'right'));
    if unit_position not in ('left','right') then unit_position := 'right'; end if;
    decimals := lower(coalesce(nullif(cfg->>'decimals',''),'auto'));
    if decimals not in ('auto','0','1','2','3','4') then decimals := 'auto'; end if;
    separator := lower(coalesce(nullif(cfg->>'separator',''),'comma_period'));
    if separator not in ('comma_period','period_comma','space_comma','space_period','none') then
      separator := 'comma_period'; end if;
    fn := lower(coalesce(nullif(cfg->>'function',''),'sum'));
    if fn not in ('none','sum','average','median','min','max','count') then fn := 'sum'; end if;
    return jsonb_build_object(
      'unit', jsonb_build_object('symbol',unit_symbol,'position',unit_position),
      'decimals', decimals,
      'thousands', coalesce((cfg->>'thousands')::boolean,true),
      'separator', separator,
      'function', fn);

  elsif p_type = 'people' then
    begin max_people := nullif(cfg->>'max','')::integer; exception when others then max_people := null; end;
    if max_people is not null and (max_people < 1 or max_people > 50) then max_people := null; end if;
    return jsonb_build_object('max', max_people);

  elsif p_type = 'date' then
    include_time := coalesce((cfg->>'include_time')::boolean,false);
    first_day := lower(coalesce(nullif(cfg->>'first_day',''),'sunday'));
    if first_day not in ('sunday','monday') then first_day := 'sunday'; end if;
    return jsonb_build_object('include_time',include_time,'first_day',first_day);
  end if;

  return '{}'::jsonb;
end
$function$;

CREATE OR REPLACE FUNCTION public.work_board_validate_column_type(p_board_id uuid, p_column_id uuid, p_value jsonb)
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
      -- Revision 145: until board invitations are in place, any active
      -- employee of the board's workspace can be assigned, as well as anyone
      -- invited to the board.
      if not exists(select 1 from public.work_board_members where board_id = p_board_id and user_id = u)
         and not exists(
           select 1
           from public.work_boards b
           join public.workspace_members m on m.workspace_id = b.workspace_id and m.user_id = u and m.active = true
           join public.profiles p on p.id = u and p.status = 'active'
           where b.id = p_board_id) then
        raise exception 'Assignee must be an active employee of this workspace';
      end if;
      if not exists(select 1 from jsonb_array_elements_text(out_arr) e(value) where e.value = u::text) then
        out_arr := out_arr || jsonb_build_array(u::text);
      end if;
    end loop;
    return out_arr;
  end if;

  ----------------------------------------------------------------- files
  -- Revision 147: a list of private files in the work-board-files bucket.
  -- Each object lives at <board>/<item>/file-<column>-<file id>; the column
  -- may be another column of this board when values were duplicated.
  if c.data_type = 'files' then
    if jsonb_typeof(p_value) <> 'array' then raise exception '% requires a list of files', c.name; end if;
    if jsonb_array_length(p_value) = 0 then
      if c.required then raise exception '% is required', c.name; end if;
      return null;
    end if;
    if jsonb_array_length(p_value) > 50 then raise exception '% holds at most 50 files', c.name; end if;
    for item in select value from jsonb_array_elements(p_value) loop
      if jsonb_typeof(item) <> 'object' then raise exception '% requires valid files', c.name; end if;
      begin u := (item->>'id')::uuid; exception when others then
        raise exception '% requires valid files', c.name; end;
      t := coalesce(item->>'path','');
      if split_part(t,'/',1) <> p_board_id::text
         or split_part(t,'/',2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         or split_part(t,'/',3) !~* ('^file-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-' || u::text || '$')
         or split_part(t,'/',4) <> '' then
        raise exception 'A file in % was not uploaded to this board', c.name;
      end if;
      if not wm_internal.work_board_item_belongs_to_board(split_part(t,'/',2)::uuid, p_board_id)
         or not exists(select 1 from public.work_board_columns oc
                       where oc.board_id = p_board_id and oc.id = substr(split_part(t,'/',3), 6, 36)::uuid) then
        raise exception 'A file in % was not uploaded to this board', c.name;
      end if;
      if not exists(select 1 from storage.objects o where o.bucket_id = 'work-board-files' and o.name = t) then
        raise exception 'A file in % has not finished uploading', c.name;
      end if;
      resolved := btrim(coalesce(item->>'name',''));
      if char_length(resolved) not between 1 and 240 or resolved ~ '[[:cntrl:]]' then
        raise exception 'File names in % must contain 1-240 characters', c.name;
      end if;
      if jsonb_typeof(item->'size') <> 'number' or (item->>'size') !~ '^[0-9]+$'
         or (item->>'size')::bigint > 20971520 then
        raise exception 'Files in % must be 20 MB or smaller', c.name;
      end if;
      if lower(coalesce(item->>'mime','')) !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
         or char_length(item->>'mime') > 160 then
        raise exception 'A file in % has an invalid type', c.name;
      end if;
      begin d := (item->>'uploaded_at')::timestamptz::date; perform (item->>'uploaded_by')::uuid;
      exception when others then raise exception 'A file in % has an invalid upload record', c.name; end;
      if not exists(select 1 from jsonb_array_elements(out_arr) e where e->>'id' = u::text) then
        out_arr := out_arr || jsonb_build_array(jsonb_build_object(
          'id', u::text, 'path', t, 'name', resolved, 'size', (item->>'size')::bigint,
          'mime', lower(item->>'mime'), 'uploaded_at', (item->>'uploaded_at')::timestamptz,
          'uploaded_by', (item->>'uploaded_by')::uuid));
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
$function$;
