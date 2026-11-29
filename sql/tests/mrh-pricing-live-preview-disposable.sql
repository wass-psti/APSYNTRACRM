-- CP-MS-CRM-10C disposable integration test.
-- Run after the 10B projection fixture in an isolated PostgreSQL container.
\i /tmp/mrh-forex-board.sql
insert into public.work_boards values
 ('3419881a-a980-4df4-89de-28a467955148','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Foreign Exchange Rate (FOREX)','active');
insert into public.work_board_groups values
 ('03f50e68-8d67-46e0-84b2-b42abcf97dad','3419881a-a980-4df4-89de-28a467955148','USD'),
 ('17853b6b-38e5-4468-b294-e992e5fd2123','3419881a-a980-4df4-89de-28a467955148','EUR');
insert into public.work_board_columns values
 ('3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f','3419881a-a980-4df4-89de-28a467955148','Date','date','custom:date',null,true),
 ('8828635f-8588-48d5-a94a-72015c486900','3419881a-a980-4df4-89de-28a467955148','Exchange Rate','number','custom:rate',null,true);
insert into public.work_board_items values
 ('a0000000-0000-4000-8000-000000000001','3419881a-a980-4df4-89de-28a467955148','03f50e68-8d67-46e0-84b2-b42abcf97dad',null),
 ('a0000000-0000-4000-8000-000000000002','3419881a-a980-4df4-89de-28a467955148','03f50e68-8d67-46e0-84b2-b42abcf97dad',null),
 ('a0000000-0000-4000-8000-000000000003','3419881a-a980-4df4-89de-28a467955148','17853b6b-38e5-4468-b294-e992e5fd2123',null),
 ('a0000000-0000-4000-8000-000000000004','3419881a-a980-4df4-89de-28a467955148','17853b6b-38e5-4468-b294-e992e5fd2123',null);
insert into public.work_board_item_values(item_id,column_id,value) values
 ('a0000000-0000-4000-8000-000000000001','3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f',to_jsonb(to_char((statement_timestamp() at time zone 'Asia/Manila')::date-2,'YYYY-MM-DD'))),
 ('a0000000-0000-4000-8000-000000000001','8828635f-8588-48d5-a94a-72015c486900','63.00'),
 ('a0000000-0000-4000-8000-000000000002','3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f',to_jsonb(to_char((statement_timestamp() at time zone 'Asia/Manila')::date,'YYYY-MM-DD'))),
 ('a0000000-0000-4000-8000-000000000002','8828635f-8588-48d5-a94a-72015c486900','64.25'),
 ('a0000000-0000-4000-8000-000000000003','3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f',to_jsonb(to_char((statement_timestamp() at time zone 'Asia/Manila')::date-1,'YYYY-MM-DD'))),
 ('a0000000-0000-4000-8000-000000000003','8828635f-8588-48d5-a94a-72015c486900','70.00'),
 ('a0000000-0000-4000-8000-000000000004','3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f',to_jsonb(to_char((statement_timestamp() at time zone 'Asia/Manila')::date,'YYYY-MM-DD'))),
 ('a0000000-0000-4000-8000-000000000004','8828635f-8588-48d5-a94a-72015c486900','71.49');

\i /tmp/cp-ms-crm-10c.sql
select set_config('mrh.fixture_actor','99999999-9999-4999-8999-999999999999',false);
select set_config('mrh.fixture_edit','yes',false);
select set_config('mrh.fixture_commercial','yes',false);

do $$
declare
 b constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 g constant uuid:='21566a87-b287-4a61-b521-bb233956e09e';
 w constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 stale_item constant uuid:='77777777-7777-4777-8777-777777777777';
 missing_item constant uuid:='88888888-8888-4888-8888-888888888888';
 partial_item constant uuid:='abababab-abab-4bab-8bab-abababababab';
 incomplete_item constant uuid:='99999999-9999-4999-8999-999999999991';
 current_item constant uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
 quantity_col constant uuid:='10000000-0000-4000-8000-000000000001';
 source_col constant uuid:='10000000-0000-4000-8000-000000000002';
 usd_old constant uuid:='a0000000-0000-4000-8000-000000000001';
 eur_old constant uuid:='a0000000-0000-4000-8000-000000000003';
 eur_new constant uuid:='a0000000-0000-4000-8000-000000000004';
 fx uuid;
 result jsonb;
 stale_row jsonb;
 missing_row jsonb;
 partial_row jsonb;
 incomplete_row jsonb;
 current_row jsonb;
 versions_before bigint;
 fx_before bigint;
begin
 -- A stale row with complete current inputs must receive a live preview.
 -- The saved version remains untouched.
 insert into public.work_board_item_values(item_id,column_id,value) values
  (missing_item,quantity_col,'2'),(missing_item,source_col,'"Import"'),
  (current_item,quantity_col,'1'),(current_item,source_col,'"Local"');
 insert into private.mrh_sourcing_sensitive_cells values
  (b,w,missing_item,'Buying Price','1',1),
  (b,w,missing_item,'Currency','"USD"',1),
  (b,w,missing_item,'Shipping Cost','0.5',1),
  (b,w,missing_item,'Shipping Cost Currency','"EUR"',1),
  (b,w,current_item,'Buying Price','5',1),
  (b,w,current_item,'Currency','"PHP"',1),
  (b,w,current_item,'Shipping Cost','0',1),
  (b,w,current_item,'Shipping Cost Currency','"PHP"',1);
 insert into public.work_board_items values
  (incomplete_item,b,g,null),(current_item,b,g,null);

 fx:=private.mrh_fx_capture_provider(current_item,'63','70','Synthetic saved provider','10c-current','2026-01-01','2026-01-02');
 perform private.mrh_pricing_persist(current_item,fx,private.mrh_pricing_input_state(current_item,fx));

 versions_before:=(select count(*) from private.mrh_pricing_versions);
 fx_before:=(select count(*) from private.mrh_fx_snapshots);
 result:=public.mrh_pricing_board_projection(b);

 if result->'coverage' is distinct from
  '{"total":5,"current":1,"missing":2,"stale":1,"partial":1,"incomplete":0,"unavailable":0}'::jsonb then
  raise exception '10C coverage mismatch: %',result->'coverage';
 end if;
 if result->'previewFx'->>'boardId'<>'3419881a-a980-4df4-89de-28a467955148'
  or result->'previewFx'->'usd'->>'rate'<>'64.25000000'
  or result->'previewFx'->'eur'->>'rate'<>'71.49000000' then
  raise exception 'latest independent FOREX pair not selected: %',result->'previewFx';
 end if;

 select x into stale_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=stale_item::text;
 if stale_row->>'state'<>'stale' or stale_row->>'previewStatus'<>'complete'
  or stale_row->'costs'<>'null'::jsonb
  or stale_row->'previewCosts'->>'php'<>'0.3'
  or stale_row->'previewCosts'->>'shipPhp'<>'0.2'
  or stale_row->'previewCosts'->>'landed'<>'0.5'
  or stale_row->'previewCosts'->>'totalLanded'<>'2'
  or stale_row->'previewCosts'->>'selling'<>'0.65'
  or stale_row->'previewCosts'->>'vatIn'<>'2.912' then
  raise exception 'stale live preview mismatch: %',stale_row;
 end if;

 select x into missing_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=missing_item::text;
 if missing_row->>'state'<>'missing' or missing_row->>'previewStatus'<>'complete'
  or missing_row->'previewCosts'->>'php'<>'64.25'
  or missing_row->'previewCosts'->>'shipPhp'<>'35.75'
  or missing_row->'previewCosts'->>'landed'<>'100'
  or missing_row->'previewCosts'->>'totalLanded'<>'200'
  or missing_row->'previewCosts'->>'selling'<>'169'
  or missing_row->'previewCosts'->>'vatIn'<>'378.56' then
  raise exception 'unpriced live preview mismatch: %',missing_row;
 end if;

 select x into partial_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=partial_item::text;
 if partial_row->>'state'<>'partial' or partial_row->'previewStatus'<>'null'
  or partial_row->'previewCosts'<>'null'::jsonb
  or partial_row->'costs'->'selling'<>'null'::jsonb then
  raise exception 'saved partial pricing was not preserved: %',partial_row;
 end if;

 select x into incomplete_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=incomplete_item::text;
 if incomplete_row->>'state'<>'missing' or incomplete_row->>'previewStatus'<>'incomplete'
  or incomplete_row->'previewCosts'<>'null'::jsonb then
  raise exception 'incomplete input fabricated a preview: %',incomplete_row;
 end if;

 select x into current_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=current_item::text;
 if current_row->>'state'<>'current' or current_row->'previewStatus'<>'null'
  or current_row->'previewCosts'<>'null'::jsonb
  or current_row->'costs'->>'selling'<>'6.5' then
  raise exception 'current saved pricing was replaced: %',current_row;
 end if;
 if (result->'totals'->>'buying')::numeric<>5
  or (result->'totals'->>'shipping')::numeric<>0
  or (result->'totals'->>'landed')::numeric<>5
  or (result->'totals'->>'sellingVatIn')::numeric<>7.28 then
  raise exception 'saved-only totals changed: %',result->'totals';
 end if;
 if (select count(*) from private.mrh_pricing_versions)<>versions_before
  or (select count(*) from private.mrh_fx_snapshots)<>fx_before then
  raise exception 'projection wrote pricing or FX history';
 end if;

 -- Missing/invalid board FX disables only previews. Saved current/partial
 -- pricing remains readable and the projection still succeeds.
 delete from public.work_board_item_values
 where item_id in (eur_old,eur_new) and column_id='8828635f-8588-48d5-a94a-72015c486900';
 result:=public.mrh_pricing_board_projection(b);
 if result->'previewFx'<>'null'::jsonb then raise exception 'missing EUR board rate was not reported';end if;
 select x into stale_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=stale_item::text;
 select x into current_row from jsonb_array_elements(result->'rows') x where x->>'itemId'=current_item::text;
 if stale_row->>'previewStatus'<>'unavailable' or stale_row->'previewCosts'<>'null'::jsonb
  or current_row->>'state'<>'current' or current_row->'costs'->>'selling'<>'6.5' then
  raise exception 'FX absence affected saved pricing or fabricated preview: %',result;
 end if;
 if (select count(*) from private.mrh_pricing_versions)<>versions_before
  or (select count(*) from private.mrh_fx_snapshots)<>fx_before then
  raise exception 'missing-FX projection wrote pricing or FX history';
 end if;
 raise notice 'CP_MS_CRM_10C_READ_ONLY_LIVE_PRICING_PREVIEW_PASS';
end $$;
