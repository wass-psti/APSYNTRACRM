/** Generalized signed column ACLs: capability is returned by the server, not inferred from the menu. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {readStatusIndicators} from './status-settings-ui.js';
export const COLUMN_ACCESS_TYPES=new Set(['text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files','doc','connect','formula']);
/** These can have their editing restricted, not their view. */
export const EDIT_ONLY_ACCESS_TYPES=new Set(['phone','rating','percentage','files','doc','connect','formula']);
export function isColumnAccessTarget(c){
 return !!(c&&validUuid(c.id)&&COLUMN_ACCESS_TYPES.has(c.data_type)&&!c.system_key&&!c.required&&!c.virtual&&
  typeof c.column_key==='string'&&/^custom[:_]/.test(c.column_key)&&c.config?.item_id_v1!==true);
}
const fail=()=>new ApiError('Column access or board revision changed. Refresh before continuing.',409);
const date=x=>Number.isFinite(Date.parse(x));
const list=x=>x===null||(Array.isArray(x)&&x.length<=500&&x.every(validUuid)&&new Set(x).size===x.length);
const same=(a,b)=>JSON.stringify(a===null?null:[...a].sort())===JSON.stringify(b===null?null:[...b].sort());
export async function readColumnAccessIndicators(api,detail){
 if(detail?.status_view_projection_version!==1)return readStatusIndicators(api,detail);
 const b=detail.board;
 if(!validUuid(b?.id)||!date(b.updated_at))throw fail();
 let r;
 const missing=err=>Number(err?.status)===404||err?.code==='PGRST202';
 for(const version of ['v2','v1']){
  try{r=await api.rpc('wm_board_column_access_indicators_'+version,{p_board_id:b.id},{freshRead:true});break;}
  catch(err){if(!missing(err))throw err;if(version==='v1')return readStatusIndicators(api,detail);}
 }
 const visible=new Set((detail.columns||[]).filter(isColumnAccessTarget).map(c=>c.id));
 const fields=['required','editing_restricted','view_restricted','editing_allowed','access_supported','duplicate_supported'];
 if(r?.board_id!==b.id||Date.parse(r.updated_at)!==Date.parse(b.updated_at)||r.column_access_version!==1||!Array.isArray(r.rows)||r.rows.length>visible.size)throw fail();
 const result=new Map();result.columnAccessVersion=1;result.viewRestrictionSupported=true;
 for(const row of r.rows){
  if(!visible.has(row?.column_id)||result.has(row.column_id)||fields.some(f=>typeof row[f]!=='boolean'))throw fail();
  result.set(row.column_id,Object.fromEntries(fields.map(f=>[f,row[f]])));
 }
 return result;
}
function scope(detail,column){
 const raw=(detail?.columns||[]).find(c=>c.id===column?.id);
 if(!column?.deletable||!isColumnAccessTarget(raw)||raw.data_type!==column.type||!validUuid(detail.board?.id)||!date(detail.board.updated_at)||detail.status_view_projection_version!==1)throw fail();
 return {p_board_id:detail.board.id,p_column_id:column.id,p_expected_updated_at:detail.board.updated_at};
}
function verify(r,s,mode){
 if(r?.board_id!==s.p_board_id||r.column_id!==s.p_column_id||r.mode!==mode||!date(r.updated_at)||r.supported!==true||!list(r.allowed_user_ids)||r.restricted!==(r.allowed_user_ids!==null))throw fail();
 return r;
}
function uncertain(){const e=new ApiError('Column operation outcome could not be verified. Refresh before retrying.',409);e.schemaOutcomeUncertain=true;return e;}
async function mutation(api,name,p,check){
 let r;try{r=await api.rpc(name,p);}catch(e){if(!Number.isInteger(Number(e?.status))||Number(e.status)<400||Number(e.status)>=500)throw uncertain();throw e;}
 try{return check(r);}catch{throw uncertain();}
}
export async function readColumnAccessPolicy(api,detail,column,mode){
 if(!['edit','view'].includes(mode)||column.type==='status')throw fail();
 const s=scope(detail,column),r=verify(await api.rpc('wm_board_column_access_read_v1',{...s,p_mode:mode},{freshRead:true}),s,mode);
 if(Date.parse(r.updated_at)!==Date.parse(s.p_expected_updated_at))throw fail();return r;
}
export async function saveColumnAccessPolicy(api,detail,column,previous,allowed,mode){
 if(!['edit','view'].includes(mode)||column.type==='status'||!list(allowed))throw fail();
 const s=scope(detail,column);verify(previous,s,mode);
 if(Date.parse(previous.updated_at)!==Date.parse(s.p_expected_updated_at))throw fail();
 return mutation(api,'wm_board_column_access_set_v1',{...s,p_mode:mode,p_allowed_user_ids:allowed},r=>{
  verify(r,s,mode);if(!same(allowed,r.allowed_user_ids)||Date.parse(r.updated_at)<Date.parse(previous.updated_at))throw fail();return r;
 });
}
export async function duplicateColumn(api,detail,column,withValues){
 if(column.type==='status'||typeof withValues!=='boolean')throw fail();const s=scope(detail,column);
 return mutation(api,'wm_board_column_duplicate_v1',{...s,p_with_values:withValues},r=>{
  if(r?.board_id!==s.p_board_id||r.source_column_id!==s.p_column_id||!validUuid(r.column_id)||r.column_id===column.id||r.data_type!==column.type||r.with_values!==withValues||
   !r.name||!date(r.updated_at)||Date.parse(r.updated_at)<Date.parse(s.p_expected_updated_at)||!Number.isSafeInteger(r.value_rows)||r.value_rows<0||!Number.isSafeInteger(r.reference_rows)||r.reference_rows<0||(!withValues&&(r.value_rows||r.reference_rows)))throw fail();
  return r;
 });
}
