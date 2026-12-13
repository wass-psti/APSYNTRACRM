-- Run only after the existing disposable lifecycle fixture has been installed.
begin;
insert into public.material_request_hub_requests
 (workspace_id,requestor_user_id,name,status,created_at,released_at)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '11111111-1111-4111-8111-111111111111','CP-MS-12A window other '||n,'approved',
 '2026-12-13 14:00:00+00', '2026-12-13 14:30:00+00'
from generate_series(1,128) n;
insert into public.material_request_hub_requests
 (workspace_id,requestor_user_id,name,status,created_at)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '22222222-2222-4222-8222-222222222222','CP-MS-12A window own '||n,'approved',
 '2026-12-13 13:00:00+00'
from generate_series(1,3) n;

set local role authenticated;
do $$
declare
 w constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 filters constant jsonb:='{"name":"CP-MS-12A window"}';
 native constant jsonb:='{"materialRequestView":"mine"}';
 actor constant text:='22222222-2222-4222-8222-222222222222';
 p jsonb; cursor text;
begin
 perform set_config('test.actor',actor,true);
 p:=public.material_request_hub_list_requests(w,filters,'{}',2,null);
 if p->>'cursor'<>'2' or p#>>'{items,0,creator,id}'=actor then
  raise exception 'Legacy offset consumer changed';
 end if;
 p:=public.material_request_hub_list_requests(w,filters,native,2,null);
 cursor:=p->>'cursor';
 if cursor not like 'mrh1|%' or jsonb_array_length(p->'items')<>2
    or exists (select 1 from jsonb_array_elements(p->'items') i where i#>>'{creator,id}' is distinct from actor)
 then raise exception 'Owner filter was not applied before pagination'; end if;
 perform set_config('test.window.cursor',cursor,true);
 perform set_config('test.window.first',p#>>'{items,0,id}',true);
 perform set_config('test.window.second',p#>>'{items,1,id}',true);
end $$;

reset role;
insert into public.material_request_hub_requests
 (workspace_id,requestor_user_id,name,status,created_at)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222',
 'CP-MS-12A window newly inserted','pending','2026-12-13 14:31:00+00');

set local role authenticated;
do $$
declare
 w constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 filters constant jsonb:='{"name":"CP-MS-12A window"}';
 actor constant text:='22222222-2222-4222-8222-222222222222';
 p jsonb;
begin
 perform set_config('test.actor',actor,true);
 p:=public.material_request_hub_list_requests(w,filters,'{"materialRequestView":"mine"}',2,current_setting('test.window.cursor'));
 if jsonb_array_length(p->'items')<>1 or p->>'cursor' is not null
    or p#>>'{items,0,id}' in (current_setting('test.window.first'),current_setting('test.window.second'))
    or p#>>'{items,0,creator,id}' is distinct from actor
 then raise exception 'Keyset returned a duplicate, wrong owner, or skipped the last eligible request'; end if;
 perform set_config('test.actor','44444444-4444-4444-8444-444444444444',true);
 p:=public.material_request_hub_list_requests(w,
  '{"name":"CP-MS-12A window","group":{"release_queue":true}}','{"materialRequestView":"queue"}',50,null);
 if jsonb_array_length(p->'items')<>3 or p->>'cursor' is not null
 then raise exception 'Released records displaced eligible warehouse requests'; end if;
 begin
  perform public.material_request_hub_list_requests('aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb',filters,'{"materialRequestView":"mine"}',10,null);
  raise exception 'Workspace scope changed';
 exception when sqlstate '42501' then null;
 end;
end $$;
reset role;
do $$
begin
 if has_function_privilege('anon','public.material_request_hub_list_requests(uuid,jsonb,jsonb,integer,text)','execute')
 or not has_function_privilege('authenticated','public.material_request_hub_list_requests(uuid,jsonb,jsonb,integer,text)','execute')
 then raise exception 'Existing list grants changed'; end if;
end $$;
rollback;
