-- Staged candidate only. Install through the established signed migration gate.
create function public.mrh_sourcing_board_viewer_batch_read_v1(p_board_id uuid,p_item_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_actor uuid:=auth.uid(); v_workspace uuid; v_result jsonb;
begin
 if v_actor is null or p_board_id is distinct from '617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid then
  raise exception 'Sourcing board access denied.' using errcode='42501';
 end if;
 if p_item_ids is null or cardinality(p_item_ids) not between 1 and 200
 or cardinality(p_item_ids)<>(select count(distinct id) from unnest(p_item_ids) as u(id)) then
  raise exception 'Provide 1–200 distinct item IDs.' using errcode='22023';
 end if;
 select b.workspace_id into v_workspace from public.work_boards b
 where b.id=p_board_id and b.name='Material Request Hub' and b.status='active';
 if v_workspace is null or not coalesce(public.work_board_access(p_board_id,'view'),false)
 or not exists(select 1 from public.workspace_members m where m.workspace_id=v_workspace and m.user_id=v_actor and m.active=true)
 or not exists(select 1 from public.profiles p where p.id=v_actor and p.status='active') then
  raise exception 'Sourcing board access denied.' using errcode='42501';
 end if;
 with requested as (
  select id,ordinality from unnest(p_item_ids) with ordinality as u(id,ordinality)
 ), allowed as (
  select r.id from requested r join public.work_board_items i on i.id=r.id and i.board_id=p_board_id
  join public.work_board_groups g on g.id=i.group_id and g.board_id=i.board_id
  where i.archived_at is null and g.id='21566a87-b287-4a61-b521-bb233956e09e'::uuid and g.title='Main group'
 ), cells as (
  select s.item_id,jsonb_object_agg(s.field_name,jsonb_build_object('value',s.value,'revision',s.revision)) as fields
  from private.mrh_sourcing_sensitive_cells s join allowed a on a.id=s.item_id
  where s.board_id=p_board_id and s.workspace_id=v_workspace group by s.item_id
 )
 select jsonb_build_object('boardId',p_board_id,'workspaceId',v_workspace,'rows',
  jsonb_agg(jsonb_build_object('itemId',r.id,'allowed',a.id is not null,
   'cells',case when a.id is null then null else coalesce(c.fields,'{}'::jsonb) end) order by r.ordinality))
 into v_result from requested r left join allowed a on a.id=r.id left join cells c on c.item_id=r.id;
 return v_result;
end
$$;
revoke all on function public.mrh_sourcing_board_viewer_batch_read_v1(uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.mrh_sourcing_board_viewer_batch_read_v1(uuid,uuid[]) to authenticated;
