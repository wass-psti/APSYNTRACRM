import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '../../config.js';

const BUCKET='material-request-hub-attachments';
const MAX_FILE_BYTES=10*1024*1024;
const MIME_BY_EXTENSION=Object.freeze({
 pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',
 webp:'image/webp',gif:'image/gif',doc:'application/msword',
 docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xls:'application/vnd.ms-excel',
 xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 csv:'text/csv',txt:'text/plain'
});
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const validId=value=>typeof value==='string'&&value.length>0&&value.length<=240;
const message=error=>String(error?.message||'The request could not be completed.').slice(0,500);
const status=value=>String(value||'Pending').replace(/^.*Approved.*$/i,'Approved')
 .replace(/^.*Rejected.*$/i,'Rejected').replace(/^.*Pending.*$/i,'Pending');
const date=value=>value&&Number.isFinite(Date.parse(value))?
 new Date(value).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'}):'—';
const pathUrl=path=>SUPABASE_URL.replace(/\/$/,'')+'/storage/v1/object/'+BUCKET+'/'+
 path.split('/').map(encodeURIComponent).join('/');
const can=(capabilities,key)=>Array.isArray(capabilities)&&capabilities.includes(key);

export function validateMaterialRequestAttachment(file){
 if(!file||typeof file.name!=='string'||typeof file.arrayBuffer!=='function'||
    !Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_FILE_BYTES)
  throw new TypeError('Choose a non-empty attachment no larger than 10 MB.');
 const name=file.name.replace(/[^\w .()-]+/g,'_').replace(/^\.+/,'').trim().slice(0,160);
 const extension=name.split('.').pop()?.toLowerCase();
 const mimeType=MIME_BY_EXTENSION[extension];
 if(!name||!mimeType||(file.type&&file.type.toLowerCase()!==mimeType))
  throw new TypeError('This file type is not supported or its MIME type does not match.');
 return {name,mimeType,sizeBytes:file.size};
}

export function requestListFilter(view){
 if(view==='queue')return {group:{request_queue:true}};
 if(view==='release')return {group:{release_queue:true}};
 return {};
}

export function filterMyMaterialRequests(items,actorId){
 return (Array.isArray(items)?items:[]).filter(item=>item?.creator?.id===actorId);
}

function requestForm(request=null){
 const value=request||{};
 return '<form class="ms-request-form" data-ms-request-form>'+
  '<label>Request name<input name="name" maxlength="240" required value="'+escape(value.name||'')+'"></label>'+
  '<label>Type of request<select name="typeOfRequest">'+
   '<option value="">Select type</option>'+['Client PO','Project BOM'].map(v=>'<option'+(value.typeOfRequest===v?' selected':'')+'>'+v+'</option>').join('')+
  '</select></label>'+
  '<label>Source inventory<select name="sourceInventory">'+
   '<option value="">Select inventory</option>'+['WASS Inventory','PSTI Inventory','WAO Inventory','IFAB'].map(v=>'<option'+(value.sourceInventory===v?' selected':'')+'>'+v+'</option>').join('')+
  '</select></label>'+
  '<label>Type of invoice<select name="typeOfInvoice">'+
   '<option value="">Select invoice</option>'+['Service Invoice','Sales Invoice','No Invoice'].map(v=>'<option'+(value.typeOfInvoice===v?' selected':'')+'>'+v+'</option>').join('')+
  '</select></label>'+
  '<label>Requested quantity<input name="requestedQty" type="number" min="0" step="any" value="'+escape(value.requestedQty??'')+'"></label>'+
  '<label class="ms-request-wide">Remarks<textarea name="remarks" maxlength="4000" rows="3">'+escape(value.remarks||'')+'</textarea></label>'+
  '<div class="ms-request-actions"><button type="submit">'+(request?'Save changes':'Create request')+'</button>'+
   (request?'<button type="button" data-ms-request-cancel-edit>Cancel</button>':'')+'</div></form>';
}

function requestCard(item){
 return '<button type="button" class="ms-request-row" data-ms-request-open="'+escape(item.id)+'">'+
  '<span><strong>'+escape(item.name)+'</strong><small>'+escape(item.id)+' · '+escape(item.creator?.name||'Unknown requestor')+'</small></span>'+
  '<span><b>'+escape(status(item.approvalStatus))+'</b><small>'+escape(date(item.createdAt))+'</small></span>'+
  '<span>'+escape(item.sourceInventory?.[0]||item.sourceInventory||'—')+'</span></button>';
}

function detailMarkup(request,capabilities,actorId){
 const currentStatus=status(request.approvalStatus);
 const administrator=can(capabilities,'admin');
 const editable=can(capabilities,'edit')&&(administrator||
  (request.creator?.id===actorId&&['Pending','Rejected'].includes(currentStatus)&&!request.releasedDate));
 const updates=Array.isArray(request.updates)?request.updates:[];
 const assets=Array.isArray(request.assets)?request.assets:[];
 const lifecycle=[
  can(capabilities,'approve')&&currentStatus==='Pending'?'<button type="button" data-ms-request-approve>Approve</button>':'',
  can(capabilities,'reject')&&currentStatus==='Pending'?'<button type="button" data-ms-request-reject>Reject</button>':'',
  can(capabilities,'release')&&currentStatus==='Approved'&&!request.releasedDate?'<button type="button" data-ms-request-release>Mark released</button>':''
 ].join('');
 return '<div class="ms-request-detail">'+
  '<div class="ms-request-detail-head"><button type="button" data-ms-request-back>← Back to requests</button>'+
   '<span class="ms-request-status">'+escape(currentStatus)+'</span></div>'+
  '<h3>'+escape(request.name)+'</h3><p>'+escape(request.id)+' · Requested by '+escape(request.creator?.name||'Unknown')+
   ' · '+escape(date(request.createdAt))+'</p>'+
  '<dl class="ms-request-fields">'+
   '<div><dt>Request type</dt><dd>'+escape(request.typeOfRequest?.[0]||request.typeOfRequest||'—')+'</dd></div>'+
   '<div><dt>Source inventory</dt><dd>'+escape(request.sourceInventory?.[0]||request.sourceInventory||'—')+'</dd></div>'+
   '<div><dt>Invoice</dt><dd>'+escape(request.typeOfInvoice?.[0]||request.typeOfInvoice||'—')+'</dd></div>'+
   '<div><dt>Quantity</dt><dd>'+escape(request.requestedQty??'—')+'</dd></div>'+
   '<div><dt>Version</dt><dd>'+escape(request.version??'—')+'</dd></div>'+
   '<div><dt>Released</dt><dd>'+escape(date(request.releasedDate))+'</dd></div>'+
   '<div class="ms-request-wide"><dt>Remarks</dt><dd>'+escape(request.remarks||'—')+'</dd></div>'+
   (request.rejectionReason?'<div class="ms-request-wide"><dt>Rejection reason</dt><dd>'+escape(request.rejectionReason)+'</dd></div>':'')+
  '</dl>'+
  (editable?'<details class="ms-request-edit"><summary>Edit request</summary>'+requestForm({
   ...request,typeOfRequest:request.typeOfRequest?.[0]||request.typeOfRequest,
   sourceInventory:request.sourceInventory?.[0]||request.sourceInventory,
   typeOfInvoice:request.typeOfInvoice?.[0]||request.typeOfInvoice
  })+'</details>':'')+
  (lifecycle?'<div class="ms-request-actions">'+lifecycle+'</div>':'')+
  '<section class="ms-request-subsection"><h4>Updates and comments</h4>'+
   (updates.length?updates.map(update=>'<article class="ms-request-comment"><b>'+escape(update.creator?.name||'Member')+'</b><small>'+escape(date(update.created_at))+'</small><p>'+escape(update.text_body)+'</p></article>').join(''):'<p>No comments yet.</p>')+
   (can(capabilities,'comment')?'<form class="ms-request-comment-form" data-ms-request-comment><label>Add comment<textarea name="text" maxlength="8000" rows="3" required></textarea></label><button type="submit">Post comment</button></form>':'')+
  '</section>'+
  '<section class="ms-request-subsection"><h4>Attachments</h4>'+
   (assets.length?'<ul>'+assets.map((asset,index)=>'<li><button type="button" data-ms-request-download="'+index+'">'+escape(asset.name)+'</button> <small>'+escape(asset.file_size||'')+' bytes</small></li>').join('')+'</ul>':'<p>No attachments.</p>')+
   (can(capabilities,'attach')?'<form class="ms-request-attachment-form" data-ms-request-attachment><label>Add attachment<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.xls,.xlsx,.csv,.txt" required></label><button type="submit">Upload attachment</button></form>':'')+
  '</section></div>';
}

export async function openMaterialRequestWorkspace(button,{api,auth,workspaceId,capabilities,isCurrent=()=>true,fetchImpl=globalThis.fetch?.bind(globalThis)}={}){
 const source=button?.closest?.('.ms-native-sourcing');
 const host=source?.querySelector?.('[data-ms-request-workspace]');
 if(!host||!api||!auth||!workspaceId||!auth.isSignedIn||
    typeof isCurrent!=='function'||!isCurrent())return false;
 if(host.dataset.msRequestWorkspaceOpen==='true'){host.hidden=false;return true;}
 const actorId=auth.userId;
 const current=()=>isCurrent()&&auth.isSignedIn&&auth.userId===actorId&&host.isConnected;
 const state={view:'my',items:[],cursor:null,selected:null,loading:false,busy:false,error:'',editing:false};
 host.dataset.msRequestWorkspaceOpen='true';host.hidden=false;
 const setError=error=>{state.error=message(error);render();};
 const rpc=(name,args)=>{if(!current())throw new Error('The signed workspace changed. Refresh the application.');return api.rpc(name,args);};
 const loadList=async({reset=true}={})=>{
  if(state.loading||!current())return;
  state.loading=true;if(reset){state.items=[];state.cursor=null;}
  render();
  try{
   const result=await rpc('material_request_hub_list_requests',{
    p_workspace_id:workspaceId,p_where:requestListFilter(state.view),
    p_sort:{column:'createdAt',direction:'desc'},p_limit:100,p_cursor:reset?null:state.cursor
   });
   if(!current())return;
   if(!Array.isArray(result?.items)||!(result.cursor===null||typeof result.cursor==='string'))
    throw new Error('The request list response is incomplete.');
   const page=state.view==='my'?filterMyMaterialRequests(result.items,actorId):result.items;
   const known=new Set(state.items.map(item=>item.id));
   state.items.push(...page.filter(item=>validId(item?.id)&&!known.has(item.id)));
   state.cursor=result.cursor;state.error='';
  }catch(error){if(current())state.error=message(error);}
  finally{state.loading=false;if(current())render();}
 };
 const loadDetail=async id=>{
  if(!validId(id)||!current())return;
  state.busy=true;render();
  try{
   const result=await rpc('material_request_hub_get_request',{p_workspace_id:workspaceId,p_request_id:id});
   if(!current())return;
   if(result?.id!==id)throw new Error('The request detail did not match the selected request.');
   state.selected=result;state.editing=false;state.error='';
  }catch(error){if(current())state.error=message(error);}
  finally{state.busy=false;if(current())render();}
 };
 function render(){
  if(!current())return;
  const tabs=[['my','My Requests'],['queue','Request Queue'],['release','Release Queue']];
  host.innerHTML='<div class="ms-request-workspace">'+
   '<header class="ms-request-header"><div><span class="ms-native-eyebrow">MATERIAL REQUEST HUB</span><h3>Requests</h3>'+
    '<p>Submit, review and process material requests.</p></div>'+
    '<button type="button" data-ms-request-close aria-label="Close requests">Close</button></header>'+
   (state.error?'<p class="ms-request-error" role="alert">'+escape(state.error)+'</p>':'')+
   (state.selected?detailMarkup(state.selected,capabilities,actorId):
    '<nav class="ms-request-tabs" aria-label="Request views">'+tabs.map(([key,label])=>
     '<button type="button" data-ms-request-view="'+key+'" aria-pressed="'+(state.view===key)+'">'+label+'</button>').join('')+
    (can(capabilities,'create')?'<button type="button" data-ms-request-new>+ New request</button>':'')+'</nav>'+
    (state.editing?requestForm():'')+
    '<div class="ms-request-list" aria-live="polite">'+
     (state.items.length?state.items.map(requestCard).join(''):'<p class="ms-request-empty">'+(state.loading?'Loading requests…':'No requests in this view.')+'</p>')+
    '</div>'+
    (state.cursor!==null?'<button type="button" data-ms-request-more '+(state.loading?'disabled':'')+'>Load more</button>':'')+
    (state.loading?'<p role="status">Loading…</p>':'')
   )+'</div>';
 }
 const submitRequest=async(form)=>{
  if(state.busy||!current())return;
  const data=new FormData(form),fields={
   name:String(data.get('name')||'').trim(),
   typeOfRequest:String(data.get('typeOfRequest')||''),
   sourceInventory:String(data.get('sourceInventory')||''),
   typeOfInvoice:String(data.get('typeOfInvoice')||''),
   requestedQty:String(data.get('requestedQty')||''),
   remarks:String(data.get('remarks')||'')
  };
  if(!fields.name){setError(new Error('Request name is required.'));return;}
  const editing=Boolean(state.selected);
  state.busy=true;render();
  try{
   if(editing){
    await rpc('material_request_hub_update_request',{
     p_workspace_id:workspaceId,p_request_id:state.selected.id,p_fields:fields,
     p_expected_version:state.selected.version
    });
    await loadDetail(state.selected.id);
   }else{
    const created=await rpc('material_request_hub_create_request',{p_workspace_id:workspaceId,p_fields:fields});
    if(!validId(created?.id))throw new Error('The create response did not include a request ID.');
    state.editing=false;state.selected=null;state.view='my';await loadList({reset:true});
    if(current())await loadDetail(created.id);
   }
  }catch(error){if(current())state.error=message(error);}
  finally{state.busy=false;if(current())render();}
 };
 const performLifecycle=async(name)=>{
  if(!state.selected||state.busy||!current())return;
  let reason='';
  if(name==='reject'){
   reason=String(globalThis.prompt?.('Enter the rejection reason:')||'').trim();
   if(!reason)return;
  }
  state.busy=true;render();
  try{
   const request=state.selected,base={p_workspace_id:workspaceId,p_request_id:request.id,p_expected_version:request.version};
   const rpcName=name==='approve'?'material_request_hub_approve_request':
    name==='reject'?'material_request_hub_reject_request':'material_request_hub_release_request';
   const args=name==='reject'?{...base,p_reason:reason}:base;
   await rpc(rpcName,args);await loadDetail(request.id);
  }catch(error){if(current())state.error=message(error);}
  finally{state.busy=false;if(current())render();}
 };
 const addComment=async form=>{
  const text=String(new FormData(form).get('text')||'').trim();
  if(!text||!state.selected||state.busy||!current())return;
  state.busy=true;render();
  try{
   await rpc('material_request_hub_add_update',{
    p_workspace_id:workspaceId,p_request_id:state.selected.id,p_text:text
   });
   await loadDetail(state.selected.id);
  }catch(error){if(current())state.error=message(error);}
  finally{state.busy=false;if(current())render();}
 };
 const uploadAttachment=async form=>{
  const file=new FormData(form).get('file');
  if(!state.selected||state.busy||!current())return;
  let input;
  try{input=validateMaterialRequestAttachment(file);}catch(error){setError(error);return;}
  state.busy=true;render();
  const requestId=state.selected.id,path=workspaceId+'/'+requestId+'/'+crypto.randomUUID()+'/'+input.name;
  let uploaded=false;
  try{
   if(typeof fetchImpl!=='function')throw new Error('Signed Storage transport is unavailable.');
   const accessToken=await auth.token();
   if(!current())throw new Error('The signed session changed before upload.');
   const response=await fetchImpl(pathUrl(path),{
    method:'POST',mode:'cors',redirect:'error',cache:'no-store',credentials:'omit',
    headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+accessToken,
     'Content-Type':input.mimeType,'x-upsert':'false'},body:file
   });
   if(!response?.ok)throw new Error('Storage rejected the attachment ('+(response?.status??0)+').');
   uploaded=true;
   if(!current())throw new Error('The signed session changed after upload.');
   await rpc('material_request_hub_register_attachment',{
    p_workspace_id:workspaceId,p_request_id:requestId,p_update_id:null,
    p_storage_path:path,p_name:input.name,p_mime_type:input.mimeType,p_size_bytes:input.sizeBytes
   });
   await loadDetail(requestId);
  }catch(error){
   if(uploaded&&current()){
    try{
     const accessToken=await auth.token();
     await fetchImpl(SUPABASE_URL.replace(/\/$/,'')+'/storage/v1/object/'+BUCKET,{
      method:'DELETE',mode:'cors',redirect:'error',cache:'no-store',credentials:'omit',
      headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+accessToken,
       'Content-Type':'application/json'},body:JSON.stringify({prefixes:[path]})
     });
    }catch{/* The uploaded object remains recoverable if cleanup is denied or interrupted. */}
   }
   if(current())state.error=message(error);
  }finally{state.busy=false;if(current())render();}
 };
 const downloadAttachment=async index=>{
  const asset=state.selected?.assets?.[index];
  if(!asset?.storagePath||!current())return;
  state.busy=true;render();
  try{
   const accessToken=await auth.token();
   if(!current())return;
   const response=await fetchImpl(pathUrl(asset.storagePath),{
    method:'GET',mode:'cors',redirect:'error',cache:'no-store',credentials:'omit',
    headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+accessToken}
   });
   if(!response?.ok)throw new Error('Attachment download failed ('+response.status+').');
   const blob=await response.blob();
   if(!current())return;
   const url=URL.createObjectURL(blob),anchor=document.createElement('a');
   anchor.href=url;anchor.download=asset.name||'attachment';anchor.click();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(error){if(current())state.error=message(error);}
  finally{state.busy=false;if(current())render();}
 };
 const click=async event=>{
  const target=event.target.closest?.('[data-ms-request-view],[data-ms-request-open],[data-ms-request-more],[data-ms-request-new],[data-ms-request-close],[data-ms-request-back],[data-ms-request-cancel-edit],[data-ms-request-approve],[data-ms-request-reject],[data-ms-request-release],[data-ms-request-download]');
  if(!target||!host.contains(target)||(state.busy&&!target.hasAttribute('data-ms-request-close')))return;
  if(target.dataset.msRequestView){state.view=target.dataset.msRequestView;state.selected=null;state.editing=false;await loadList({reset:true});}
  else if(target.dataset.msRequestOpen)await loadDetail(target.dataset.msRequestOpen);
  else if(target.hasAttribute('data-ms-request-more'))await loadList({reset:false});
  else if(target.hasAttribute('data-ms-request-new')){state.editing=true;render();}
  else if(target.hasAttribute('data-ms-request-close')){host.hidden=true;host.dataset.msRequestWorkspaceOpen='false';host.replaceChildren();cleanup();observer?.disconnect();}
  else if(target.hasAttribute('data-ms-request-back')){state.selected=null;state.editing=false;await loadList({reset:true});}
  else if(target.hasAttribute('data-ms-request-cancel-edit')){state.editing=false;render();}
  else if(target.hasAttribute('data-ms-request-approve'))await performLifecycle('approve');
  else if(target.hasAttribute('data-ms-request-reject'))await performLifecycle('reject');
  else if(target.hasAttribute('data-ms-request-release'))await performLifecycle('release');
  else if(target.dataset.msRequestDownload!==undefined)await downloadAttachment(Number(target.dataset.msRequestDownload));
 };
 const submit=async event=>{
  const form=event.target;
  if(!host.contains(form)||state.busy)return;
  if(form.matches('[data-ms-request-form]')){event.preventDefault();await submitRequest(form);}
  else if(form.matches('[data-ms-request-comment]')){event.preventDefault();await addComment(form);}
  else if(form.matches('[data-ms-request-attachment]')){event.preventDefault();await uploadAttachment(form);}
 };
 host.addEventListener('click',click);
 host.addEventListener('submit',submit);
 const cleanup=()=>{host.removeEventListener('click',click);host.removeEventListener('submit',submit);};
 const observer=typeof MutationObserver==='function'?new MutationObserver(()=>{
  if(!host.isConnected||host.hidden){cleanup();observer.disconnect();}
 }):null;
 observer?.observe(host.ownerDocument.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 render();
 await loadList({reset:true});
 return true;
}
