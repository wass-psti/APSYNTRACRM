/** Current Work Management department invitations, not dynamic team access. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sameScope=(raw,scope)=>['workspaceId','boardId','actorId'].every(key=>uuid.test(scope?.[key]||'')&&raw?.[key]===scope[key]);
export function verifyBulkInvitePreview(raw,scope){
 if(raw?.contract!=='wm-board-bulk-invite-preview-v1'||!sameScope(raw,scope)||
    !Array.isArray(raw.rows)||raw.rows.length>1000)throw Error('Unverified bulk invite directory.');
 const seen=new Set();
 for(const row of raw.rows){
  if(!uuid.test(row?.userId||'')||seen.has(row.userId)||
     !['existing','protected','eligible'].includes(row.state)||
     (row.department!==null&&(typeof row.department!=='string'||!row.department.trim()||
      row.department.length>60||/[\u0000-\u001f\u007f]/u.test(row.department))))
   throw Error('Invalid bulk invite roster.');
  seen.add(row.userId);
 }
 return Object.freeze({status:'VERIFIED_BULK_INVITE',...scope,
  rows:Object.freeze(raw.rows.map(row=>Object.freeze({userId:row.userId,department:row.department,state:row.state})))});
}
export function bulkInviteSelection(preview,{all=false,departments=[]}={}){
 if(preview?.status!=='VERIFIED_BULK_INVITE')return null;
 const available=new Set(preview.rows.map(row=>row.department).filter(Boolean));
 if(!Array.isArray(departments)||departments.some(department=>!available.has(department)))return null;
 const selectedDepartments=all?[]:[...new Set(departments)].sort();
 const selected=preview.rows.filter(row=>all||selectedDepartments.includes(row.department));
 const users=selected.filter(row=>row.state==='eligible').map(row=>row.userId).sort();
 return Object.freeze({all,departments:Object.freeze(selectedDepartments),users:Object.freeze(users),
  selectedCount:selected.length,existingCount:selected.filter(row=>row.state==='existing').length,
  protectedCount:selected.filter(row=>row.state==='protected').length});
}
export class BulkBoardInviteClient{
 constructor(api,scope){this.api=api;this.scope=scope;}
 async preview(){
  const {workspaceId,boardId}=this.scope;
  return verifyBulkInvitePreview(await this.api.rpc('wm_board_invite_bulk_preview',
   {p_workspace_id:workspaceId,p_board_id:boardId},{freshRead:true}),this.scope);
 }
 async commit(selection){
  const {workspaceId,boardId}=this.scope;
  if(!selection?.users?.length)throw Error('Select eligible workspace members before inviting.');
  const response=await this.api.rpc('wm_board_invite_bulk_commit',{
   p_workspace_id:workspaceId,p_board_id:boardId,p_all:selection.all,
   p_departments:selection.departments,p_expected_users:selection.users
  });
  if(response?.contract!=='wm-board-bulk-invite-commit-v1'||!sameScope(response,this.scope)||
    !['viewer','editor'].includes(response.role)||!Array.isArray(response.addedUsers)||
    new Set(response.addedUsers).size!==response.addedUsers.length||
    !response.addedUsers.every(id=>selection.users.includes(id))||
    response.addedCount!==response.addedUsers.length||response.selectedCount!==selection.selectedCount||
    response.protectedCount!==selection.protectedCount||
    !Number.isSafeInteger(response.existingCount)||response.existingCount<selection.existingCount||
    response.addedCount+response.existingCount+response.protectedCount!==response.selectedCount)
   throw Error('Bulk invite receipt unavailable; refresh before repeating.');
  return response;
 }
}
export function renderBulkInvitePanel(preview,selection,{busy=false,loading=false,error=false,workspaceName='Work Management'}={}){
 if(loading)return '<p role="status" class="aps-invite-help">Loading workspace departments…</p>';
 if(preview?.status!=='VERIFIED_BULK_INVITE')return '<p role="status" class="aps-invite-help">'+
  (error?'The signed workspace directory could not be loaded.':'Choose Teams to load the current workspace departments.')+
  '</p><button class="aps-bulk-invite-retry" type="button" data-aps-bulk-retry>Reload departments</button>';
 const choice=bulkInviteSelection(preview,selection);
 const all=choice?.all===true,selected=new Set(choice?.departments||[]);
 const byDepartment=new Map();
 for(const row of preview.rows)if(row.department){
  const count=byDepartment.get(row.department)||{total:0,eligible:0};
  count.total++;if(row.state==='eligible')count.eligible++;
  byDepartment.set(row.department,count);
 }
 return '<p class="aps-bulk-invite-description">Select departments or everyone in this workspace. People already on the board keep their access.</p>'+
 '<fieldset class="aps-bulk-invite-fieldset" '+(busy?'disabled':'')+'><legend class="aps-invite-sr">Invitation recipients</legend>'+
 '<label class="aps-bulk-invite-row"><input type="checkbox" data-aps-bulk-all '+(all?'checked':'')+'><span><strong>All Members in '+esc(workspaceName||'Current')+' Workspace</strong><small>'+preview.rows.length+' active members, including unassigned departments</small></span></label>'+
 [...byDepartment].sort(([a],[b])=>a.localeCompare(b)).map(([department,count])=>
  '<label class="aps-bulk-invite-row"><input type="checkbox" data-aps-bulk-department="'+esc(department)+'" '+
  (selected.has(department)?'checked ':'')+(all?'disabled':'')+'><span><strong>'+esc(department)+'</strong><small>'+count.total+' members · '+count.eligible+' eligible</small></span></label>'
 ).join('')+'</fieldset>'+
 '<div class="aps-bulk-invite-summary" aria-live="polite"><strong>'+ (choice?.users.length||0)+' new '+(choice?.users.length===1?'person':'people')+' to invite</strong><span>'+
 (choice?.existingCount||0)+' already invited · '+(choice?.protectedCount||0)+' protected/self skipped</span>'+
 '<small>Existing roles are preserved. Future department or workspace members are not automatically invited.</small></div>'+
 '<button type="button" class="aps-bulk-invite-submit" data-aps-bulk-submit '+(!choice?.users.length||busy?'disabled':'')+'>'+
 (busy?'Inviting…':'Invite '+(choice?.users.length||0)+(choice?.users.length===1?' person':' people'))+'</button>';
}
