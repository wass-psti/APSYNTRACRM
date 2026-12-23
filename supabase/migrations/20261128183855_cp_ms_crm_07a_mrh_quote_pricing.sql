-- CP-MS-CRM-07 candidate only; not applied.
-- The existing pricing engine, FOREX source and procurement revisions remain authoritative.
begin;
create table private.mrh_quote_pricing_links (
 operation_id uuid primary key,
 workspace_id uuid not null,
 item_id uuid not null,
 actor_id uuid not null,
 rfq_id uuid not null,
 rfq_revision bigint not null check(rfq_revision>0),
 quote_id uuid not null,
 quote_revision bigint not null check(quote_revision>0),
 pricing_version_id uuid not null references private.mrh_pricing_versions(id),
 review jsonb not null check(jsonb_typeof(review)='object'),
 recorded_at timestamptz not null default clock_timestamp()
);
create index mrh_quote_pricing_item_history on private.mrh_quote_pricing_links(workspace_id,item_id,recorded_at desc,operation_id);
alter table private.mrh_quote_pricing_links enable row level security;
revoke all on private.mrh_quote_pricing_links from public,anon,authenticated;
create trigger mrh_quote_pricing_immutable before update or delete on private.mrh_quote_pricing_links
 for each row execute function private.mrh_pricing_immutable();
create trigger mrh_quote_pricing_no_truncate before truncate on private.mrh_quote_pricing_links
 for each statement execute function private.mrh_pricing_immutable();

-- Read a selected, current RFQ revision; no mutation or implicit selection.
-- Preserve original total freight and expose the v1 allocation residual.
create function private.mrh_quote_pricing_review(p_item uuid,p_rfq uuid,p_revision bigint,p_source text)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 b constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 w uuid; r private.mrh_procurement_revisions%rowtype; q jsonb; qty numeric; freight numeric; per_unit numeric;
 pair jsonb; state jsonb; draft jsonb; calc jsonb; rate numeric; quoted_php numeric; allocated_php numeric;
 today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
begin
 w:=private.mrh_procurement_scope(p_item);
 if p_source is null or p_source not in ('Local','Import') then raise exception 'Select a sourcing channel for pricing' using errcode='22023';end if;
 select * into r from private.mrh_procurement_revisions where workspace_id=w and item_id=p_item and rfq_id=p_rfq order by revision desc limit 1;
 if not found or r.revision is distinct from p_revision or r.snapshot->>'status' not in ('selected','po_linked') then
  raise exception 'Selected RFQ revision changed; review current selection' using errcode='PT409';end if;
 select value into q from jsonb_array_elements(r.snapshot->'quotes')
 where value->>'id'=r.snapshot#>>'{selection,quote_id}' and value->>'revision'=r.snapshot#>>'{selection,quote_revision}';
 if q is null then raise exception 'Selected quotation unavailable' using errcode='PT409';end if;
 -- Tax-inclusive or unspecified supplier terms need explicit commercial
 -- normalization, not an assumed VAT deduction or duplicate tax.
 if q->>'tax_basis' is distinct from 'tax_exclusive' then raise exception 'Quotation tax basis needs review before applying pricing' using errcode='22023';end if;
 if (q->>'issued_on')::date>today or (q->>'valid_until')::date<today then raise exception 'Selected quotation is not currently valid' using errcode='PT409';end if;
 qty:=(q->>'quantity')::numeric; freight:=(q->>'shipping_total')::numeric;
 if qty<=0 or freight<0 then raise exception 'Invalid quotation allocation' using errcode='22023';end if;
 per_unit:=round(freight/qty,6);
 pair:=public.mrh_read_forex_board_rates(b);
 state:=private.mrh_pricing_input_state(p_item,null);
 if state is null or state->>'workspaceId'<>w::text then raise exception 'Pricing context unavailable' using errcode='PT409';end if;
 draft:=jsonb_build_object('quantity',trim_scale(qty)::text,'source',p_source,'buyingPrice',trim_scale((q->>'unit_price')::numeric)::text,
  'currency',q->>'currency','shipping',trim_scale(per_unit)::text,'shipCurrency',q->>'shipping_currency');
 calc:=private.mrh_calculate_pricing_v1(draft||jsonb_build_object('usd',pair#>>'{usd,rate}','eur',pair#>>'{eur,rate}'));
 if calc->>'status'<>'complete' then raise exception 'Quotation cannot be represented by current pricing inputs' using errcode='22023';end if;
 rate:=case q->>'shipping_currency' when 'USD' then (pair#>>'{usd,rate}')::numeric when 'EUR' then (pair#>>'{eur,rate}')::numeric else 1 end;
 quoted_php:=round(freight*rate,2);
 allocated_php:=round((calc#>>'{costs,shipPhp}')::numeric*qty,2);
 return jsonb_build_object('workspaceId',w,'itemId',p_item,'rfqId',r.rfq_id,'rfqRevision',r.revision,
  'quoteId',q->>'id','quoteRevision',(q->>'revision')::bigint,
  'quote',q-array['supplier_source_id','notes'],'draft',draft,'forex',pair,'state',state,'calculation',calc,
  'freight',jsonb_build_object('quotedTotal',trim_scale(freight)::text,'currency',q->>'shipping_currency',
   'perUnit',trim_scale(per_unit)::text,'quotedPhp',quoted_php::text,'allocatedPhp',allocated_php::text,'differencePhp',(allocated_php-quoted_php)::text));
end $$;

create function public.mrh_review_selected_quote_pricing(p_item uuid,p_rfq uuid,p_revision bigint,p_source text)
returns jsonb language sql stable security definer set search_path='' as $$
 select private.mrh_quote_pricing_review(p_item,p_rfq,p_revision,p_source)
$$;

-- One transaction: current selection + reviewed terms + current board FX +
-- existing atomic pricing save + immutable provenance. Replays return exact
-- historical receipts, never repeat a write.
create function public.mrh_save_selected_quote_pricing(p_item uuid,p_operation uuid,p_review jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 b constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 w uuid; previous private.mrh_quote_pricing_links%rowtype;
 reviewed jsonb; fx jsonb; fx_id uuid; state jsonb; receipt jsonb; version_id uuid;
 ref text; recorded timestamptz;
begin
 w:=private.mrh_sourcing_scope(b,p_item);
 if auth.uid() is null or not coalesce(public.work_board_access(b,'edit'),false) then raise exception 'Material pricing edit denied' using errcode='42501';end if;
 if p_operation is null or jsonb_typeof(p_review) is distinct from 'object' or octet_length(p_review::text)>32000 then
  raise exception 'Invalid reviewed quotation pricing' using errcode='22023';end if;
 perform 1 from public.work_board_items where id=p_item and board_id=b and archived_at is null for update;
 if not found then raise exception 'Material unavailable' using errcode='PT409';end if;
 w:=private.mrh_sourcing_scope(b,p_item);
 if not coalesce(public.work_board_access(b,'edit'),false) then raise exception 'Material pricing edit denied' using errcode='42501';end if;
 select * into previous from private.mrh_quote_pricing_links where operation_id=p_operation;
 if found then
  if previous.workspace_id<>w or previous.item_id<>p_item or previous.actor_id is distinct from auth.uid() or previous.review is distinct from p_review then
   raise exception 'Quotation pricing operation conflict' using errcode='PT409';end if;
  return jsonb_build_object('operationId',p_operation,'review',previous.review,'recordedAt',previous.recorded_at,
   'pricing',private.mrh_pricing_read(w,p_item,previous.pricing_version_id));
 end if;
 reviewed:=private.mrh_quote_pricing_review(p_item,(p_review->>'rfqId')::uuid,(p_review->>'rfqRevision')::bigint,p_review#>>'{draft,source}');
 if reviewed is distinct from p_review then raise exception 'Quotation, pricing inputs or FOREX changed; review again' using errcode='PT409';end if;
 fx:=public.mrh_capture_forex_board_fx(p_item);
 ref:='forex-board:USD:'||(reviewed#>>'{forex,usd,itemId}')||':'||(reviewed#>>'{forex,usd,date}')||':EUR:'||(reviewed#>>'{forex,eur,itemId}')||':'||(reviewed#>>'{forex,eur,date}');
 if fx->>'provenance' is distinct from 'board_reported' or fx->>'observationRef' is distinct from ref
 or fx->>'usd' is distinct from reviewed#>>'{forex,usd,rate}' or fx->>'eur' is distinct from reviewed#>>'{forex,eur,rate}' then
  raise exception 'FOREX changed during review; review again' using errcode='PT409';end if;
 fx_id:=(fx->>'snapshotId')::uuid;
 state:=private.mrh_pricing_input_state(p_item,fx_id);
 if state is null or state->'public' is distinct from reviewed#>'{state,public}' or state->'private' is distinct from reviewed#>'{state,private}' then
  raise exception 'Material inputs changed; review again' using errcode='PT409';end if;
 receipt:=public.mrh_save_pricing_atomic(p_item,fx_id,state,reviewed->'draft');
 if receipt->'calculation' is distinct from reviewed->'calculation' then raise exception 'Quotation pricing calculation changed' using errcode='PT409';end if;
 version_id:=(receipt->>'pricingVersionId')::uuid;
 insert into private.mrh_quote_pricing_links(operation_id,workspace_id,item_id,actor_id,rfq_id,rfq_revision,quote_id,quote_revision,pricing_version_id,review)
 values(p_operation,w,p_item,auth.uid(),(reviewed->>'rfqId')::uuid,(reviewed->>'rfqRevision')::bigint,
  (reviewed->>'quoteId')::uuid,(reviewed->>'quoteRevision')::bigint,version_id,reviewed)
 returning recorded_at into recorded;
 perform public.work_board_log(b,'sourcing.quote_pricing_saved','Selected quotation applied to material pricing','item',p_item::text,
  jsonb_build_object('operation_id',p_operation,'rfq_id',reviewed->>'rfqId','rfq_revision',reviewed->'rfqRevision','quote_id',reviewed->>'quoteId','quote_revision',reviewed->'quoteRevision','pricing_version_id',version_id));
 return jsonb_build_object('operationId',p_operation,'review',reviewed,'recordedAt',recorded,'pricing',receipt);
end $$;

-- Same signed material viewer contract. Exact operation lookup for uncertain
-- receipts; otherwise newest links, without exposing supplier or client PO IDs.
create function public.mrh_read_quote_pricing_links(p_item uuid,p_operation uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare w uuid; rows jsonb;
begin
 w:=private.mrh_procurement_scope(p_item);
 select coalesce(jsonb_agg(jsonb_build_object('operationId',r.operation_id,'review',r.review,'recordedAt',r.recorded_at,
  'pricing',private.mrh_pricing_read(w,p_item,r.pricing_version_id)) order by r.recorded_at desc,r.operation_id),'[]'::jsonb)
 into rows from (select * from private.mrh_quote_pricing_links where workspace_id=w and item_id=p_item
 and (p_operation is null or operation_id=p_operation) order by recorded_at desc,operation_id limit 50) r;
 return jsonb_build_object('workspaceId',w,'itemId',p_item,'rows',rows);
end $$;
revoke all on function private.mrh_quote_pricing_review(uuid,uuid,bigint,text) from public,anon,authenticated;
revoke all on function public.mrh_review_selected_quote_pricing(uuid,uuid,bigint,text),
 public.mrh_save_selected_quote_pricing(uuid,uuid,jsonb),public.mrh_read_quote_pricing_links(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mrh_review_selected_quote_pricing(uuid,uuid,bigint,text),
 public.mrh_save_selected_quote_pricing(uuid,uuid,jsonb),public.mrh_read_quote_pricing_links(uuid,uuid) to authenticated;
commit;
