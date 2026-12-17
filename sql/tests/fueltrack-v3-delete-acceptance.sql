-- Disposable PostgreSQL only: run after FuelTrack core, Board receipt,
-- module-scoped workflow and CP-FT-DELETE-01A migrations.
\set ON_ERROR_STOP on

set role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
select set_config('ft3.delete.one',
 (public.fueltrack_v3_submit(
  '7af78b3f-67bf-4600-9aa1-9006d19d486e',
  '11111111-1111-4111-8111-111111111111','vehicle',
  '{"plate":"DEL-ONE","owner":"User Tester","origin":"Office","destination":"Depot","purpose":"Delete acceptance one"}'::jsonb
 )->>'id'),false);
select set_config('ft3.delete.two',
 (public.fueltrack_v3_submit(
  '7af78b3f-67bf-4600-9aa1-9006d19d486e',
  '22222222-2222-4222-8222-222222222222','vehicle',
  '{"plate":"DEL-TWO","owner":"User Tester","origin":"Office","destination":"Depot","purpose":"Delete acceptance two"}'::jsonb
 )->>'id'),false);
select set_config('ft3.delete.three',
 (public.fueltrack_v3_submit(
  '7af78b3f-67bf-4600-9aa1-9006d19d486e',
  '33333333-3333-4333-8333-333333333333','vehicle',
  '{"plate":"DEL-THREE","owner":"User Tester","origin":"Office","destination":"Depot","purpose":"Delete acceptance three"}'::jsonb
 )->>'id'),false);
reset role;

select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
declare
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 r1 uuid:=current_setting('ft3.delete.one')::uuid;
 r2 uuid:=current_setting('ft3.delete.two')::uuid;
 r3 uuid:=current_setting('ft3.delete.three')::uuid;
 i1 uuid; path text; f uuid:='44444444-4444-4444-8444-444444444444';
 result jsonb; denied boolean:=false;
begin
 select board_item_id into i1 from public.fueltrack_v3_requests where id=r1;
 if i1 is null then raise exception 'DELETE_FIXTURE_BOARD_ITEM_MISSING';end if;
 path:=b::text||'/'||i1::text||'/55555555-5555-4555-8555-555555555555.jpg';
 insert into storage.objects(bucket_id,name,owner_id,metadata)
 values('work-board-files',path,auth.uid()::text,'{"mimetype":"image/jpeg","size":512}'::jsonb);
 insert into public.work_board_item_files(id,board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by)
 values(f,b,i1,path,'receipt.jpg','image/jpeg',512,auth.uid());
 insert into public.fueltrack_v3_receipts(request_id,board_id,board_item_id,file_id,storage_path,uploader_id)
 values(r1,b,i1,f,path,auth.uid());
 insert into public.work_board_item_values(item_id,column_id,value)
 values(i1,'66666666-6666-4666-8666-666666666666','"test cell"'::jsonb);

 -- An invalid member in a batch must cancel every deletion.
 begin
  perform public.fueltrack_v3_delete_requests(b,array[r1,'99999999-9999-4999-8999-999999999999']::uuid[]);
 exception when serialization_failure then denied:=true;
 end;
 if not denied or not exists(select 1 from public.fueltrack_v3_requests where id=r1) then
  raise exception 'DELETE_BATCH_ATOMICITY_FAILED';
 end if;

 result:=public.fueltrack_v3_delete_requests(b,array[r1,r2]::uuid[]);
 if result->>'status'<>'VERIFIED_DELETED' or (result->>'deletedCount')::integer<>2
  or not exists(select 1 from jsonb_array_elements_text(result->'storagePaths') as paths(value) where value=path) then
  raise exception 'DELETE_BATCH_RESULT_INVALID';
 end if;
 if exists(select 1 from public.fueltrack_v3_requests where id in (r1,r2))
  or exists(select 1 from public.work_board_items where id=i1)
  or exists(select 1 from public.work_board_item_files where storage_path=path)
  or exists(select 1 from public.work_board_item_values where item_id=i1)
  or exists(select 1 from public.fueltrack_v3_receipts where request_id=r1) then
  raise exception 'DELETE_BATCH_DEPENDENCIES_REMAIN';
 end if;
 if not exists(select 1 from public.fueltrack_v3_audit_events where request_id=r1 and operation='delete' and actor_id=auth.uid())
  or not exists(select 1 from public.fueltrack_v3_receipt_cleanup_queue where storage_path=path) then
  raise exception 'DELETE_AUDIT_OR_CLEANUP_QUEUE_MISSING';
 end if;
 if not public.fueltrack_v3_receipt_cleanup_allowed(path) then
  raise exception 'DELETE_STORAGE_CLEANUP_POLICY_DENIED_QUEUED_OBJECT';
 end if;
 result:=public.fueltrack_v3_pending_delete_cleanup(b);
 if result->>'status'<>'VERIFIED_CLEANUP_PENDING'
  or not exists(select 1 from jsonb_array_elements_text(result->'storagePaths') as paths(value) where value=path) then
  raise exception 'DELETE_PENDING_CLEANUP_READ_FAILED';
 end if;
 denied:=false;
 begin
  update public.fueltrack_v3_audit_events set to_state='tampered'
  where request_id=r1 and operation='delete';
 exception when insufficient_privilege then denied:=true;
 end;
 if not denied then raise exception 'DELETE_AUDIT_IMMUTABILITY_FAILED';end if;
 delete from storage.objects where bucket_id='work-board-files' and name=path;
 result:=public.fueltrack_v3_finalize_delete(array[path]::text[]);
 if result->>'status'<>'VERIFIED_CLEANUP_FINALIZED'
  or (result->>'removedCount')::integer<>1
  or exists(select 1 from public.fueltrack_v3_receipt_cleanup_queue where storage_path=path) then
  raise exception 'DELETE_STORAGE_CLEANUP_FINALIZATION_FAILED';
 end if;

 -- Ordinary FuelTrack Users cannot invoke the deletion RPC.
 perform set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
 denied:=false;
 begin
  perform public.fueltrack_v3_delete_requests(b,array[r3]::uuid[]);
 exception when insufficient_privilege then denied:=true;
 end;
 if not denied or not exists(select 1 from public.fueltrack_v3_requests where id=r3) then
  raise exception 'DELETE_USER_DENIAL_FAILED';
 end if;
 if public.fueltrack_v3_receipt_cleanup_allowed(path) then
  raise exception 'DELETE_USER_STORAGE_CLEANUP_ALLOWED';
 end if;

 -- A single-record delete permanently removes the final selected request.
 perform set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
 result:=public.fueltrack_v3_delete_requests(b,array[r3]::uuid[]);
 if result->>'status'<>'VERIFIED_DELETED' or (result->>'deletedCount')::integer<>1
  or exists(select 1 from public.fueltrack_v3_requests where id=r3)
  or exists(select 1 from public.work_board_items where notes like '%'||r3::text||'%') then
  raise exception 'DELETE_SINGLE_REQUEST_FAILED';
 end if;
 if not exists(select 1 from public.fueltrack_v3_audit_events where request_id=r3 and operation='delete' and actor_id=auth.uid()) then
  raise exception 'DELETE_SINGLE_AUDIT_HISTORY_NOT_RETAINED';
 end if;
end $$;

select 'FT3_DELETE_ACCEPTANCE_PASS';
