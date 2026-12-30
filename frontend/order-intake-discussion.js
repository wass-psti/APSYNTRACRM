/** PO discussion: independent from financial/order mutations; no background polling. */
import {OrderIntakeClient} from './order-intake-native.js';
const validBody=body=>typeof body==='string'&&body.trim().length>0&&Array.from(body).length<=5000;

export class OrderIntakeDiscussionClient extends OrderIntakeClient {
 constructor(options,row){
  super(options);this.row=row;
  if(!row?.id||row.workspace_id!==this.workspaceId||!['native','legacy'].includes(row.record_kind))throw Error('Order discussion unavailable.');
 }
 args(){return {p_order_id:this.row.id,p_kind:this.row.record_kind};}
 validate(comment){
  if(!comment?.id||comment.workspace_id!==this.workspaceId||comment.order_id!==this.row.id||comment.record_kind!==this.row.record_kind||
    !comment.author_id||typeof comment.author_name!=='string'||!validBody(comment.body)||!Number.isFinite(Date.parse(comment.created_at)))throw Error('Invalid discussion receipt.');
  return comment;
 }
 async read(before=null){
  const value=await this.request(()=>this.auth.authorized('/rest/v1/rpc/order_intake_discussion_read',{
   method:'POST',body:{...this.args(),p_before:before?.created_at??null,p_before_id:before?.id??null},retryableRead:true,requestKind:'read'}));
  if(!Array.isArray(value?.rows)||value.rows.length>50||typeof value.hasMore!=='boolean')throw Error('Invalid discussion page.');
  return {rows:value.rows.map(row=>this.validate(row)),hasMore:value.hasMore};
 }
 async post(id,body){
  if(!id||!validBody(body))throw Error('Enter a comment of 1–5,000 characters.');
  const actor=this.auth.userId;
  const result=this.validate(await this.request(()=>this.auth.authorized('/rest/v1/rpc/order_intake_discussion_post',{
   method:'POST',body:{...this.args(),p_id:id,p_body:body},requestKind:'mutation',retryableRead:false})));
  if(result.id!==id||result.body!==body||result.author_id!==actor)throw Error('Comment could not be confirmed.');
  return result;
 }
}

export function createOrderIntakeDiscussionState({client,isCurrent,onChange,idFactory=()=>crypto.randomUUID()}){
 let model={rows:[],hasMore:false,draft:'',busy:false,posting:false,loaded:false,error:'',retry:false};
 let pending=null,disposed=false,readRun=0;
 const current=()=>!disposed&&isCurrent();
 const change=patch=>{if(current()){model={...model,...patch};onChange(model);}};
 function setDraft(draft){
  if(!current()||model.posting)return;
  if(pending&&pending.body!==draft.trim())pending=null;
  change({draft,retry:!!pending});
 }
 async function read(more=false){
  if(!current()||model.busy||model.posting||more&&!model.hasMore)return;
  const run=++readRun,before=more?model.rows.at(-1):null;
  change({busy:true,error:''});
  try{
   const page=await client.read(before);
   if(!current()||run!==readRun)return;
   const existing=more?model.rows:[];
   const ids=new Set(existing.map(row=>row.id));
   change({rows:[...existing,...page.rows.filter(row=>!ids.has(row.id))],hasMore:page.hasMore,loaded:true,busy:false});
  }catch(error){if(run===readRun)change({busy:false,error:error?.message||'Unable to load discussion.'});}
 }
 async function post(){
  const body=model.draft.trim();
  if(!current()||!model.loaded||model.busy||model.posting||!validBody(body))return;
  pending=pending?.body===body?pending:{id:idFactory(),body};
  change({posting:true,error:'',retry:false});
  try{
   const receipt=await client.post(pending.id,pending.body);
   if(!current())return;
   pending=null;
   change({rows:[receipt,...model.rows.filter(row=>row.id!==receipt.id)],draft:'',posting:false,retry:false});
  }catch(error){change({posting:false,error:error?.message||'Unable to confirm comment. Retry safely.',retry:true});}
 }
 return {snapshot:()=>model,setDraft,read,post,dispose(){disposed=true;readRun++;}};
}

const HOST_URL=new URL('./apps/OrderIntake/ui/generated/order-intake-react-host.js?v=cp-crm-fe-mod-04a-20261208',import.meta.url).href;
export function createOrderIntakeDiscussionController({loadHost=()=>import(HOST_URL)}={}){
 let active=null,hostModule=null,pending=null;
 function clear(){const previous=active;active=null;previous?.state.dispose();previous?.mounted?.dispose?.();}
 async function mount(container,{row,auth,api,userId,workspaceId,isCurrent}={}){
  if(!container?.isConnected||!row||row.workspace_id!==workspaceId||!isCurrent?.()){clear();return;}
  const key=[userId,workspaceId,row.record_kind,row.id].join('|');
  if(active?.key!==key){
   clear();
   const entry={key,container,isCurrent,mounted:null};
   active=entry;
   entry.state=createOrderIntakeDiscussionState({
    client:new OrderIntakeDiscussionClient({auth,api,workspaceId},row),
    isCurrent:()=>active===entry&&entry.isCurrent()&&auth.isSignedIn&&auth.userId===userId,
    onChange:model=>entry.mounted?.update(model)
   });
  }
  const entry=active;
  entry.isCurrent=isCurrent;
  if(entry.container!==container){entry.mounted?.dispose?.();entry.mounted=null;entry.container=container;}
  if(entry.mounted)return;
  try{
   if(!hostModule){
    pending??=Promise.resolve().then(loadHost).then(module=>{hostModule=module;return module;}).finally(()=>{pending=null;});
    await pending;
   }
   if(active!==entry||entry.container!==container||!container.isConnected||!isCurrent()||entry.mounted)return;
   const state=entry.state;
   entry.mounted=hostModule.mountOrderIntakeDiscussionHost(container,{model:state.snapshot(),setDraft:state.setDraft,read:state.read,post:state.post});
   if(!state.snapshot().loaded&&!state.snapshot().busy)void state.read();
  }catch{if(active===entry&&container.isConnected)container.textContent='Discussion could not open. Reopen the PO to retry.';}
 }
 return {mount,clear};
}
