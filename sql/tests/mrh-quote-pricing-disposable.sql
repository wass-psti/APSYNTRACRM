-- Extend the actual disposable pricing / FOREX contracts with procurement.
create table public.workspaces(id uuid primary key);
create table public.profiles(id uuid primary key);
insert into public.workspaces values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.profiles values ('99999999-9999-4999-8999-999999999999');
create function public.current_workspace_id(uuid) returns uuid language sql stable as $$select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid$$;
create function public.has_module_access(text,uuid) returns boolean language sql stable as $$select true$$;
create function private.material_request_hub_current_role(uuid) returns text language sql stable as $$select 'ADMIN'::text$$;
create table public.order_intake_registry(id uuid,workspace_id uuid,record_kind text,archived boolean);
create table public.work_board_events(event_type text,entity_id text,payload jsonb);
create function public.work_board_log(uuid,text,text,text,text,jsonb) returns void language sql as $$insert into public.work_board_events values ($2,$5,$6)$$;
\i /tmp/mrh-procurement.sql
\i /tmp/mrh-quote-pricing.sql
select set_config('mrh.fixture_actor','99999999-9999-4999-8999-999999999999',false);
select set_config('mrh.fixture_edit','yes',false);
select set_config('mrh.fixture_commercial','yes',false);
do $$
declare
 i constant uuid:='55555555-5555-4555-8555-555555555555';
 j constant uuid:='22222222-2222-4222-8222-222222222222';
 rfq constant uuid:='a0000000-0000-4000-8000-000000000101';
 q constant uuid:='a0000000-0000-4000-8000-000000000102';
 op uuid:=gen_random_uuid(); today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
 terms jsonb; reviewed jsonb; saved jsonb; before_prices bigint; before_fx bigint; earlier jsonb; orig_history jsonb;
begin
 select count(*) into before_prices from private.mrh_pricing_versions;
 select count(*) into before_fx from private.mrh_fx_snapshots;
 select jsonb_agg(to_jsonb(v) order by id) into orig_history from private.mrh_pricing_versions v;
 perform public.mrh_procurement_apply(i,rfq,gen_random_uuid(),0,'create',jsonb_build_object('reference','QA-RFQ','issued_on',today,'due_on',today+30));
 terms:=jsonb_build_object('quote_id',q,'supplier','QA Supplier','reference','Q-1','issued_on',today,'valid_until',today+30,
 'quantity',3,'unit_price',100,'currency','USD','shipping_total',100,'shipping_currency','PHP','tax_basis','tax_exclusive','lead_weeks',1);
 perform public.mrh_procurement_apply(i,rfq,gen_random_uuid(),1,'add_quote',terms);
 begin perform public.mrh_review_selected_quote_pricing(i,rfq,2,'Import');raise exception 'unselected quotation accepted';exception when sqlstate 'PT409' then null;end;
 perform public.mrh_procurement_apply(i,rfq,gen_random_uuid(),2,'select_quote',jsonb_build_object('quote_id',q,'reason','QA'));
 reviewed:=public.mrh_review_selected_quote_pricing(i,rfq,3,'Import');
 if reviewed#>>'{draft,shipping}'<>'33.333333' or reviewed#>>'{freight,quotedPhp}'<>'100.00'
 or reviewed#>>'{freight,allocatedPhp}'<>'100.00' or reviewed#>>'{freight,differencePhp}'<>'0.00'
 or reviewed->>'quoteId'<>q::text or reviewed->>'quoteRevision'<>'1' then raise exception 'allocation mismatch %',reviewed;end if;
 if (select count(*) from private.mrh_pricing_versions)<>before_prices or (select count(*) from private.mrh_fx_snapshots)<>before_fx then raise exception 'review wrote data';end if;
 begin perform public.mrh_save_selected_quote_pricing(i,op,jsonb_set(reviewed,'{draft,shipping}','"100"'));raise exception 'tampered review accepted';exception when sqlstate 'PT409' then null;end;
 begin perform public.mrh_save_selected_quote_pricing(j,op,reviewed);raise exception 'wrong item accepted';exception when sqlstate 'PT409' or insufficient_privilege then null;end;
 perform set_config('mrh.fixture_edit','no',true);
 begin perform public.mrh_save_selected_quote_pricing(i,op,reviewed);raise exception 'viewer write accepted';exception when insufficient_privilege then null;end;
 perform set_config('mrh.fixture_edit','yes',true);
 update public.work_board_item_values set value='66.25' where item_id='a0000000-0000-4000-8000-000000000001' and column_id='8828635f-8588-48d5-a94a-72015c486900';
 begin perform public.mrh_save_selected_quote_pricing(i,op,reviewed);raise exception 'changed FOREX accepted';exception when sqlstate 'PT409' then null;end;
 reviewed:=public.mrh_review_selected_quote_pricing(i,rfq,3,'Import');
 perform set_config('mrh.fixture_fail','yes',true);
 begin perform public.mrh_save_selected_quote_pricing(i,op,reviewed);raise exception 'writer failure not rolled back';exception when sqlstate '22023' then null;end;
 perform set_config('mrh.fixture_fail','no',true);
 if (select count(*) from private.mrh_pricing_versions)<>before_prices or (select count(*) from private.mrh_fx_snapshots)<>before_fx or exists(select 1 from private.mrh_quote_pricing_links) then raise exception 'partial save';end if;
 saved:=public.mrh_save_selected_quote_pricing(i,op,reviewed);
 if saved->'review' is distinct from reviewed or saved#>'{pricing,calculation}' is distinct from reviewed->'calculation'
 or saved is distinct from public.mrh_save_selected_quote_pricing(i,op,reviewed)
 or saved is distinct from public.mrh_read_quote_pricing_links(i,op)->'rows'->0
 or (select count(*) from private.mrh_quote_pricing_links)<>1
 or (select count(*) from public.work_board_events where event_type='sourcing.quote_pricing_saved')<>1 then raise exception 'save/readback/replay mismatch %',saved;end if;
 if (select jsonb_agg(to_jsonb(v) order by id) from private.mrh_pricing_versions v where id<>(saved#>>'{pricing,pricingVersionId}')::uuid) is distinct from orig_history then raise exception 'original history changed';end if;
 begin update private.mrh_quote_pricing_links set review='{}' where operation_id=op;raise exception 'mutable link';exception when check_violation then null;end;
 perform public.mrh_procurement_apply(i,rfq,gen_random_uuid(),3,'reopen','{}');
 begin perform public.mrh_save_selected_quote_pricing(i,gen_random_uuid(),reviewed);raise exception 'stale selection accepted';exception when sqlstate 'PT409' then null;end;
 perform public.mrh_procurement_apply(i,rfq,gen_random_uuid(),4,'amend_quote',terms||'{"tax_basis":"tax_inclusive"}');
 perform public.mrh_procurement_apply(i,rfq,gen_random_uuid(),5,'select_quote',jsonb_build_object('quote_id',q,'reason','QA inclusive'));
 begin perform public.mrh_review_selected_quote_pricing(i,rfq,6,'Import');raise exception 'tax basis silently changed';exception when sqlstate '22023' then null;end;
 if saved is distinct from public.mrh_read_quote_pricing_links(i,op)->'rows'->0 then raise exception 'historical link changed';end if;
 if has_function_privilege('anon','public.mrh_save_selected_quote_pricing(uuid,uuid,jsonb)','execute') or has_table_privilege('authenticated','private.mrh_quote_pricing_links','select') then raise exception 'unexpected permission';end if;
 raise notice 'CP_MS_CRM_07_QUOTE_PRICING_CONTRACT_PASS';
end $$;
