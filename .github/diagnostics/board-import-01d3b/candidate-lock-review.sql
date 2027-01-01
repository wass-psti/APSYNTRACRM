-- CP-BOARD-IMPORT-PARITY-01D.3B candidate only; do not apply to production.
BEGIN;
DO $guard$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure) IS DISTINCT FROM 'bf41271e7874c5e0e4b4e3d5366c45ee' THEN RAISE EXCEPTION 'Unexpected wm_import_board_wizard_atomic source before attachment receipt extension'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.wm_import_board_wizard_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := auth.uid();
  b public.work_boards%rowtype;
  target_group uuid;
  gp jsonb;
  match_policy jsonb;
  board_match boolean:=false;
  unchanged_value jsonb;
  unchanged_system_key text;
  unchanged_item_id uuid;
  behavior text;
  match_column_id text;
  match_source text;
  match_target uuid;
  match_type text;
  match_system_key text;
  match_value text;
  current_key text;
  known_keys text[] := array[]::text[];
  mapping jsonb;
  definition jsonb;
  record_row jsonb;
  mappings jsonb;
  new_columns jsonb;
  row_values jsonb;
  map_by_source jsonb := '{}'::jsonb;
  columns_by_source jsonb := '{}'::jsonb;
  source_name text;
  source_column_id uuid;
  source_column_type text;
  new_name text;
  new_type text;
  created_column uuid;
  item_name text;
  item_id uuid;
  version_expected timestamptz;
  matches_found integer;
  position_new integer;
  item_mapping_count integer := 0;
  created_items integer := 0;
  attachment_item_ids uuid[] := ARRAY[]::uuid[];
  updated_items integer := 0;
  skipped_items integer := 0;
  created_columns integer := 0;
  created_groups integer := 0;
  row_count integer;
  column_count integer;
  mapped_value jsonb;
  col_name text;
  column_options jsonb;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if coalesce(jsonb_typeof(p_payload),'') <> 'object' or p_payload->>'contract' is distinct from 'm143-v1' then
    raise exception 'Unsupported wizard import contract' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(p_payload->'mappings'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'rows'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'newColumns'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'group'),'') <> 'object'
     or coalesce(jsonb_typeof(p_payload->'matches'),'') <> 'object' then
    raise exception 'Wizard import requires mappings, rows, group, columns and matching policy' using errcode = '22023';
  end if;
  row_count := jsonb_array_length(p_payload->'rows');
  if row_count not between 1 and 5000 then raise exception 'Wizard import must contain 1-5000 rows' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'mappings') not between 1 and 31 then
    raise exception 'Wizard mapping count must be 1-31' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload->'newColumns') > 30 then raise exception 'Too many new columns' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'newColumns')>0 then
    if not private.wm_board_config_session_active()
       or not public.work_board_access(p_board_id,'manage') then
      raise exception 'Board manage permission required for wizard-created columns'
        using errcode='42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text, 0));
  select * into b from public.work_boards where id=p_board_id for update;
  if b.id is null or b.status <> 'active' or not public.work_board_access(p_board_id,'edit') then
    raise exception 'Active Board edit access is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Board changed after preview; refresh and review before retry' using errcode = 'PT409';
  end if;
  perform 1 from public.work_board_groups where board_id=p_board_id for update;
  perform 1 from public.work_board_columns where board_id=p_board_id for update;
  perform 1 from public.work_board_items where board_id=p_board_id and archived_at is null for update;
  perform 1 from public.work_board_item_values v
    join public.work_board_items i on i.id=v.item_id
    where i.board_id=p_board_id and i.archived_at is null for update of v;
  perform 1 from public.work_board_members where board_id=p_board_id for share;

  -- Import writes are coalesced into one board invalidation below.
  perform pg_catalog.set_config('apsyntra.realtime_suppress', 'on', true);

  gp := p_payload->'group';
  if gp->>'action' = 'existing' then
    begin target_group := (gp->>'groupId')::uuid;
    exception when others then raise exception 'Invalid destination Group ID' using errcode = '22023'; end;
    if not exists (select 1 from public.work_board_groups where id=target_group and board_id=p_board_id) then
      raise exception 'Destination Group no longer belongs to this Board' using errcode = '23503';
    end if;
  elsif gp->>'action' = 'create' then
    new_name := btrim(coalesce(gp->>'name',''));
    if char_length(new_name) not between 1 and 120 then raise exception 'New Group name length is invalid' using errcode = '22023'; end if;
    if exists (select 1 from public.work_board_groups where board_id=p_board_id and lower(btrim(title))=lower(new_name)) then
      raise exception 'Group name now collides with an existing Group' using errcode = 'PT409';
    end if;
    target_group := public.wm_add_board_group(p_board_id,new_name);
    created_groups := 1;
  else
    raise exception 'Unsupported Group action' using errcode = '22023';
  end if;

  select count(*) into column_count from public.work_board_columns where board_id=p_board_id;
  if column_count + jsonb_array_length(p_payload->'newColumns') > 30 then
    raise exception 'The Board supports at most 30 columns' using errcode = '54000';
  end if;
  -- Source headers and destination targets are unique in this transaction.
  mappings := p_payload->'mappings';
  for mapping in select value from jsonb_array_elements(mappings) loop
    if coalesce(jsonb_typeof(mapping),'') <> 'object' then raise exception 'Invalid mapping object' using errcode = '22023'; end if;
    source_name := btrim(coalesce(mapping->>'source',''));
    if source_name='' or char_length(source_name)>240 or map_by_source ? source_name then
      raise exception 'Missing or repeated source header' using errcode = '22023';
    end if;
    if coalesce(mapping->>'action','') not in ('item','skip','existing','create') then
      raise exception 'Unsupported mapping action' using errcode = '22023';
    end if;
    if mapping->>'action' = 'item' then item_mapping_count := item_mapping_count + 1; end if;
    map_by_source := map_by_source || jsonb_build_object(source_name,mapping);
  end loop;
  if item_mapping_count<>1 then raise exception 'Map exactly one primary Item column' using errcode = '22023'; end if;

  new_columns := p_payload->'newColumns';
  for definition in select value from jsonb_array_elements(new_columns) loop
    if coalesce(jsonb_typeof(definition),'')<>'object' then raise exception 'Invalid new column definition' using errcode = '22023'; end if;
    source_name := btrim(coalesce(definition->>'source',''));
    new_name := btrim(coalesce(definition->>'name',''));
    new_type := definition->>'type';
    if char_length(new_name) not between 1 and 80 or source_name='' or columns_by_source ? source_name
       or coalesce(map_by_source->source_name->>'action','') <> 'create'
       or coalesce(map_by_source->source_name->>'name','') <> new_name
       or coalesce(map_by_source->source_name->>'columnType','') <> new_type then
      raise exception 'New column definition is inconsistent with the reviewed mapping' using errcode = '22023';
    end if;
    if coalesce(new_type,'') not in ('text','long_text','number','date','people','checkbox','timeline','email','url') then
      raise exception 'New choice/status columns require explicit configured option approval' using errcode = '22023';
    end if;
    if exists(select 1 from public.work_board_columns where board_id=p_board_id and lower(name)=lower(new_name)) then
      raise exception 'A proposed column name now conflicts' using errcode = 'PT409';
    end if;
    if coalesce(definition->'config','{}'::jsonb)<>'{}'::jsonb then
      raise exception 'Custom column configuration is not supported by contract m143-v1' using errcode = '22023';
    end if;
    created_column := public.wm_add_board_column(p_board_id,new_name,new_type,'{}'::jsonb);
    columns_by_source := columns_by_source || jsonb_build_object(source_name,created_column::text);
    created_columns := created_columns + 1;
  end loop;

  for mapping in select value from jsonb_array_elements(mappings) loop
    source_name := mapping->>'source';
    if mapping->>'action'='create' and not (columns_by_source ? source_name) then
      raise exception 'New column mapping lacks a column definition' using errcode = '22023';
    end if;
    if mapping->>'action'='existing' then
      begin source_column_id := (mapping->>'columnId')::uuid;
      exception when others then raise exception 'Invalid existing column identifier' using errcode = '22023'; end;
      select name, data_type into col_name, source_column_type
        from public.work_board_columns where id=source_column_id and board_id=p_board_id and system_key is distinct from 'title';
      if col_name is null then raise exception 'Existing destination column is not available' using errcode = '23503'; end if;
      if exists(select 1 from jsonb_each_text(columns_by_source) x where x.value=source_column_id::text) then
        raise exception 'Two source headers target one destination column' using errcode = '22023';
      end if;
      columns_by_source := columns_by_source || jsonb_build_object(source_name,source_column_id::text);
    end if;
  end loop;

  match_policy := p_payload->'matches';
  if coalesce(match_policy->>'scope','group') not in ('group','board') then
    raise exception 'Unsupported import matching scope' using errcode='22023';
  end if;
  board_match := coalesce(match_policy->>'scope','group')='board';
  behavior := match_policy->>'behavior';
  if coalesce(behavior,'') not in ('add-new','skip','update') then raise exception 'Unknown match policy' using errcode = '22023'; end if;
  match_column_id := match_policy->>'matchColumnId';
  if behavior <> 'add-new' then
    if coalesce(match_column_id,'')='' then raise exception 'Matching column is required' using errcode = '22023'; end if;
    if not board_match and gp->>'action'='create' and behavior='update' then raise exception 'Cannot update against a newly created Group' using errcode = '22023'; end if;
    if match_column_id<>'item' then
      begin match_target:=match_column_id::uuid;
      exception when others then raise exception 'Invalid match column identifier' using errcode = '22023'; end;
      select data_type,system_key into match_type,match_system_key
        from public.work_board_columns where id=match_target and board_id=p_board_id;
      if match_type not in ('text','email','url','dropdown','status')
         and not (board_match and match_type in ('number','phone')) then
        raise exception 'Matching currently supports Item, Text, Email, URL, Dropdown or Status only' using errcode = '22023';
      end if;
      select x.key into match_source from jsonb_each(columns_by_source) x where x.value#>>'{}'=match_target::text;
      if match_source is null then raise exception 'Match column must be included in the mapped import' using errcode = '22023'; end if;
    else
      select value->>'source' into match_source from jsonb_each(map_by_source) x(key,value) where value->>'action'='item';
    end if;
  end if;

  for record_row in select value from jsonb_array_elements(p_payload->'rows') loop
    if coalesce(jsonb_typeof(record_row),'')<>'object' or coalesce(jsonb_typeof(record_row->'values'),'')<>'object' then
      raise exception 'Invalid import row payload' using errcode='22023';
    end if;
    item_name := btrim(coalesce(record_row->>'title',''));
    if char_length(item_name) not between 1 and 240 then raise exception 'Imported Item name is invalid' using errcode='22023'; end if;
    row_values := record_row->'values';
    for source_name in select jsonb_object_keys(row_values) loop
      if not (columns_by_source ? source_name) then
        raise exception 'Imported values contain an unmapped column' using errcode='22023';
      end if;
    end loop;
    item_id := null;
    if behavior <> 'add-new' then
      if match_column_id = 'item' then match_value := lower(btrim(item_name));
      else match_value := lower(btrim(coalesce(row_values->match_source #>> '{}',''))); end if;
      if board_match and match_type='number' then
        if pg_catalog.jsonb_typeof(row_values->match_source) is distinct from 'number' then
          raise exception 'Numeric matching requires a numeric value' using errcode='22023';
        end if;
        match_value:=pg_catalog.trim_scale((row_values->>match_source)::numeric)::text;
      end if;
      if match_value is null or match_value='' then raise exception 'Matching value must not be empty' using errcode='22023'; end if;
      if match_value = any(known_keys) then raise exception 'Ambiguous repeated source match value' using errcode='PT409'; end if;
      known_keys := array_append(known_keys,match_value);
      if match_column_id='item' then
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(i.title))=match_value;
      elsif match_system_key='status' then
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(coalesce(i.status,'')))=match_value;
      else
        select count(*),min(i.id::text)::uuid into matches_found,item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);
      end if;
      if matches_found>1 then raise exception 'Match is ambiguous in target Group' using errcode='PT409'; end if;
      if board_match and (
        not (record_row ? 'expected_item_id') or
        (record_row->>'expected_item_id') is distinct from item_id::text
      ) then
        raise exception 'Matching Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if (behavior='skip' and matches_found=1) or (not board_match and behavior='update' and matches_found=0) then
        skipped_items := skipped_items+1;
        continue;
      end if;
    end if;

    if behavior='update' and (not board_match or item_id is not null) then
      if item_id is null then raise exception 'Expected a unique matching Item' using errcode='PT409'; end if;
      if nullif(record_row->>'expected_item_updated_at','') is null then
        raise exception 'Update requires the current Item version from reviewed preview' using errcode='PT409';
      end if;
      begin version_expected := (record_row->>'expected_item_updated_at')::timestamptz;
      exception when others then raise exception 'Invalid expected Item version' using errcode='22023'; end;
      if not exists(select 1 from public.work_board_items
         where id=item_id and board_id=p_board_id and updated_at=version_expected and archived_at is null) then
        raise exception 'An Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if board_match and record_row->>'expected_unchanged'='true' then
        unchanged_item_id:=item_id;
        if not exists(select 1 from public.work_board_items i where i.id=unchanged_item_id and i.title=item_name) then
          raise exception 'Unchanged Item title differs from preview' using errcode='PT409';
        end if;
        for source_name in select jsonb_object_keys(row_values) loop
          source_column_id := (columns_by_source->>source_name)::uuid;
          select c.system_key into unchanged_system_key from public.work_board_columns c
           where c.id=source_column_id and c.board_id=p_board_id;
          mapped_value:=row_values->source_name;
          if pg_catalog.jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
            mapped_value:=pg_catalog.to_jsonb(mapped_value->>'__aps_extended_ref_v1');
          end if;
          if unchanged_system_key='status' then
            select pg_catalog.to_jsonb(i.status) into unchanged_value from public.work_board_items i where i.id=unchanged_item_id;
          else
            select v.value into unchanged_value from public.work_board_item_values v
             where v.item_id=unchanged_item_id and v.column_id=source_column_id;
            if false then
              select coalesce((select pg_catalog.to_jsonb(r.content) from public.work_board_import_extended_refs r
                       where r.board_id=p_board_id and r.item_id=unchanged_item_id and r.column_id=source_column_id),unchanged_value)
               into unchanged_value;
            end if;
          end if;
          if coalesce(unchanged_value,'null'::jsonb) is distinct from coalesce(mapped_value,'null'::jsonb) then
            raise exception 'Unchanged Item cell differs from preview' using errcode='PT409';
          end if;
        end loop;
        skipped_items:=skipped_items+1;
        continue;
      end if;
      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=(select matched.group_id from public.work_board_items matched where matched.id=item_id) and archived_at is null
        and id<>item_id and lower(btrim(title))=lower(btrim(item_name))) then
        raise exception 'Update would collide with an existing Item title' using errcode='PT409';
      end if;
      update public.work_board_items
         set title=item_name,updated_by=actor,updated_at=clock_timestamp()
       where id=item_id;
      updated_items := updated_items+1;
    else
      select coalesce(max(position),-1)+1 into position_new from public.work_board_items
        where board_id=p_board_id and group_id=target_group and archived_at is null;
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into item_id;
      created_items := created_items+1;
      IF p_payload ? 'attachmentRowStart' THEN
        attachment_item_ids:=array_append(attachment_item_ids,item_id);
      END IF;
    end if;
    -- Empty imported cells preserve existing values on update (non-destructive).
    for mapping in select value from jsonb_array_elements(mappings) loop
      source_name := mapping->>'source';
      if mapping->>'action' not in ('existing','create') then continue; end if;
      mapped_value := row_values->source_name;
      -- Missing keys are blanks. Only explicit JSON null in the board-wide
      -- contract means clear, through the unchanged authoritative validator.
      if mapped_value is null or (not board_match and mapped_value='null'::jsonb) then continue; end if;
      if mapped_value='null'::jsonb then mapped_value:=NULL; end if;
      source_column_id := (columns_by_source->>source_name)::uuid;
      perform public.wm_set_board_cell(item_id,source_column_id,mapped_value);
    end loop;
  end loop;

  update public.work_boards set updated_at=clock_timestamp(),updated_by=actor where id=p_board_id;
  perform public.work_board_log(p_board_id,'items.imported.wizard','Wizard import committed','board',p_board_id::text,
    jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'columns_created',created_columns,'groups_created',created_groups));
  if created_items + updated_items + created_columns + created_groups > 0 then
    perform realtime.send(
      pg_catalog.jsonb_build_object(
        'board_id', p_board_id,
        'entity', 'board',
        'entity_id', p_board_id::text,
        'item_id', null,
        'action', 'BULK_IMPORT',
        'actor_id', actor,
        'occurred_at', clock_timestamp(),
        'change_count', created_items + updated_items + created_columns + created_groups
      ),
      'board-change',
      'board:' || p_board_id::text,
      true
    );
  end if;

  return jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'rejected',0,
    'affected',created_items+updated_items,'columnsCreated',created_columns,'groupsCreated',created_groups)
    || CASE WHEN p_payload ? 'attachmentRowStart' AND behavior='add-new'
      THEN jsonb_build_object('createdItemIds',to_jsonb(attachment_item_ids),'attachmentRowStart',p_payload->'attachmentRowStart')
      ELSE '{}'::jsonb END;
end $function$;
DO $guard$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)'::regprocedure) IS DISTINCT FROM '4257a3738814ea5dd824dde13765224d' THEN RAISE EXCEPTION 'Unexpected wm_import_board_wizard_extended_atomic source before attachment receipt extension'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := auth.uid();
  b public.work_boards%rowtype;
  target_group uuid;
  gp jsonb;
  match_policy jsonb;
  board_match boolean:=false;
  unchanged_value jsonb;
  unchanged_system_key text;
  unchanged_item_id uuid;
  behavior text;
  match_column_id text;
  match_source text;
  match_target uuid;
  match_type text;
  match_system_key text;
  match_value text;
  current_key text;
  known_keys text[] := array[]::text[];
  mapping jsonb;
  definition jsonb;
  record_row jsonb;
  mappings jsonb;
  new_columns jsonb;
  row_values jsonb;
  map_by_source jsonb := '{}'::jsonb;
  columns_by_source jsonb := '{}'::jsonb;
  column_meta_by_source jsonb := '{}'::jsonb;
  column_meta jsonb;
  source_column_system_key text;
  source_column_key text;
  source_name text;
  source_column_id uuid;
  source_column_type text;
  new_name text;
  new_type text;
  created_column uuid;
  item_name text;
  v_import_item_id uuid;
  version_expected timestamptz;
  matches_found integer;
  position_new integer;
  item_mapping_count integer := 0;
  created_items integer := 0;
  attachment_item_ids uuid[] := ARRAY[]::uuid[];
  updated_items integer := 0;
  skipped_items integer := 0;
  created_columns integer := 0;
  created_groups integer := 0;
  row_count integer;
  column_count integer;
  mapped_value jsonb;
  col_name text;
  column_options jsonb;
  extended_text text;
  extended_type text;
  extended_limit integer;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
  if actor is null or not private.wm_board_config_session_active() then
    raise exception 'Active signed board session required' using errcode = '42501';
  end if;
  if coalesce(jsonb_typeof(p_payload),'') <> 'object' or p_payload->>'contract' is distinct from 'm143-v2' then
    raise exception 'Unsupported wizard import contract' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(p_payload->'mappings'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'rows'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'newColumns'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'group'),'') <> 'object'
     or coalesce(jsonb_typeof(p_payload->'matches'),'') <> 'object' then
    raise exception 'Wizard import requires mappings, rows, group, columns and matching policy' using errcode = '22023';
  end if;
  row_count := jsonb_array_length(p_payload->'rows');
  if row_count not between 1 and 5000 then raise exception 'Wizard import must contain 1-5000 rows' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'mappings') not between 1 and 31 then
    raise exception 'Wizard mapping count must be 1-31' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload->'newColumns') > 30 then raise exception 'Too many new columns' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'newColumns')>0 then
    if not private.wm_board_config_session_active()
       or not public.work_board_access(p_board_id,'manage') then
      raise exception 'Board manage permission required for wizard-created columns'
        using errcode='42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text, 0));
  select * into b from public.work_boards where id=p_board_id for update;
  if b.id is null or b.status <> 'active' or not public.work_board_access(p_board_id,'edit') then
    raise exception 'Active Board edit access is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Board changed after preview; refresh and review before retry' using errcode = 'PT409';
  end if;
  perform 1 from public.work_board_groups where board_id=p_board_id for update;
  perform 1 from public.work_board_columns where board_id=p_board_id for update;
  perform 1 from public.work_board_items where board_id=p_board_id and archived_at is null for update;
  perform 1 from public.work_board_item_values v
    join public.work_board_items i on i.id=v.item_id
    where i.board_id=p_board_id and i.archived_at is null for update of v;
  perform 1 from public.work_board_members where board_id=p_board_id for share;

  -- Import writes are coalesced into one board invalidation below.
  perform pg_catalog.set_config('apsyntra.realtime_suppress', 'on', true);

  gp := p_payload->'group';
  if gp->>'action' = 'existing' then
    begin target_group := (gp->>'groupId')::uuid;
    exception when others then raise exception 'Invalid destination Group ID' using errcode = '22023'; end;
    if not exists (select 1 from public.work_board_groups where id=target_group and board_id=p_board_id) then
      raise exception 'Destination Group no longer belongs to this Board' using errcode = '23503';
    end if;
  elsif gp->>'action' = 'create' then
    new_name := btrim(coalesce(gp->>'name',''));
    if char_length(new_name) not between 1 and 120 then raise exception 'New Group name length is invalid' using errcode = '22023'; end if;
    if exists (select 1 from public.work_board_groups where board_id=p_board_id and lower(btrim(title))=lower(new_name)) then
      raise exception 'Group name now collides with an existing Group' using errcode = 'PT409';
    end if;
    target_group := public.wm_add_board_group(p_board_id,new_name);
    created_groups := 1;
  else
    raise exception 'Unsupported Group action' using errcode = '22023';
  end if;

  select count(*) into column_count from public.work_board_columns where board_id=p_board_id;
  if column_count + jsonb_array_length(p_payload->'newColumns') > 30 then
    raise exception 'The Board supports at most 30 columns' using errcode = '54000';
  end if;
  -- Source headers and destination targets are unique in this transaction.
  mappings := p_payload->'mappings';
  for mapping in select value from jsonb_array_elements(mappings) loop
    if coalesce(jsonb_typeof(mapping),'') <> 'object' then raise exception 'Invalid mapping object' using errcode = '22023'; end if;
    source_name := btrim(coalesce(mapping->>'source',''));
    if source_name='' or char_length(source_name)>240 or map_by_source ? source_name then
      raise exception 'Missing or repeated source header' using errcode = '22023';
    end if;
    if coalesce(mapping->>'action','') not in ('item','skip','existing','create') then
      raise exception 'Unsupported mapping action' using errcode = '22023';
    end if;
    if mapping->>'action' = 'item' then item_mapping_count := item_mapping_count + 1; end if;
    map_by_source := map_by_source || jsonb_build_object(source_name,mapping);
  end loop;
  if item_mapping_count<>1 then raise exception 'Map exactly one primary Item column' using errcode = '22023'; end if;

  new_columns := p_payload->'newColumns';
  for definition in select value from jsonb_array_elements(new_columns) loop
    if coalesce(jsonb_typeof(definition),'')<>'object' then raise exception 'Invalid new column definition' using errcode = '22023'; end if;
    source_name := btrim(coalesce(definition->>'source',''));
    new_name := btrim(coalesce(definition->>'name',''));
    new_type := definition->>'type';
    if char_length(new_name) not between 1 and 80 or source_name='' or columns_by_source ? source_name
       or coalesce(map_by_source->source_name->>'action','') <> 'create'
       or coalesce(map_by_source->source_name->>'name','') <> new_name
       or coalesce(map_by_source->source_name->>'columnType','') <> new_type then
      raise exception 'New column definition is inconsistent with the reviewed mapping' using errcode = '22023';
    end if;
    if coalesce(new_type,'') not in ('text','long_text','number','date','people','checkbox','timeline','email','url') then
      raise exception 'New choice/status columns require explicit configured option approval' using errcode = '22023';
    end if;
    if exists(select 1 from public.work_board_columns where board_id=p_board_id and lower(name)=lower(new_name)) then
      raise exception 'A proposed column name now conflicts' using errcode = 'PT409';
    end if;
    if coalesce(definition->'config','{}'::jsonb)<>'{}'::jsonb then
      raise exception 'Custom column configuration is not supported by contract m143-v1' using errcode = '22023';
    end if;
    created_column := public.wm_add_board_column(p_board_id,new_name,new_type,'{}'::jsonb);
    select c.name, c.data_type, c.system_key, c.column_key
      into col_name, source_column_type, source_column_system_key, source_column_key
      from public.work_board_columns c
     where c.id=created_column and c.board_id=p_board_id;
    if col_name is null then
      raise exception 'Created import column could not be re-read' using errcode = '23503';
    end if;
    columns_by_source := columns_by_source || jsonb_build_object(source_name,created_column::text);
    column_meta_by_source := column_meta_by_source || jsonb_build_object(source_name,
      jsonb_build_object('id',created_column,'name',col_name,'data_type',source_column_type,
        'system_key',source_column_system_key,'column_key',source_column_key));
    created_columns := created_columns + 1;
  end loop;

  for mapping in select value from jsonb_array_elements(mappings) loop
    source_name := mapping->>'source';
    if mapping->>'action'='create' and not (columns_by_source ? source_name) then
      raise exception 'New column mapping lacks a column definition' using errcode = '22023';
    end if;
    if mapping->>'action'='existing' then
      begin source_column_id := (mapping->>'columnId')::uuid;
      exception when others then raise exception 'Invalid existing column identifier' using errcode = '22023'; end;
      select c.name, c.data_type, c.system_key, c.column_key
        into col_name, source_column_type, source_column_system_key, source_column_key
        from public.work_board_columns c
       where c.id=source_column_id and c.board_id=p_board_id and c.system_key is distinct from 'title';
      if col_name is null then raise exception 'Existing destination column is not available' using errcode = '23503'; end if;
      if exists(select 1 from jsonb_each_text(columns_by_source) x where x.value=source_column_id::text) then
        raise exception 'Two source headers target one destination column' using errcode = '22023';
      end if;
      columns_by_source := columns_by_source || jsonb_build_object(source_name,source_column_id::text);
      column_meta_by_source := column_meta_by_source || jsonb_build_object(source_name,
        jsonb_build_object('id',source_column_id,'name',col_name,'data_type',source_column_type,
          'system_key',source_column_system_key,'column_key',source_column_key));
    end if;
  end loop;

  match_policy := p_payload->'matches';
  if coalesce(match_policy->>'scope','group') not in ('group','board') then
    raise exception 'Unsupported import matching scope' using errcode='22023';
  end if;
  board_match := coalesce(match_policy->>'scope','group')='board';
  behavior := match_policy->>'behavior';
  if coalesce(behavior,'') not in ('add-new','skip','update') then raise exception 'Unknown match policy' using errcode = '22023'; end if;
  match_column_id := match_policy->>'matchColumnId';
  if behavior <> 'add-new' then
    if coalesce(match_column_id,'')='' then raise exception 'Matching column is required' using errcode = '22023'; end if;
    if not board_match and gp->>'action'='create' and behavior='update' then raise exception 'Cannot update against a newly created Group' using errcode = '22023'; end if;
    if match_column_id<>'item' then
      begin match_target:=match_column_id::uuid;
      exception when others then raise exception 'Invalid match column identifier' using errcode = '22023'; end;
      select data_type,system_key into match_type,match_system_key
        from public.work_board_columns where id=match_target and board_id=p_board_id;
      if match_type not in ('text','email','url','dropdown','status')
         and not (board_match and match_type in ('number','phone')) then
        raise exception 'Matching currently supports Item, Text, Email, URL, Dropdown or Status only' using errcode = '22023';
      end if;
      select x.key into match_source from jsonb_each(columns_by_source) x where x.value#>>'{}'=match_target::text;
      if match_source is null then raise exception 'Match column must be included in the mapped import' using errcode = '22023'; end if;
    else
      select value->>'source' into match_source from jsonb_each(map_by_source) x(key,value) where value->>'action'='item';
    end if;
  end if;

  if behavior <> 'update' then
    select coalesce(max(position),-1)+1 into position_new
      from public.work_board_items
      where board_id=p_board_id and group_id=target_group and archived_at is null;
  end if;

  for record_row in select value from jsonb_array_elements(p_payload->'rows') loop
    if coalesce(jsonb_typeof(record_row),'')<>'object' or coalesce(jsonb_typeof(record_row->'values'),'')<>'object' then
      raise exception 'Invalid import row payload' using errcode='22023';
    end if;
    item_name := btrim(coalesce(record_row->>'title',''));
    if char_length(item_name) not between 1 and 240 then raise exception 'Imported Item name is invalid' using errcode='22023'; end if;
    row_values := record_row->'values';
    for source_name in select jsonb_object_keys(row_values) loop
      if not (columns_by_source ? source_name) then
        raise exception 'Imported values contain an unmapped column' using errcode='22023';
      end if;
    end loop;
    v_import_item_id := null;
    if behavior <> 'add-new' then
      if match_column_id = 'item' then match_value := lower(btrim(item_name));
      else match_value := lower(btrim(coalesce(row_values->match_source #>> '{}',''))); end if;
      if board_match and match_type='number' then
        if pg_catalog.jsonb_typeof(row_values->match_source) is distinct from 'number' then
          raise exception 'Numeric matching requires a numeric value' using errcode='22023';
        end if;
        match_value:=pg_catalog.trim_scale((row_values->>match_source)::numeric)::text;
      end if;
      if match_value is null or match_value='' then raise exception 'Matching value must not be empty' using errcode='22023'; end if;
      if match_value = any(known_keys) then raise exception 'Ambiguous repeated source match value' using errcode='PT409'; end if;
      known_keys := array_append(known_keys,match_value);
      if match_column_id='item' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(i.title))=match_value;
      elsif match_system_key='status' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and lower(btrim(coalesce(i.status,'')))=match_value;
      else
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null
            and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);
      end if;
      if matches_found>1 then raise exception 'Match is ambiguous in target Group' using errcode='PT409'; end if;
      if board_match and (
        not (record_row ? 'expected_item_id') or
        (record_row->>'expected_item_id') is distinct from v_import_item_id::text
      ) then
        raise exception 'Matching Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if (behavior='skip' and matches_found=1) or (not board_match and behavior='update' and matches_found=0) then
        skipped_items := skipped_items+1;
        continue;
      end if;
    end if;

    if behavior='update' and (not board_match or v_import_item_id is not null) then
      if v_import_item_id is null then raise exception 'Expected a unique matching Item' using errcode='PT409'; end if;
      if nullif(record_row->>'expected_item_updated_at','') is null then
        raise exception 'Update requires the current Item version from reviewed preview' using errcode='PT409';
      end if;
      begin version_expected := (record_row->>'expected_item_updated_at')::timestamptz;
      exception when others then raise exception 'Invalid expected Item version' using errcode='22023'; end;
      if not exists(select 1 from public.work_board_items
         where id=v_import_item_id and board_id=p_board_id and updated_at=version_expected and archived_at is null) then
        raise exception 'An Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if board_match and record_row->>'expected_unchanged'='true' then
        unchanged_item_id:=v_import_item_id;
        if not exists(select 1 from public.work_board_items i where i.id=unchanged_item_id and i.title=item_name) then
          raise exception 'Unchanged Item title differs from preview' using errcode='PT409';
        end if;
        for source_name in select jsonb_object_keys(row_values) loop
          source_column_id := (columns_by_source->>source_name)::uuid;
          select c.system_key into unchanged_system_key from public.work_board_columns c
           where c.id=source_column_id and c.board_id=p_board_id;
          mapped_value:=row_values->source_name;
          if pg_catalog.jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
            mapped_value:=pg_catalog.to_jsonb(mapped_value->>'__aps_extended_ref_v1');
          end if;
          if unchanged_system_key='status' then
            select pg_catalog.to_jsonb(i.status) into unchanged_value from public.work_board_items i where i.id=unchanged_item_id;
          else
            select v.value into unchanged_value from public.work_board_item_values v
             where v.item_id=unchanged_item_id and v.column_id=source_column_id;
            if true then
              select coalesce((select pg_catalog.to_jsonb(r.content) from public.work_board_import_extended_refs r
                       where r.board_id=p_board_id and r.item_id=unchanged_item_id and r.column_id=source_column_id),unchanged_value)
               into unchanged_value;
            end if;
          end if;
          if coalesce(unchanged_value,'null'::jsonb) is distinct from coalesce(mapped_value,'null'::jsonb) then
            raise exception 'Unchanged Item cell differs from preview' using errcode='PT409';
          end if;
        end loop;
        skipped_items:=skipped_items+1;
        continue;
      end if;
      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=(select matched.group_id from public.work_board_items matched where matched.id=v_import_item_id) and archived_at is null
        and id<>v_import_item_id and lower(btrim(title))=lower(btrim(item_name))) then
        raise exception 'Update would collide with an existing Item title' using errcode='PT409';
      end if;
      update public.work_board_items
         set title=item_name,updated_by=actor,updated_at=clock_timestamp()
       where id=v_import_item_id;
      updated_items := updated_items+1;
    else
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into v_import_item_id;
      position_new := position_new + 1;
      created_items := created_items+1;
      IF p_payload ? 'attachmentRowStart' THEN
        attachment_item_ids:=array_append(attachment_item_ids,v_import_item_id);
      END IF;
    end if;
    -- Empty imported cells preserve existing values on update (non-destructive).
    for mapping in select value from jsonb_array_elements(mappings) loop
      source_name := mapping->>'source';
      if mapping->>'action' not in ('existing','create') then continue; end if;
      mapped_value := row_values->source_name;
      -- Missing keys are blanks. Only explicit JSON null in the board-wide
      -- contract means clear, through the unchanged authoritative validator.
      if mapped_value is null or (not board_match and mapped_value='null'::jsonb) then continue; end if;
      if mapped_value='null'::jsonb then mapped_value:=NULL; end if;
      source_column_id := (columns_by_source->>source_name)::uuid;
      column_meta := column_meta_by_source->source_name;
      if coalesce(jsonb_typeof(column_meta),'') <> 'object'
         or column_meta->>'id' is distinct from source_column_id::text
         or column_meta->>'name' is null
         or column_meta->>'data_type' is null then
        raise exception 'Import destination column metadata is unavailable' using errcode = '23503';
      end if;
      if jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
        extended_text := mapped_value->>'__aps_extended_ref_v1';
        if column_meta->>'system_key' is not null then
          raise exception 'Extended references require a custom column' using errcode = '22023';
        end if;
        extended_type := column_meta->>'data_type';
        if extended_type not in ('text','long_text','url') or
           jsonb_typeof(mapped_value->'__aps_extended_ref_v1')<>'string' or
           char_length(extended_text)>131072 or char_length(extended_text)<1 then
          raise exception 'Invalid extended reference value or destination type'
            using errcode='22023';
        end if;
        extended_limit:=case extended_type when 'text' then 1000
          when 'url' then 2000 else 5000 end;
        if char_length(extended_text)<=extended_limit then
          raise exception 'Extended reference marker is unnecessary for this value'
            using errcode='22023';
        end if;
        if extended_type='url' and extended_text !~* '^https?://[^[:space:]]+$' then
          raise exception 'Extended URL requires a valid HTTP(S) reference'
            using errcode='22023';
        end if;
        delete from public.work_board_item_values v
          where v.item_id=v_import_item_id and v.column_id=source_column_id;
        insert into public.work_board_import_extended_refs(
          board_id,item_id,column_id,content,updated_by)
        values (p_board_id,v_import_item_id,source_column_id,extended_text,actor)
        on conflict(item_id,column_id) do update set
          content=excluded.content,updated_by=excluded.updated_by,
          updated_at=clock_timestamp();
      else
        delete from public.work_board_import_extended_refs r
          where r.item_id=v_import_item_id and r.column_id=source_column_id;
        perform private.wm_import_set_board_cell_cached(p_board_id,v_import_item_id,source_column_id,mapped_value,column_meta->>'system_key',column_meta->>'name',column_meta->>'column_key');
      end if;
    end loop;
  end loop;

  update public.work_boards set updated_at=clock_timestamp(),updated_by=actor where id=p_board_id;
  perform public.work_board_log(p_board_id,'items.imported.wizard','Wizard import committed','board',p_board_id::text,
    jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'columns_created',created_columns,'groups_created',created_groups));
  if created_items + updated_items + created_columns + created_groups > 0 then
    perform realtime.send(
      pg_catalog.jsonb_build_object(
        'board_id', p_board_id,
        'entity', 'board',
        'entity_id', p_board_id::text,
        'item_id', null,
        'action', 'BULK_IMPORT',
        'actor_id', actor,
        'occurred_at', clock_timestamp(),
        'change_count', created_items + updated_items + created_columns + created_groups
      ),
      'board-change',
      'board:' || p_board_id::text,
      true
    );
  end if;

  return jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'rejected',0,
    'affected',created_items+updated_items,'columnsCreated',created_columns,'groupsCreated',created_groups)
    || CASE WHEN p_payload ? 'attachmentRowStart' AND behavior='add-new'
      THEN jsonb_build_object('createdItemIds',to_jsonb(attachment_item_ids),'attachmentRowStart',p_payload->'attachmentRowStart')
      ELSE '{}'::jsonb END;
end $function$;
DO $guard$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)'::regprocedure) IS DISTINCT FROM 'b2942a873de5b721ed92dd4fd529df2b' THEN RAISE EXCEPTION 'Unexpected wm_spreadsheet_board_batch_once source before attachment receipt extension'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.wm_spreadsheet_board_batch_once(p_request_id uuid, p_workspace_id uuid, p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid:=auth.uid(); prior private.wm_spreadsheet_board_intents%ROWTYPE;
 key_digest text; result jsonb; captured bigint; total bigint; start_ordinal bigint; identified boolean;
begin
 IF public.work_board_access(p_board_id,'edit') IS TRUE THEN
  PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 END IF;
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
   OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
   OR p_request_id IS NULL OR p_board_id IS NULL OR public.work_board_access(p_board_id,'edit') IS DISTINCT FROM TRUE
   OR private.wm_board_is_protected(p_board_id) IS TRUE THEN
   RAISE EXCEPTION 'Signed Board access required' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
  AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
   RAISE EXCEPTION 'Board no longer available' USING ERRCODE='42501';
 END IF;
 IF p_expected_updated_at IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR p_payload->'matches'->>'behavior' IS DISTINCT FROM 'add-new'
   OR coalesce(p_payload->>'contract','') NOT IN ('m143-v1','m143-v2') THEN
   RAISE EXCEPTION 'Invalid reviewed import batch' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0));
 SELECT * INTO prior FROM private.wm_spreadsheet_board_intents
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF NOT FOUND OR prior.board_id IS DISTINCT FROM p_board_id THEN
   RAISE EXCEPTION 'Spreadsheet request is not authorized for this Board' USING ERRCODE='42501';
 END IF;
 key_digest:=encode(sha256(convert_to(jsonb_build_array(p_expected_updated_at,p_payload)::text,'UTF8')),'hex');
 SELECT receipt INTO result FROM private.wm_spreadsheet_board_batches
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id AND batch_key=key_digest;
 IF FOUND THEN RETURN result; END IF;
 identified := p_payload ? 'attachmentRowStart';
 SELECT coalesce(sum((receipt->>'created')::bigint),0),
   coalesce(sum((receipt->>'created')::bigint) FILTER (WHERE receipt ? 'createdItemIds'),0)
 INTO total,captured FROM private.wm_spreadsheet_board_batches
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF identified THEN
   IF jsonb_typeof(p_payload->'attachmentRowStart') IS DISTINCT FROM 'number'
     OR (p_payload->>'attachmentRowStart') !~ '^[0-9]{1,4}$' THEN
     RAISE EXCEPTION 'Invalid identified import row start' USING ERRCODE='22023';
   END IF;
   start_ordinal:=(p_payload->>'attachmentRowStart')::bigint;
   IF total<>captured OR start_ordinal<>total OR total+jsonb_array_length(p_payload->'rows')>8000 THEN
     RAISE EXCEPTION 'Identified import row sequence changed' USING ERRCODE='PT409';
   END IF;
 ELSIF captured>0 THEN
   RAISE EXCEPTION 'Identified import requires row receipts' USING ERRCODE='PT409';
 END IF;
 IF p_payload->>'contract'='m143-v2' THEN
   result:=public.wm_import_board_wizard_extended_atomic(p_board_id,p_expected_updated_at,p_payload);
 ELSE
   result:=public.wm_import_board_wizard_atomic(p_board_id,p_expected_updated_at,p_payload);
 END IF;
 IF identified AND (jsonb_typeof(result->'createdItemIds') IS DISTINCT FROM 'array'
      OR jsonb_array_length(result->'createdItemIds')<>jsonb_array_length(p_payload->'rows')
      OR (result->>'created')::bigint<>jsonb_array_length(p_payload->'rows')
      OR (result->>'attachmentRowStart')::bigint IS DISTINCT FROM start_ordinal) THEN
   RAISE EXCEPTION 'Identified import receipt mismatch' USING ERRCODE='PT409';
 END IF;
 INSERT INTO private.wm_spreadsheet_board_batches(actor_id,workspace_id,request_id,batch_key,receipt)
 VALUES(actor,p_workspace_id,p_request_id,key_digest,result);
 RETURN result;
END $function$;
-- Candidate: attachment import identity and immutable per-cell receipts.
-- Separate from scalar import: no attachment bytes or filenames included in row data.
-- Existing import RPCs unchanged when attachmentRowStart is absent.
CREATE FUNCTION private.wm_spreadsheet_attachment_scope(p_workspace_id uuid,p_request_id uuid,p_board_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
  OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
  OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE
  OR NOT EXISTS (SELECT 1 FROM private.wm_spreadsheet_board_intents i WHERE i.actor_id=actor
   AND i.workspace_id=p_workspace_id AND i.request_id=p_request_id AND i.board_id=p_board_id)
  OR NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL)
 THEN RAISE EXCEPTION 'Attachment import scope denied' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_attachment_rows_v1(p_workspace_id uuid,p_request_id uuid,p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id);
 result jsonb; total bigint; captured bigint; distinct_ids bigint; distinct_ordinals bigint; max_ordinal bigint;
BEGIN
 SELECT coalesce(sum((receipt->>'created')::bigint),0) INTO total
 FROM private.wm_spreadsheet_board_batches WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 SELECT coalesce(jsonb_agg(jsonb_build_object('ordinal',r.ordinal,'itemId',r.item_id) ORDER BY r.ordinal),'[]'::jsonb),
  count(*),count(DISTINCT r.item_id),count(DISTINCT r.ordinal),coalesce(max(r.ordinal),-1)
 INTO result,captured,distinct_ids,distinct_ordinals,max_ordinal
 FROM (SELECT (b.receipt->>'attachmentRowStart')::bigint+x.ord-1 ordinal,x.item_id
  FROM private.wm_spreadsheet_board_batches b
  CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(b.receipt->'createdItemIds')='array' THEN b.receipt->'createdItemIds' ELSE '[]'::jsonb END) WITH ORDINALITY x(item_id,ord)
  WHERE b.actor_id=actor AND b.workspace_id=p_workspace_id AND b.request_id=p_request_id) r;
 IF captured<>total OR distinct_ids<>total OR distinct_ordinals<>total OR max_ordinal<>total-1 OR total>8000
 THEN RAISE EXCEPTION 'Identified import receipt incomplete' USING ERRCODE='PT409'; END IF;
 RETURN jsonb_build_object('contract','wm-spreadsheet-attachment-rows-v1','boardId',p_board_id,'requestId',p_request_id,'rows',result);
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid) TO authenticated;

CREATE TABLE private.wm_spreadsheet_attachment_receipts_v1(
 actor_id uuid NOT NULL,workspace_id uuid NOT NULL,request_id uuid NOT NULL,
 row_ordinal integer NOT NULL CHECK(row_ordinal BETWEEN 0 AND 7999),
 column_id uuid NOT NULL,item_id uuid NOT NULL, input_digest text NOT NULL,
 receipt jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,workspace_id,request_id,row_ordinal,column_id),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_board_intents(actor_id,workspace_id,request_id)
);
ALTER TABLE private.wm_spreadsheet_attachment_receipts_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.wm_spreadsheet_attachment_receipts_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_attachment_save_v1(p_workspace_id uuid,p_request_id uuid,p_board_id uuid,
 p_row_ordinal integer,p_item_id uuid,p_column_id uuid,p_files jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id);
 group_id uuid; actual_group uuid; resolved_item uuid; f jsonb; file_id uuid; path text; mime text; bytes bigint; item_value jsonb;
 entries jsonb:='[]'::jsonb; hashes jsonb:='[]'::jsonb; result jsonb; digest text;
 object_row storage.objects%ROWTYPE; prior private.wm_spreadsheet_attachment_receipts_v1%ROWTYPE;
BEGIN
 IF p_row_ordinal IS NULL OR p_row_ordinal NOT BETWEEN 0 AND 7999 OR p_item_id IS NULL OR p_column_id IS NULL
  OR jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files) NOT BETWEEN 1 AND 50
 THEN RAISE EXCEPTION 'Invalid attachment selection' USING ERRCODE='22023'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0)) THEN
  RAISE EXCEPTION 'Attachment import is busy; review before retrying' USING ERRCODE='PT409';
 END IF;
 -- Same intent lock as scalar batch; ordinal is an immutable server receipt, not title/position.
 SELECT (b.receipt->'createdItemIds'->>(p_row_ordinal-(b.receipt->>'attachmentRowStart')::integer))::uuid
 INTO resolved_item FROM private.wm_spreadsheet_board_batches b
 WHERE b.actor_id=actor AND b.workspace_id=p_workspace_id AND b.request_id=p_request_id
 AND jsonb_typeof(b.receipt->'createdItemIds')='array'
 AND p_row_ordinal >= (b.receipt->>'attachmentRowStart')::integer
 AND p_row_ordinal < (b.receipt->>'attachmentRowStart')::integer+jsonb_array_length(b.receipt->'createdItemIds');
 IF resolved_item IS DISTINCT FROM p_item_id THEN RAISE EXCEPTION 'Import row identity denied' USING ERRCODE='42501'; END IF;
 -- Ordinary CAS locks the item first; recovery/move may lock the Board first.
 -- Never wait on an opposing lock sequence: obtain item, policy, Board, group
 -- and Storage locks without waiting, report a non-retrying HTTP 409 if busy.
 SELECT i.group_id INTO group_id FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL FOR UPDATE NOWAIT;
 IF group_id IS NULL THEN RAISE EXCEPTION 'Import row no longer available' USING ERRCODE='42501'; END IF;
 IF private.wm_status_policy_ordinary_v1(p_board_id) THEN PERFORM private.wm_status_policy_lock_v1(p_board_id,false); END IF;
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'Import Board no longer available' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=group_id AND board_id=p_board_id FOR SHARE NOWAIT;
 IF NOT FOUND OR private.wm_r143c_hidden_v1(group_id) IS TRUE THEN RAISE EXCEPTION 'Import group no longer available' USING ERRCODE='42501'; END IF;
 SELECT i.group_id INTO actual_group FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL;
 IF actual_group IS DISTINCT FROM group_id OR private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id) IS DISTINCT FROM actor
 THEN RAISE EXCEPTION 'Import attachment cell unavailable' USING ERRCODE='42501'; END IF;
 -- The existing shared policy lock prevents current ordinary schema/ACL writes.
 -- Also lock just this reviewed column, fail-fast, for legacy schema paths.
 PERFORM 1 FROM public.work_board_columns c WHERE c.id=p_column_id AND c.board_id=p_board_id
  AND c.data_type='files' AND c.system_key IS NULL FOR SHARE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'Import attachment cell unavailable' USING ERRCODE='42501'; END IF;
 -- Reuse the ordinary CAS guards even for a historical receipt replay.
 -- No new file ACL or permission-setting path is introduced.
 PERFORM private.wm_status_assert_visible_v1(p_column_id);
 PERFORM private.wm_column_assert_edit_v1(p_column_id);
 -- Exact retry receipt remains historical even if the user later edits that cell.
 digest:=encode(sha256(convert_to(jsonb_build_array(p_item_id,p_column_id,p_files)::text,'UTF8')),'hex');
 SELECT * INTO prior FROM private.wm_spreadsheet_attachment_receipts_v1 r WHERE r.actor_id=actor
  AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.row_ordinal=p_row_ordinal AND r.column_id=p_column_id;
 IF FOUND THEN
   IF prior.input_digest IS DISTINCT FROM digest OR prior.item_id IS DISTINCT FROM p_item_id THEN RAISE EXCEPTION 'Attachment import intent changed' USING ERRCODE='PT409'; END IF;
   RETURN prior.receipt;
 END IF;
 SELECT value INTO item_value FROM public.work_board_item_values WHERE item_id=p_item_id AND column_id=p_column_id FOR UPDATE NOWAIT;
 IF coalesce(item_value,'null'::jsonb) IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Files cell changed; review manually' USING ERRCODE='PT409'; END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(p_files) LOOP
   IF jsonb_typeof(f) IS DISTINCT FROM 'object' OR coalesce(f->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR coalesce(f->>'sha256','') !~ '^[a-f0-9]{64}$'
    OR jsonb_typeof(f->'size') IS DISTINCT FROM 'number' OR coalesce(f->>'size','') !~ '^[0-9]{1,8}$'
    OR (f->>'size')::bigint>20971520 OR char_length(btrim(coalesce(f->>'name',''))) NOT BETWEEN 1 AND 240
    OR coalesce(f->>'name','') ~ '[[:cntrl:]]' OR coalesce(f->>'mime','') !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
    OR char_length(f->>'mime')>160 THEN RAISE EXCEPTION 'Invalid attachment metadata' USING ERRCODE='22023'; END IF;
   file_id:=(f->>'id')::uuid; mime:=f->>'mime';bytes:=(f->>'size')::bigint;
   path:=p_board_id::text||'/'||p_item_id::text||'/file-'||p_column_id::text||'-'||file_id::text;
   IF f->>'path' IS DISTINCT FROM path OR entries @> jsonb_build_array(jsonb_build_object('id',file_id)) THEN
      RAISE EXCEPTION 'Invalid or repeated attachment path' USING ERRCODE='22023';
   END IF;
   SELECT o.* INTO object_row FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=path FOR SHARE NOWAIT;
   IF NOT FOUND OR object_row.owner_id IS DISTINCT FROM actor::text OR coalesce(object_row.metadata->>'mimetype','')<>mime
    OR coalesce(object_row.metadata->>'size','') !~ '^[0-9]{1,12}$'
    OR (object_row.metadata->>'size')::bigint<>bytes THEN RAISE EXCEPTION 'Attachment Storage object differs' USING ERRCODE='42501'; END IF;
   entries:=entries||jsonb_build_array(jsonb_build_object('id',file_id,'path',path,'name',btrim(f->>'name'),'size',bytes,
      'mime',mime,'uploaded_at',object_row.created_at,'uploaded_by',actor));
   hashes:=hashes||jsonb_build_array(jsonb_build_object('id',file_id,'sha256',f->>'sha256'));
 END LOOP;
 PERFORM public.wm_set_board_cell_if_current(p_item_id,p_column_id,entries,NULL);
 SELECT value INTO item_value FROM public.work_board_item_values WHERE item_id=p_item_id AND column_id=p_column_id;
 IF item_value IS DISTINCT FROM entries THEN RAISE EXCEPTION 'Attachment cell receipt differs' USING ERRCODE='PT409'; END IF;
 result:=jsonb_build_object('contract','wm-spreadsheet-attachment-save-v1','boardId',p_board_id,'requestId',p_request_id,
  'ordinal',p_row_ordinal,'itemId',p_item_id,'columnId',p_column_id,'files',item_value,'selectedHashes',hashes);
 INSERT INTO private.wm_spreadsheet_attachment_receipts_v1(actor_id,workspace_id,request_id,row_ordinal,column_id,item_id,input_digest,receipt)
 VALUES(actor,p_workspace_id,p_request_id,p_row_ordinal,p_column_id,p_item_id,digest,result);
 RETURN result;
EXCEPTION WHEN lock_not_available THEN
 RAISE EXCEPTION 'Attachment import is busy; review before retrying' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_attachment_save_v1(uuid,uuid,uuid,integer,uuid,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_attachment_save_v1(uuid,uuid,uuid,integer,uuid,uuid,jsonb) TO authenticated;
COMMIT;

