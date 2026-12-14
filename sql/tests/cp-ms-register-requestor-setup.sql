-- Disposable database only. Minimal board, scope and audit contracts.
create schema auth;
create schema private;
create role anon;
create role authenticated;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('fixture.actor',true),'')::uuid
$$;
create table public.profiles(id uuid primary key,status text,email text,display_name text);
create table private.fixture_roles(user_id uuid,role text,enabled boolean);
create function private.material_request_hub_current_role(ws uuid) returns text language sql stable as $$
 select r.role from private.fixture_roles r join public.profiles p on p.id=r.user_id
 where p.id=auth.uid() and r.enabled and p.status='active' and ws='00000000-0000-4000-8000-000000000001'
$$;
create function private.material_request_hub_has_access(ws uuid) returns boolean language sql stable as $$
 select private.material_request_hub_current_role(ws) is not null
$$;
create function private.material_request_hub_capabilities(role text) returns jsonb language sql immutable as $$
 select case when role='REQUESTOR' then '["view","create","edit","comment","attach"]'::jsonb else '["view"]'::jsonb end
$$;
create function public.current_workspace_id(actor uuid) returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('fixture.workspace',true),''),'00000000-0000-4000-8000-000000000001')::uuid
 where actor=auth.uid()
$$;
create function public.has_module_access(module text,actor uuid) returns boolean language sql stable as $$
 select module='material-request-hub' and actor=auth.uid() and current_setting('fixture.module',true) is distinct from 'deny'
$$;
create table public.work_boards(id uuid primary key,workspace_id uuid,name text,status text,updated_at timestamptz,updated_by uuid);
create table public.work_board_groups(id uuid primary key,board_id uuid references public.work_boards,title text,position integer);
create table public.work_board_columns(id uuid primary key, board_id uuid references public.work_boards,name text,data_type text,system_key text,visible boolean,position integer,config jsonb);
create table public.work_board_items(id uuid primary key default gen_random_uuid(),board_id uuid references public.work_boards,group_id uuid references public.work_board_groups,title text,status text,position integer,created_by uuid,updated_by uuid,archived_at timestamptz);
create table public.work_board_item_values(item_id uuid references public.work_board_items,column_id uuid references public.work_board_columns,value jsonb,updated_by uuid,primary key(item_id,column_id));
create table private.mrh_material_create_requests(request_id uuid primary key,board_id uuid references public.work_boards,item_id uuid references public.work_board_items,actor_id uuid references public.profiles,payload_fingerprint text not null);
create table private.fixture_events(board_id uuid, actor_id uuid,kind text,entity_id text,payload jsonb);
create function public.work_board_log(b uuid, kind text, msg text, entity text, eid text, data jsonb) returns void language sql as $$
 insert into private.fixture_events values(b,auth.uid(),kind,eid,data)
$$;
revoke all on function public.work_board_log(uuid,text,text,text,text,jsonb) from public,anon,authenticated;
create function public.work_board_access(board uuid,action text) returns boolean language sql stable as $$select false$$;
insert into public.profiles values
 ('10000000-0000-4000-8000-000000000001','active','first@example.invalid','First fixture'),
 ('10000000-0000-4000-8000-000000000002','active','second@example.invalid','Second fixture'),
 ('10000000-0000-4000-8000-000000000003','active','viewer@example.invalid','Viewer fixture');
insert into private.fixture_roles values
 ('10000000-0000-4000-8000-000000000001','REQUESTOR',true),
 ('10000000-0000-4000-8000-000000000002','REQUESTOR',true),
 ('10000000-0000-4000-8000-000000000003','VIEWER',true);
insert into public.work_boards values ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','00000000-0000-4000-8000-000000000001','Material Request Hub','active',null,null);
insert into public.work_board_groups values ('21566a87-b287-4a61-b521-bb233956e09e','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Main group',0);
insert into public.work_board_columns values
 ('915dea1d-1020-4145-b92b-2d3e6c9e8d9d','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Quantity','number',null,true,0,'{}'),
 ('0645d313-9384-4c1f-9931-4dfb4e7bba59','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Date required','date',null,true,1,'{}'),
 ('0645d313-9384-4c1f-9931-4dfb4e7bba50','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Buying Price','number',null,true,2,'{}');
