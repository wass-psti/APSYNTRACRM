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
