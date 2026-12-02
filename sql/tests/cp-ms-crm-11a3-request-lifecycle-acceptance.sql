\set ON_ERROR_STOP on
insert into public.material_request_hub_memberships(workspace_id,user_id,role,enabled,status,assigned_by)
values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','REQUESTOR',true,'active','11111111-1111-4111-8111-111111111111'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','APPROVER',true,'active','11111111-1111-4111-8111-111111111111'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','WAREHOUSE',true,'active','11111111-1111-4111-8111-111111111111'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','55555555-5555-4555-8555-555555555555','VIEWER',true,'active','11111111-1111-4111-8111-111111111111')
on conflict(workspace_id,user_id) do update set role=excluded.role,enabled=true,status='active';

set role authenticated;
do $$
declare
 w uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 admin_id uuid:='11111111-1111-4111-8111-111111111111';
 requestor_id uuid:='22222222-2222-4222-8222-222222222222';
 approver_id uuid:='33333333-3333-4333-8333-333333333333';
 warehouse_id uuid:='44444444-4444-4444-8444-444444444444';
 viewer_id uuid:='55555555-5555-4555-8555-555555555555';
 roles text[]:=array['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER'];
 actors uuid[]:=array[
  '11111111-1111-4111-8111-111111111111'::uuid,
  '22222222-2222-4222-8222-222222222222'::uuid,
  '33333333-3333-4333-8333-333333333333'::uuid,
  '44444444-4444-4444-8444-444444444444'::uuid,
  '55555555-5555-4555-8555-555555555555'::uuid
 ];
 i integer; bootstrap jsonb; created jsonb; updated jsonb; approved jsonb; released jsonb;
 rejected jsonb; request_id text; second_id text; third_id text; detail jsonb; page jsonb;
 attachment jsonb; comment jsonb;
begin
 for i in 1..array_length(roles,1) loop
  perform set_config('test.actor',actors[i]::text,true);
  bootstrap:=public.material_request_hub_bootstrap(w);
  if bootstrap->>'role'<>roles[i] then raise exception 'Role bootstrap mismatch for %',roles[i]; end if;
 end loop;

 perform set_config('test.actor',requestor_id::text,true);
 created:=public.material_request_hub_create_request(w,jsonb_build_object(
  'name','CP-MS-CRM-11A.3 request lifecycle fixture','typeOfRequest','Project BOM',
  'sourceInventory','WASS Inventory','typeOfInvoice','No Invoice','requestedQty',3,'remarks','Disposable lifecycle test'
 ));
 request_id:=created->>'id';
 if request_id is null or created->>'version'<>'1' then raise exception 'Request creation failed'; end if;
 comment:=public.material_request_hub_add_update(w,request_id,'Requestor initial comment');
 attachment:=public.material_request_hub_register_attachment(w,request_id,null,
  w::text||'/'||request_id||'/requestor-proof.pdf','requestor-proof.pdf','application/pdf',90);

 updated:=public.material_request_hub_update_request(w,request_id,jsonb_build_object('name','CP-MS-CRM-11A.3 edited fixture'),1);
 if updated->>'version'<>'2' then raise exception 'Requestor edit did not advance version'; end if;

 begin
  perform public.material_request_hub_update_request(w,request_id,jsonb_build_object('name','Stale overwrite'),1);
  raise exception 'Expected stale-version conflict was not raised';
 exception when sqlstate '40001' then null;
 end;

 perform set_config('test.actor',approver_id::text,true);
 begin
  perform public.material_request_hub_create_request(w,jsonb_build_object('name','Approver cannot create'));
  raise exception 'Approver create unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 comment:=public.material_request_hub_add_update(w,request_id,'Approver review comment');
 if comment->>'text_body'<>'Approver review comment' then raise exception 'Approver comment failed'; end if;
 attachment:=public.material_request_hub_register_attachment(w,request_id,null,
  w::text||'/'||request_id||'/approver-proof.pdf','approver-proof.pdf','application/pdf',100);
 if attachment->>'name'<>'approver-proof.pdf' then raise exception 'Approver attachment registration failed'; end if;

 approved:=public.material_request_hub_approve_request(w,request_id,2);
 if approved->>'version'<>'3' or approved->>'approvalStatus' not like '%Approved%' then raise exception 'Approval failed'; end if;
 perform set_config('test.actor',requestor_id::text,true);
 begin
  perform public.material_request_hub_release_request(w,request_id,3);
  raise exception 'Requestor release unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 perform set_config('test.actor',warehouse_id::text,true);
 begin
  perform public.material_request_hub_approve_request(w,request_id,3);
  raise exception 'Warehouse approval unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 comment:=public.material_request_hub_add_update(w,request_id,'Warehouse review comment');
 attachment:=public.material_request_hub_register_attachment(w,request_id,null,
  w::text||'/'||request_id||'/warehouse-proof.pdf','warehouse-proof.pdf','application/pdf',120);
 released:=public.material_request_hub_release_request(w,request_id,3);
 if released->>'version'<>'4' or released->>'releasedDate' is null then raise exception 'Warehouse release failed'; end if;

 detail:=public.material_request_hub_get_request(w,request_id);
 if jsonb_array_length(detail->'updates')<>2 or jsonb_array_length(detail->'assets')<>2 then
  raise exception 'Request detail did not return comments and attachments';
 end if;
 page:=public.material_request_hub_list_requests(w,'{}'::jsonb,'{}'::jsonb,50,null);
 if not exists(select 1 from jsonb_array_elements(page->'items') item where item->>'id'=request_id) then
  raise exception 'Request list did not return the created request';
 end if;

 perform set_config('test.actor',requestor_id::text,true);
 rejected:=public.material_request_hub_create_request(w,jsonb_build_object('name','Rejected request fixture','requestedQty',1));
 second_id:=rejected->>'id';
 begin
  perform public.material_request_hub_approve_request(w,second_id,1);
  raise exception 'Requestor approval unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 perform set_config('test.actor',approver_id::text,true);
 rejected:=public.material_request_hub_reject_request(w,second_id,'Missing supporting specification',1);
 if rejected->>'approvalStatus' not like '%Rejected%' or rejected->>'version'<>'2' then raise exception 'Rejection failed'; end if;
 perform set_config('test.actor',requestor_id::text,true);
 updated:=public.material_request_hub_update_request(w,second_id,jsonb_build_object('remarks','Specification corrected'),2);
 if updated->>'version'<>'3' then raise exception 'Requestor could not edit returned request'; end if;

 perform set_config('test.actor',admin_id::text,true);
 created:=public.material_request_hub_create_request(w,jsonb_build_object('name','Admin request fixture'));
 third_id:=created->>'id';
 updated:=public.material_request_hub_update_request(w,second_id,jsonb_build_object('name','Admin corrected another request'),3);
 if updated->>'version'<>'4' then raise exception 'Administrator could not edit request'; end if;
 approved:=public.material_request_hub_approve_request(w,third_id,1);
 released:=public.material_request_hub_release_request(w,third_id,2);
 if approved->>'version'<>'2' or released->>'version'<>'3' then raise exception 'Administrator lifecycle actions failed'; end if;

 perform set_config('test.actor',viewer_id::text,true);
 bootstrap:=public.material_request_hub_bootstrap(w);
 if bootstrap->'capabilities' <> '["view"]'::jsonb then raise exception 'Viewer capability projection changed'; end if;
 detail:=public.material_request_hub_get_request(w,request_id);
 page:=public.material_request_hub_list_requests(w,'{}'::jsonb,'{}'::jsonb,50,null);
 if detail->>'id'<>request_id or jsonb_array_length(page->'items')<3 then raise exception 'Viewer read path failed'; end if;

 begin
  perform public.material_request_hub_create_request(w,jsonb_build_object('name','Viewer must not create'));
  raise exception 'Viewer create unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 begin
  perform public.material_request_hub_add_update(w,request_id,'Viewer must not comment');
  raise exception 'Viewer comment unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 begin
  perform public.material_request_hub_register_attachment(w,request_id,null,
   w::text||'/'||request_id||'/viewer.pdf','viewer.pdf','application/pdf',100);
  raise exception 'Viewer attachment unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 begin
  perform public.material_request_hub_approve_request(w,request_id,4);
  raise exception 'Viewer approval unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
 begin
  perform public.material_request_hub_release_request(w,request_id,4);
  raise exception 'Viewer release unexpectedly succeeded';
 exception when sqlstate '42501' then null;
 end;
end $$;
reset role;
select 'CP-MS-CRM-11A.3 disposable five-role request lifecycle acceptance passed' as result;
