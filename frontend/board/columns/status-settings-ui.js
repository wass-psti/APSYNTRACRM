import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {lucideMarkup} from '../../lucide-icons.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+lucideMarkup(name)+'</svg>';
export async function readStatusIndicators(api,detail){
 const board=detail?.board;
 if(!validUuid(board?.id)||!Number.isFinite(Date.parse(board.updated_at)))throw new ApiError('Invalid board indicator scope.',409);
 const v2=detail.status_view_projection_version===1;
 let r;
 try{r=await api.rpc(v2?'wm_board_status_policy_indicators_v2':'wm_board_status_policy_indicators_v1',{p_board_id:board.id},{freshRead:true});}
 catch(e){if(!v2||(Number(e?.status)!==404&&e?.code!=='PGRST202'))throw e;r=await api.rpc('wm_board_status_policy_indicators_v1',{p_board_id:board.id},{freshRead:true});}
 const columns=new Set((detail.columns||[]).filter(c=>c.data_type==='status'&&!c.system_key&&!c.required).map(c=>c.id));
 if(r?.board_id!==board.id||Date.parse(r.updated_at)!==Date.parse(board.updated_at)||typeof r.view_restriction_supported!=='boolean'||!Array.isArray(r.rows)||r.rows.length>columns.size)
  throw new ApiError('Status indicators changed. Refresh the board.',409);
 const result=new Map();
 result.viewRestrictionSupported=r.view_restriction_supported===true;
 for(const row of r.rows){
  if(!columns.has(row?.column_id)||result.has(row.column_id)||typeof row.required!=='boolean'||typeof row.editing_restricted!=='boolean'||(result.viewRestrictionSupported&&typeof row.view_restricted!=='boolean'))
   throw new ApiError('Invalid Status indicator receipt.',409);
  result.set(row.column_id,{required:row.required,editing_restricted:row.editing_restricted,...(result.viewRestrictionSupported?{view_restricted:row.view_restricted}: {})});
 }
 return result;
}
export function statusHeaderIndicators(flags,key,canManage){
 if(!flags)return '';
 return (flags.required?'<span class="aps-status-required" role="img" aria-label="Required column" tabindex="0" data-aps-board-tip="This column is required" data-aps-board-tip-side="top">*</span>':'')+
 (flags.editing_restricted?'<button type="button" class="aps-status-locked" draggable="false" '+(canManage?'data-action="status-edit-choose" data-key="'+esc(key)+'"':'aria-disabled="true"')+' aria-label="This column is locked'+(canManage?' — manage editors':'')+'" data-aps-board-tip="This column is locked" data-aps-board-tip-side="top">' +icon('lock')+'</button>':'')+
 (flags.view_restricted?'<button type="button" class="aps-status-view" draggable="false" data-action="status-view-choose" data-key="'+esc(key)+'" aria-label="Hidden Column'+(canManage?' — manage viewers':'')+'" data-aps-board-tip="Hidden Column" data-aps-board-tip-side="top">'+icon('eye-off')+'</button>':'');
}
/** Team choices are a snapshot expansion of independently eligible board editors, never a new grant. */
export function statusEditorChoices(members,teamSnapshot,mode='edit'){
 const people=(members||[]).filter(m=>validUuid(m.user_id)&&(mode==='view'?['owner','editor','viewer']:['owner','editor']).includes(m.role)).map(m=>({id:m.user_id,name:m.display_name||m.name||m.email||'Board member',role:m.role}));
 const eligible=new Set(people.filter(p=>p.role!=='owner').map(p=>p.id));
 const teams=teamSnapshot?.status==='VERIFIED_TEAMS'?teamSnapshot.teams.map(t=>({id:t.id,name:t.name,ids:[...new Set(teamSnapshot.members.filter(m=>m.teamId===t.id&&eligible.has(m.userId)).map(m=>m.userId))]})).filter(t=>t.ids.length):[];
 return {people,teams};
}
export function editorPickerMarkup(choices,allowed,mode='edit'){
 const verb=mode==='view'?'view':'edit',person=mode==='view'?'viewer':'editor';
 const selected=new Set(allowed);
 const initials=name=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
 return '<header><div><h3>Choose who can '+verb+' this column</h3><p>Board managers always retain access.</p></div><button type="button" data-status-picker-close aria-label="Close">×</button></header>'+
 '<input type="search" data-status-editor-search placeholder="Search people or teams" aria-label="Search eligible board '+person+'s and teams" autocomplete="off">'+
 '<div class="aps-status-picker-list"><h4>People</h4>'+
 (choices.people.length?choices.people.map(p=>'<label data-status-choice data-search="'+esc((p.name+' '+p.role).toLowerCase())+'"><span class="aps-status-avatar">'+esc(initials(p.name))+'</span><span class="aps-status-person">'+esc(p.name)+'<small>'+esc(p.role==='owner'?'Owner · always allowed':p.role==='viewer'?'Board viewer':'Board editor')+'</small></span><input type="checkbox" value="'+esc(p.id)+'" data-status-editor'+(selected.has(p.id)||p.role==='owner'?' checked':'')+(p.role==='owner'?' disabled':'')+' aria-label="'+esc(p.name)+'"></label>').join(''):'<p>No eligible board '+person+'s.</p>')+
 (choices.teams.length?'<h4>Teams</h4>'+choices.teams.map(t=>'<button type="button" class="aps-status-team" data-status-choice data-search="'+esc(t.name.toLowerCase())+'" data-status-team="'+esc(t.id)+'">'+icon('users')+'<span>'+esc(t.name)+'<small>'+t.ids.length+' eligible '+person+(t.ids.length===1?'':'s')+'</small></span><span>Add members</span></button>').join('')+'<p class="aps-status-picker-note">Adding a team selects its current eligible board '+person+'s individually. Future team changes do not grant access automatically.</p>':'')+
 '<p data-status-no-results hidden>No matching people or teams.</p></div>'+
 '<footer><span data-status-selection-count></span><button type="button" data-status-picker-save>Save access</button></footer><p class="aps-status-picker-error" role="alert" hidden></p>';
}
export const STATUS_PROVIDERS=Object.freeze({
 gmail:{name:'Gmail',kind:'Email',tone:'gmail',requirements:'Google Cloud OAuth app, approved Gmail send scope, verified redirect URL'},
 outlook:{name:'Outlook',kind:'Email',tone:'outlook',requirements:'Microsoft Entra OAuth app, Microsoft Graph Mail.Send permission, authorized mailbox'},
 slack:{name:'Slack',kind:'Channel',tone:'slack',requirements:'Slack app, OAuth installation, chat:write permission and authorized channel'},
 teams:{name:'Microsoft Teams',kind:'Channel',tone:'teams',requirements:'Microsoft Entra or Teams app, appropriate Graph or bot permissions and authorized channel'}
});
export function providerSetupMarkup(provider){
 if(provider==='catalog')return '<p>Choose a provider to review its connection requirements.</p><div class="aps-status-provider-catalog">'+Object.entries(STATUS_PROVIDERS).map(([id,p])=>'<button type="button" data-status-provider-screen="'+id+'"><strong>'+esc(p.name)+'</strong><span>Not configured</span></button>').join('')+'</div>';
 const p=STATUS_PROVIDERS[provider];if(!p)return '';
 return '<button type="button" class="aps-status-provider-back" data-status-provider-screen="catalog">← Back to integrations</button><div class="aps-status-provider aps-provider-'+p.tone+'"><div class="aps-status-provider-symbol" aria-hidden="true">'+esc(p.name.slice(0,1))+'</div><div><h3>Connect your '+esc(p.name)+' account</h3><p>Send '+(p.kind==='Email'?'an email':'a channel message')+' when a Status changes.</p><span class="aps-status-provider-state">Not configured</span></div></div>'+
 '<p class="aps-status-provider-explanation">External delivery is not connected to this CRM yet. An administrator must configure the provider before account authorization can start.</p><details class="aps-status-provider-details"><summary>Connection requirements</summary><p>'+esc(p.requirements)+'.</p><p>APSYNTRA also needs a signed callback, protected server-side token storage and a verified delivery service. Do not enter passwords or tokens here.</p></details>';
}
