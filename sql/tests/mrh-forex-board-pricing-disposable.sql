-- Run after existing B.2, B.3 and B.4 disposable fixtures.
-- No production data or authentication secrets.
create table public.work_board_groups(id uuid primary key,board_id uuid,title text);
insert into public.work_boards values
 ('3419881a-a980-4df4-89de-28a467955148','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Foreign Exchange Rate (FOREX)','active');
insert into public.work_board_groups values
 ('03f50e68-8d67-46e0-84b2-b42abcf97dad','3419881a-a980-4df4-89de-28a467955148','USD'),
 ('17853b6b-38e5-4468-b294-e992e5fd2123','3419881a-a980-4df4-89de-28a467955148','EUR');
insert into public.work_board_columns values
 ('3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f','3419881a-a980-4df4-89de-28a467955148','Date','date','custom:date',null,true),
 ('8828635f-8588-48d5-a94a-72015c486900','3419881a-a980-4df4-89de-28a467955148','Exchange Rate','number','custom:rate',null,true);
\i /tmp/mrh-forex-board.sql
select set_config('mrh.fixture_actor','99999999-9999-4999-8999-999999999999',false);
select set_config('mrh.fixture_edit','yes',false);
select set_config('mrh.fixture_commercial','yes',false);
do $$
declare
 i constant uuid:='55555555-5555-4555-8555-555555555555';
 w constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 b constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 fb constant uuid:='3419881a-a980-4df4-89de-28a467955148';
 ug constant uuid:='03f50e68-8d67-46e0-84b2-b42abcf97dad';
 eg constant uuid:='17853b6b-38e5-4468-b294-e992e5fd2123';
 dc constant uuid:='3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f';
 rc constant uuid:='8828635f-8588-48d5-a94a-72015c486900';
 u constant uuid:='a0000000-0000-4000-8000-000000000001';
 e constant uuid:='a0000000-0000-4000-8000-000000000002';
 draft constant jsonb:='{"quantity":"4","source":"Import","buyingPrice":"120.36","currency":"USD","shipping":"20","shipCurrency":"EUR"}';
 before_state jsonb; captured jsonb; ctx jsonb; saved jsonb; second jsonb; fx uuid; next_fx uuid; old_receipt jsonb;
begin
 insert into public.work_board_items values(u,fb,ug,null),(e,fb,eg,null);
 insert into public.work_board_item_values(item_id,column_id,value) values
 (u,dc,'"2026-01-10"'),(u,rc,'64.25'),(e,dc,'"2026-02-01"'),(e,rc,'71.49');
 before_state:=public.mrh_pricing_context(i,null,null)->'state';
 captured:=public.mrh_capture_forex_board_fx(i);
 fx:=(captured->>'snapshotId')::uuid;
 ctx:=public.mrh_pricing_context(i,fx,null);
 if ctx->'state'->'public' is distinct from before_state->'public'
 or ctx->'state'->'private' is distinct from before_state->'private'
 or not exists(select 1 from jsonb_array_elements(ctx->'snapshots') s where s->>'snapshotId'=fx::text and s->>'provenance'='board_reported')
 then raise exception 'board FX context mismatch';end if;
 saved:=public.mrh_save_pricing_atomic(i,fx,ctx->'state',draft);
 if saved->'pricingInputs'->>'usd'<>'64.25000000' or saved->'pricingInputs'->>'eur'<>'71.49000000'
 or saved->'calculation' is distinct from private.mrh_calculate_pricing_v1(draft||'{"usd":"64.25000000","eur":"71.49000000"}')
 then raise exception 'board pricing result mismatch %',saved;end if;
 old_receipt:=public.mrh_pricing_context(i,fx,(saved->>'pricingVersionId')::uuid)->'receipt';
 if old_receipt is distinct from saved then raise exception 'saved price not reproducible';end if;
 update public.work_board_item_values set value='65.25' where item_id=u and column_id=rc;
 next_fx:=(public.mrh_capture_forex_board_fx(i)->>'snapshotId')::uuid;
 if next_fx=fx then raise exception 'updated source reused stale snapshot';end if;
 ctx:=public.mrh_pricing_context(i,next_fx,null);
 second:=public.mrh_save_pricing_atomic(i,next_fx,ctx->'state',draft);
 if second->>'pricingVersionId'=saved->>'pricingVersionId'
 or second->'pricingInputs'->>'usd'<>'65.25000000'
 or public.mrh_pricing_context(i,fx,(saved->>'pricingVersionId')::uuid)->'receipt' is distinct from old_receipt
 then raise exception 'history changed after FX update';end if;
 raise notice 'CP_MS_CRM_06A1_BOARD_PRICING_SAVE_HISTORY_PASS';
end $$;
