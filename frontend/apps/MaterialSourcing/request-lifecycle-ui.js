import {materialIcon} from './presentation.js';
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
  async list({view='mine',cursor=null,limit=50,isCurrent=()=>true}={}){
   if(!capabilities.canView)fail('Request viewing is not available for this role.',403);
   const p_where=view==='queue'?
    (String(role).toUpperCase()==='WAREHOUSE'?{group:{release_queue:true}}:
     String(role).toUpperCase()==='ADMIN'?{group:{request_queue:true,release_queue:true}}:
     {group:{request_queue:true}}):{};
   // The deployed RPC pages before filtering ownership/released rows. Scan
   // a bounded number of empty pages and never label a partial scan empty.
   let nextCursor=cursor;
   for(let attempt=0;attempt<4;attempt++){
    if(!isCurrent())return {items:[],cursor:nextCursor};
    const page=await call('material_request_hub_list_requests',{
     p_where,p_sort:{materialRequestView:view},p_limit:Math.max(1,Math.min(100,Number(limit)||50)),p_cursor:nextCursor
    });
    if(!page||!Array.isArray(page.items)||!(page.cursor===null||typeof page.cursor==='string')||
       (page.cursor!==null&&page.cursor===nextCursor))
     fail('The request list returned an invalid response.',502);
    const items=view==='mine'?filterMyRequests(page.items,userId):page.items.filter(item=>statusValue(item.approvalStatus)!=='approved'||!item.releasedDate);
    nextCursor=page.cursor;
    if(items.length||!nextCursor)return {items,cursor:nextCursor};
   }
   return {items:[],cursor:nextCursor};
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
 return '<div class="ms-request-detail"><button type="button" data-ms-request-action="back">'+materialIcon('arrow-left')+' Back to requests</button>'+
  '<button type="button" data-ms-request-action="refresh">Refresh request</button><h3>'+esc(request.name)+'</h3><p><span class="ms-request-status '+status+'">'+statusLabel(status)+'</span> · Version '+esc(request.version)+'</p>'+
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
 return '<div class="ms-request-list"><div class="ms-request-toolbar"><h3>'+(state.view==='mine'?'My Requests':state.role==='WAREHOUSE'?'Release Queue':'Request Queue')+'</h3><button type="button" data-ms-request-action="close">Back to All Items</button><button type="button" data-ms-request-action="refresh">Refresh requests</button>'+
  (state.capabilities.canCreate?'<button data-ms-request-action="create">+ New request</button>':'')+'</div>'+
  (state.loading?'<p role="status">Loading requests…</p>':
   items.length?items.map(item=>renderRequestCard(item,state.capabilities)).join(''):
    state.error?'':state.cursor?'<p>No matching requests in the records checked so far. More records are available.</p>':'<p>No requests found in this view.</p>')+
  (state.cursor?'<button data-ms-request-action="more">Load more</button>':'')+'</div>';
}
export function mountMaterialRequestLifecycle(host,{api,auth,workspaceId,role,capabilities,isCurrent=()=>true,refreshMs=30000}={}){
 const panel=host?.querySelector('[data-ms-request-lifecycle]');
 if(!panel||panel.dataset.mounted==='true'||!ROLES.has(String(role??'').toUpperCase())||capabilities?.canViewMaterials!==true)return false;
 const userId=auth?.userId,client=createRequestLifecycleClient({api,workspaceId,userId,role,capabilities});
 const state={view:'mine',items:[],cursor:null,selected:null,loading:false,error:'',role:String(role).toUpperCase(),capabilities:client.capabilities};
 const doc=host.ownerDocument,win=doc.defaultView;
 const styleHref=new URL('./request-lifecycle.css?v=cp-ms-ui-redesign-02a',import.meta.url).href;
 if(![...doc.querySelectorAll('link[rel="stylesheet"]')].some(link=>link.href===styleHref)){
  const link=doc.createElement('link');link.rel='stylesheet';link.href=styleHref;doc.head.append(link);
 }
 const listSurface=host.querySelector('.ms-native-list-surface');
 const header=host.querySelector('.ms-native-list-header');
 let readSerial=0,writing=false,blockedForm=false,refreshTimer=null,listExtended=false;
 let lastRead=0,refreshing=false;
 const active=()=>panel.isConnected&&!panel.hidden&&isCurrent();
 const updateViewButtons=()=>{
  host.querySelectorAll('[data-ms-request-view]').forEach(button=>
   button.setAttribute('aria-pressed',String(!panel.hidden&&button.dataset.msRequestView===state.view)));
  const register=host.querySelector('.ms-ui-view-group .mrh-active-view');
  if(panel.hidden)register?.setAttribute('aria-current','page');
  else register?.removeAttribute('aria-current');
 };
 const render=()=>{
  if(!active())return;
  const body=state.selected?.__form==='reject'?renderRejectForm():
   state.selected?.__form?renderRequestForm(state.selected.__form==='edit'?state.selected:null):
   state.selected?renderRequestDetail(state.selected,state.capabilities,userId,role):renderList(state);
  panel.innerHTML='<p data-ms-request-feedback role="status" aria-live="polite"'+(state.error?'':' hidden')+'>'+esc(state.error)+'</p>'+body;
 };
 // Update status without replacing forms: browser-held text, file picks and
 // focused fields survive validation, conflicts and transport failures.
 function feedback(message){
  state.error=message;
  const target=panel.querySelector('[data-ms-request-feedback]');
  if(target){target.textContent=message;target.hidden=!message;}
 }
 function stopTimer(){if(refreshTimer!==null){win?.clearTimeout(refreshTimer);refreshTimer=null;}}
 function schedule(){
  stopTimer();
  if(!active()||!win||doc.hidden)return;
  refreshTimer=win.setTimeout(()=>{refreshTimer=null;void refreshInBackground();},refreshMs);
 }
 function restore(){
  ++readSerial;stopTimer();panel.hidden=true;panel.replaceChildren();
  if(listSurface)listSurface.hidden=false;
  if(header)header.hidden=false;
  updateViewButtons();
 }
 async function load({reset=true,quiet=false}={}){
  const serial=++readSerial,view=state.view;
  if(!active())return;
  if(!quiet){
   state.error='';state.loading=true;
   if(reset){state.items=[];state.cursor=null;listExtended=false;}
   render();
  }
  try{
   const page=await client.list({view,cursor:reset?null:state.cursor,limit:50,isCurrent:()=>active()&&serial===readSerial});
   if(!active()||serial!==readSerial)return;
   lastRead=Date.now();
   const next=reset?page.items:[...new Map([...state.items,...page.items].map(item=>[item.id,item])).values()];
   if(quiet&&panel.contains(doc.activeElement))return;
   const changed=JSON.stringify(next)!==JSON.stringify(state.items)||state.cursor!==page.cursor;
   state.items=next;state.cursor=page.cursor;
   if(!reset)listExtended=true;
   if(!quiet||changed){state.loading=false;state.error='';render();}
   else if(state.error)feedback('');
  }catch(error){
   if(active()&&serial===readSerial){
    state.loading=false;
    if(!quiet){state.error=error.message||'Unable to load requests.';render();}
    else if([401,403].includes(Number(error?.status))){
     state.items=[];state.cursor=null;state.error='Request access is no longer available. Refresh Material Sourcing.';
     render();
    }else feedback('Could not refresh requests. Use Refresh requests to try again.');
   }
  }finally{if(serial===readSerial)schedule();}
 }
 async function openRequest(id,{quiet=false}={}){
  const serial=++readSerial;
  if(!active())return;
  if(!quiet){state.loading=true;feedback('Loading request…');}
  try{
   const request=await client.get(id);
   if(!active()||serial!==readSerial)return;
   lastRead=Date.now();
   const changed=JSON.stringify(request)!==JSON.stringify(state.selected);
   if(!quiet||(changed&&!panel.contains(doc.activeElement))){
    state.selected=request;state.error='';state.loading=false;render();
   }else if(!changed&&state.error)feedback('');
  }catch(error){
   if(active()&&serial===readSerial){
    state.loading=false;
    if([401,403,404].includes(Number(error?.status))){
     state.selected=null;state.items=[];state.cursor=null;state.error='This request is no longer available. Refresh requests to continue.';render();
    }else feedback(error.message||'Unable to load request details.');
   }
  }finally{if(serial===readSerial)schedule();}
 }
 function hasDraft(){
  return !!state.selected?.__form||!!panel.querySelector('[data-ms-comment-form] textarea')?.value||
   !!panel.querySelector('[data-ms-attachment-form] input')?.files?.length;
 }
 async function refreshInBackground(){
  if(!active()||doc.hidden)return;
  if(writing||refreshing||state.loading||hasDraft()||panel.contains(doc.activeElement)||(!state.selected&&listExtended)){
   schedule();return;
  }
  if(Date.now()-lastRead<1000){schedule();return;}
  refreshing=true;
  try{
   if(state.selected?.id)await openRequest(state.selected.id,{quiet:true});
   else await load({quiet:true});
  }finally{refreshing=false;}
 }
 function resume(){if(!doc.hidden)void refreshInBackground();else stopTimer();}
 // The listener lifetime follows this host. Detached nodes never keep polling.
 const events=new AbortController();
 const Observer=win?.MutationObserver;
 if(win&&Observer){
  win.addEventListener('focus',resume,{signal:events.signal});
  win.addEventListener('online',resume,{signal:events.signal});
  doc.addEventListener('visibilitychange',resume,{signal:events.signal});
  const stopWhenDetached=new Observer(()=>{
   if(!panel.isConnected){events.abort();stopTimer();stopWhenDetached.disconnect();}
  });
  stopWhenDetached.observe(doc.body,{subtree:true,childList:true});
 }
 function setWriting(value){
  writing=value;panel.setAttribute('aria-busy',String(value));
  panel.querySelectorAll('button,input,select,textarea').forEach(button=>{
   if(value){if(!button.disabled){button.dataset.mrhSaving='true';button.disabled=true;}}
   else if(button.dataset.mrhSaving==='true'){delete button.dataset.mrhSaving;button.disabled=false;}
  });
 }
 function blocker(message,form){
  blockedForm=true;feedback(message);
  if(form){
   const submit=form.querySelector('button[type="submit"]');
   if(submit){delete submit.dataset.mrhSaving;submit.disabled=true;}
  }
 }
 async function afterWrite(id,message){
  if(!active())return;
  if(!id){state.selected=null;await load();feedback(message||'Saved. Refresh requests before making further changes.');return;}
  try{
   const latest=await client.get(id);
   if(!active())return;
   state.selected=latest;state.error='';render();
  }catch{
   if(!active())return;
   state.selected=null;
   await load();
   feedback(message||'Saved, but the details could not be refreshed. Open the request again to verify it.');
  }
 }
 function writeFailure(error,form){
  if(!active())return;
  if(error?.mayHaveCommitted){
   blocker('The result could not be confirmed. Your input is still here. Check My Requests or reopen the request before trying again. Nothing was retried automatically.',form);
  }else if(Number(error?.status)===409||String(error?.code||'')==='40001'||/stale request version/i.test(String(error?.message||''))){
   blocker('This request changed before your save. Your input is still here. Copy any changes you want to keep, then reopen the request to review its latest version.',form);
  }else feedback(error.message||'Request operation failed.');
 }
 host.addEventListener('click',async event=>{
  const viewButton=event.target.closest?.('[data-ms-request-view]');
  if(viewButton&&host.contains(viewButton)){
   if(writing||!isCurrent())return;
   const view=viewButton.dataset.msRequestView==='queue'?'queue':'mine';
   if(!panel.hidden&&view===state.view&&state.selected)return;
   if(!panel.hidden&&hasDraft()&&win&&!win.confirm('Leave this request and discard the unsubmitted input?'))return;
   state.view=view;state.selected=null;blockedForm=false;
   panel.hidden=false;
   if(listSurface)listSurface.hidden=true;
   if(header)header.hidden=true;
   updateViewButtons();await load();return;
  }
  const button=event.target.closest?.('[data-ms-request-action]');
  if(!button||!host.contains(button)||writing||!active())return;
  const action=button.dataset.msRequestAction;
  if(action==='close'){restore();return;}
  if(state.loading)return;
  if(action==='cancel-form'||action==='back'){
   blockedForm=false;state.selected=null;await load();return;
  }
  if(action==='refresh'){
   if(hasDraft()){feedback('Your input is still here. Finish or cancel it before refreshing this request.');return;}
   blockedForm=false;
   if(state.selected?.id)await openRequest(state.selected.id);
   else await load();
   return;
  }
  if(action==='create'){++readSerial;blockedForm=false;state.selected={__form:'create'};state.error='';render();return;}
  if(action==='edit'||action==='reject'){if(blockedForm)return;++readSerial;state.selected={...state.selected,__form:action};state.error='';render();return;}
  if(action==='open'){blockedForm=false;await openRequest(button.dataset.requestId);return;}
  if(action==='more'){await load({reset:false});return;}
  if(action==='approve'||action==='release'){
   if(blockedForm)return;
   ++readSerial;setWriting(true);feedback('Saving…');
   try{
    if(action==='approve')await client.approve(state.selected);
    else await client.release(state.selected);
    await afterWrite(state.selected?.id);
   }catch(error){writeFailure(error);}
   finally{setWriting(false);schedule();}
   return;
  }
  if(action==='download'){
   try{
    const path=String(button.dataset.storagePath||'');
    if(!path.startsWith(workspaceId+'/'))fail('Attachment path is outside the current workspace.',403);
    const blob=await storageRequest(auth,'/storage/v1/object/authenticated/'+BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/'));
    if(!active())return;
    const url=URL.createObjectURL(blob),anchor=doc.createElement('a');
    anchor.href=url;anchor.download=button.dataset.fileName||'attachment';anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
   }catch(error){if(active())feedback(error.message||'Unable to download this attachment.');}
  }
 });
 host.addEventListener('submit',async event=>{
  const form=event.target;
  if(!form.matches?.('[data-ms-request-form],[data-ms-comment-form],[data-ms-attachment-form],[data-ms-reject-form]')||!active())return;
  event.preventDefault();
  if(writing||state.loading||blockedForm)return;
  const data=new FormData(form);
  const selected=state.selected;
  ++readSerial;setWriting(true);feedback('Saving…');
  try{
   let result;
   if(form.matches('[data-ms-reject-form]'))await client.reject(selected,data.get('reason'));
   else if(form.matches('[data-ms-request-form]')){
    const fields=Object.fromEntries(data.entries());
    if(selected?.__form==='create'){
     result=await client.create(fields);
     if(!active())return;
     if(!result?.id){blocker('No request ID was returned. Your input is still here. Check My Requests before trying again.',form);return;}
     state.view='mine';updateViewButtons();
    }else result=await client.update(selected,fields);
   }else if(form.matches('[data-ms-comment-form]'))await client.comment(selected,data.get('comment'));
   else if(form.matches('[data-ms-attachment-form]')){
    const file=form.querySelector('input[type="file"]')?.files?.[0];
    if(!file)fail('Choose a file first.');
    await uploadAttachment(client,auth,workspaceId,selected,file,active);
   }
   await afterWrite(result?.id||selected?.id);
  }catch(error){writeFailure(error,form);}
  finally{setWriting(false);schedule();}
 });
 panel.dataset.mounted='true';
 panel.hidden=true;
 return true;
}
