/** Dedicated signed Status confidentiality policy. Never infer a grant locally. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
const list=x=>x===null||(Array.isArray(x)&&x.length<=500&&x.every(validUuid)&&new Set(x).size===x.length);
const scope=(detail,column)=>{
 if(column?.type!=='status'||!column.deletable||!validUuid(column.id)||!validUuid(detail?.board?.id)||!Number.isFinite(Date.parse(detail.board.updated_at)))
  throw new ApiError('Invalid Status view policy scope.',409);
 return {p_board_id:detail.board.id,p_column_id:column.id,p_expected_updated_at:detail.board.updated_at};
};
const same=(a,b)=>JSON.stringify(a===null?null:[...a].sort())===JSON.stringify(b===null?null:[...b].sort());
function verify(r,s){
 if(r?.board_id!==s.p_board_id||r.column_id!==s.p_column_id||!Number.isFinite(Date.parse(r.updated_at))||
 typeof r.view_restriction_supported!=='boolean'||!list(r.allowed_user_ids)||r.restricted!==(r.allowed_user_ids!==null))
  throw new ApiError('Invalid Status view restriction receipt. Refresh before continuing.',409);
 return r;
}
export async function readStatusViewPolicy(api,detail,column){
 const s=scope(detail,column),r=verify(await api.rpc('wm_board_status_view_policy_read_v1',s,{freshRead:true}),s);
 if(Date.parse(r.updated_at)!==Date.parse(s.p_expected_updated_at)||!r.view_restriction_supported)
  throw new ApiError('Status view restriction is unavailable or changed. Refresh the board.',409);
 return r;
}
export async function saveStatusViewPolicy(api,detail,column,previous,allowed){
 const s=scope(detail,column);
 if(!list(allowed)||previous?.board_id!==s.p_board_id||previous?.column_id!==s.p_column_id||previous?.updated_at!==s.p_expected_updated_at||previous?.view_restriction_supported!==true)
  throw new ApiError('Invalid or stale Status view policy selection.',409);
 const uncertain=()=>{const e=new ApiError('View restriction save could not be verified. Refresh before retrying.',409);e.schemaOutcomeUncertain=true;return e;};
 let r;
 try{r=await api.rpc('wm_board_status_view_policy_set_v1',{...s,p_allowed_user_ids:allowed});}
 catch(e){if(!Number.isInteger(Number(e?.status))||Number(e.status)<400||Number(e.status)>=500)throw uncertain();throw e;}
 try{r=verify(r,s);if(!r.view_restriction_supported||!same(allowed,r.allowed_user_ids)||Date.parse(r.updated_at)<Date.parse(previous.updated_at))throw uncertain();}
 catch{throw uncertain();}
 return r;
}
