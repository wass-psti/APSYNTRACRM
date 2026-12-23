/** Transient TradeLink route state, independent of the editor and its approval/rendering graph. */
import {isTradeLinkBoard,tradeLinkSetupStatus} from './tradelink-board-items.js';
import {validUuid} from './data.js';
import {tradeLinkApplicationHref} from './tradelink-application-route.js';
export const typeLabels=Object.freeze([
 ['esi','Electronic SI'],['packing','Packing List'],['delivery','Delivery Receipt'],
 ['payment','Payment AR'],['quotation','Quotation'],['po','PO to Suppliers']
]);
// A deep link carries an identifier only. The editor ALWAYS re-fetches the
// signed list and exact record before enabling a revisioned write.
export function tradeLinkDraftEditHref(documentId){
 return validUuid(documentId)?tradeLinkApplicationHref('drafts/edit/'+documentId):'';
}

export function initialTradeLinkDraftView(documentType=null){
 // The route may request only one of the existing six source document types.
 // This is transient UI state, never browser or server persistence.
 const selected=typeLabels.some(([key])=>key===documentType)?documentType:null;
 return {status:'READ_PENDING',rows:[],selected:null,documentPreview:null,busy:false,error:'',
  message:'',draftNotice:'',mode:'create',editRequestId:null,pendingCreateId:null,pendingCreateDraft:null,pendingSave:null,
  draftLineId:globalThis.crypto.randomUUID(),lineDrafts:null,unsavedChanges:false,
  listFilters:initialTradeLinkDraftListFilters(),listPage:null,selectedDocumentIds:[],selectedDocuments:[],
  assignedOnly:false,sharedVisibility:false,
  formValues:selected?{documentType:selected}:null};
}
/**
 * Discard ALL prior module inputs, including sensitive financial and reviewer
 * fields. This is in-memory UI state only; no browser or server persistence.
 */
export function resetTradeLinkDraftForm(view=initialTradeLinkDraftView(),documentType=null){
 const requested=documentType??view?.formValues?.documentType??'quotation';
 const safeType=typeLabels.some(([id])=>id===requested)?requested:'quotation';
 return {...view,mode:'create',selected:null,documentPreview:null,pendingCreateId:null,pendingCreateDraft:null,pendingSave:null,
  draftLineId:globalThis.crypto.randomUUID(),lineDrafts:null,error:'',message:'',
  draftNotice:'Unsaved local fields cleared. Nothing saved or transmitted.',unsavedChanges:false,
  formValues:{documentType:safeType}};
}
/** A visible authorized Draft editor has local changes not yet committed.
 * Conservatively warn even when the user reverts a field; there is no
 * persisted dirty flag, client cache or additional backend operation.
 */
export function tradeLinkDraftHasUnsavedChanges(view){
 return view?.unsavedChanges===true&&
  (view.mode==='create'||(view.mode==='edit'&&validUuid(view.selected?.documentId)));
}
export function initialTradeLinkDraftListFilters(){
 return {query:'',documentType:'all',workflowState:'all',archiveMode:'active',
  visibilityMode:'visible',sortBy:'createdAt',sortDirection:'desc',updatedFrom:null,updatedTo:null};
}

export function tradeLinkBoardSummary(detail){
 if(!isTradeLinkBoard(detail?.board))return null;
 const items=Array.isArray(detail?.items)?detail.items:[];
 const active=items.filter(i=>!i?.archived_at);
 const groups=Array.isArray(detail?.groups)?detail.groups:[];
 const setup=tradeLinkSetupStatus(detail);
 return Object.freeze({boardItems:items.length,activeBoardItems:active.length,
  groups:groups.length,operationalColumns:5-setup.missing.length,
  setupReady:setup.ready});
}
export function searchTradeLinkBoardItems(detail,query=''){
 if(!tradeLinkBoardSummary(detail))return [];
 const term=String(query).trim().toLocaleLowerCase().slice(0,120);
 const items=(Array.isArray(detail.items)?detail.items:[])
  .filter(i=>i&&!i.archived_at&&typeof i.id==='string');
 return term?items.filter(i=>String(i.title||'').toLocaleLowerCase().includes(term)):items;
}
