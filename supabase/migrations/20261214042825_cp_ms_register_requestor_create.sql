-- Material Sourcing: Requestors may submit NEW register entries in Main group.
-- All other writes and protected data remain under the existing contracts.
BEGIN;
create function private.mrh_requestor_register_allowed(p_workspace_id uuid)
returns boolean language sql stable set search_path='' as $$
 select coalesce(
  p_workspace_id='00000000-0000-4000-8000-000000000001'::uuid
  and auth.uid() is not null
  and public.current_workspace_id(auth.uid())=p_workspace_id
  and private.material_request_hub_current_role(p_workspace_id)='REQUESTOR'
  and public.has_module_access('material-request-hub',auth.uid())
  and exists(select 1 from public.work_boards b join public.work_board_groups g on g.board_id=b.id
    where b.id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid
      and b.workspace_id=p_workspace_id and b.name='Material Request Hub' and b.status='active'
      and g.id='21566a87-b287-4a61-b521-bb233956e09e'::uuid and g.title='Main group' and g.position=0),
  false)
$$;
revoke all on function private.mrh_requestor_register_allowed(uuid) from public,anon,authenticated;

-- Existing callers may ignore the new opt-in; do not change the role or its capability vocabulary.
create or replace function public.material_request_hub_bootstrap(p_workspace_id uuid)
returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare caller uuid:=auth.uid(); role_name text; prof public.profiles%rowtype;
begin
 if caller is null then raise exception 'authentication required' using errcode='42501'; end if;
 if not private.material_request_hub_has_access(p_workspace_id) then
  raise exception 'Material Request Hub access denied' using errcode='42501';
 end if;
 role_name:=private.material_request_hub_current_role(p_workspace_id);
 select * into prof from public.profiles where id=caller and status='active';
 return jsonb_build_object('workspaceId',p_workspace_id,'role',role_name,
  'capabilities',private.material_request_hub_capabilities(role_name),
  'registerCreate',private.mrh_requestor_register_allowed(p_workspace_id),
  'user',jsonb_build_object('id',prof.id::text,'email',prof.email,'name',coalesce(prof.display_name,prof.email)));
end
$$;

-- NULL title and fields read only the current actor's Requestor-create receipt.
create function public.mrh_requestor_register_create_v1(
 p_request_id uuid,p_part_number text default null,p_public_fields jsonb default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 ws constant uuid:='00000000-0000-4000-8000-000000000001';
 board constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 grp constant uuid:='21566a87-b287-4a61-b521-bb233956e09e';
 prefix constant text:='requestor-register-v1:';
 receipt private.mrh_material_create_requests%rowtype;
 status_col public.work_board_columns%rowtype;
 replay_only boolean:=p_part_number is null and p_public_fields is null;
 title text:=btrim(p_part_number);
 payload text;
 entry_id uuid;
 saved_title text;
 initial_status text;
 pos integer;
 v_name text;
 field jsonb;
 value jsonb;
 expected_column uuid;
 expected_type text;
 fields_seen text[]:=array[]::text[];
 ids uuid[]:=array[]::uuid[];
 vals jsonb[]:=array[]::jsonb[];
begin
 if p_request_id is null or not private.mrh_requestor_register_allowed(ws) then
  raise exception 'Requestor register creation is unavailable' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,0));
 if not private.mrh_requestor_register_allowed(ws) then
  raise exception 'Requestor register creation is unavailable' using errcode='42501';
 end if;
 select * into receipt from private.mrh_material_create_requests r where r.request_id=p_request_id;
 if receipt.request_id is not null then
  if receipt.actor_id<>actor or receipt.board_id<>board or not starts_with(receipt.payload_fingerprint,prefix) then
   if replay_only then return jsonb_build_object('request_id',p_request_id,'status','unresolved'); end if;
   raise exception 'Creation identifier does not match this request' using errcode='PT409';
  end if;
  if not replay_only and receipt.payload_fingerprint is distinct from
   prefix||md5(jsonb_build_array(title,p_public_fields)::text) then
   raise exception 'Creation identifier does not match this request' using errcode='PT409';
  end if;
  select i.title into saved_title from public.work_board_items i
   where i.id=receipt.item_id and i.board_id=board and i.group_id=grp and i.archived_at is null;
  return jsonb_build_object('request_id',p_request_id,'item_id',receipt.item_id,
   'status','committed','part_number',saved_title,'created',false);
 end if;
 if replay_only then return jsonb_build_object('request_id',p_request_id,'status','unresolved'); end if;
 if title is null or char_length(title) not between 1 and 240
    or jsonb_typeof(p_public_fields) is distinct from 'array' then
  raise exception 'Invalid material entry' using errcode='22023';
 end if;
 if jsonb_array_length(p_public_fields)>7 then raise exception 'Too many material fields' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(board::text,0));
 if not private.mrh_requestor_register_allowed(ws) then
  raise exception 'Requestor register creation is unavailable' using errcode='42501';
 end if;
 for field in select f.x from jsonb_array_elements(p_public_fields) f(x) loop
  if jsonb_typeof(field) is distinct from 'object' or not (field?'name' and field?'value') then
   raise exception 'Invalid material field' using errcode='22023';
  end if;
  if (select count(*) from jsonb_object_keys(field))<>2 then
   raise exception 'Invalid material field' using errcode='22023';
  end if;
  v_name:=field->>'name'; value:=field->'value';
  select s.id::uuid,s.kind into expected_column,expected_type
  from (values
    ('Quantity','915dea1d-1020-4145-b92b-2d3e6c9e8d9d','number'),
    ('Source Type','df7cd0aa-b8cf-4270-bda3-74d8a77ee391','dropdown'),
    ('Material description','2e352c27-b36a-47bf-8bb3-915fa96145e8','long_text'),
    ('Brand','a6058349-5c17-4bc3-be68-88602eb84e96','text'),
    ('RFQ Ref No','8c2e21ac-4df8-47a3-8d61-ddfd6bbd8abf','text'),
    ('Date required','0645d313-9384-4c1f-9931-4dfb4e7bba59','date'),
    ('Leadtime in Weeks','c48bc718-49a4-49c5-a813-76c0ad1dd276','number')) s(label,id,kind)
  where s.label=v_name;
  if expected_column is null or v_name=any(fields_seen) then
   raise exception 'Unknown or duplicate public material field' using errcode='22023';
  end if;
  perform 1 from public.work_board_columns c where c.id=expected_column and c.board_id=board
   and c.name=v_name and c.data_type=expected_type and c.system_key is null and c.visible is true for share;
  if not found then raise exception 'Public material field changed; refresh' using errcode='PT409'; end if;
  if expected_type='number' then
   if jsonb_typeof(value) is distinct from 'number' then raise exception 'Invalid material number' using errcode='22023'; end if;
   if (value::text)::numeric not between 0 and 1000000000000 then
    raise exception 'Invalid material number' using errcode='22023';
   end if;
  elsif jsonb_typeof(value) is distinct from 'string' or char_length(value#>>'{}')>2000 then
   raise exception 'Invalid material text' using errcode='22023';
  elsif expected_type='dropdown' and value#>>'{}' not in ('Local','Import') then
   raise exception 'Invalid material source' using errcode='22023';
  elsif expected_type='date' and ((value#>>'{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         or to_char((value#>>'{}')::date,'YYYY-MM-DD')<>(value#>>'{}')) then
   raise exception 'Invalid material date' using errcode='22023';
  end if;
  fields_seen:=array_append(fields_seen,v_name);
  ids:=array_append(ids,expected_column);
  vals:=array_append(vals,value);
 end loop;
 select * into status_col from public.work_board_columns c where c.board_id=board and c.system_key='status'
  and c.data_type='status' order by c.position,c.id limit 1;
 if status_col.id is null then initial_status:='not_started';
 else
  select e->>'id' into initial_status
   from jsonb_array_elements(coalesce(status_col.config->'labels','[]'::jsonb)) e
   where coalesce((e->>'active')::boolean,true)
   order by (e->>'id' is distinct from status_col.config->>'default_label_id'),
    coalesce((e->>'position')::integer,0),e->>'id' limit 1;
 end if;
 select coalesce(max(i.position),-1)+1 into pos from public.work_board_items i where i.group_id=grp;
 insert into public.work_board_items(board_id,group_id,title,status,position,created_by,updated_by)
 values(board,grp,title,initial_status,pos,actor,actor) returning id into entry_id;
 insert into public.work_board_item_values(item_id,column_id,value,updated_by)
 select entry_id,f.id,f.val,actor from unnest(ids,vals) f(id,val);
 update public.work_boards b set updated_at=now(),updated_by=actor where b.id=board;
 perform public.work_board_log(board,'item.created','Material added by Requestor','item',entry_id::text,
   jsonb_build_object('title',title,'status',initial_status,'position',pos));
 payload:=prefix||md5(jsonb_build_array(title,p_public_fields)::text);
 insert into private.mrh_material_create_requests(request_id,board_id,item_id,actor_id,payload_fingerprint)
 values(p_request_id,board,entry_id,actor,payload);
 return jsonb_build_object('request_id',p_request_id,'item_id',entry_id,'status','committed',
  'part_number',title,'created',true);
end
$$;
revoke all on function public.mrh_requestor_register_create_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.mrh_requestor_register_create_v1(uuid,text,jsonb) to authenticated;
COMMIT;
