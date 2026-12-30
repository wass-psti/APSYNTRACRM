/** Status-only actions for ordinary custom columns. No browser-side security grants. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';

export const STATUS_CONVERSION_TYPES=Object.freeze(['text','long_text','dropdown']);
export const STATUS_OPERATION_RPC='wm_board_status_column_operation_v1';
const validLabel=l=>typeof l?.id==='string'&&/^[A-Za-z0-9_:-]{1,96}$/.test(l.id)&&
 typeof l.name==='string'&&l.name.trim()===l.name&&l.name.length>=1&&l.name.length<=80&&
 typeof l.color==='string'&&/^#[0-9a-f]{6}$/i.test(l.color)&&typeof l.active==='boolean';

export function statusTemplateConfig(config){
 const labels=config?.labels;
 if(!Array.isArray(labels)||labels.length<1||labels.length>50||labels.some(l=>!validLabel(l))||
 new Set(labels.map(l=>l.id)).size!==labels.length||
 new Set(labels.map(l=>l.name.toLowerCase())).size!==labels.length||
 !labels.some(l=>l.active&&l.id===config.default_label_id))
  throw new ApiError('Status labels are invalid. Refresh and review the column configuration.',409);
 return {labels:labels.map(l=>({id:l.id,name:l.name,color:l.color.toLowerCase(),active:l.active,
  description:String(l.description||'').slice(0,240)})),default_label_id:config.default_label_id};
}
export function uniqueStatusCopyName(columns,base){
 const used=new Set((columns||[]).map(c=>String(c.name).toLowerCase()));
 for(let i=1;i<=100;i++){const suffix=i===1?' copy':' copy '+i;
  const name=base.slice(0,80-suffix.length)+suffix;if(!used.has(name.toLowerCase()))return name;}
 throw new ApiError('No available name for the copied column.',409);
}
export const STATUS_TEMPLATE_READ_RPC='wm_board_status_template_read_v1';
export const STATUS_TEMPLATE_SAVE_RPC='wm_board_status_template_save_v1';
const missing=error=>Number(error?.status)===404||error?.code==='PGRST202';
const unavailable=()=>new ApiError('The dedicated Status backend is unavailable. Check the database integration and refresh.',409);
const uncertain=()=>{const error=new ApiError('Status operation outcome is uncertain. Close this dialog and refresh before retrying.',409);
 error.schemaOutcomeUncertain=true;return error;};
const scope=(detail,column)=>{
 if(column?.type!=='status'||!column.deletable||!validUuid(column.id)||!validUuid(detail?.board?.id)||
 !Number.isFinite(Date.parse(detail.board.updated_at)))throw new ApiError('Invalid Status column operation.',400);
 return {p_board_id:detail.board.id,p_column_id:column.id,p_expected_updated_at:detail.board.updated_at};
};
function validateTemplateReceipt(receipt,workspaceId){
 if(receipt?.workspace_id!==workspaceId||!Object.hasOwn(receipt,'template'))throw new ApiError('Invalid Status template scope.',409);
 const t=receipt.template;
 if(t===null)return null;
 if(typeof t?.name!=='string'||!t.name.trim()||t.name.length>80||!Number.isSafeInteger(t.revision)||t.revision<1||
 !Number.isFinite(Date.parse(t.updated_at)))throw new ApiError('Invalid Status template receipt.',409);
 return {name:t.name,config:statusTemplateConfig(t.config),revision:t.revision,updated_at:t.updated_at};
}
export async function readStatusTemplate(api,workspaceId){
 if(!validUuid(workspaceId))throw new ApiError('Signed workspace required.',403);
 let receipt;
 try{receipt=await api.rpc(STATUS_TEMPLATE_READ_RPC,{p_workspace_id:workspaceId},{freshRead:true});}
 catch(error){if(missing(error))throw unavailable();throw error;}
 return validateTemplateReceipt(receipt,workspaceId);
}
export async function saveStatusTemplate(api,detail,column,workspaceId){
 if(!validUuid(workspaceId)||detail?.board?.workspace_id!==workspaceId)throw new ApiError('Signed workspace required.',403);
 const args=scope(detail,column);
 const config=statusTemplateConfig(column.config);
 let receipt;
 try{receipt=await api.rpc(STATUS_TEMPLATE_SAVE_RPC,args);}
 catch(error){if(missing(error))throw unavailable();const code=Number(error?.status);if(!Number.isInteger(code)||code<400||code>=500)throw uncertain();throw error;}
 let value;try{value=validateTemplateReceipt(receipt,workspaceId);}catch{throw uncertain();}
 if(!value||value.name!==column.name||JSON.stringify(value.config)!==JSON.stringify(config))throw uncertain();
 return value;
}
export async function runStatusColumnOperation(api,detail,column,action,targetType=null){
 const args=scope(detail,column);
 if(!['duplicate-only','duplicate-values','convert'].includes(action)||
  (action==='convert'?!STATUS_CONVERSION_TYPES.includes(targetType):targetType!==null))
  throw new ApiError('Invalid Status column operation.',400);
 const id=detail.board.id;
 let receipt;
 try{receipt=await api.rpc(STATUS_OPERATION_RPC,{...args,p_action:action,p_target_type:targetType});}
 catch(error){
  if(missing(error))throw unavailable();
  const code=Number(error?.status);
  if(!Number.isInteger(code)||code<400||code>=500)throw uncertain();
  throw error;
 }
 if(receipt?.board_id!==id||receipt.action!==action||receipt.source_column_id!==column.id||
 !validUuid(receipt.column_id)||!Number.isSafeInteger(receipt.value_rows)||receipt.value_rows<0||
 !Number.isFinite(Date.parse(receipt.updated_at))||(action==='duplicate-only'&&receipt.value_rows!==0)||
 (action==='convert'?(receipt.column_id!==column.id||receipt.data_type!==targetType):
 (receipt.column_id===column.id||receipt.data_type!=='status')))throw uncertain();
 return receipt;
}
