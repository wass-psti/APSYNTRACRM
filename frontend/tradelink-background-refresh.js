import {ApiError} from './session.js';

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const denied=error=>[401,403,404].includes(Number(error?.status))||error?.code==='42501';

/** A background read owns no editable state. Reject a response if user interaction
 * or another foreground request changed the signed view while it was in flight. */
export function captureTradeLinkBackgroundView(view){
 const page=view?.listPage;
 if(view?.status!=='AUTHORIZED_READ'||view.busy||view.sharedVisibility!==true||
    page?.server!==true||!page.appliedFilters)return null;
 const fields=['rows','listPage','listFilters','selectedDocumentIds','selectedDocuments','documentPreview'];
 const refs=fields.map(key=>view[key]);
 const filters=JSON.stringify(view.listFilters);
 return current=>current===view&&current.status==='AUTHORIZED_READ'&&!current.busy&&
  fields.every((key,i)=>current[key]===refs[i])&&
  JSON.stringify(current.listFilters)===filters;
}

/** Read the existing signed page, not the first page. Prepare the next view
 * atomically, without entering the foreground loading/render lifecycle. */
export async function refreshTradeLinkBackgroundView({
 view,readPage,readPreview,mergeSelection,isCurrent,canManage
}){
 const captured=captureTradeLinkBackgroundView(view);
 if(!captured||!isCurrent())return null;
 const current=()=>captured(view)&&isCurrent();
 const page=view.listPage;
 const result=await readPage({
  filters:page.appliedFilters,cursor:page.cursor??null,limit:page.limit??50
 });
 if(!current())return null;
 if(result?.status!=='AUTHORIZED_READ'||!Array.isArray(result.rows)||
    result.listPage?.server!==true||
    !equal(result.listPage.cursor??null,page.cursor??null)||
    !equal(result.listPage.appliedFilters,page.appliedFilters))
  throw new ApiError('TradeLink background page could not be verified.',409);
 const listPage={...result.listPage,history:page.history??[],pageIndex:page.pageIndex??0};
 let documentPreview=view.documentPreview,message=view.message,error=view.error;
 if(documentPreview){
  const previous=documentPreview;
  const documentId=previous.documentId;
  let listed=result.rows.find(row=>row.documentId===documentId);
  if(!listed){
   // An explicitly opened document may lie outside the current filtered page.
   // Revalidate its visibility using one bounded signed lookup, not a full
   // register scan and not a stale row from a previous page.
   const number=previous.latestRecord?.document_number;
   if(!number)throw new ApiError('TradeLink preview identity could not be verified.',409);
   const lookup=await readPage({filters:{query:number,
    archiveMode:page.appliedFilters.archiveMode,
    visibilityMode:page.appliedFilters.visibilityMode},limit:50});
   if(!current())return null;
   if(lookup?.status!=='AUTHORIZED_READ'||!Array.isArray(lookup.rows)||
      lookup.listPage?.server!==true)
    throw new ApiError('TradeLink preview visibility could not be verified.',409);
   listed=lookup.rows.find(row=>row.documentId===documentId);
   if(!listed&&lookup.listPage.hasMore)
    throw new ApiError('TradeLink preview lookup requires an explicit refresh.',409);
  }
  if(!listed){
   documentPreview=null;
   message='The open document is no longer available in the signed visibility selection.';
  }else{
   // Follow the current revision only when the user was viewing the current
   // revision. Never switch an explicitly selected historical revision.
   const revision=previous.record?.revision===previous.latestRecord?.revision?
    null:previous.record?.revision;
   if(revision!==null&&(!Number.isSafeInteger(revision)||revision<1))
    throw new ApiError('TradeLink preview revision could not be verified.',409);
   try{
    const refreshed=await readPreview({documentId,revision,listed,previous});
    if(!current()||!refreshed)return null;
    documentPreview=equal(previous,refreshed.preview)?previous:refreshed.preview;
    if(documentPreview!==previous)message=refreshed.message;
   }catch(failure){
    if(!current())return null;
    if(!denied(failure))throw failure;
    documentPreview=null;
    message='The open document is no longer available to this signed session.';
   }
  }
 }
 if(!current())return null;
 // Keep the selection across pagination, but clear management-only state if
 // the existing authoritative management check revoked that capability.
 const selection=canManage?mergeSelection(view.selectedDocuments,result.rows,
  new Set(view.selectedDocumentIds??[]),50,view.selectedDocumentIds):
  {documents:[],documentIds:[]};
 const next={...view,...result,listPage,listFilters:view.listFilters,
  assignedOnly:false,sharedVisibility:true,documentPreview,message,error,
  selectedDocuments:selection.documents,selectedDocumentIds:selection.documentIds,busy:false};
 return equal(view,next)?view:next;
}
