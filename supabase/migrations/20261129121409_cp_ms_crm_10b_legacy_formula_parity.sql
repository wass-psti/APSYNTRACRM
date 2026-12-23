-- CP-MS-CRM-10B: apply the user-supplied legacy Material Sourcing pricing formulas.
-- Function-only activation: no row updates, table changes, public RPC changes or permission changes.
begin;

-- CP-MS-CRM-10B authoritative legacy formula parity candidate; NOT APPLIED.
-- Reuses mrh-pricing-v1. No table writes, public RPC, provider call or permission changes.
create or replace function private.mrh_calculate_pricing_v1(p_inputs jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare
 fields constant text[]:=array['quantity','buyingPrice','currency','shipping','shipCurrency','usd','eur','source'];
 required_fields constant text[]:=array['quantity','buyingPrice','currency','shipping','shipCurrency','usd','eur'];
 missing text[]:=array[]::text[];
 invalid text[]:=array[]::text[];
 field text;
 raw text;
 amount numeric;
 quantities jsonb:='{}'::jsonb;
 source_status text:='missing';
 source_type text;
 state text;
 buying_php numeric;
 shipping_php numeric;
 landed numeric;
 selling numeric;
 costs jsonb:=null;
begin
 if jsonb_typeof(p_inputs) is distinct from 'object' then
  return jsonb_build_object('formulaVersion','mrh-pricing-v1','formulaContract','legacy-material-sourcing-v1',
   'status','invalid','missing',missing,'invalid',array['input'],'sourceStatus','missing','costs',null);
 end if;
 if exists(select 1 from jsonb_object_keys(p_inputs) as k(name) where not(k.name=any(fields))) then
  invalid:=array_append(invalid,'unexpectedField');
 end if;
 foreach field in array required_fields loop
  if not(p_inputs ? field) or p_inputs->field='null'::jsonb then
   missing:=array_append(missing,field);
   continue;
  end if;
  if jsonb_typeof(p_inputs->field) is distinct from 'string' then
   invalid:=array_append(invalid,field);
   continue;
  end if;
  raw:=p_inputs->>field;
  if field in ('currency','shipCurrency') then
   if raw not in ('PHP','USD','EUR') then invalid:=array_append(invalid,field); end if;
   continue;
  end if;
  -- Preserve the existing NUMERIC(20,6) amount and NUMERIC(20,8) rate domains.
  if length(raw)>21 or (field in ('usd','eur') and raw !~ '^(0|[1-9][0-9]{0,11})([.][0-9]{1,8})?$')
   or (field not in ('usd','eur') and raw !~ '^(0|[1-9][0-9]{0,13})([.][0-9]{1,6})?$') then
   invalid:=array_append(invalid,field);
   continue;
  end if;
  amount:=raw::numeric;
  if field in ('quantity','usd','eur') and amount<=0 then
   invalid:=array_append(invalid,field);
   continue;
  end if;
  quantities:=quantities||jsonb_build_object(field,amount);
 end loop;
 if p_inputs ? 'source' and p_inputs->'source'<>'null'::jsonb then
  if jsonb_typeof(p_inputs->'source') is distinct from 'string' then
   invalid:=array_append(invalid,'source');
   source_status:='invalid';
  else
   source_type:=p_inputs->>'source';
   source_status:=case when source_type in ('Local','Import') then 'known'
    when source_type='Unknown' then 'unknown' else 'unsupported' end;
  end if;
 end if;
 if cardinality(invalid)>0 then state:='invalid';
 elsif cardinality(missing)>0 then state:='incomplete';
 else
  -- PHP inputs pass through unchanged; foreign buying amounts use Currency's stored rate.
  buying_php:=case p_inputs->>'currency' when 'PHP' then (quantities->>'buyingPrice')::numeric
   else round((quantities->>'buyingPrice')::numeric *
    case p_inputs->>'currency' when 'USD' then (quantities->>'usd')::numeric
    when 'EUR' then (quantities->>'eur')::numeric end,2) end;
  -- Foreign shipping amounts use the independent Ship. Cur selector; PHP passes through unchanged.
  shipping_php:=case p_inputs->>'shipCurrency' when 'PHP' then (quantities->>'shipping')::numeric
   else round((quantities->>'shipping')::numeric *
    case p_inputs->>'shipCurrency' when 'USD' then (quantities->>'usd')::numeric
    when 'EUR' then (quantities->>'eur')::numeric end,2) end;
  -- Landed Cost = PHP Equivalent + Ship. PHP/Unit.
  landed:=buying_php+shipping_php;
  -- Preserve the exact nested Import multiplications and do not round this result.
  selling:=case source_type when 'Local' then landed*1.30
   when 'Import' then landed*1.30*1.30 else null end;
  state:=case when source_status='known' then 'complete' else 'partial' end;
  -- Only non-PHP FX conversions round to two decimals; PHP inputs pass through.
  -- SUM and MULTIPLY outputs retain exact numeric precision.
  costs:=jsonb_build_object('php',case when p_inputs->>'currency'='PHP' then trim_scale(buying_php)::text else buying_php::text end,
   'shipPhp',case when p_inputs->>'shipCurrency'='PHP' then trim_scale(shipping_php)::text else shipping_php::text end,
   'landed',trim_scale(landed)::text,
   'totalLanded',trim_scale(landed*(quantities->>'quantity')::numeric)::text,
   'selling',case when selling is null then null else trim_scale(selling)::text end,
   'vatIn',case when selling is null then null else trim_scale(selling*(quantities->>'quantity')::numeric*1.12)::text end);
 end if;
 return jsonb_build_object('formulaVersion','mrh-pricing-v1','formulaContract','legacy-material-sourcing-v1',
  'status',state,'missing',missing,'invalid',invalid,'sourceStatus',source_status,'costs',costs);
end $$;
-- Preserve the existing private function boundary and permissions.
revoke all on function private.mrh_calculate_pricing_v1(jsonb) from public;

create or replace function private.mrh_pricing_input_state(p_item uuid,p_fx uuid)
returns jsonb language sql stable security invoker set search_path='' set timezone='UTC' as $$
 with scope as (
  select b.workspace_id,i.id item_id,b.id board_id
  from public.work_board_items i join public.work_boards b on b.id=i.board_id
  where i.id=p_item and b.id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'
   and i.group_id='21566a87-b287-4a61-b521-bb233956e09e' and i.archived_at is null
   and b.name='Material Request Hub' and b.status='active'
 ), fx as (
  select f.* from private.mrh_fx_snapshots f join scope s
   on f.workspace_id=s.workspace_id and f.item_id=s.item_id where f.id=p_fx
 ), columns as (
  select c.* from public.work_board_columns c join scope s on c.board_id=s.board_id
  where c.name in ('Quantity','Source Type')
 ), public_inputs as (
  select jsonb_object_agg(case c.name when 'Quantity' then 'quantity' else 'source' end,
   jsonb_build_object('columnId',c.id,'valueJson',v.value::text,'updatedAt',v.updated_at::text)) data
  from scope s cross join columns c
  left join public.work_board_item_values v on v.item_id=s.item_id and v.column_id=c.id
 ), private_inputs as (
  select jsonb_object_agg(f.input_key,jsonb_build_object('valueJson',v.value::text,'revision',v.revision::text)) data
  from scope s cross join (values ('buyingPrice','Buying Price'),('currency','Currency'),
   ('shipping','Shipping Cost'),('shipCurrency','Shipping Cost Currency'),
   ('usd','Ex. Rate USD'),('eur','Ex. Rate EUR')) f(input_key,field_name)
  left join private.mrh_sourcing_sensitive_cells v on v.board_id=s.board_id
   and v.workspace_id=s.workspace_id and v.item_id=s.item_id and v.field_name=f.field_name
  where f.input_key not in ('usd','eur') or exists(select 1 from fx where provenance='legacy_unverified')
 )
 select jsonb_build_object('workspaceId',s.workspace_id,'formulaContract','legacy-material-sourcing-v1','itemId',s.item_id,
  'fxSnapshotId',p_fx,'fxProvenance',(select provenance from fx),
  'public',(select data from public_inputs),'private',(select data from private_inputs))
 from scope s
 where (p_fx is null or exists(select 1 from fx))
  and (select count(*) from columns)=2
  and (select count(distinct name) from columns)=2
  and (select count(*) from columns where visible and system_key is null
   and data_type=case name when 'Quantity' then 'number' else 'dropdown' end
   and (column_key like 'custom:%' or column_key like 'custom_%'
    or (name='Quantity' and column_key like 'col_%')))=2
$$;

comment on function private.mrh_calculate_pricing_v1(jsonb) is
 'mrh-pricing-v1; formulaContract=legacy-material-sourcing-v1; PHP amounts pass through unchanged, foreign buying and shipping conversions use their independent currency selectors and round to 2 decimals; all later formulas retain exact numeric precision.';

comment on function private.mrh_pricing_input_state(uuid,uuid) is
 'Pricing input identity includes formulaContract=legacy-material-sourcing-v1 so older immutable v1 receipts remain preserved and become stale without being rewritten.';

commit;
