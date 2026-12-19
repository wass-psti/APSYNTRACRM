/** APSYNTRA Teams / Role Management — signed-data presentation only.
 * Do not infer authority from team names, profile titles, local storage, or icons.
 */
import {lucideMarkup} from '../lucide-icons.js?v=cp-chatroom-01a-20261207';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sig=value=>String(value||'').trim().toLocaleLowerCase();
const initials=value=>String(value||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
const plural=(n,one,many=one+'s')=>n===1?one:many;
const icons={people:'users',shield:'shield-check',crown:'star',more:'ellipsis-vertical',
 camera:'upload',close:'x',board:'columns-3'};
const icon=(id,cls='')=>'<svg class="teams-icon '+esc(cls)+'" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+lucideMarkup(icons[id]||id)+'</svg>';
const names=new Intl.Collator(undefined,{sensitivity:'base',numeric:true});
function memberControls(filters,filter,sort){
 const options=(entries,current)=>entries.map(([id,label])=>
  '<option value="'+esc(id)+'"'+(id===current?' selected':'')+'>'+esc(label)+'</option>').join('');
 return '<div class="teams-refine">'+
  (filters.length>1?'<select id="teams-member-filter" data-aps-select-native aria-label="Filter people">'+options(filters,filter)+'</select>':'')+
  '<select id="teams-sort" data-aps-select-native aria-label="Sort people">'+
   options([['default','Default order'],['asc','Name A–Z'],['desc','Name Z–A']],sort)+'</select></div>';
}
const color=id=>['#684bf1','#2f7bdf','#0fa5a1','#c65eac','#dd7058','#5b7bc7','#8c63b5'][[...String(id||'')].reduce((n,c)=>n+c.charCodeAt(0),0)%7];
const avatar=(name,id,size='small',src=null)=>'<span class="teams-avatar '+size+'" aria-hidden="true" style="--teams-avatar-color:'+color(id)+'">'+
  (typeof src==='string'&&/^https:\/\/(jtlusodorfnyzgyuewkz\.supabase\.co\/storage\/v1\/object\/public\/|wass-psti\.github\.io\/APSYNTRACRM\/)/i.test(src)?
   '<img alt="" src="'+esc(src)+'" loading="lazy">':esc(initials(name)))+'</span>';
const shield=user=>{
 if(user.systemAdminSource!=='inherited'&&user.systemAdminSource!=='explicit')return '';
 const label=user.systemAdminSource==='inherited'?'Inherited from General administration':
  'Granted by '+(user.grantedByName||'an administrator')+(user.grantedAt?' on '+new Date(user.grantedAt).toLocaleDateString():'');
 return '<span class="teams-system-badge" title="'+esc(label)+'">'+icon('shield')+'<span>System Admin</span></span>';
};
function rowMenu(member,team,snapshot){
 const manage=team&&team.canManage===true;
 const org=snapshot.mode==='organizational',sys=snapshot.canManageSystemAdmins===true;
 const inherited=member.systemAdminSource==='inherited';
 const explicit=member.systemAdminExplicit===true;
 const items=[];
 items.push('<button type="button" data-action="teams-view-profile" data-user-id="'+esc(member.userId)+'">View profile</button>');
 if(org&&member.canAssignDepartment)items.push('<button type="button" data-action="teams-department-edit" data-user-id="'+esc(member.userId)+'">Assign department</button>');
 if(manage){
  if(!org&&!member.isOwner)items.push('<button type="button" data-action="teams-owner-add" data-user-id="'+esc(member.userId)+'">Make team owner</button>');
  else if(!org)items.push('<button type="button" data-action="teams-owner-remove" data-user-id="'+esc(member.userId)+'"'+(team.ownerCount<=1?' disabled title="A team with members must have an owner"':'')+'>Remove team owner</button>');
  items.push('<button type="button" data-action="teams-member-move" data-user-id="'+esc(member.userId)+'">Move to another team</button>');
  items.push('<button type="button" data-action="teams-member-copy" data-user-id="'+esc(member.userId)+'">Add to another team</button>');
  items.push('<button type="button" data-action="teams-member-remove" data-user-id="'+esc(member.userId)+'">Remove from this team</button>');
 }
 if(sys){
  if(!explicit)items.push('<button type="button" data-action="teams-admin-grant" data-user-id="'+esc(member.userId)+'">'+(inherited?'Grant explicit System Admin':'Grant System Admin')+'</button>');
  if(explicit)items.push('<button type="button" data-action="teams-admin-revoke" data-user-id="'+esc(member.userId)+'">Revoke explicit System Admin</button>');
  if(inherited)items.push('<button disabled title="Remove this user from General administration to revoke">Revoke inherited System Admin</button>');
 }
 return '<details class="teams-menu"><summary aria-label="Actions for '+esc(member.name)+'">'+icon('more')+'</summary><div class="teams-popover" role="group" aria-label="User actions">'+items.join('')+'</div></details>';
}
const uniqueMembers=members=>[...new Map(members.map(m=>[m.userId,m])).values()];
export function renderTeamsConsole({snapshot=null,loading=false,error='',selectedTeamId=null,directoryView=true,teamSearch='',teamFilter='all',tab='users',userSearch='',memberFilter='all',memberSort='default',contentSearch='',systemAdminsOnly=false,addUsersOpen=false,addUsersSearch='',theme='dark',filterOpen=false}={}){
 const ready=snapshot?.status==='VERIFIED_TEAMS';
 const org=ready&&snapshot.mode==='organizational';
 if(org){tab='users';teamFilter='all';systemAdminsOnly=false;}
 const teams=ready?snapshot.teams:[];
 const total=teams.length;
 const selected=teams.find(t=>t.id===selectedTeamId)||null;
 const directory=org&&!selected&&directoryView;
 const all=ready&&!selected&&!directory;
 const currentMembers=ready?(directory?snapshot.directory:all?uniqueMembers(snapshot.members):snapshot.members.filter(m=>m.teamId===selected.id)):[];
 const membershipNames=new Map(),membershipIds=new Map();
 if(org){
  const names=new Map(teams.map(t=>[t.id,t.name]));
  for(const m of snapshot.members){
   const list=membershipNames.get(m.userId)||[];
   if(names.has(m.teamId))list.push(names.get(m.teamId));
   membershipNames.set(m.userId,list);
   if(!membershipIds.has(m.userId))membershipIds.set(m.userId,new Set());
   membershipIds.get(m.userId).add(m.teamId);
  }
 }
 const teamNames=m=>(membershipNames.get(m.userId)||[]).join(', ')||'Not in a team';
 // CP-CRM-TEAMS-07: OJT interns (shared OJT login) from the TimeTracker roster.
 const ojt=org&&snapshot.ojt?.available?snapshot.ojt:null;
 const internsByTeam=new Map(),teamsByIntern=new Map();
 const teamById=new Map(teams.map(t=>[t.id,t.name]));
 for(const m of ojt?.members||[]){
  if(!internsByTeam.has(m.teamId))internsByTeam.set(m.teamId,new Set());
  internsByTeam.get(m.teamId).add(m.internId);
  if(!teamsByIntern.has(m.internId))teamsByIntern.set(m.internId,[]);
  teamsByIntern.get(m.internId).push(teamById.get(m.teamId));
 }
 const ojtCount=id=>internsByTeam.get(id)?.size||0;
 const ojtTeamNames=id=>teamsByIntern.get(id)?.join(', ')||'Not in a team';
 const manageableCount=teams.filter(t=>t.canManage).length;
 const manageableIds=new Set(teams.filter(t=>t.canManage).map(t=>t.id));
 const canAddToTeam=m=>manageableCount>[...(membershipIds.get(m.userId)||[])].filter(id=>manageableIds.has(id)).length;
 const departmentLabel=m=>m.department||(snapshot.departmentReferenceReady?'Unassigned':'Unavailable');
 const currentContent=ready?(selected?snapshot.content.filter(c=>c.teamId===selected.id):snapshot.content):[];
 const needle=sig(teamSearch),memberNeedle=sig(userSearch),contentNeedle=sig(contentSearch);
 const visibleTeams=teams.filter(t=>(!needle||sig(t.name).includes(needle))&&
  (teamFilter==='has-admins'?t.systemAdminCount>0:teamFilter==='without-admins'?t.systemAdminCount===0:true));
 const filters=[['all','All people']];
 if(directory)filters.push(['unlinked','Not in a team'],['linked','On a team']);
 if(org&&snapshot.departmentReferenceReady)filters.push(['unassigned','No department']);
 if(selected&&!org)filters.push(['owners','Team owners'],['members','Non-owners']);
 const filter=filters.some(([key])=>key===memberFilter)?memberFilter:'all';
 function included(person){
  if(filter==='unassigned')return !person.department;
  if(filter==='owners')return person.isOwner;
  if(filter==='members')return !person.isOwner;
  if(filter==='unlinked')return !membershipIds.has(person.userId);
  if(filter==='linked')return membershipIds.has(person.userId);
  return true;
 }
 function sorted(rows){
  if(memberSort==='default')return rows;
  const direction=memberSort==='desc'?-1:1;
  return rows.sort((a,b)=>direction*names.compare(a.name,b.name));
 }
 const filteredMembers=sorted(currentMembers.filter(m=>included(m)&&
  (!memberNeedle||sig(m.name+' '+m.email+(org?' '+departmentLabel(m)+' '+teamNames(m):' '+(m.title||''))).includes(memberNeedle))&&
  (!systemAdminsOnly||m.systemAdminSource==='inherited'||m.systemAdminSource==='explicit')));
 const filteredContent=currentContent.filter(c=>!contentNeedle||sig(c.name).includes(contentNeedle));
 const canManage=selected?.canManage===true;
 const title=selected?.name||(directory?'All users':'All teams');
 const memberCount=currentMembers.length+(selected?ojtCount(selected.id):0);
 const contentCount=currentContent.length;
 const header='<div class="teams-modal-head"><div class="teams-brand">'+icon('people')+'</div><div class="teams-intro"><h1 id="teams-title">Teams</h1><p>'+(org?'Organize workspace people into independent teams. Membership does not grant application or board access. Manage application roles and access inside the application.':'Organize your account users into teams and assign them to content.')+' <a href="https://github.com/wass-psti/APSYNTRACRM/blob/main/docs/'+(org?'cp-crm-teams-03a-organizational-contract.md':'CP-SYSADMIN-01-IMPLEMENTATION-AND-ACTIVATION.md')+'" target="_blank" rel="noopener noreferrer">Learn more</a></p><p class="teams-operation-status" role="status" aria-live="polite" aria-atomic="true"></p></div>'+
  '<div class="teams-header-actions"><button type="button" class="teams-theme" data-action="teams-theme" data-aps-monday-theme-toggle aria-label="Switch CRM to '+(theme==='dark'?'light':'dark')+' mode" title="Switch CRM to '+(theme==='dark'?'light':'dark')+' mode">'+(theme==='dark'?'☀':'☾')+'</button><button type="button" class="teams-close" data-action="teams-close" aria-label="Close Teams">'+icon('close')+'</button></div></div>';
 const aside='<aside class="teams-sidebar" aria-label="Teams list">'+
  '<button type="button" class="teams-new" data-action="teams-create"'+(!ready||!(org?snapshot.canCreateTeams===true:snapshot.canManageSystemAdmins)?' disabled':'')+'>'+icon('plus')+' New team</button>'+
  '<div class="teams-side-search"><label class="teams-sr" for="teams-search">Search teams</label>'+icon('search')+
  '<input id="teams-search" type="text" placeholder="Search teams" autocomplete="off" maxlength="120" value="'+esc(teamSearch)+'">'+
  (org?'':'<button type="button" data-action="teams-filter" aria-label="Filter teams" aria-expanded="'+filterOpen+'" title="Filter teams">'+icon('filter')+'</button>')+'</div>'+
  (org?'':'<div class="teams-filter-controls"'+(filterOpen?'':' hidden')+'><label class="teams-sr" for="teams-filter-select">Filter by System Admin</label><select id="teams-filter-select" aria-label="Team filter"><option value="all"'+(teamFilter==='all'?' selected':'')+'>All teams</option><option value="has-admins"'+(teamFilter==='has-admins'?' selected':'')+'>Has System Admins</option><option value="without-admins"'+(teamFilter==='without-admins'?' selected':'')+'>Without System Admins</option></select></div>')+
  '<nav class="teams-nav" aria-label="Choose users or team">'+
  (org?'<button type="button" data-action="teams-directory" class="teams-nav-row'+(directory?' selected':'')+'" aria-current="'+(directory?'true':'false')+'"><span class="teams-nav-symbol">'+icon('people')+'</span><span>All users</span><span class="teams-side-count">'+snapshot.directory.length+'</span></button>':'')+
  '<button type="button" data-action="teams-select" data-team-id="" class="teams-nav-row'+(all?' selected':'')+'" aria-current="'+(all?'true':'false')+'"><span class="teams-nav-symbol">'+icon('people')+'</span><span>All teams</span><span class="teams-side-count">'+(ready?total:'—')+'</span></button>'+
  (loading?Array.from({length:7},()=>'<div class="teams-skeleton teams-skeleton-side"></div>').join(''):
   (visibleTeams.length||!needle&&teamFilter==='all'?'':'<p class="teams-no-results" role="status">No matching teams</p>')+visibleTeams.map(team=>'<button type="button" data-action="teams-select" data-team-id="'+esc(team.id)+'" class="teams-nav-row'+(selected?.id===team.id?' selected':'')+'" aria-current="'+(selected?.id===team.id?'true':'false')+'">'+avatar(team.name,team.id,'nav',team.avatarUrl||null)+
    '<span class="teams-side-name">'+esc(team.name)+(team.isSystem?' '+icon('shield','teams-system-team-icon'):'')+'</span><span class="teams-side-count">'+(team.memberCount+ojtCount(team.id))+'</span></button>').join(''))+'</nav></aside>';
 const avatarBig=avatar(title,selected?.id||'all','large',selected?.avatarUrl||null);
 const media=selected?.coverUrl?'<div class="teams-cover teams-cover-image"><img src="'+esc(selected.coverUrl)+'" alt="" loading="lazy"></div>':'<div class="teams-cover"></div>';
 const headerDetail='<div class="teams-identity">'+media+(selected&&canManage&&!org?'<button class="teams-change-cover" data-action="teams-change-cover">'+icon('camera')+' Change cover</button>':'')+'<div class="teams-detail-head">'+
  '<div class="teams-head-avatar">'+avatarBig+(canManage&&!org?'<button data-action="teams-change-avatar" aria-label="Change team avatar" title="Change avatar">'+icon('camera')+'</button>':'')+'</div>'+
  '<div class="teams-heading"><h2>'+esc(title)+'</h2><small>'+memberCount+' '+(directory?plural(memberCount,'registered user'):plural(memberCount,'member'))+'</small></div>'+
  (selected&&canManage?'<details class="teams-menu teams-header-menu"><summary aria-label="Team options">'+icon('more')+'</summary><div class="teams-popover" role="group">'+
   '<button data-action="teams-rename">Rename team</button>'+
   (org?'':'<button data-action="teams-change-cover">Change avatar and cover</button><button data-action="teams-duplicate">Duplicate team</button>')+'<button data-action="teams-delete"'+(selected.isSystem?' disabled title="General administration cannot be deleted"':'')+'>Delete team</button></div></details>':'')+'</div></div>';
 const tabs='<div class="teams-tabs" role="tablist" aria-label="Team details"><button role="tab" tabindex="'+(tab==='users'?0:-1)+'" aria-selected="'+(tab==='users')+'" data-action="teams-tab" data-tab="users" class="'+(tab==='users'?'active':'')+'">Users: '+memberCount+'</button>'+
 (org?'':'<button role="tab" tabindex="'+(tab==='content'?0:-1)+'" aria-selected="'+(tab==='content')+'" data-action="teams-tab" data-tab="content" class="'+(tab==='content'?'active':'')+'">Content: '+contentCount+'</button>')+'</div>';
 const toolbar=tab==='users'?
  '<div class="teams-toolbar"><label class="teams-search">'+icon('search')+'<input id="teams-user-search" type="text" placeholder="'+(org?'Search name, email, department or team':'Search by name or email')+'" autocomplete="off" value="'+esc(userSearch)+'" aria-label="'+(org?'Search name, email, department or team':'Search by name or email')+'"></label>'+
  memberControls(filters,filter,memberSort)+
  '<div class="teams-toolbar-end">'+(org?'':'<label class="teams-admin-filter"><input type="checkbox" id="teams-admins-only"'+(systemAdminsOnly?' checked':'')+'> System Admins only</label>')+
  (selected&&canManage?'<button class="teams-primary" data-action="teams-add-users">'+icon('plus')+' Add users</button>':'')+'</div></div>':
  '<div class="teams-toolbar"><label class="teams-search">'+icon('search')+'<input id="teams-content-search" type="text" placeholder="Search content" value="'+esc(contentSearch)+'" aria-label="Search team content"></label>'+
  (selected&&canManage?'<button class="teams-primary" data-action="teams-assign-content">'+icon('plus')+' Assign content</button>':'')+'</div>';
 const filtered=memberNeedle||filter!=='all'||systemAdminsOnly;
 const summary=tab!=='users'?'':'<div class="teams-results"><span role="status">'+filteredMembers.length+' of '+currentMembers.length+
  (org?' registered users':' users')+'</span>'+(filtered?'<button type="button" data-action="teams-reset">'+icon('rotate-ccw')+' Clear filters</button>':'')+'</div>';
 const rows=tab==='users'?
  '<div class="teams-table-wrap"><table class="teams-table teams-people"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">'+(org?'Department':'Title')+'</th>'+(directory?'<th scope="col">Teams</th>':'')+'<th scope="col"><span class="teams-sr">Actions</span></th></tr></thead><tbody>'+
  filteredMembers.map(m=>'<tr><td><div class="teams-name-cell">'+avatar(m.name,m.userId)+'<span class="teams-name-copy"><strong>'+esc(m.name)+'</strong>'+shield(m)+'</span></div></td>'+
   '<td class="teams-email" title="'+esc(m.email)+'">'+esc(m.email)+'</td><td data-label="'+(org?'Department':'Title')+'">'+esc(org?departmentLabel(m):m.title||'—')+'</td>'+
   (directory?'<td data-label="Teams" title="'+esc(teamNames(m))+'">'+esc(teamNames(m))+'</td>':'')+
   '<td class="teams-actions">'+(m.isOwner?'<span class="teams-owner" title="Team owner" aria-label="Team owner">'+icon('crown')+'</span>':'')+
    (directory?'<button type="button" data-action="teams-directory-add" data-user-id="'+esc(m.userId)+'"'+(canAddToTeam(m)?'':' disabled title="Create a team or choose another team first"')+'>Add to team</button> '+
     (m.canAssignDepartment?'<button type="button" data-action="teams-department-edit" data-user-id="'+esc(m.userId)+'">Assign department</button> ':'')+rowMenu(m,null,{...snapshot,mode:'organizational',canManageSystemAdmins:false}):
     selected?rowMenu(m,selected,snapshot):'<button data-action="teams-view-profile" data-user-id="'+esc(m.userId)+'" aria-label="View profile">'+icon('more')+'</button>')+'</td></tr>').join('')+
  '</tbody></table>'+(filteredMembers.length?'':'<div class="teams-empty">'+icon('people')+'<h3>'+(currentMembers.length?'No matching users':directory?'No registered workspace users':org&&!selected?'No team members yet':'No users in this team yet')+'</h3><p>'+(currentMembers.length?'Try another search or filter.':(directory?'No active registered people were returned for this workspace.':org&&!selected?'Open All users to find registered people and assign them to teams.':org?'Add workspace people to this organizational team.':'Add teammates to manage access together.'))+'</p>'+
  (!currentMembers.length&&org&&!selected&&!directory?'<button class="teams-primary" data-action="teams-directory">All users</button>':'')+
  (!currentMembers.length&&selected&&canManage?'<button class="teams-primary" data-action="teams-add-users">'+icon('plus')+' Add users</button>':'')+'</div>')+'</div>':
  '<div class="teams-table-wrap"><table class="teams-table"><thead><tr><th>Name</th><th>Type</th><th>Access</th><th><span class="teams-sr">Actions</span></th></tr></thead><tbody>'+
  filteredContent.map(c=>'<tr><td><span class="teams-content-name">'+icon('board')+esc(c.name)+'</span></td><td>'+esc(c.contentType)+'</td><td><span class="teams-access-pill">'+esc(c.accessLevel)+'</span></td><td class="teams-actions">'+(selected&&canManage?'<button data-action="teams-content-remove" data-content-type="'+esc(c.contentType)+'" data-content-id="'+esc(c.contentId)+'" aria-label="Remove team content access">'+icon('close')+'</button>':'')+'</td></tr>').join('')+
  '</tbody></table>'+(filteredContent.length?'':'<div class="teams-empty">'+icon('board')+'<h3>No content assigned</h3><p>Assigned boards, folders and apps appear here.</p></div>')+'</div>';
 const ojtRows=!ojt||tab!=='users'||(!selected&&!directory)?'':(()=>{
  if(filter==='unassigned')return '';
  const list=sorted(ojt.identities
   .filter(i=>!selected||internsByTeam.get(selected.id)?.has(i.internId))
   .filter(i=>filter==='all'||(filter==='linked')===teamsByIntern.has(i.internId))
   .filter(i=>!memberNeedle||sig(i.name+' '+i.sharedEmail+' ojt intern '+ojtTeamNames(i.internId)).includes(memberNeedle)));
  const missing=selected?ojt.identities.length-ojtCount(selected.id):0;
  if(selected&&!list.length&&!(canManage&&missing>0))return '';
  if(!selected&&!ojt.identities.length)return '';
  return '<section class="teams-ojt" aria-label="OJT interns">'+
   '<div class="teams-ojt-head"><div><h3>OJT interns <span class="teams-ojt-tag">Shared OJT login</span></h3>'+
   '<p>'+(selected?list.length+' '+plural(list.length,'intern')+' in this team.':ojt.identities.length+' active '+plural(ojt.identities.length,'intern')+' from the TimeTracker OJT roster.')+
   ' Interns sign in with the shared OJT account and pick their name; team membership grants no access.</p></div>'+
   (selected&&canManage&&missing>0?'<button type="button" class="teams-primary" data-action="teams-ojt-add">'+icon('plus')+' Add OJT interns</button>':'')+'</div>'+
   (list.length?'<div class="teams-table-wrap"><table class="teams-table"><thead><tr><th scope="col">Intern</th><th scope="col">Shared login</th>'+(selected?'':'<th scope="col">Teams</th>')+'<th scope="col"><span class="teams-sr">Actions</span></th></tr></thead><tbody>'+
    list.map(i=>'<tr><td><div class="teams-name-cell">'+avatar(i.name,i.internId)+'<span class="teams-name-copy"><strong>'+esc(i.name)+'</strong><span class="teams-ojt-tag">OJT</span></span></div></td>'+
     '<td class="teams-email" title="'+esc(i.sharedEmail)+'">'+esc(i.sharedEmail)+'</td>'+
     (selected?'':'<td title="'+esc(ojtTeamNames(i.internId))+'">'+esc(ojtTeamNames(i.internId))+'</td>')+
     '<td class="teams-actions">'+(selected?(canManage?'<button type="button" data-action="teams-ojt-remove" data-intern-id="'+esc(i.internId)+'">Remove</button>':''):
      '<button type="button" data-action="teams-ojt-directory-add" data-intern-id="'+esc(i.internId)+'"'+(teams.some(t=>t.canManage&&!internsByTeam.get(t.id)?.has(i.internId))?'':' disabled title="Create a team or choose another team first"')+'>Add to team</button>')+'</td></tr>').join('')+
    '</tbody></table></div>':'<p class="teams-ojt-empty">'+(memberNeedle?'No matching interns.':'No OJT interns in this team yet.')+'</p>')+
   '</section>';
 })();
 const selectedMemberIds=new Set(selected?currentMembers.map(m=>m.userId):[]);
 const availableUsers=addUsersOpen&&selected&&canManage?snapshot.directory.filter(u=>
  !selectedMemberIds.has(u.userId)&&sig(u.name+' '+u.email+(org?' '+departmentLabel(u):'')).includes(sig(addUsersSearch))):[];
 const addUsers=addUsersOpen&&selected&&canManage?'<div class="teams-add-users" role="group" aria-label="Add team members">'+
  '<label class="teams-search">'+icon('search')+'<input id="teams-add-user-search" placeholder="Search workspace people" value="'+esc(addUsersSearch)+'" autocomplete="off" aria-label="Search workspace members"></label>'+
  '<div class="teams-add-results">'+availableUsers.slice(0,org?snapshot.directory.length:24).map(u=>
   '<button data-action="teams-member-add" data-user-id="'+esc(u.userId)+'">'+avatar(u.name,u.userId)+'<span><strong>'+esc(u.name)+'</strong><small>'+esc(u.email)+'</small></span>'+icon('plus')+'</button>').join('')+
   (availableUsers.length?'':'<p class="teams-add-empty">'+(addUsersSearch?'No matching users available. Matching people may already belong to this team.':'All registered users are already members of this team.')+'</p>')+
   '</div></div>':'';
 const banner=selected?.isSystem?'<div class="teams-system-banner">'+icon('shield')+'Members of this team are System Admins automatically.</div>':'';
 const directoryNote=directory?'<p class="teams-directory-note">'+(!teams.length?'No teams yet. Create a team, then assign users. ':'')+(!snapshot.departmentReferenceReady?'Department reference is unavailable in this workspace. ':'')+'Teams is the organizational directory. Department assignments and team memberships are independent.'+
  (snapshot.departmentReferenceReady?' · '+snapshot.directory.filter(p=>p.department).length+' assigned · '+snapshot.directory.filter(p=>!p.department).length+' unassigned':'')+'</p>':'';
 const body=ready?'<div class="teams-detail">'+headerDetail+tabs+banner+'<div class="teams-detail-content">'+directoryNote+toolbar+addUsers+summary+rows+ojtRows+'</div></div>':
  '<div class="teams-detail teams-pending"><div class="teams-cover"></div><div class="teams-pending-body">'+
  (loading?'<div class="teams-skeleton teams-skeleton-heading"></div>'+Array.from({length:5},()=>'<div class="teams-skeleton teams-skeleton-row"></div>').join(''):
   '<h2>Team management is not available yet</h2><p>'+esc(error||'The signed Teams service could not be verified. Retry to refresh the current workspace.')+'</p><button class="teams-primary" data-action="teams-retry">Retry</button>')+
  '</div></div>';
 return '<div class="teams-backdrop" data-teams-backdrop><section class="teams-dialog" role="dialog" aria-modal="true" aria-labelledby="teams-title" data-teams-dialog data-teams-theme="'+esc(theme)+'">'+header+
  '<div class="teams-body">'+aside+body+'</div></section></div>';
}
