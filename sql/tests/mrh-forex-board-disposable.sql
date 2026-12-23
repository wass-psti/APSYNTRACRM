-- Extend the certified B.2 disposable history fixture.
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;
end $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('mrh.fixture_actor',true),'')::uuid$$;
create function public.work_board_access(uuid,text) returns boolean language sql stable as $$
 select auth.uid() is not null and ($2='view' or current_setting('mrh.fixture_edit',true)='yes')
 and ($1<>'3419881a-a980-4df4-89de-28a467955148' or current_setting('mrh.fixture_forex',true)='yes')
$$;
create function private.mrh_sourcing_scope(uuid,uuid) returns uuid language plpgsql stable as $$
declare w uuid;
begin
 select b.workspace_id into w from public.work_boards b join public.work_board_items i on i.board_id=b.id where b.id=$1 and i.id=$2 and b.status='active';
 if w is null or not public.work_board_access($1,'view') then raise exception 'denied' using errcode='42501';end if;
 return w;
end $$;
create table public.work_board_groups(id uuid primary key,board_id uuid,title text);
create table public.work_board_columns(id uuid primary key,board_id uuid,name text,data_type text);
create table public.work_board_item_values(item_id uuid,column_id uuid,value jsonb,primary key(item_id,column_id));
insert into public.work_boards values ('3419881a-a980-4df4-89de-28a467955148','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Foreign Exchange Rate (FOREX)','active');
insert into public.work_board_groups values
 ('03f50e68-8d67-46e0-84b2-b42abcf97dad','3419881a-a980-4df4-89de-28a467955148','USD'),
 ('17853b6b-38e5-4468-b294-e992e5fd2123','3419881a-a980-4df4-89de-28a467955148','EUR');
insert into public.work_board_columns values
 ('3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f','3419881a-a980-4df4-89de-28a467955148','Date','date'),
 ('8828635f-8588-48d5-a94a-72015c486900','3419881a-a980-4df4-89de-28a467955148','Exchange Rate','number');
\i /tmp/mrh-forex-board.sql
select set_config('mrh.fixture_actor','99999999-9999-4999-8999-999999999999',false);
select set_config('mrh.fixture_edit','yes',false);
select set_config('mrh.fixture_forex','yes',false);
do $$
declare
 b constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 fb constant uuid:='3419881a-a980-4df4-89de-28a467955148';
 w constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 i constant uuid:='11111111-1111-4111-8111-111111111111';
 ug constant uuid:='03f50e68-8d67-46e0-84b2-b42abcf97dad';
 eg constant uuid:='17853b6b-38e5-4468-b294-e992e5fd2123';
 dc constant uuid:='3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f';
 rc constant uuid:='8828635f-8588-48d5-a94a-72015c486900';
 u constant uuid:='a0000000-0000-4000-8000-000000000001';
 e constant uuid:='a0000000-0000-4000-8000-000000000002';
 x constant uuid:='a0000000-0000-4000-8000-000000000003';
 y constant uuid:='a0000000-0000-4000-8000-000000000004';
 z constant uuid:='a0000000-0000-4000-8000-000000000005';
 old jsonb; first jsonb; second jsonb; pair jsonb; prior jsonb; n bigint;
begin
 select jsonb_agg(to_jsonb(s) order by id) into prior from private.mrh_fx_snapshots s;
 insert into public.work_board_items values(u,fb,ug,null),(e,fb,eg,null),(x,fb,ug,null),(y,fb,ug,now()),(z,fb,eg,null);
 insert into public.work_board_item_values values
 (u,dc,'"2026-01-10"'),(u,rc,'64.25'),(e,dc,'"2026-02-01"'),(e,rc,'71.49'),
 (x,dc,'"2026-01-01"'),(x,rc,'999'),(y,dc,'"2026-03-01"'),(y,rc,'999'),
 (z,dc,'"2026-02-30"'),(z,rc,'999');
 n:=(select count(*) from private.mrh_fx_snapshots);
 pair:=public.mrh_read_forex_board_rates(b);
 if pair->'usd'->>'rate'<>'64.25000000' or pair->'eur'->>'rate'<>'71.49000000'
 or pair->'usd'->>'date'<>'2026-01-10' or pair->'eur'->>'date'<>'2026-02-01' then raise exception 'latest pair %',pair;end if;
 if (select count(*) from private.mrh_fx_snapshots)<>n then raise exception 'read mutated ledger';end if;
 first:=public.mrh_capture_forex_board_fx(i);
 if first->>'provenance'<>'board_reported' or first->>'observationRef'<>'forex-board:USD:'||u||':2026-01-10:EUR:'||e||':2026-02-01'
 or public.mrh_capture_forex_board_fx(i) is distinct from first then raise exception 'capture/replay %',first;end if;
 update public.work_board_item_values set value='65' where item_id=u and column_id=rc;
 second:=public.mrh_capture_forex_board_fx(i);
 if second->>'snapshotId'=first->>'snapshotId' or private.mrh_fx_read(w,i,(first->>'snapshotId')::uuid) is distinct from first then raise exception 'history changed';end if;
 update public.work_board_item_values set value='"2026-01-10"' where item_id=x and column_id=dc;
 begin perform public.mrh_read_forex_board_rates(b);raise exception 'conflict accepted';exception when sqlstate 'PT409' then null;end;
 update public.work_board_item_values set value='65' where item_id=x and column_id=rc;
 if public.mrh_read_forex_board_rates(b)->'usd'->>'rate'<>'65.00000000' then raise exception 'equal duplicate denied';end if;
 update public.work_board_item_values set value='0' where item_id=x and column_id=rc;
 begin perform public.mrh_read_forex_board_rates(b);raise exception 'invalid latest accepted';exception when sqlstate 'PT409' then null;end;
 update public.work_board_item_values set value='"2999-01-01"' where item_id=x and column_id=dc;
 if public.mrh_read_forex_board_rates(b)->'usd'->>'rate'<>'65.00000000' then raise exception 'future date accepted';end if;
 perform set_config('mrh.fixture_forex','no',true);
 begin perform public.mrh_read_forex_board_rates(b);raise exception 'source denial bypass';exception when insufficient_privilege then null;end;
 perform set_config('mrh.fixture_forex','yes',true);
 perform set_config('mrh.fixture_edit','no',true);
 begin perform public.mrh_capture_forex_board_fx(i);raise exception 'edit denial bypass';exception when insufficient_privilege then null;end;
 perform set_config('mrh.fixture_edit','yes',true);
 perform set_config('mrh.fixture_actor','',true);
 begin perform public.mrh_read_forex_board_rates(b);raise exception 'anonymous accepted';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.mrh_read_forex_board_rates(uuid)','execute') or has_function_privilege('authenticated','private.mrh_forex_board_pair(uuid)','execute') then raise exception 'unexpected grant';end if;
 if (select jsonb_agg(to_jsonb(s) order by id) from private.mrh_fx_snapshots s where provenance<>'board_reported') is distinct from prior then raise exception 'historical snapshots changed';end if;
 raise notice 'CP_MS_CRM_06A_FOREX_BOARD_CONTRACT_PASS';
end $$;
