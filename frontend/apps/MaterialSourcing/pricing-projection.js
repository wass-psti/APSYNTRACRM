// Signed, board-wide financial read. No browser arithmetic, durable cache or writes.
import {readForexBoardRates,describeForexBoard} from './forex-board.js?v=cp-ms-crm-06a1';
const states=['current','missing','stale','partial','incomplete','unavailable'];
const labels={current:'Current saved pricing',missing:'No saved pricing',stale:'Stale pricing — save again',partial:'Partial pricing',incomplete:'Incomplete pricing',unavailable:'Pricing unavailable'};
const decimal=value=>typeof value==='string'&&/^(0|[1-9][0-9]*)([.][0-9]+)?$/.test(value);
const money=value=>{
 if(!decimal(value))return '—';
 const [whole,raw='']=value.split('.');
 const fraction=raw.replace(/0+$/,'').padEnd(2,'0');
 return '₱'+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+fraction;
};
const keys=['php','shipPhp','landed','totalLanded','selling','vatIn'];
export function validateBoardPricing(data,{boardId,workspaceId}){
 if(!data||data.boardId!==boardId||data.workspaceId!==workspaceId||!Array.isArray(data.rows))throw Error('Unexpected pricing scope');
 const c=data.coverage,t=data.totals,previewFx=data.previewFx??null;
 if(!c||!t||!Number.isSafeInteger(c.total)||c.total<0||c.total!==data.rows.length||
  states.some(k=>!Number.isSafeInteger(c[k])||c[k]<0)||states.reduce((n,k)=>n+c[k],0)!==c.total)throw Error('Invalid pricing coverage');
 const validCosts=(value,partial)=>!!value&&keys.every(k=>decimal(value[k])||
  (partial&&['selling','vatIn'].includes(k)&&value[k]===null));
 const seen=new Set(),counts=Object.fromEntries(states.map(k=>[k,0]));
 for(const row of data.rows){
  if(typeof row?.itemId!=='string'||seen.has(row.itemId)||!states.includes(row.state))throw Error('Invalid pricing row');
  seen.add(row.itemId);counts[row.state]++;
  // Older projections do not include preview fields. Treat them as saved-only
  // payloads until the 10C RPC is activated; never infer preview values.
  const previewStatus=row.previewStatus===undefined?null:row.previewStatus;
  const previewCosts=row.previewCosts===undefined?null:row.previewCosts;
  if(['current','partial'].includes(row.state)){
   if(!row.pricingVersionId||!row.fxSnapshotId||row.formulaVersion!=='mrh-pricing-v1'||
    !validCosts(row.costs,row.state==='partial')||previewStatus!==null||previewCosts!==null)throw Error('Invalid saved pricing receipt');
  }else{
   if(row.costs!==null||(previewStatus!==null&&!['complete','partial','incomplete','invalid','unavailable'].includes(previewStatus)))throw Error('Invalid preview state');
   if(['complete','partial'].includes(previewStatus)){
    if(!validCosts(previewCosts,previewStatus==='partial')||previewFx===null)throw Error('Invalid live preview receipt');
   }else if(previewCosts!==null)throw Error('Unexpected preview costs');
  }
 }
 if(states.some(k=>counts[k]!==c[k]))throw Error('Invalid coverage distribution');
 if(['buying','shipping','landed','sellingVatIn'].some(k=>c.current?!decimal(t[k]):t[k]!==null))throw Error('Invalid totals');
 const f=data.latestFx;
 if(f!==null&&(!f||f.provenance!=='provider_reported'||!decimal(f.usd)||!decimal(f.eur)||!f.provider||
  !f.snapshotId||!f.observationRef||!Number.isFinite(Date.parse(f.observedAt))||!Number.isFinite(Date.parse(f.retrievedAt))))throw Error('Invalid FX provenance');
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00.000Z').toISOString().slice(0,10)===value;
 const validObservation=value=>!!value&&uuid.test(value.itemId)&&validDate(value.date)&&decimal(value.rate);
 if(previewFx!==null&&(!previewFx||previewFx.boardId!=='3419881a-a980-4df4-89de-28a467955148'||
  previewFx.workspaceId!==workspaceId||previewFx.provider!=='CRM FOREX board'||
  !validObservation(previewFx.usd)||!validObservation(previewFx.eur)))throw Error('Invalid preview FX provenance');
 return data;
}
function put(root,selector,value){const el=root.querySelector(selector);if(el)el.textContent=value;}
function clearProjection(host){
 for(const el of host.querySelectorAll('[data-ms-derived]'))el.textContent='—';
 for(const el of host.querySelectorAll('[data-ms-pricing-state]'))el.textContent='Pricing not loaded';
 for(const el of host.querySelectorAll('[data-ms-financial-value]'))el.textContent='—';
 put(host,'[data-ms-fx-summary]','No board FX read yet.');
 put(host,'[data-ms-coverage]','Financial coverage not loaded.');
}
export function paintBoardPricing(host,data){
 const rows=new Map(data.rows.map(row=>[row.itemId,row]));
 for(const element of host.querySelectorAll('tr[data-ms-item]')){
  const row=rows.get(element.dataset.msItem);
  const saved=!!row&&['current','partial'].includes(row.state);
  const preview=!!row&&['complete','partial'].includes(row.previewStatus)&&!!row.previewCosts;
  const displayCosts=saved?row.costs:preview?row.previewCosts:null;
  for(const el of element.querySelectorAll('[data-ms-derived]'))el.textContent=money(displayCosts?.[el.dataset.msDerived]);
  let label=row?labels[row.state]:'Pricing unavailable';
  if(preview)label+=' · live preview (not saved)';
  else if(row?.previewStatus==='incomplete')label+=' · required inputs missing';
  else if(row?.previewStatus==='invalid')label+=' · check invalid inputs';
  else if(row?.previewStatus==='unavailable')label+=' · preview unavailable';
  put(element,'[data-ms-pricing-state]',label);
  const version=element.querySelector('[data-ms-pricing-state]');
  if(version){
   if(saved&&row.pricingVersionId)version.title='Saved version '+row.pricingVersionId;
   else if(preview){
    const fx=data.previewFx;
    version.title='Live preview only — not saved. FOREX board USD '+fx.usd.date+' ('+fx.usd.rate+'), EUR '+fx.eur.date+' ('+fx.eur.rate+').';
   }else version.title=row?.pricingVersionId?'Historical saved version '+row.pricingVersionId+'; current inputs differ.':'';
  }
 }
 const c=data.coverage;
 for(const el of host.querySelectorAll('[data-ms-financial-value]')){
  const k=el.dataset.msFinancialValue;
  el.textContent=k==='usd'||k==='eur'?data.latestFx?.[k]??'—':money(data.totals[k]);
 }
 put(host,'[data-ms-coverage]',c.current+' of '+c.total+' current · '+c.missing+' unpriced · '+c.stale+' stale · '+c.partial+' partial · '+c.incomplete+' incomplete · '+c.unavailable+' unavailable. Totals include current saved pricing only; live previews are not saved and are excluded from totals.');
 const f=data.latestFx;
 put(host,'[data-ms-fx-summary]',f?f.provider+' · observation '+f.observedAt.slice(0,10)+' · first retrieved '+f.retrievedAt+' · '+f.observationRef:'No captured provider observation for active materials.');
}
export async function loadBoardPricing(button,{api,boardId,workspaceId,isCurrent}){
 const host=button.closest('.ms-native-sourcing');
 if(!host||button.disabled||!isCurrent())return false;
 const current=()=>host.isConnected&&button.isConnected&&isCurrent();
 clearProjection(host);button.disabled=true;
 put(host,'[data-ms-pricing-status]','Loading authoritative pricing…');
 try{
  const result=validateBoardPricing(await api.rpc('mrh_pricing_board_projection',{p_board_id:boardId}),{boardId,workspaceId});
  if(!current())return false;
  paintBoardPricing(host,result);
  put(host,'[data-ms-pricing-status]','Authoritative pricing loaded. Refresh pricing after any material change.');
  return true;
 }catch{
  if(current()){clearProjection(host);put(host,'[data-ms-pricing-status]','Authoritative pricing unavailable. Retry after activation or refresh.');}
  return false;
 }finally{if(current())button.disabled=false;}
}

// Read saved totals and current reference rates independently.
export async function loadOperationalBoardPricing(host,{api,boardId,workspaceId,isCurrent}){
 const current=()=>host.isConnected&&isCurrent();
 if(!current())return false;
 const [pricing,forex]=await Promise.allSettled([
  api.rpc('mrh_pricing_board_projection',{p_board_id:boardId}).then(data=>validateBoardPricing(data,{boardId,workspaceId})),
  readForexBoardRates(api,boardId,workspaceId)
 ]);
 if(!current())return false;
 if(pricing.status==='fulfilled'){paintBoardPricing(host,pricing.value);put(host,'[data-ms-pricing-status]','');}
 else{clearProjection(host);put(host,'[data-ms-pricing-status]','Saved pricing unavailable.');}
 for(const el of host.querySelectorAll('[data-ms-financial-value]')){
  const key=el.dataset.msFinancialValue;
  if(['usd','eur'].includes(key))el.textContent=forex.status==='fulfilled'?forex.value[key].rate:'—';
 }
 for(const cell of host.querySelectorAll('[data-ms-reference-rate]')){
  const key=cell.dataset.msReferenceRate;
  cell.textContent=forex.status==='fulfilled'&&['usd','eur'].includes(key)?forex.value[key].rate:'—';
 }
 put(host,'[data-ms-fx-summary]',forex.status==='fulfilled'?describeForexBoard(forex.value):'FOREX board rates unavailable.');
 return pricing.status==='fulfilled'&&forex.status==='fulfilled';
}
