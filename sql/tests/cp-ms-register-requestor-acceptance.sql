-- Disposable database only. Never change production users or material rows.
grant execute on function public.material_request_hub_bootstrap(uuid) to authenticated;
revoke all on function public.material_request_hub_bootstrap(uuid) from public,anon;
set role authenticated;
select set_config('fixture.actor','10000000-0000-4000-8000-000000000001',false);
do $$
declare
 req uuid:='20000000-0000-4000-8000-000000000001';
 fresh uuid:='20000000-0000-4000-8000-000000000002';
 ws constant uuid:='00000000-0000-4000-8000-000000000001';
 saved jsonb;
 f jsonb:='[{"name":"Quantity","value":3},{"name":"Date required","value":"2026-12-15"}]';
begin
 if public.work_board_access('617c4c0f-e343-4b3b-8456-50d47dcbaf99','edit') then raise exception 'Fixture gained board edit'; end if;
 if (public.material_request_hub_bootstrap(ws)->>'registerCreate')::boolean is distinct from true then raise exception 'Missing capability'; end if;
 if public.mrh_requestor_register_create_v1(req)->>'status'<>'unresolved' then raise exception 'Unexpected receipt'; end if;
 saved:=public.mrh_requestor_register_create_v1(req,'Fixture part',f);
 if (saved->>'created')::boolean is distinct from true then raise exception 'No create'; end if;
 if public.mrh_requestor_register_create_v1(req)->>'item_id' is distinct from saved->>'item_id' then raise exception 'No recovery'; end if;
 if (public.mrh_requestor_register_create_v1(req,'Fixture part',f)->>'created')::boolean is distinct from false then raise exception 'Duplicate create'; end if;
 begin perform public.mrh_requestor_register_create_v1(req,'Different part',f);
  raise exception 'Changed retry passed'; exception when sqlstate 'PT409' then null; end;
 begin perform public.mrh_requestor_register_create_v1(fresh,'Protected','[{"name":"Buying Price","value":5}]');
  raise exception 'Protected create passed'; exception when sqlstate '22023' then null; end;
 begin perform public.mrh_requestor_register_create_v1(fresh,'Invalid','[{"name":"Quantity","value":-1}]');
  raise exception 'Invalid numeric field passed'; exception when sqlstate '22023' then null; end;
 begin perform public.mrh_requestor_register_create_v1(fresh,'Invalid','[{"name":"Date required","value":"2026-02-30"}]');
  raise exception 'Invalid date passed'; exception when sqlstate '22008' then null; end;
 perform set_config('fixture.actor','10000000-0000-4000-8000-000000000002',false);
 if public.mrh_requestor_register_create_v1(req)->>'status'<>'unresolved' then raise exception 'Other user saw receipt'; end if;
 begin perform public.mrh_requestor_register_create_v1(req,'Fixture part',f);
  raise exception 'Other user reused receipt'; exception when sqlstate 'PT409' then null; end;
 perform set_config('fixture.actor','10000000-0000-4000-8000-000000000003',false);
 if (public.material_request_hub_bootstrap(ws)->>'registerCreate')::boolean is distinct from false then raise exception 'Viewer was granted create'; end if;
 begin perform public.mrh_requestor_register_create_v1(fresh,'Viewer','[]');
  raise exception 'Viewer created material'; exception when insufficient_privilege then null; end;
 perform set_config('fixture.actor','10000000-0000-4000-8000-000000000001',false);
 perform set_config('fixture.workspace','30000000-0000-4000-8000-000000000001',false);
 begin perform public.mrh_requestor_register_create_v1(fresh,'Wrong workspace','[]');
  raise exception 'Cross-workspace create passed'; exception when insufficient_privilege then null; end;
 perform set_config('fixture.workspace',ws::text,false);
 perform set_config('fixture.module','deny',false);
 begin perform public.mrh_requestor_register_create_v1(fresh,'Denied entry','[]');
  raise exception 'Disabled module create passed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update private.fixture_roles set enabled=false where user_id='10000000-0000-4000-8000-000000000001';
set role authenticated;
select set_config('fixture.module','allow',false);
do $$begin
 begin perform public.mrh_requestor_register_create_v1('20000000-0000-4000-8000-000000000002','Revoked','[]');
  raise exception 'Revoked Requestor created entry'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$begin
 if (select count(*) from public.work_board_items)<>1 or (select count(*) from private.mrh_material_create_requests)<>1
    or (select count(*) from private.fixture_events)<>1 or (select count(*) from public.work_board_item_values)<>2
    or not exists(select 1 from public.work_board_items where title='Fixture part'
     and created_by='10000000-0000-4000-8000-000000000001' and group_id='21566a87-b287-4a61-b521-bb233956e09e')
    or has_function_privilege('anon','public.mrh_requestor_register_create_v1(uuid,text,jsonb)','execute') then
  raise exception 'Write, audit or privilege scope mismatch';
 end if;
end $$;
