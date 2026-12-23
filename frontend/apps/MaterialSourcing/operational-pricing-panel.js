// Production pricing: automatic signed reads, explicit verified save only.
import {authorizeMaterialSourcingViewer,authorizeMaterialSourcingItem,revalidateMaterialSourcingSession} from '../../material-sourcing-application.js';
import {calculatePricingPreview,renderNativePricingPanel,renderPricingHistory,costMarkup,validContext,same,describeFxSnapshot} from './pricing-panel.js?v=cp-ms-crm-06a1';
import {readForexBoardRates,forexObservationRef,describeForexBoard} from './forex-board.js?v=cp-ms-crm-06a1';
const keys=['quantity','buyingPrice','currency','shipping','shipCurrency','source'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function matchesBoardCapture(receipt,pair,input){
 return receipt?.workspaceId===input.workspaceId&&receipt.itemId===input.itemId&&uuid.test(receipt.snapshotId||'')&&
  receipt.provenance==='board_reported'&&receipt.provider==='CRM FOREX board'&&receipt.observationRef===forexObservationRef(pair)&&
  receipt.usd===pair.usd.rate&&receipt.eur===pair.eur.rate;
}
export function samePricingBaseline(before,after){
 return before?.workspaceId===after?.workspaceId&&before?.itemId===after?.itemId&&same(before?.public,after?.public)&&same(before?.private,after?.private);
}
export function mountOperationalPricingPanel(host,{input,row,cells,canEdit,isCurrent,canSave,onBusy,onSaved}){
 host.innerHTML=renderNativePricingPanel(row,cells);
 const {api,auth,boardId,workspaceId,itemId}=input,actor=auth.userId;
 const field=key=>host.querySelector('[data-pricing-field="'+key+'"]');
 const status=host.querySelector('[data-pricing-status]'),note=host.querySelector('[data-pricing-fx-note]');
 const save=host.querySelector('[data-pricing-save]');
 host.querySelector('[data-pricing-load]').remove();
 host.querySelector('[data-pricing-fetch-host]').remove();
 host.querySelector('[data-pricing-fx]').closest('label').remove();
 host.querySelector('h3').textContent='Pricing & history';
 host.querySelector('section > p').textContent='Rates come from the FOREX board. PHP amounts pass through unchanged; USD/EUR amounts use their own currency selectors and round to 2 decimals. Shipping uses Ship. Cur; Landed Cost adds Ship. PHP/unit to PHP Equivalent. Saved prices retain their original exchange rates.';
 for(const key of ['usd','eur']){field(key).readOnly=true;field(key).value='';}
 const current=()=>host.isConnected&&isCurrent()&&auth.isSignedIn&&auth.userId===actor;
 let context=null,pair=null,busy=false,dirty=false,uncertain=false;
 const draft=()=>Object.fromEntries(keys.map(k=>[k,field(k).value||null]));
 function preview(){
  const result=calculatePricingPreview({...draft(),usd:pair?.usd.rate??null,eur:pair?.eur.rate??null});
  host.querySelector('[data-pricing-result]').innerHTML=costMarkup(result);
  host.querySelector('[data-pricing-preview-status]').textContent=result.status==='complete'?'Calculated estimate — save to confirm.':result.status==='partial'?'Selling price requires source type.':result.status==='invalid'?'Check the entered amounts.':'Enter required pricing information.';
  save.parentElement.hidden=!canEdit;save.hidden=!canEdit;
  save.disabled=busy||uncertain||!pair||!context||!canEdit||!['complete','partial'].includes(result.status)||(field('source').value==='Unknown'&&context?.inputs?.source!=='Unknown');
  return result;
 }
 function setBusy(value){busy=value;for(const key of keys)field(key).disabled=value||!canEdit;preview();}
 async function read(fx=null,version=null){
  if(await authorizeMaterialSourcingViewer(input)!==actor||!current())throw Error('Session changed');
  const result=await api.rpc('mrh_pricing_context',{p_item:itemId,p_fx:fx,p_version:version});
  await revalidateMaterialSourcingSession(input,actor);
  if(!current()||!validContext(result,input,fx))throw Error('Pricing unavailable');
  return result;
 }
 function applyPair(value){
  pair=value;field('usd').value=value.usd.rate;field('eur').value=value.eur.rate;note.textContent=describeForexBoard(value);
 }
 function applyContext(value){
  context=value;
  if(!dirty)for(const key of keys)field(key).value=value.inputs[key]??'';
  host.querySelector('[data-pricing-manual]').textContent=value.manualSelling??'—';
  const history=host.querySelector('[data-pricing-history]');
  history.innerHTML=renderPricingHistory(value.history);
  if(value.snapshots.length){
   const list=host.ownerDocument.createElement('ul');
   for(const snapshot of value.snapshots){const entry=host.ownerDocument.createElement('li');entry.textContent=describeFxSnapshot(snapshot);list.append(entry);}
   history.append(list);
  }
 }
 async function initialize(){
  if(busy||!current())return;
  setBusy(true);status.textContent='Loading pricing…';
  context=null;pair=null;field('usd').value='';field('eur').value='';note.textContent='Loading FOREX rates…';
  try{
   const value=await read();
   if(!current())return;applyContext(value);
   const rates=await readForexBoardRates(api,boardId,workspaceId);
   await revalidateMaterialSourcingSession(input,actor);
   if(!current())return;applyPair(rates);status.textContent='';
  }catch{if(current()){note.textContent='FOREX rates or saved pricing unavailable.';status.textContent='Reopen details to retry. Existing saved prices are unchanged.';}}
  finally{if(current())setBusy(false);}
 }
 host.addEventListener('input',event=>{if(keys.includes(event.target.dataset.pricingField)){dirty=true;preview();}});
 host.addEventListener('change',event=>{if(keys.includes(event.target.dataset.pricingField)){dirty=true;preview();}});
 save.addEventListener('click',async()=>{
  if(!current()||busy||uncertain||!canEdit||!canSave()||!context||!pair)return;
  const calculated=preview();if(!['complete','partial'].includes(calculated.status))return;
  const inputs=draft(),baseline=context.state,shownPair=pair;
  setBusy(true);onBusy(true);status.textContent='Saving pricing…';
  let attempted=false,verified=false;
  try{
   if(await authorizeMaterialSourcingItem({...input,edit:true})!==actor||!current())throw Error('Session changed');
   const receipt=await api.rpc('mrh_capture_forex_board_fx',{p_item:itemId});
   await revalidateMaterialSourcingSession(input,actor);if(!current())return;
   if(!matchesBoardCapture(receipt,shownPair,input)){
    const latest=await readForexBoardRates(api,boardId,workspaceId);
    await revalidateMaterialSourcingSession(input,actor);if(!current())return;
    applyPair(latest);status.textContent='Rates changed or could not be verified. Review the amounts and save again.';return;
   }
   const selected=await read(receipt.snapshotId);
   if(!samePricingBaseline(baseline,selected.state)){uncertain=true;status.textContent='Material changed. Reopen details before saving.';return;}
   const snapshot=selected.snapshots.find(s=>s.snapshotId===receipt.snapshotId);
   if(!snapshot||!['usd','eur','provider','observationRef','observedAt','retrievedAt','provenance'].every(k=>snapshot[k]===receipt[k]))throw Error('FX readback mismatch');
   attempted=true;
   const saved=await api.rpc('mrh_save_pricing_atomic',{p_item:itemId,p_fx:receipt.snapshotId,p_expected:selected.state,p_draft:inputs});
   await revalidateMaterialSourcingSession(input,actor);if(!current())return;
   if(saved?.itemId!==itemId||saved.workspaceId!==workspaceId||saved.fxSnapshotId!==receipt.snapshotId||!uuid.test(saved.pricingVersionId||'')||!same(saved.calculation,calculated))throw Error('Pricing receipt mismatch');
   const fresh=await read(receipt.snapshotId,saved.pricingVersionId);
   if(!same(fresh.receipt,saved))throw Error('Saved pricing readback mismatch');
   verified=true;dirty=false;applyContext(fresh);status.textContent='Pricing saved.';
   await onSaved();
  }catch{if(current()){uncertain=attempted&&!verified;status.textContent=verified?'Pricing saved. Reopen details to refresh.':uncertain?'Save not confirmed. Reopen details before retrying.':'Pricing could not be saved. Your draft is retained.';}}
  finally{if(current()){onBusy(false);setBusy(false);}}
 });
 setBusy(false);void initialize();
 // A reviewed procurement save uses the same local edit lock as ordinary pricing.
 const canReplaceDraft=()=>current()&&canEdit&&canSave()&&!busy&&!dirty&&!uncertain&&!!context;
 return {preview,updateStored(){if(current()&&!busy)void initialize();},
  canReplaceDraft,
  beginExternalSave(){if(!canReplaceDraft())return false;setBusy(true);onBusy(true);return true;},
  endExternalSave(outcomeUncertain=false){if(!current())return;uncertain=outcomeUncertain;onBusy(false);setBusy(false);}
 };
}
