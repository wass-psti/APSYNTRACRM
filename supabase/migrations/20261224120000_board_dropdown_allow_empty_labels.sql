-- Revision 144: monday.com parity for the Essential columns.
-- A Dropdown column may hold zero labels: a new Dropdown starts empty and
-- labels are created from the cell ("Create as a new label"), as in
-- monday.com. Only the dropdown branch changes; it is copied from the live
-- definition of public.work_board_normalize_column_shape (2026-12-24) so every
-- other column type normalizes exactly as before.
--
-- Safe to re-run (CREATE OR REPLACE, no data rewrite). Existing columns keep
-- their stored options; no cell value is touched. The value validator already
-- rejects any dropdown id that is not among the column's options, so an empty
-- list simply means no value can be chosen until a label is created.
--
-- Rollback: re-apply 20261223230000_board_column_validation_and_timeline_config.sql's
-- definition of this function.

CREATE OR REPLACE FUNCTION public.work_board_normalize_column_shape(p_type text, p_config jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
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
  if p_type not in ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline') then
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
