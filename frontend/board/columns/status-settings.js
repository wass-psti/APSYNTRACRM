/** Signed ordinary Status policy client. Never stores rules in the browser. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {statusTemplateConfig} from './status-menu-operations.js';

export const STATUS_POLICY_ACTIONS=Object.freeze({
 'status-notifications':'Set status notifications',
 'status-required':'Set column as required',
 'status-validation':'Set column validation',
 'status-edit-restrict':'Restrict column editing'
});
const labelId=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,96}$/.test(v);
const list=(value,validate,nullable=true)=> (nullable&&value===null)||
 (Array.isArray(value)&&value.length<=100&&value.every(validate)&&new Set(value).size===value.length);
export function policyConfig(value){
 if(typeof value?.required!=='boolean'||!list(value.allowed_label_ids,labelId)||
 !list(value.edit_allowed_user_ids,validUuid)||!list(value.notification_recipient_ids,validUuid,false)||
 !list(value.notification_label_ids,labelId)||
 (Array.isArray(value.allowed_label_ids)&&!value.allowed_label_ids.length)||
 (Array.isArray(value.notification_label_ids)&&!value.notification_label_ids.length))
  throw new ApiError('Invalid Status policy response or selection.',409);
 return {required:value.required,allowed_label_ids:value.allowed_label_ids,
  edit_allowed_user_ids:value.edit_allowed_user_ids,notification_recipient_ids:value.notification_recipient_ids,
  notification_label_ids:value.notification_label_ids};
}
const args=(detail,column)=>{
 if(column?.type!=='status'||!column.deletable||!validUuid(column.id)||!validUuid(detail?.board?.id)||
 !Number.isFinite(Date.parse(detail.board.updated_at)))throw new ApiError('Invalid Status policy scope.',409);
 return {p_board_id:detail.board.id,p_column_id:column.id,p_expected_updated_at:detail.board.updated_at};
};
function validateReceipt(receipt,scope){
 if(receipt?.board_id!==scope.p_board_id||receipt.column_id!==scope.p_column_id||
 !Number.isSafeInteger(receipt.revision)||receipt.revision<0||!Number.isFinite(Date.parse(receipt.updated_at))||
 receipt.view_restriction_supported!==false)throw new ApiError('Status policy scope or receipt is invalid.',409);
 return {...policyConfig(receipt),revision:receipt.revision,updated_at:receipt.updated_at};
}
const missing=error=>Number(error?.status)===404||error?.code==='PGRST202';
function unavailable(){return new ApiError('Status settings require the dedicated backend. Check the database integration and refresh.',409);}
function uncertain(){const err=new ApiError('Status policy save outcome is uncertain. Refresh before retrying.',409);err.schemaOutcomeUncertain=true;return err;}
export async function readStatusPolicy(api,detail,column){
 const scope=args(detail,column);
 let receipt;try{receipt=await api.rpc('wm_board_status_settings_read_v1',scope,{freshRead:true});}catch(error){if(missing(error))throw unavailable();throw error;}
 const value=validateReceipt(receipt,scope);
 if(Date.parse(value.updated_at)!==Date.parse(scope.p_expected_updated_at))throw new ApiError('Board revision changed. Refresh before editing.',409);
 return value;
}
export async function saveStatusPolicy(api,detail,column,previous,next,{fillBlanks=false}={}){
 const scope=args(detail,column),config=policyConfig(next);
 if(!Number.isSafeInteger(previous?.revision)||previous.revision<0||
 Date.parse(previous.updated_at)!==Date.parse(scope.p_expected_updated_at))
 throw new ApiError('Status policy revision changed. Refresh before saving.',409);
 let receipt;
 try{receipt=await api.rpc('wm_board_status_settings_v1',{...scope,p_action:'save',p_expected_revision:previous.revision,p_config:config,p_fill_blanks:fillBlanks===true});}
 catch(error){if(missing(error))throw unavailable();if(!Number.isInteger(Number(error?.status))||Number(error.status)<400||Number(error.status)>=500)throw uncertain();throw error;}
 let value;try{value=validateReceipt(receipt,scope);}catch{throw uncertain();}
 const canonical=x=>JSON.stringify(Object.fromEntries(Object.entries(policyConfig(x)).map(([k,v])=>[k,Array.isArray(v)?[...v].sort():v])));
 if(value.revision!==previous.revision+1||canonical(value)!==canonical(config)||
 !Number.isSafeInteger(receipt.filled_rows)||receipt.filled_rows<0)throw uncertain();
 return {...value,filled_rows:receipt.filled_rows};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const check=(name,value,label,checked)=>'<label class="status-policy-choice"><input type="checkbox" name="'+esc(name)+'" value="'+esc(value)+'"'+(checked?' checked':'')+'> '+esc(label)+'</label>';
function options(choices,name,selected){
 return choices.length?'<div class="status-policy-options">'+choices.map(([id,label])=>check(name,id,label,selected.includes(id))).join('')+'</div>':'<p class="muted">No eligible selections.</p>';
}
export function statusPolicyFields(action,column,members,policy){
 const labels=statusTemplateConfig(column.config).labels.filter(l=>l.active).map(l=>[l.id,l.name]);
 const people=(members||[]).filter(m=>validUuid(m.user_id)&&['owner','editor','viewer'].includes(m.role))
 .map(m=>[m.user_id,m.display_name||m.email||'Member',m.role]);
 const memberOptions=people.map(([id,name,role])=>[id,name+' · '+role]);
 const editors=people.filter(m=>['owner','editor'].includes(m[2])).map(([id,name,role])=>[id,name+' · '+role]);
 const wrap=html=>'<div class="status-policy-form">'+html+'</div>';
 if(action==='status-required')return wrap(check('required','1','Require a Status on active items',policy.required)+
 '<p class="muted">New and restored items receive the column’s permitted default. Existing blank cells must be filled before enabling.</p>'+
 check('fill_blanks','1','Fill existing blank cells with the default (no notifications)',false));
 if(action==='status-validation')return wrap(check('enabled','1','Limit values to selected active Status labels',policy.allowed_label_ids!==null)+
 '<p class="muted">Existing values must comply. The default must remain allowed when required.</p>'+
 options(labels,'labels',policy.allowed_label_ids??labels.map(x=>x[0])));
 if(action==='status-edit-restrict')return wrap(check('enabled','1','Restrict editing to selected board editors and managers',policy.edit_allowed_user_ids!==null)+
 '<p class="muted">Managers retain editing access. No selected editors means managers only. Existing board permissions still apply.</p>'+
 options(editors,'editors',policy.edit_allowed_user_ids??[]));
 if(action==='status-notifications')return wrap('<p>Notify these board members in their CRM inbox when someone else changes an active item to an eligible Status.</p>'+
 options(memberOptions,'recipients',policy.notification_recipient_ids)+
 check('all_labels','1','Notify for all Status labels',policy.notification_label_ids===null)+
 '<p class="muted">If not all labels, choose the triggering labels below. No recipients disables notifications.</p>'+
 options(labels,'labels',policy.notification_label_ids??labels.map(x=>x[0])));
 throw new ApiError('Unknown Status policy action.',400);
}
export function statusPolicyFormValue(action,previous,form){
 const next=policyConfig(previous),yes=name=>form.get(name)==='1',all=name=>form.getAll(name).map(String);
 if(action==='status-required')next.required=yes('required');
 else if(action==='status-validation')next.allowed_label_ids=yes('enabled')?all('labels'):null;
 else if(action==='status-edit-restrict')next.edit_allowed_user_ids=yes('enabled')?all('editors'):null;
 else if(action==='status-notifications'){
  next.notification_recipient_ids=all('recipients');
  next.notification_label_ids=yes('all_labels')||next.notification_recipient_ids.length===0?null:all('labels');
 }else throw new ApiError('Unknown Status policy action.',400);
 return {config:policyConfig(next),fillBlanks:action==='status-required'&&next.required&&yes('fill_blanks')};
}
