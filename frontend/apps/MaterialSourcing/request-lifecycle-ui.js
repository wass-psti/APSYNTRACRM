import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '../../config.js';

const BUCKET='material-request-hub-attachments';
const MIME_BY_EXTENSION=Object.freeze({
 pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',
 webp:'image/webp',gif:'image/gif',doc:'application/msword',
 docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xls:'application/vnd.ms-excel',
 xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 csv:'text/csv',txt:'text/plain'
});
const ROLES=new Set(['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER']);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fail=(message,status=400)=>{const error=new Error(message);error.status=status;throw error;};
const statusValue=value=>String(value??'').toLowerCase().includes('approved')?'approved':String(value??'').toLowerCase().includes('rejected')?'rejected':'pending';
const statusLabel=value=>({approved:'Approved',rejected:'Rejected',pending:'Pending'}[statusValue(value)]);
const validId=value=>typeof value==='string'&&/^mrh-[0-9a-f-]{36}$/i.test(value);
const versionOf=request=>Number.isSafeInteger(Number(request?.version))&&Number(request.version)>0?Number(request.version):fail('The current request version is unavailable. Refresh before continuing.',409);
const own=(request,userId)=>request?.creator?.id===userId;
export function requestLifecycleCapabilities(role,projection=null){
 const normalized=String(role??'').trim().toUpperCase();
 if(!ROLES.has(normalized))return Object.freeze({canView:false,canCreate:false,canEdit:false,canApprove:false,canReject:false,canRelease:false,canComment:false,canAttach:false});
 return Object.freeze({
  canView:projection?.canViewMaterials===true,canCreate:projection?.canCreateRequests===true,
  canEdit:projection?.canEditRequests===true,canApprove:projection?.canApproveRequests===true,
  canReject:projection?.canRejectRequests===true,canRelease:projection?.canReleaseRequests===true,
  canComment:projection?.canComment===true,canAttach:projection?.canAttach===true
 });
}
export function filterMyRequests(items,userId){
 if(!Array.isArray(items)||typeof userId!=='string')return [];
 return items.filter(item=>own(item,userId));
}
export function createRequestLifecycleClient({api,workspaceId,userId,role,capabilities:projection=null}={}){
 if(!api||typeof api.rpc!=='function'||!workspaceId||!userId||!ROLES.has(String(role??'').toUpperCase()))fail('The signed request context is unavailable.',403);
 const capabilities=requestLifecycleCapabilities(role,projection);
 const call=(name,args)=>api.rpc(name,{p_workspace_id:workspaceId,...args});
 const getRequestId=id=>{if(!validId(id))fail('Invalid request identifier.');return id;};
 return Object.freeze({
  capabilities,
  async list({view='mine',cursor=null,limit=50}={}){
   if(!capabilities.canView)fail('Request viewing is not available for this role.',403);
   const p_where=view==='queue'?
    (String(role).toUpperCase()==='WAREHOUSE'?{group:{release_queue:true}}:
     String(role).toUpperCase()==='ADMIN'?{group:{request_queue:true,release_queue:true}}:
     {group:{request_queue:true}}):{};
   const page=await call('material_request_hub_list_requests',{
    p_where,p_sort:{},p_limit:Math.max(1,Math.min(100,Number(limit)||50)),p_cursor:cursor
   });
   if(!page||!Array.isArray(page.items)||!(page.cursor===null||typeof page.cursor==='string'))
    fail('The request list returned an invalid response.',502);
   const items=view==='mine'?filterMyRequests(page.items,userId):page.items.filter(item=>statusValue(item.approvalStatus)!=='approved'||!item.releasedDate);
   return {items,cursor:page.cursor};
  },
  async get(id){if(!capabilities.canView)fail('Request viewing is not available for this role.',403);return call('material_request_hub_get_request',{p_request_id:getRequestId(id)});},
  async create(fields){
   if(!capabilities.canCreate)fail('Request creation is not available for this role.',403);
   return call('material_request_hub_create_request',{p_fields:normalizeFields(fields)});
  },
  async update(request,fields){
   if(!capabilities.canEdit)fail('Request editing is not available for this role.',403);
   if(!request||(!own(request,userId)&&String(role).toUpperCase()!=='ADMIN'))fail('Only your eligible requests can be edited.',403);
   if(String(role).toUpperCase()!=='ADMIN'&&(!['pending','rejected'].includes(statusValue(request.approvalStatus))||request.releasedDate))fail('This request is no longer editable.',409);
   return call('material_request_hub_update_request',{p_request_id:getRequestId(request.id),p_fields:normalizeFields(fields),p_expected_version:versionOf(request)});
  },
  async approve(request){
   if(!capabilities.canApprove)fail('Approval is not available for this role.',403);
   if(statusValue(request?.approvalStatus)!=='pending')fail('Only pending requests can be approved.',409);
   return call('material_request_hub_approve_request',{p_request_id:getRequestId(request.id),p_expected_version:versionOf(request)});
  },
  async reject(request,reason){
   if(!capabilities.canReject)fail('Rejection is not available for this role.',403);
   const clean=String(reason??'').trim();if(!clean)fail('A rejection reason is required.');
   if(clean.length>2000)fail('The rejection reason is too long.');
   if(statusValue(request?.approvalStatus)!=='pending')fail('Only pending requests can be rejected.',409);
   return call('material_request_hub_reject_request',{p_request_id:getRequestId(request.id),p_reason:clean,p_expected_version:versionOf(request)});
  },
  async release(request){
   if(!capabilities.canRelease)fail('Release is not available for this role.',403);
   if(statusValue(request?.approvalStatus)!=='approved'||request.releasedDate)fail('Only approved, unreleased requests can be released.',409);
   return call('material_request_hub_release_request',{p_request_id:getRequestId(request.id),p_expected_version:versionOf(request)});
  },
  async comment(request,text){
   if(!capabilities.canComment)fail('Comments are not available for this role.',403);
   const clean=String(text??'').trim();if(!clean||clean.length>8000)fail('Enter a comment of 1–8,000 characters.');
   return call('material_request_hub_add_update',{p_request_id:getRequestId(request.id),p_text:clean});
  },
  async registerAttachment(request,{updateId=null,storagePath,name,mimeType,sizeBytes}={}){
   if(!capabilities.canAttach)fail('Attachments are not available for this role.',403);
   if(!storagePath||!name||!mimeType||!Number.isSafeInteger(sizeBytes)||sizeBytes<1||sizeBytes>10485760)fail('Attachment metadata is invalid.');
   return call('material_request_hub_register_attachment',{p_request_id:getRequestId(request.id),p_update_id:updateId,p_storage_path:storagePath,p_name:name,p_mime_type:mimeType,p_size_bytes:sizeBytes});
  }
 });
}
function normalizeFields(fields={}){
 const result={};
 for(const key of ['name','typeOfRequest','sourceInventory','typeOfInvoice','requestedQty','remarks']){
  if(fields[key]!==undefined)result[key]=fields[key];
 }
 result.name=String(result.name??'').trim();
 if(!result.name||result.name.length>240)fail('Request name must contain 1–240 characters.');
 if(result.requestedQty!==undefined&&result.requestedQty!==''&&(!Number.isFinite(Number(result.requestedQty))||Number(result.requestedQty)<0))fail('Requested quantity must be a nonnegative number.');
 if(result.requestedQty!==undefined&&result.requestedQty!=='')result.requestedQty=String(result.requestedQty);
 if(result.remarks!==undefined&&String(result.remarks).length>4000)fail('Remarks must not exceed 4,000 characters.');
 return result;
}
async function storageRequest(auth,path,options={}){
 const token=await auth.token();
 const response=await fetch(SUPABASE_URL+path,{mode:'cors',redirect:'error',cache:'no-store',credentials:'omit',...options,headers:{
  apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,...(options.headers||{})
 }});
 if(!response.ok){let message='Attachment storage request failed ('+response.status+').';try{const data=await response.json();message=data.message||data.error||message;}catch{}fail(message,response.status);}
 return response.status===204?null:response.blob();
}
export function shouldRemoveUnregisteredAttachment(error,metadataRegistered=null){
 return error?.mayHaveCommitted!==true||metadataRegistered===false;
}

export function validateMaterialRequestAttachment(file){
 if(!file||typeof file.name!=='string'||!Number.isSafeInteger(file.size)||file.size<1||file.size>10485760)
  fail('Choose a file between 1 byte and 10 MB.');
 const name=file.name.trim(),extension=name.split('.').pop()?.toLowerCase();
 const mimeType=MIME_BY_EXTENSION[extension];
 if(!name||!mimeType||(file.type&&String(file.type).toLowerCase()!==mimeType))
  fail('This file type is not supported or its MIME type does not match.');
 return {name,mimeType,sizeBytes:file.size};
}
async function uploadAttachment(client,auth,workspaceId,request,file,isCurrent=()=>true){
 if(!isCurrent())fail('Request view changed before the attachment upload.',409);
 if(!(file instanceof File))fail('Choose a valid attachment file.');
 const validated=validateMaterialRequestAttachment(file);
 const {name,mimeType}=validated;
 const safeName=name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-180);
 const storagePath=workspaceId+'/'+request.id+'/'+crypto.randomUUID()+'-'+safeName;
 const path='/storage/v1/object/'+BUCKET+'/'+storagePath.split('/').map(encodeURIComponent).join('/');
 await storageRequest(auth,path,{method:'POST',headers:{'Content-Type':mimeType,'x-upsert':'false'},body:file});
 try{
  if(!isCurrent())fail('Request view changed during the attachment upload.',409);
  return await client.registerAttachment(request,{storagePath,name,mimeType,sizeBytes:validated.sizeBytes});
 }catch(error){
  // A lost mutation receipt may mean the metadata row committed. Read the
  // existing request contract before deciding whether the object is orphaned.
  let metadataRegistered=null;
  if(error?.mayHaveCommitted){
   try{
    const detail=await client.get(request.id);
    if(Array.isArray(detail?.assets))metadataRegistered=detail.assets.some(asset=>asset?.storagePath===storagePath);
   }catch{}
  }
  if(shouldRemoveUnregisteredAttachment(error,metadataRegistered)){
   try{await storageRequest(auth,path,{method:'DELETE'});}catch{}
  }
  throw error;
 }
}
function renderRequestForm(request=null){
 const edit=!!request;
 return '<form class="ms-request-form" data-ms-request-form>'+
  (edit&&statusValue(request.approvalStatus)==='rejected'?'<p class="ms-request-note">Editing saves corrections, but the existing request update RPC does not resubmit a rejected request or change its approval status.</p>':'')+
  '<label>Request name<input name="name" maxlength="240" required value="'+esc(request?.name||'')+'"></label>'+
  '<label>Request type<select name="typeOfRequest"><option value="">Select type</option>'+['Client PO','Project BOM'].map(v=>'<option '+(request?.typeOfRequest?.[0]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
  '<label>Source inventory<select name="sourceInventory"><option value="">Select inventory</option>'+['WASS Inventory','PSTI Inventory','WAO Inventory','IFAB'].map(v=>'<option '+(request?.sourceInventory?.[0]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
  '<label>Invoice type<select name="typeOfInvoice"><option value="">Select invoice type</option>'+['Service Invoice','Sales Invoice','No Invoice'].map(v=>'<option '+(request?.typeOfInvoice?.[0]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
  '<label>Requested quantity<input name="requestedQty" type="number" min="0" step="any" value="'+esc(request?.requestedQty??'')+'"></label>'+
  '<label>Remarks<textarea name="remarks" maxlength="4000">'+esc(request?.remarks||'')+'</textarea></label>'+
  '<div class="ms-request-actions"><button type="submit">'+(edit?'Save changes':'Create request')+'</button><button type="button" data-ms-request-action="cancel-form">Cancel</button></div></form>';
}
function renderRequestCard(request,capabilities){
 const status=statusValue(request.approvalStatus);
 return '<article class="ms-request-card"><div><strong>'+esc(request.name)+'</strong><span class="ms-request-status '+status+'">'+statusLabel(status)+'</span></div>'+
  '<p>'+esc(request.id)+' · '+esc(request.creator?.name||'Unknown requestor')+'</p>'+
  '<p>Quantity: '+esc(request.requestedQty??'—')+' · '+esc(request.sourceInventory?.[0]||'Source not specified')+'</p>'+
  '<button type="button" data-ms-request-action="open" data-request-id="'+esc(request.id)+'">View details</button></article>';
}
function renderRequestDetail(request,capabilities,userId,role){
 const status=statusValue(request.approvalStatus),isAdmin=String(role).toUpperCase()==='ADMIN';
 const canEdit=capabilities.canEdit&&(isAdmin||(own(request,userId)&&['pending','rejected'].includes(status)&&!request.releasedDate));
 return '<div class="ms-request-detail"><button type="button" data-ms-request-action="back">← Back to requests</button>'+
  '<h3>'+esc(request.name)+'</h3><p><span class="ms-request-status '+status+'">'+statusLabel(status)+'</span> · Version '+esc(request.version)+'</p>'+
  (status==='rejected'&&canEdit?'<p class="ms-request-note">This existing update operation saves corrections but does not return a rejected request to the pending approval queue.</p>':'')+
  '<dl><dt>Request ID</dt><dd>'+esc(request.id)+'</dd><dt>Requestor</dt><dd>'+esc(request.creator?.name||'—')+'</dd>'+
  '<dt>Type</dt><dd>'+esc(request.typeOfRequest?.[0]||'—')+'</dd><dt>Source</dt><dd>'+esc(request.sourceInventory?.[0]||'—')+'</dd>'+
  '<dt>Invoice</dt><dd>'+esc(request.typeOfInvoice?.[0]||'—')+'</dd><dt>Quantity</dt><dd>'+esc(request.requestedQty??'—')+'</dd>'+
  '<dt>Description</dt><dd>'+esc(request.description?.displayValue||'—')+'</dd><dt>Unit price</dt><dd>'+esc(request.unitPrice?.displayValue??'—')+'</dd>'+
  '<dt>Stock code</dt><dd>'+esc(request.stockCode?.displayValue||'—')+'</dd><dt>Available quantity</dt><dd>'+esc(request.availableQty?.displayValue??'—')+'</dd>'+
  '<dt>Remarks</dt><dd>'+esc(request.remarks||'—')+'</dd><dt>Rejection reason</dt><dd>'+esc(request.rejectionReason||'—')+'</dd>'+
  '<dt>Released</dt><dd>'+esc(request.releasedDate||'Not released')+'</dd></dl>'+
  '<h4>Subitems</h4><div class="ms-request-subitems">'+(request.subitems||[]).map(item=>'<p>'+esc(item.name)+' · '+esc(item.status||'—')+' · '+esc(item.date||'—')+'</p>').join('')+'</div>'+
  '<div class="ms-request-actions">'+(canEdit?'<button data-ms-request-action="edit">Edit request</button>':'')+
  (capabilities.canApprove&&status==='pending'?'<button data-ms-request-action="approve">Approve</button>':'')+
  (capabilities.canReject&&status==='pending'?'<button data-ms-request-action="reject">Reject</button>':'')+
  (capabilities.canRelease&&status==='approved'&&!request.releasedDate?'<button data-ms-request-action="release">Release</button>':'')+'</div>'+
  (capabilities.canComment?'<form data-ms-comment-form><label>Add comment<textarea name="comment" maxlength="8000" required></textarea></label><button type="submit">Post comment</button></form>':'')+
  '<h4>Comments</h4><div class="ms-request-comments">'+(request.updates||[]).map(update=>'<article><strong>'+esc(update.creator?.name||'Unknown')+'</strong><p>'+esc(update.text_body)+'</p><small>'+esc(update.created_at)+'</small></article>').join('')+'</div>'+
  '<h4>Attachments</h4><div class="ms-request-attachments">'+(request.assets||[]).map(asset=>'<button type="button" data-ms-request-action="download" data-storage-path="'+esc(asset.storagePath)+'" data-file-name="'+esc(asset.name)+'">'+esc(asset.name)+' ('+esc(asset.file_size)+' bytes)</button>').join('')+'</div>'+
  (capabilities.canAttach?'<form data-ms-attachment-form><label>Attach file<input type="file" name="file" required></label><button type="submit">Upload attachment</button></form>':'')+
  '</div>';
}
function renderRejectForm(){return '<form data-ms-reject-form><label>Reason for rejection<textarea name="reason" maxlength="2000" required></textarea></label><div class="ms-request-actions"><button type="submit">Confirm rejection</button><button type="button" data-ms-request-action="cancel-form">Cancel</button></div></form>';}
function renderList(state){
 const items=state.items;
 return '<div class="ms-request-list"><div class="ms-request-toolbar"><h3>'+(state.view==='mine'?'My Requests':state.role==='WAREHOUSE'?'Release Queue':'Request Queue')+'</h3><button type="button" data-ms-request-action="close">Back to All Items</button>'+
  (state.capabilities.canCreate?'<button data-ms-request-action="create">+ New request</button>':'')+'</div>'+
  (state.error?'<p role="alert">'+esc(state.error)+'</p>':'')+
  (items.length?items.map(item=>renderRequestCard(item,state.capabilities)).join(''):'<p>No requests found in this view.</p>')+
  (state.cursor?'<button data-ms-request-action="more">Load more</button>':'')+'</div>';
}
export function mountMaterialRequestLifecycle(host,{api,auth,workspaceId,role,capabilities,isCurrent=()=>true}={}){
 const panel=host?.querySelector('[data-ms-request-lifecycle]');
 if(!panel||panel.dataset.mounted==='true'||!ROLES.has(String(role??'').toUpperCase())||capabilities?.canViewMaterials!==true)return false;
 const userId=auth?.userId,client=createRequestLifecycleClient({api,workspaceId,userId,role,capabilities});
 const state={view:'mine',items:[],cursor:null,selected:null,busy:false,error:'',role:String(role).toUpperCase(),capabilities:client.capabilities};
 const styleHref=new URL('./request-lifecycle.css?v=cp-ms-crm-11a3',import.meta.url).href;
 if(![...host.ownerDocument.querySelectorAll('link[rel="stylesheet"]')].some(link=>link.href===styleHref)){
  const link=host.ownerDocument.createElement('link');link.rel='stylesheet';link.href=styleHref;host.ownerDocument.head.append(link);
 }
 const listSurface=host.querySelector('.ms-native-list-surface');
 const header=host.querySelector('.ms-native-list-header');
 const restore=()=>{panel.hidden=true;if(listSurface)listSurface.hidden=false;if(header)header.hidden=false;};
 const show=()=>{panel.hidden=false;if(listSurface)listSurface.hidden=true;if(header)header.hidden=true;};
 const render=()=>{
  if(!panel.isConnected||!isCurrent())return;
  const body=state.selected?.__form==='reject'?renderRejectForm():
   state.selected?.__form?renderRequestForm(state.selected.__form==='edit'?state.selected:null):
   state.selected?renderRequestDetail(state.selected,state.capabilities,userId,role):renderList(state);
  panel.innerHTML=(state.error?'<p role="alert">'+esc(state.error)+'</p>':'')+body;
 };
 async function load(reset=true){
  if(state.busy||!isCurrent())return;
  state.busy=true;state.error='';
  if(reset){state.items=[];state.cursor=null;}
  render();
  try{
   const page=await client.list({view:state.view,cursor:reset?null:state.cursor,limit:50});
   if(!isCurrent())return;
   state.items=reset?page.items:[...state.items,...page.items];
   state.cursor=page.cursor;
  }catch(error){if(isCurrent())state.error=error.message||'Unable to load requests.';}
  finally{state.busy=false;render();}
 }
 async function openRequest(id){
  if(!isCurrent())return;
  state.busy=true;state.error='';render();
  try{
   const request=await client.get(id);
   if(!isCurrent())return;
   state.selected=request;
  }catch(error){if(isCurrent())state.error=error.message||'Unable to load request details.';}
  finally{state.busy=false;render();}
 }
 async function refreshSelected(){
  if(state.selected?.id&&isCurrent())await openRequest(state.selected.id);
  else await load(true);
 }
 function isStaleVersion(error){
  return Number(error?.status)===409||String(error?.code||'')==='40001'||
   /stale request version/i.test(String(error?.message||''));
 }
 async function refreshAfterConflict(error){
  if(!isStaleVersion(error)||!state.selected?.id||!isCurrent())return false;
  try{
   const latest=await client.get(state.selected.id);
   if(!isCurrent())return false;
   state.selected=latest;
   state.error='This request changed while you were working. The latest version has been loaded; review it before trying again.';
   return true;
  }catch{
   state.error='This request changed while you were working. Refresh the request before trying again.';
   return true;
  }
 }
 async function refreshAfterUncertain(error){
  if(!error?.mayHaveCommitted||!state.selected?.id||!isCurrent())return false;
  try{
   const latest=await client.get(state.selected.id);
   if(!isCurrent())return false;
   state.selected=latest;
   state.error='The operation may have completed. The latest request details have been refreshed; verify the result before retrying.';
   return true;
  }catch{
   state.error='The operation may have completed. Refresh this request before retrying.';
   return true;
  }
 }
 host.addEventListener('click',async event=>{
  const viewButton=event.target.closest?.('[data-ms-request-view]');
  if(viewButton&&host.contains(viewButton)){
   if(!isCurrent())return;
   state.view=viewButton.dataset.msRequestView==='queue'?'queue':'mine';
   state.selected=null;state.error='';show();
   host.querySelectorAll('[data-ms-request-view]').forEach(button=>button.setAttribute('aria-pressed',String(button===viewButton)));
   await load(true);return;
  }
  const button=event.target.closest?.('[data-ms-request-action]');
  if(!button||!host.contains(button)||state.busy||!isCurrent())return;
  const action=button.dataset.msRequestAction;
  try{
   if(action==='close'){
    state.selected=null;state.error='';restore();
    host.querySelectorAll('[data-ms-request-view]').forEach(item=>item.setAttribute('aria-pressed','false'));
    return;
   }
   if(action==='cancel-form'||action==='back'){
    state.selected=null;state.error='';await load(true);return;
   }
   if(action==='create'){state.selected={__form:'create'};state.error='';render();return;}
   if(action==='edit'){state.selected={...state.selected,__form:'edit'};state.error='';render();return;}
   if(action==='open'){await openRequest(button.dataset.requestId);return;}
   if(action==='more'){await load(false);return;}
   if(action==='reject'){state.selected={...state.selected,__form:'reject'};state.error='';render();return;}
   if(action==='approve'||action==='release'){
    state.busy=true;state.error='';render();
    if(action==='approve')await client.approve(state.selected);
    else await client.release(state.selected);
    if(!isCurrent())return;
    await refreshSelected();return;
   }
   if(action==='download'){
    const path=String(button.dataset.storagePath||'');
    if(!path.startsWith(workspaceId+'/'))fail('Attachment path is outside the current workspace.',403);
    const blob=await storageRequest(auth,'/storage/v1/object/authenticated/'+BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/'));
    if(!isCurrent())return;
    const url=URL.createObjectURL(blob),anchor=host.ownerDocument.createElement('a');
    anchor.href=url;anchor.download=button.dataset.fileName||'attachment';anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);return;
   }
  }catch(error){
   state.busy=false;
   if(!await refreshAfterConflict(error)&&!await refreshAfterUncertain(error))state.error=error.message||'Request operation failed.';
   render();
  }
 });
 host.addEventListener('submit',async event=>{
  const form=event.target;
  if(!form.matches?.('[data-ms-request-form],[data-ms-comment-form],[data-ms-attachment-form],[data-ms-reject-form]')||!isCurrent())return;
  event.preventDefault();
  if(state.busy)return;
  const data=new FormData(form);
  state.busy=true;state.error='';render();
  try{
   if(form.matches('[data-ms-reject-form]')){
    await client.reject(state.selected,data.get('reason'));
    if(isCurrent())await refreshSelected();
   }else if(form.matches('[data-ms-request-form]')){
    const fields=Object.fromEntries(data.entries());
    const creating=state.selected?.__form==='create';
    const result=creating?await client.create(fields):await client.update(state.selected,fields);
    if(!isCurrent())return;
    if(creating){
     state.selected=null;state.view='mine';
     if(result?.id){
      try{state.selected=await client.get(result.id);}
      catch{
       state.error='Request '+result.id+' was created, but its details could not be loaded. Check My Requests before submitting again.';
       try{const page=await client.list({view:'mine',limit:50});if(isCurrent()){state.items=page.items;state.cursor=page.cursor;}}catch{}
      }
     }else{
      state.error='The request submission returned no request ID. Check My Requests before trying again.';
      try{const page=await client.list({view:'mine',limit:50});if(isCurrent()){state.items=page.items;state.cursor=page.cursor;}}catch{}
     }
    }else{
     state.selected=result?.id?await client.get(result.id):null;
     if(!state.selected){state.error='Request update completed. Refresh the request before making further changes.';}
    }
   }else if(form.matches('[data-ms-comment-form]')){
    await client.comment(state.selected,data.get('comment'));
    if(isCurrent())await refreshSelected();
   }else if(form.matches('[data-ms-attachment-form]')){
    const file=form.querySelector('input[type="file"]')?.files?.[0];
    if(!file)fail('Choose a file first.');
    await uploadAttachment(client,auth,workspaceId,state.selected,file,isCurrent);
    if(isCurrent())await refreshSelected();
   }
  }catch(error){
   if(state.selected?.__form==='create'&&error?.mayHaveCommitted){
    state.selected=null;state.view='mine';state.error='The submission response was not confirmed. Check My Requests before submitting again; no automatic retry was sent.';
    try{const page=await client.list({view:'mine',limit:50});if(isCurrent()){state.items=page.items;state.cursor=page.cursor;}}catch{}
   }else if(!await refreshAfterConflict(error))state.error=error.message||'Request operation failed.';
  }
  finally{state.busy=false;render();}
 });
 panel.dataset.mounted='true';
 panel.hidden=true;
 return true;
}
