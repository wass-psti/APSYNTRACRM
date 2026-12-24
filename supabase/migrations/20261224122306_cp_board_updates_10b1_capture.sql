-- M10B.1 staging: retain existing audit event identity and signed writer contracts.
-- No historical backfill, new table, trigger, policy, role or operational data change.
-- Value capture is limited to established ordinary visible-item edit scope.
CREATE FUNCTION private.wm_board_edit_history_scope_v1(p_board uuid,p_group uuid,p_archived timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT p_archived IS NULL AND private.wm_r142_ordinary_board_v1(p_board,'edit') IS TRUE
   AND NOT private.wm_r143c_hidden_v1(p_group);
$$;
CREATE FUNCTION private.wm_board_edit_history_payload_v1(p_board uuid,p_group uuid,p_before jsonb,p_after jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('activity_change',jsonb_build_object('before',p_before,'after',p_after),
  'group_name',(SELECT g.title FROM public.work_board_groups g WHERE g.board_id=p_board AND g.id=p_group));
$$;
CREATE FUNCTION private.wm_board_edit_history_fields_v1(p_item public.work_board_items)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('Item',(p_item).title,'Status',(p_item).status,'Assignee',(p_item).assignee_id::text,
 'Due date',(p_item).due_date::text,'Notes',(p_item).notes);
$$;
REVOKE ALL ON FUNCTION private.wm_board_edit_history_scope_v1(uuid,uuid,timestamptz),
 private.wm_board_edit_history_payload_v1(uuid,uuid,jsonb,jsonb),
 private.wm_board_edit_history_fields_v1(public.work_board_items) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.wm_set_board_cell(p_item_id uuid, p_column_id uuid, p_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare i public.work_board_items%rowtype; c public.work_board_columns%rowtype; v jsonb; t text; u uuid; d date;
  capture_history boolean:=false; before_value jsonb; after_value jsonb; audit_payload jsonb;
begin
  select * into i from public.work_board_items where id=p_item_id;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  -- Serialize ordinary Board writes against the same item lock as CAS. Do not
  -- change the write path or audit payload of a native/protected application.
  capture_history:=private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at);
  if capture_history then
    select * into i from public.work_board_items where id=p_item_id for update;
    if i.id is null or not public.work_board_access(i.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
    capture_history:=private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at);
  end if;
  select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
  if c.id is null then raise exception 'Column does not belong to this board'; end if;
  v:=public.work_board_validate_column_value(i.board_id,c.id,p_value);
  if capture_history then
    if c.system_key is not null then
      before_value:=case c.system_key when 'title' then to_jsonb(i.title) when 'status' then to_jsonb(i.status)
        when 'assignee' then to_jsonb(i.assignee_id::text) when 'due_date' then to_jsonb(i.due_date::text)
        when 'notes' then to_jsonb(i.notes) end;
    else
      select value into before_value from public.work_board_item_values where item_id=i.id and column_id=c.id for update;
    end if;
  end if;

  if c.system_key is not null then
    t:=case when v is null then null else v#>>'{}' end;
    case c.system_key
      when 'title' then
        if t is null or char_length(t) not between 1 and 240 then raise exception 'Item name must contain 1-240 characters'; end if;
        update public.work_board_items set title=t,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(title) into after_value;
      when 'status' then
        update public.work_board_items set status=t,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(status) into after_value;
      when 'assignee' then
        u:=case when t is null then null else t::uuid end;
        update public.work_board_items set assignee_id=u,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(assignee_id::text) into after_value;
      when 'due_date' then
        d:=case when t is null then null else t::date end;
        update public.work_board_items set due_date=d,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(due_date::text) into after_value;
      when 'notes' then
        update public.work_board_items set notes=coalesce(t,''),updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(notes) into after_value;
    end case;
  else
    if v is null then
      delete from public.work_board_item_values where item_id=i.id and column_id=c.id;
    else
      insert into public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
      values(i.id,c.id,v,auth.uid(),now())
      on conflict(item_id,column_id) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=now()
      returning value into after_value;
    end if;
  end if;
  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
  audit_payload:=jsonb_build_object('column_id',c.id,'column_name',c.name,'column_key',c.column_key);
  if capture_history then
    audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(i.board_id,i.group_id,before_value,after_value);
  end if;
  perform public.work_board_log(i.board_id,'item.cell_updated','Item column updated','item',i.id::text,audit_payload);
end $function$;


CREATE OR REPLACE FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  i public.work_board_items%rowtype;
  c public.work_board_columns%rowtype;
  current_value jsonb;
  next_title text;
  audit_payload jsonb;
begin
  -- Lock the item to serialize compare-and-set decisions for both system and
  -- custom cells belonging to this item.
  select * into i from public.work_board_items where id=p_item_id for update;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then
    raise exception 'Board edit access denied' using errcode='42501';
  end if;

  -- A NULL column id represents the intrinsic item title. Modern Boards may
  -- intentionally have an empty/custom-only schema, so title concurrency cannot
  -- depend on the presence of a legacy system title column.
  if p_column_id is null then
    current_value:=to_jsonb(i.title);
  else
    select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
    if c.id is null then raise exception 'Column does not belong to this board'; end if;

    if c.system_key='title' then current_value:=to_jsonb(i.title);
    elsif c.system_key='status' then current_value:=coalesce(to_jsonb(i.status),'null'::jsonb);
    elsif c.system_key='assignee' then current_value:=coalesce(to_jsonb(i.assignee_id::text),'null'::jsonb);
    elsif c.system_key='due_date' then current_value:=coalesce(to_jsonb(i.due_date::text),'null'::jsonb);
    elsif c.system_key='notes' then current_value:=to_jsonb(coalesce(i.notes,''));
    else
      select value into current_value from public.work_board_item_values where item_id=i.id and column_id=c.id;
      current_value:=coalesce(current_value,'null'::jsonb);
    end if;
  end if;

  if current_value is distinct from coalesce(p_expected_value,'null'::jsonb) then
    raise exception 'This Board value changed in another session. Reload the latest value before saving.' using errcode='PT409';
  end if;

  if p_column_id is null then
    if p_value is null or jsonb_typeof(p_value)<>'string' then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    next_title:=btrim(p_value#>>'{}');
    if char_length(next_title) not between 1 and 240 then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    update public.work_board_items set title=next_title,updated_by=auth.uid(),updated_at=now() where id=i.id returning title into next_title;
    update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
    audit_payload:=jsonb_build_object('column_id',null,'column_name','Item','column_key','title');
    if private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at) then
      audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(i.board_id,i.group_id,current_value,to_jsonb(next_title));
    end if;
    perform public.work_board_log(i.board_id,'item.cell_updated','Item name updated','item',i.id::text,audit_payload);
  else
    perform public.wm_set_board_cell(p_item_id,p_column_id,p_value);
  end if;
end $function$;


CREATE OR REPLACE FUNCTION public.wm_update_board_item(p_item_id uuid, p_title text, p_status text, p_assignee_id uuid, p_due_date date, p_notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare bid uuid; status_col public.work_board_columns%rowtype;
  previous_item public.work_board_items%rowtype; saved_item public.work_board_items%rowtype;
  old_fields jsonb; new_fields jsonb; changed_before jsonb; changed_after jsonb; audit_payload jsonb; capture_history boolean:=false;
begin
  select * into previous_item from public.work_board_items where id=p_item_id;
  bid:=previous_item.board_id;
  if bid is null or not public.work_board_access(bid,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  capture_history:=private.wm_board_edit_history_scope_v1(bid,previous_item.group_id,previous_item.archived_at);
  if capture_history then
    select * into previous_item from public.work_board_items where id=p_item_id for update;
    if previous_item.id is null or not public.work_board_access(previous_item.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
    capture_history:=private.wm_board_edit_history_scope_v1(previous_item.board_id,previous_item.group_id,previous_item.archived_at);
  end if;
  select * into status_col from public.work_board_columns where board_id=bid and system_key='status' and data_type='status' limit 1;
  if p_status is not null then
    if status_col.id is not null then
      if not exists(select 1 from jsonb_array_elements(status_col.config->'labels') e where e->>'id'=p_status) then raise exception 'Unsupported item status'; end if;
    elsif p_status not in ('not_started','in_progress','blocked','done') then raise exception 'Unsupported item status'; end if;
  end if;
  if p_assignee_id is not null and not exists(select 1 from public.work_board_members where board_id=bid and user_id=p_assignee_id) then raise exception 'Assignee must be a board member'; end if;
  update public.work_board_items set title=btrim(p_title),status=p_status,assignee_id=p_assignee_id,due_date=p_due_date,notes=left(coalesce(p_notes,''),5000),updated_by=auth.uid(),updated_at=now() where id=p_item_id returning * into saved_item;
  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=bid;
  audit_payload:=jsonb_build_object('status',p_status);
  if capture_history then
    old_fields:=private.wm_board_edit_history_fields_v1(previous_item);
    new_fields:=private.wm_board_edit_history_fields_v1(saved_item);
    select coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb),coalesce(jsonb_object_agg(e.key,new_fields->e.key),'{}'::jsonb)
      into changed_before,changed_after from jsonb_each(old_fields) e where e.value is distinct from new_fields->e.key;
    audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(bid,previous_item.group_id,changed_before,changed_after);
  end if;
  perform public.work_board_log(bid,'item.updated','Item updated','item',p_item_id::text,audit_payload);
end $function$;


CREATE OR REPLACE FUNCTION public.wm_board_bulk_mutate(p_board_id uuid, p_action text, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 actor uuid:=auth.uid(); b public.work_boards%rowtype;
 action_key text:=pg_catalog.btrim(coalesce(p_action,''));
 entry jsonb; ids uuid[]:=ARRAY[]::uuid[]; expected_times timestamptz[]:=ARRAY[]::timestamptz[];
 status_values text[]:=ARRAY[]::text[]; record_id uuid; expected_at timestamptz;
 v_status text; it public.work_board_items%rowtype; status_column public.work_board_columns%rowtype;
 idx int; item_count int; latest jsonb; target text;
 capture_history boolean:=false; history_changes jsonb:='[]'::jsonb; old_status text[]:=ARRAY[]::text[];
 old_groups uuid[]:=ARRAY[]::uuid[]; actual_status text; audit_payload jsonb;
BEGIN
 IF actor IS NULL OR NOT private.wm_board_config_session_active()
  OR NOT public.work_board_access(p_board_id,'edit') THEN
  RAISE EXCEPTION 'Signed board edit permission required' USING ERRCODE='42501';
 END IF;
 IF action_key NOT IN ('status','archive','restore')
  OR pg_catalog.jsonb_typeof(p_rows) IS DISTINCT FROM 'array'
  OR pg_catalog.jsonb_array_length(p_rows) NOT BETWEEN 1 AND 50 THEN
  RAISE EXCEPTION 'Invalid atomic bulk action or record count (1-50)' USING ERRCODE='22023';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_board_id::text,0));
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id)
  OR NOT public.work_board_access(b.id,'edit') THEN
  RAISE EXCEPTION 'This board cannot accept generic bulk mutations' USING ERRCODE='42501';
 END IF;
 FOR entry IN SELECT value FROM pg_catalog.jsonb_array_elements(p_rows)
 LOOP
  IF pg_catalog.jsonb_typeof(entry)<>'object'
    OR entry->>'id' IS NULL OR entry->>'expected_updated_at' IS NULL
  THEN RAISE EXCEPTION 'Each item requires an ID and expected revision time' USING ERRCODE='22023'; END IF;
  BEGIN
   record_id:=(entry->>'id')::uuid;
   expected_at:=(entry->>'expected_updated_at')::timestamptz;
  EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow OR invalid_datetime_format THEN
   RAISE EXCEPTION 'Invalid item ID or expected revision time' USING ERRCODE='22023';
  END;
  IF record_id=ANY(ids) OR expected_at IS NULL THEN
   RAISE EXCEPTION 'Duplicate item or null revision' USING ERRCODE='22023';
  END IF;
  IF action_key='status' THEN
   v_status:=entry->>'status';
   IF v_status IS NULL OR pg_catalog.char_length(v_status)>100 THEN
    RAISE EXCEPTION 'Status must be a supported label' USING ERRCODE='22023';
   END IF;
  ELSE
   IF entry ? 'status' THEN RAISE EXCEPTION 'Archive action cannot also change status' USING ERRCODE='22023'; END IF;
   v_status:=NULL;
  END IF;
  ids:=pg_catalog.array_append(ids,record_id);
  expected_times:=pg_catalog.array_append(expected_times,expected_at);
  status_values:=pg_catalog.array_append(status_values,v_status);
 END LOOP;
 -- Deterministic locks prevent opposite-order concurrent bulk transactions from deadlocking.
 PERFORM i.id FROM public.work_board_items i
  WHERE i.board_id=b.id AND i.id=ANY(ids) ORDER BY i.id FOR UPDATE;
 SELECT count(*) INTO item_count FROM public.work_board_items WHERE board_id=b.id AND id=ANY(ids);
 IF item_count<>pg_catalog.array_length(ids,1) THEN
  RAISE EXCEPTION 'One or more selected items are missing or outside this board' USING ERRCODE='42501';
 END IF;
 IF action_key='status' THEN
  capture_history:=private.wm_r142_ordinary_board_v1(b.id,'edit') IS TRUE;
  SELECT * INTO status_column FROM public.work_board_columns
   WHERE board_id=b.id AND system_key='status' AND data_type='status'
   ORDER BY position,id LIMIT 1;
 END IF;
 FOR idx IN 1..pg_catalog.array_length(ids,1) LOOP
  SELECT * INTO it FROM public.work_board_items WHERE id=ids[idx] AND board_id=b.id;
  IF it.id IS NULL OR it.updated_at IS DISTINCT FROM expected_times[idx] THEN
   RAISE EXCEPTION 'Selected item changed; reload before bulk operation' USING ERRCODE='40001';
  END IF;
  IF action_key='archive' AND it.archived_at IS NOT NULL OR
     action_key='restore' AND it.archived_at IS NULL OR
     action_key='status' AND it.archived_at IS NOT NULL THEN
   RAISE EXCEPTION 'Selected item has an incompatible archive state' USING ERRCODE='40001';
  END IF;
  IF action_key='status' THEN
   IF capture_history THEN
    old_status:=pg_catalog.array_append(old_status,it.status);
    old_groups:=pg_catalog.array_append(old_groups,it.group_id);
   END IF;
   IF status_column.id IS NOT NULL THEN
    IF NOT EXISTS(
     SELECT 1 FROM pg_catalog.jsonb_array_elements(
      coalesce(status_column.config->'labels','[]'::jsonb)) x
      WHERE x->>'id'=status_values[idx] AND
       coalesce((x->>'active')::boolean,true)
    ) THEN
     RAISE EXCEPTION 'Selected status not supported by board schema' USING ERRCODE='22023';
    END IF;
   ELSIF status_values[idx] NOT IN ('not_started','in_progress','blocked','done') THEN
    RAISE EXCEPTION 'Selected status not supported by board schema' USING ERRCODE='22023';
   END IF;
  END IF;
 END LOOP;
 -- All preconditions validated before the first write; any exception rolls back the entire RPC.
 FOR idx IN 1..pg_catalog.array_length(ids,1) LOOP
  IF action_key='status' THEN
   UPDATE public.work_board_items SET status=status_values[idx],
    updated_by=actor,updated_at=pg_catalog.clock_timestamp() WHERE id=ids[idx] RETURNING status INTO actual_status;
   IF capture_history AND NOT private.wm_r143c_hidden_v1(old_groups[idx]) THEN
    history_changes:=history_changes||pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('item_id',ids[idx]::text,'column_name',coalesce(status_column.name,'Status'))||
      private.wm_board_edit_history_payload_v1(b.id,old_groups[idx],pg_catalog.to_jsonb(old_status[idx]),pg_catalog.to_jsonb(actual_status)));
   END IF;
  ELSE
   PERFORM public.wm_set_board_item_archived(ids[idx],action_key='archive');
  END IF;
 END LOOP;
 IF action_key='status' THEN
  UPDATE public.work_boards SET updated_at=pg_catalog.clock_timestamp(),updated_by=actor WHERE id=b.id;
 END IF;
 audit_payload:=pg_catalog.jsonb_build_object('action',action_key,'count',pg_catalog.array_length(ids,1),
   'item_ids',pg_catalog.to_jsonb(ids));
 IF capture_history AND pg_catalog.jsonb_array_length(history_changes)>0 THEN
  audit_payload:=audit_payload||pg_catalog.jsonb_build_object('activity_changes',history_changes);
 END IF;
 PERFORM public.work_board_log(b.id,'items.bulk_'||action_key,
  'Atomic bulk item action applied','board',b.id::text,audit_payload);
 SELECT coalesce(pg_catalog.jsonb_agg(
  pg_catalog.jsonb_build_object('id',i.id::text,'updatedAt',i.updated_at,'archived',i.archived_at IS NOT NULL)
  ORDER BY i.id),'[]'::jsonb) INTO latest
 FROM public.work_board_items i WHERE i.board_id=b.id AND i.id=ANY(ids);
 RETURN pg_catalog.jsonb_build_object('boardId',b.id::text,'action',action_key,
  'applied',pg_catalog.array_length(ids,1),'items',latest);
END $function$;

-- Existing deployed RPC ACLs (anon denied, authenticated callable) stay intact.

-- Reassert the identical deployed caller ACLs; no new role or capability.
REVOKE ALL ON FUNCTION public.wm_set_board_cell(uuid,uuid,jsonb),public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb),
 public.wm_update_board_item(uuid,text,text,uuid,date,text),public.wm_board_bulk_mutate(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_set_board_cell(uuid,uuid,jsonb),public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb),
 public.wm_update_board_item(uuid,text,text,uuid,date,text),public.wm_board_bulk_mutate(uuid,text,jsonb) TO authenticated;
