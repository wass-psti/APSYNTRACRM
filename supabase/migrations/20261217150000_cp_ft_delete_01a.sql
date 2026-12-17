-- CP-FT-DELETE-01A: permanent administrator deletion for FuelTrack+ v3.
-- Operational requests and their Board projections are permanently removed.
-- Immutable FuelTrack audit rows remain as historical evidence; private file bytes
-- are removed through Supabase Storage API using a transactionally-created queue.

create table if not exists public.fueltrack_v3_receipt_cleanup_queue (
 storage_path text primary key,
 board_id uuid not null,
 workspace_id uuid not null,
 request_id uuid not null,
 queued_by uuid not null,
 queued_at timestamptz not null default now()
);
alter table public.fueltrack_v3_receipt_cleanup_queue enable row level security;
revoke all on public.fueltrack_v3_receipt_cleanup_queue from public,anon,authenticated;

-- Preserve immutable deletion evidence with the same request identity and actor.
alter table public.fueltrack_v3_audit_events
 drop constraint if exists fueltrack_v3_audit_events_operation_check;
alter table public.fueltrack_v3_audit_events
 add constraint fueltrack_v3_audit_events_operation_check
 check(operation in ('submit','approve','reject','refuel','complete','delete'));

-- Retain immutable audit events after their operational request is permanently deleted.
do $$
declare v_constraint record;
begin
 for v_constraint in
  select c.conname
  from pg_catalog.pg_constraint c
  join pg_catalog.pg_class t on t.oid=c.conrelid
  join pg_catalog.pg_namespace n on n.oid=t.relnamespace
  where n.nspname='public' and t.relname='fueltrack_v3_audit_events'
   and c.contype='f' and c.confrelid='public.fueltrack_v3_requests'::regclass
 loop
  execute pg_catalog.format('alter table public.fueltrack_v3_audit_events drop constraint %I',v_constraint.conname);
 end loop;
end $$;

create or replace function public.fueltrack_v3_delete_requests(
 p_board_id uuid,p_request_ids uuid[]
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
 v_ws uuid;
 v_ids uuid[];
 v_item_ids uuid[];
 v_paths text[];
 v_count integer;
begin
 v_ws:=public.fueltrack_v3_guard(p_board_id,true,true);
 if p_request_ids is null or pg_catalog.cardinality(p_request_ids)<1
  or pg_catalog.cardinality(p_request_ids)>100
  or exists(select 1 from pg_catalog.unnest(p_request_ids) as x(id) where id is null)
  or (select count(distinct id) from pg_catalog.unnest(p_request_ids) as x(id))
     <>pg_catalog.cardinality(p_request_ids) then
  raise exception 'Select between 1 and 100 unique fuel requests' using errcode='22023';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('fueltrack.v3.delete:'||p_board_id::text,0));
 perform 1 from public.fueltrack_v3_requests r
  where r.id=any(p_request_ids) and r.workspace_id=v_ws and r.board_id=p_board_id
  for update;
 select pg_catalog.array_agg(r.id order by r.id),
        pg_catalog.array_agg(r.board_item_id order by r.id)
 into v_ids,v_item_ids
 from public.fueltrack_v3_requests r
 where r.id=any(p_request_ids) and r.workspace_id=v_ws and r.board_id=p_board_id;
 if coalesce(pg_catalog.cardinality(v_ids),0)<>pg_catalog.cardinality(p_request_ids) then
  raise exception 'One or more selected requests no longer exist or are outside this Board'
   using errcode='40001';
 end if;
 if exists(
  select 1 from public.fueltrack_v3_requests r
  left join public.work_board_items i on i.id=r.board_item_id and i.board_id=r.board_id
  where r.id=any(v_ids) and (r.board_item_id is null or i.id is null)
 ) then
  raise exception 'A selected request has a missing Board record; deletion was cancelled'
   using errcode='23503';
 end if;

 select coalesce(pg_catalog.array_agg(distinct f.storage_path),array[]::text[])
 into v_paths
 from public.work_board_item_files f
 where f.board_id=p_board_id and f.item_id=any(v_item_ids);

 if exists(select 1 from public.fueltrack_v3_requests r
  where r.id=any(v_ids) and r.revision=9223372036854775807) then
  raise exception 'FuelTrack revision exhausted; deletion cancelled' using errcode='22003';
 end if;
 insert into public.fueltrack_v3_audit_events
  (workspace_id,board_id,request_id,revision,actor_id,operation,from_state,to_state)
 select r.workspace_id,r.board_id,r.id,r.revision+1,auth.uid(),'delete',r.state,'deleted'
 from public.fueltrack_v3_requests r
 where r.id=any(v_ids) and r.workspace_id=v_ws and r.board_id=p_board_id;

 insert into public.fueltrack_v3_receipt_cleanup_queue
  (storage_path,board_id,workspace_id,request_id,queued_by)
 select distinct f.storage_path,p_board_id,v_ws,r.id,auth.uid()
 from public.fueltrack_v3_requests r
 join public.work_board_item_files f on f.item_id=r.board_item_id and f.board_id=p_board_id
 where r.id=any(v_ids)
 on conflict(storage_path) do update
  set queued_by=excluded.queued_by,queued_at=now();

 delete from public.fueltrack_v3_receipts where request_id=any(v_ids);
 delete from public.work_board_item_files
  where board_id=p_board_id and item_id=any(v_item_ids);
 delete from public.fueltrack_v3_requests
  where id=any(v_ids) and workspace_id=v_ws and board_id=p_board_id;
 get diagnostics v_count=row_count;
 if v_count<>pg_catalog.cardinality(v_ids) then
  raise exception 'FuelTrack request deletion was incomplete' using errcode='40001';
 end if;
 delete from public.work_board_item_values
  where item_id=any(v_item_ids);
 delete from public.work_board_items
  where board_id=p_board_id and id=any(v_item_ids);

 return jsonb_build_object(
  'status','VERIFIED_DELETED','boardId',p_board_id,'workspaceId',v_ws,
  'deletedIds',to_jsonb(v_ids),'storagePaths',to_jsonb(v_paths),
  'deletedCount',v_count
 );
end;
$$;

create or replace function public.fueltrack_v3_receipt_cleanup_allowed(p_name text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_ws uuid;
begin
 if v_user is null or p_name is null then return false; end if;
 v_ws:=public.current_workspace_id(v_user);
 if v_ws is null
  or public.has_module_access('fueltrack-plus',v_user) is distinct from true
  or public.module_role_for('fueltrack-plus',v_user) is distinct from 'Admin'
  or public.work_board_access('7af78b3f-67bf-4600-9aa1-9006d19d486e','view') is distinct from true
 then return false; end if;
 return exists(select 1 from public.fueltrack_v3_receipt_cleanup_queue q
  where q.storage_path=p_name and q.workspace_id=v_ws
   and q.board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'
   );
exception when others then return false;
end;
$$;
revoke all on function public.fueltrack_v3_receipt_cleanup_allowed(text) from public,anon;
grant execute on function public.fueltrack_v3_receipt_cleanup_allowed(text) to authenticated;

drop policy if exists fueltrack_v3_receipt_permanent_cleanup on storage.objects;
create policy fueltrack_v3_receipt_permanent_cleanup on storage.objects
 for delete to authenticated using (
  bucket_id='work-board-files' and public.fueltrack_v3_receipt_cleanup_allowed(name)
 );

create or replace function public.fueltrack_v3_pending_delete_cleanup(p_board_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid; v_paths text[];
begin
 v_ws:=public.fueltrack_v3_guard(p_board_id,true,false);
 select coalesce(pg_catalog.array_agg(q.storage_path order by q.queued_at),array[]::text[])
 into v_paths
 from public.fueltrack_v3_receipt_cleanup_queue q
 where q.workspace_id=v_ws and q.board_id=p_board_id;
 return jsonb_build_object('status','VERIFIED_CLEANUP_PENDING',
  'boardId',p_board_id,'workspaceId',v_ws,'storagePaths',to_jsonb(v_paths));
end;
$$;
create or replace function public.fueltrack_v3_finalize_delete(p_storage_paths text[])
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid; v_removed integer;
begin
 v_ws:=public.fueltrack_v3_guard('7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,true,true);
 if p_storage_paths is null or pg_catalog.cardinality(p_storage_paths)>500 then
  raise exception 'Invalid receipt cleanup batch' using errcode='22023';
 end if;
 delete from public.fueltrack_v3_receipt_cleanup_queue q
 where q.workspace_id=v_ws and q.board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'
  and q.storage_path=any(p_storage_paths);
 get diagnostics v_removed=row_count;
 return jsonb_build_object('status','VERIFIED_CLEANUP_FINALIZED','removedCount',v_removed);
end;
$$;

revoke all on function public.fueltrack_v3_delete_requests(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.fueltrack_v3_pending_delete_cleanup(uuid) from public,anon,authenticated;
revoke all on function public.fueltrack_v3_finalize_delete(text[]) from public,anon,authenticated;
grant execute on function public.fueltrack_v3_delete_requests(uuid,uuid[]) to authenticated;
grant execute on function public.fueltrack_v3_pending_delete_cleanup(uuid) to authenticated;
grant execute on function public.fueltrack_v3_finalize_delete(text[]) to authenticated;
