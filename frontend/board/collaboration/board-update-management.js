import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** M4 uses a single signed projection and explicit, replay-safe desired states. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {normalizeFileUpdateRow} from './board-updates-files.js';
import {normalizeSocial,normalizeSocialHistoryWindow} from './board-updates-social.js';
import {loadBoardMentionHistory} from './board-update-mentions.js';
import {equalJson} from './board-updates-rich.js';
const invalid=()=>new ApiError('Invalid signed update management receipt.',409);
const unavailable=e=>e?.code==='PGRST202'||e?.status===404;
const id=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const time=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
function scope(boardId,itemId){if(!validUuid(boardId)||!validUuid(itemId))throw invalid();return {p_board_id:boardId,p_item_id:itemId};}
/** Who edited an update last; null when it was never edited, undefined from an older server. */
export function normalizeEdited(value){
 if(value===undefined||value===null)return value;
 if(!time(value.at)||typeof value.name!=='string'||!value.name.trim())throw invalid();
 return {at:value.at,name:value.name};
}
export function managed(raw,boardId,itemId){
 const entry=normalizeFileUpdateRow(raw,boardId,itemId),m=raw.management;
 if(!m||['pinned','bookmarked','canEdit','canDelete','canPin'].some(k=>typeof m[k]!=='boolean')||
  !Array.isArray(raw.mentions)||raw.mentions.length>500||raw.mentions.some(p=>!validUuid(p?.id)||typeof p.label!=='string'||!p.label.trim()||p.label.length>500)||
  new Set(raw.mentions.map(p=>p.id)).size!==raw.mentions.length)throw invalid();
 const edited=normalizeEdited(raw.edited);
 return {...entry,...(edited===undefined?{}:{edited}),social:normalizeSocial(raw.social),mentions:raw.mentions.map(({id,label})=>({id,label})),management:{pinned:m.pinned,bookmarked:m.bookmarked,canEdit:m.canEdit,canDelete:m.canDelete,canPin:m.canPin}};
}
export async function loadManagedUpdateHistory(api,boardId,itemId,before=null,savedOnly=false){
 if(before&&(!id(before.id)||!time(before.createdAt))||typeof savedOnly!=='boolean')throw invalid();
 let raw;
 try{raw=await api.rpc('wm_board_item_updates_page_v6',{...scope(boardId,itemId),p_before_at:before?.createdAt??null,p_before_id:before?.id??null,p_saved_only:savedOnly});}
 catch(e){if(savedOnly||!unavailable(e))throw e;return {...await loadBoardMentionHistory(api,boardId,itemId,before),managementEnabled:false};}
 if(raw?.managementEnabled!==true||raw.mentionsEnabled!==true||raw.savedOnly!==savedOnly)throw invalid();
 const page=normalizeSocialHistoryWindow(raw,boardId,itemId);
 const updates=raw.updates.map(row=>managed(row,boardId,itemId));
 const pinnedUpdate=raw.pinnedUpdate===null?null:managed(raw.pinnedUpdate,boardId,itemId);
 if((pinnedUpdate&&(!pinnedUpdate.management.pinned||savedOnly||before))||(savedOnly&&updates.some(row=>!row.management.bookmarked)))throw invalid();
 if(raw.itemSubscription!==undefined&&typeof raw.itemSubscription!=='boolean')throw invalid();
 return {...page,mentionsEnabled:true,managementEnabled:true,updates,pinnedUpdate,...(typeof raw.itemSubscription==='boolean'?{itemSubscription:raw.itemSubscription}:{})};
}
export async function loadManagedUpdateTarget(api,boardId,itemId,updateId){
 if(!id(updateId))throw invalid();
 const row=managed(await api.rpc('wm_board_update_target_v1',{...scope(boardId,itemId),p_update_id:updateId}),boardId,itemId);
 if(row.id!==updateId)throw invalid();return row;
}
export async function manageBoardUpdate(api,boardId,itemId,entry,action,{body=null,draft=null,desired=null}={}){
 if(!id(entry?.id)||!['edit','delete','pin','bookmark'].includes(action))throw invalid();
 if((action==='edit'||action==='delete')&&!time(entry.updatedAt))throw invalid();
 if((action==='pin'||action==='bookmark')&&typeof desired!=='boolean')throw invalid();
 const content=draft?{version:1,document:draft.document}:null;
 const plain=action==='edit'?(draft?draft.plainText:String(body??'').trim()):null;
 if(action==='edit'&&(!plain||Array.from(plain).length>BOARD_UPDATE_TEXT_LIMIT))throw invalid();
 const raw=await api.rpc('wm_board_update_manage_v1',{...scope(boardId,itemId),p_update_id:entry.id,p_action:action,
  p_expected_updated_at:entry.updatedAt??null,p_body:plain,p_rich_content:content,p_desired:desired},{retryUnauthorized:false});
 if(action==='delete'){
  if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw?.id!==entry.id||raw?.deleted!==true)throw invalid();
  return {id:entry.id,deleted:true};
 }
 const row=managed(raw,boardId,itemId);
 if(row.id!==entry.id||row.authorId!==entry.authorId||row.createdAt!==entry.createdAt||
  action==='edit'&&(row.body!==plain||!equalJson(row.richContent,content))||
  action==='pin'&&row.management.pinned!==desired||action==='bookmark'&&row.management.bookmarked!==desired)throw invalid();
 return row;
}

export {boardUpdateLinkHash} from './board-update-link.js';
