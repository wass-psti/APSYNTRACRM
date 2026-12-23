/** CP-FRT-UI-03A.3 — Archive Storage presentation and local filters. */
import {lucideMarkup} from './lucide-icons.js';
const e=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const dateLabel=value=>{const parsed=new Date(value);return Number.isNaN(parsed.getTime())?'—':parsed.toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'});};
const pesos=value=>/^\d{1,12}\.\d{2}$/.test(value||'')?'₱'+value.replace(/\B(?=(\d{3})+(?!\d)(?=\.))/g,','):'—';
const statusLabel=value=>String(value||'Unknown').replace(/_/g,' ').toLowerCase().replace(/\b[a-z]/g,letter=>letter.toUpperCase());
const statusTone=value=>{const status=String(value||'').toUpperCase();if(['DONE','COMPLETED','CLOSED'].includes(status))return 'success';if(['PENDING','PENDING_APPROVAL'].includes(status))return 'pending';if(['IN_PROGRESS','APPROVED','SUBMITTED'].includes(status))return 'progress';if(['REJECTED','CANCELLED'].includes(status))return 'danger';return 'neutral';};
const icon=name=>'<svg class="frt-archive-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
export function renderFRTArchive({requests=[],error='',canRestore=false,companyCode='',showCompany=false}={}){
 const rows=Array.isArray(requests)?requests:[];
 const detailed=rows.some(row=>row.amount!==undefined);
 const statuses=[...new Set(rows.map(row=>String(row.status||'').toUpperCase()).filter(Boolean))].sort();
 const rowMarkup=rows.map(row=>{const status=String(row.status||'').toUpperCase();const searchText=[row.title,row.voucher,status,row.liquidationStatus,row.dateNeeded,row.requestId].join(' ').toLowerCase();
  return '<tr data-frt-archive-row data-search="'+e(searchText)+'" data-status="'+e(status)+'">'+
   '<td data-label="Request"><strong>'+e(row.title||'Untitled request')+'</strong>'+(detailed?'<small>'+e(row.voucher||'—')+' · '+e(statusLabel(status))+'</small>':'')+'</td>'+
   (showCompany?'<td data-label="Company">'+e(row.companyCode||'—')+'</td>':'')+
   (detailed?'<td data-label="Amount" class="frt-archive-amount">'+pesos(row.amount)+'</td>':'')+
   (detailed?'':'<td data-label="Voucher"><span class="frt-archive-voucher">'+e(row.voucher||'—')+'</span></td>'+
   '<td data-label="Status"><span class="frt-archive-status-badge is-'+statusTone(status)+'">'+e(statusLabel(status))+'</span></td>'+
   '<td data-label="Liquidation"><span class="frt-archive-secondary">'+e(statusLabel(row.liquidationStatus))+'</span></td>'+
   '<td data-label="Date needed">'+e(row.dateNeeded||'—')+'</td>')+'<td data-label="Archived">'+e(dateLabel(row.archivedAt))+'</td>'+(detailed?'<td data-label="By">'+e(row.archivedBy||'—')+'</td>':'')+'<td data-label="Action">'+
   (canRestore?'<button type="button" class="frt-archive-restore" data-action="frt-archive-restore" data-request-id="'+e(row.requestId)+'"'+(row.companyCode?' data-company-code="'+e(row.companyCode)+'"':'')+' aria-label="Restore '+e(row.voucher||row.title||'archived request')+'">'+icon('rotate-ccw')+'<span>Recover</span></button>'+(detailed?'<button type="button" class="frt-archive-remove" data-action="frt-request-delete" data-request-id="'+e(row.requestId)+'"'+(row.companyCode?' data-company-code="'+e(row.companyCode)+'"':'')+(row.deleteBlock===null?'':' disabled')+' title="'+(row.deleteBlock===null?'Permanently remove':'Released or liquidated requests are kept')+'" aria-label="Permanently remove '+e(row.voucher||row.title||'archived request')+'">'+icon('trash-2')+'</button>':''):'<span class="frt-archive-readonly">View only</span>')+'</td></tr>';
 }).join('');
 return '<section class="frt-archive-panel frt-archive-workspace" aria-label="Archived Fund Tracker requests">'+
  '<header class="frt-archive-header"><div class="frt-archive-heading"><span class="frt-archive-mark">'+icon('archive')+'</span><div><h3>Archive Storage</h3><p>Items hidden from Fund Tracker but included in OPEX Analytics</p></div></div><div class="frt-archive-stat"><strong>'+rows.length+'</strong><span>Archived requests</span></div></header>'+
  '<div class="frt-archive-note">'+icon('info')+'<p>Archived requests for <strong>'+e(companyCode||'the selected company')+'</strong> keep their voucher, liquidation and audit history. Use <strong>Recover</strong> to return a request to the active tracker. Permanently removing one also takes it out of OPEX Analytics.</p></div>'+
  (error?'<p class="frt-archive-error" role="alert">'+e(error)+'</p>':'')+(rows.length===500?'<p class="frt-archive-limit" role="status">Showing the latest 500 archived requests.</p>':'')+
  '<div class="frt-archive-toolbar"><label class="frt-archive-search" for="frt-archive-search"><span>Search archive</span><span class="frt-archive-search-control">'+icon('search')+'<input id="frt-archive-search" type="search" data-aps-search-native data-frt-archive-search maxlength="120" placeholder="Request name, voucher or status" aria-label="Search archived requests"></span></label>'+
  '<label class="frt-archive-status-filter" for="frt-archive-status"><span>Request status</span><select id="frt-archive-status" data-frt-archive-status aria-label="Filter archived requests by status"><option value="">All statuses</option>'+statuses.map(status=>'<option value="'+e(status)+'">'+e(statusLabel(status))+'</option>').join('')+'</select></label>'+
  '<p class="frt-archive-results" data-frt-archive-results role="status" aria-live="polite">Showing '+rows.length+' archived requests</p></div>'+
  '<div class="frt-archive-table-scroll" role="region" tabindex="0" aria-label="Archived requests table"><table class="frt-archive-table"><thead><tr><th scope="col">Request</th>'+(showCompany?'<th scope="col">Company</th>':'')+(detailed?'<th scope="col">Amount</th>':'<th scope="col">Voucher</th><th scope="col">Status</th><th scope="col">Liquidation</th><th scope="col">Date needed</th>')+'<th scope="col">Archived</th>'+(detailed?'<th scope="col">By</th>':'')+'<th scope="col">Action</th></tr></thead><tbody>'+rowMarkup+'</tbody></table></div>'+
  '<div class="frt-archive-empty" data-frt-archive-empty '+(rows.length?'hidden':'')+' role="status">'+(rows.length?'No archived requests match the current filters.':'No archived requests were found for this company.')+'</div></section>';
}
/** Filter the already loaded archive locally; this does not issue additional reads. */
export function bindFRTArchiveControls(view){
 const search=view?.querySelector?.('[data-frt-archive-search]'),status=view?.querySelector?.('[data-frt-archive-status]');
 const rows=[...(view?.querySelectorAll?.('[data-frt-archive-row]')||[])],results=view?.querySelector?.('[data-frt-archive-results]'),empty=view?.querySelector?.('[data-frt-archive-empty]');
 if(!search&&!status)return ()=>{};
 const update=()=>{const query=String(search?.value||'').trim().toLowerCase(),selected=String(status?.value||'').toUpperCase();let visible=0;
  rows.forEach(row=>{const matchesQuery=!query||String(row.dataset?.search||row.textContent||'').toLowerCase().includes(query);const matchesStatus=!selected||String(row.dataset?.status||'').toUpperCase()===selected;row.hidden=!(matchesQuery&&matchesStatus);if(!row.hidden)visible++;});
  if(results)results.textContent=rows.length?'Showing '+visible+' of '+rows.length+' archived requests':'No archived requests';
  if(empty){empty.hidden=visible!==0;empty.textContent=rows.length?'No archived requests match the current filters.':'No archived requests were found for this company.';}
 };
 search?.addEventListener('input',update);status?.addEventListener('change',update);update();
 return ()=>{search?.removeEventListener('input',update);status?.removeEventListener('change',update);};
}
// Archive Storage is mounted outside the application root's delegated actions.
export function bindFRTArchiveRestore(view,onRestore){
 if(!view?.querySelector?.('.frt-archive-panel')||typeof onRestore!=='function')return;
 view.addEventListener('click',event=>{const button=event.target?.closest?.('.frt-archive-panel :is([data-action="frt-archive-restore"],[data-action="frt-request-delete"])');if(!button||!view.contains(button)||button.disabled||!button.dataset.requestId)return;event.preventDefault();onRestore(button);});
}
