import {parseOrganizationalDepartments} from '../organization/department-directory.js';
/** Signed Teams RPC contract. Never mutate a team table from the browser. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const actions=new Set(['create','rename','duplicate','delete','add_member','remove_member',
 'move_member','add_other_team','make_owner','remove_owner','grant_admin','revoke_admin',
 'assign_content','remove_content','set_avatar','set_cover']);
const orgActions=new Set(['create','rename','delete','add_member','remove_member','move_member','add_other_team']);
const levels=new Set(['viewer','editor','manager']);
const kinds=new Set(['board','folder','app']);
const validUrl=value=>value===null||(typeof value==='string'&&value.length<=500&&
 /^https:\/\/(?:jtlusodorfnyzgyuewkz\.supabase\.co\/storage\/v1\/object\/public\/|wass-psti\.github\.io\/APSYNTRACRM\/)[^\s<>]*$/i.test(value));
const failure=Object.freeze({status:'UNAVAILABLE',teams:[],members:[],directory:[],
 content:[],canManageSystemAdmins:false});
export function validateTeamsSnapshot(raw,{workspaceId,actorId}={}){
 if(!uuid.test(workspaceId||'')||!uuid.test(actorId||'')||
  raw?.contract!=='apsyntra-teams-v1'||raw.workspaceId!==workspaceId||
  raw.actorId!==actorId||raw.authorized!==true||
  !Number.isSafeInteger(raw.revision)||raw.revision<0||
  typeof raw.canManageSystemAdmins!=='boolean'||
  !['teams','members','directory','content'].every(k=>Array.isArray(raw[k])))
  return failure;
 if(raw.teams.length>300||raw.members.length>10000||raw.directory.length>10000||
    raw.content.length>30000)return failure;
 const teamIds=new Set(),memberPairs=new Set(),peopleIds=new Set(),contentKeys=new Set();
 const teams=[];
 for(const t of raw.teams){
  if(!uuid.test(t?.id||'')||teamIds.has(t.id)||typeof t.name!=='string'||
   t.name.trim().length<1||t.name.length>100||
   typeof t.isSystem!=='boolean'||typeof t.canManage!=='boolean'||
   ![t.memberCount,t.ownerCount,t.contentCount,t.systemAdminCount].every(n=>
    Number.isSafeInteger(n)&&n>=0)||
   t.ownerCount>t.memberCount||t.systemAdminCount>t.memberCount||
   !validUrl(t.avatarUrl??null)||!validUrl(t.coverUrl??null))
   return failure;
  teamIds.add(t.id);teams.push(Object.freeze(t));
 }
 if(teams.filter(t=>t.isSystem).length>1||
    (raw.canManageSystemAdmins&&teams.filter(t=>t.isSystem).length!==1))return failure;
 const directory=[];
 for(const p of raw.directory){
  if(!uuid.test(p?.userId||'')||peopleIds.has(p.userId)||
   typeof p.name!=='string'||typeof p.email!=='string'||
   p.name.length>250||p.email.length>320)return failure;
  peopleIds.add(p.userId);directory.push(Object.freeze(p));
 }
 const members=[];
 for(const m of raw.members){
  if(!uuid.test(m?.teamId||'')||!teamIds.has(m.teamId)||
   !uuid.test(m.userId||'')||
   memberPairs.has(m.teamId+':'+m.userId)||
   typeof m.isOwner!=='boolean'||typeof m.name!=='string'||
   typeof m.email!=='string'||typeof m.title!=='string'||
   !['none','inherited','explicit'].includes(m.systemAdminSource)||
   typeof m.systemAdminExplicit!=='boolean'||
   (m.systemAdminSource==='explicit'&&!m.systemAdminExplicit))
   return failure;
  memberPairs.add(m.teamId+':'+m.userId);members.push(Object.freeze(m));
 }
 for(const t of teams){
  const assigned=members.filter(m=>m.teamId===t.id);
  if(assigned.length!==t.memberCount||
     assigned.filter(m=>m.isOwner).length!==t.ownerCount||
     (t.memberCount>0&&t.ownerCount<1))return failure;
 }
 const content=[];
 for(const c of raw.content){
  if(!uuid.test(c?.teamId||'')||!teamIds.has(c.teamId)||
   !kinds.has(c.contentType)||!uuid.test(c.contentId||'')||
   !levels.has(c.accessLevel)||typeof c.name!=='string'||
   contentKeys.has(c.teamId+':'+c.contentType+':'+c.contentId))return failure;
  contentKeys.add(c.teamId+':'+c.contentType+':'+c.contentId);
  content.push(Object.freeze(c));
 }
 for(const t of teams)if(content.filter(c=>c.teamId===t.id).length!==t.contentCount)
  return failure;
 return Object.freeze({status:'VERIFIED_TEAMS',workspaceId,actorId,
  revision:raw.revision,canManageSystemAdmins:raw.canManageSystemAdmins,
  teams:Object.freeze(teams),members:Object.freeze(members),
  directory:Object.freeze(directory),content:Object.freeze(content)});
}
/** Adapt the independent organizational contract without inferring authority from membership. */
export function validateOrganizationalTeamsSnapshot(raw,{workspaceId,actorId}={}){
 if(!uuid.test(workspaceId||'')||!uuid.test(actorId||'')||
  raw?.contract!=='apsyntra-organizational-teams-v1'||raw.workspaceId!==workspaceId||
  raw.actorId!==actorId||!Number.isSafeInteger(raw.revision)||raw.revision<0||
  !['teams','members','directory'].every(k=>Array.isArray(raw[k]))||
  raw.teams.length>300||raw.members.length>10000||raw.directory.length>10000)return failure;
 const people=new Map(),teamsById=new Map(),pairs=new Set(),counts=new Map();
 for(const p of raw.directory){
  if(!uuid.test(p?.userId||'')||people.has(p.userId)||typeof p.name!=='string'||
   typeof p.email!=='string'||p.name.length>250||p.email.length>320)return failure;
  people.set(p.userId,Object.freeze({userId:p.userId,name:p.name,email:p.email}));
 }
 for(const t of raw.teams){
  if(!uuid.test(t?.id||'')||teamsById.has(t.id)||typeof t.name!=='string'||
   !t.name.trim()||t.name.length>100||!Number.isSafeInteger(t.memberCount)||t.memberCount<0)return failure;
  teamsById.set(t.id,Object.freeze({id:t.id,name:t.name,memberCount:t.memberCount,
   canManage:true,isSystem:false,ownerCount:0,contentCount:0,systemAdminCount:0}));
 }
 const members=[];
 for(const m of raw.members){
  const p=people.get(m?.userId),key=m?.teamId+':'+m?.userId;
  if(!teamsById.has(m?.teamId)||!p||pairs.has(key)||m.name!==p.name||m.email!==p.email)return failure;
  pairs.add(key);counts.set(m.teamId,(counts.get(m.teamId)||0)+1);
  members.push(Object.freeze({...p,teamId:m.teamId,title:'',isOwner:false,
   systemAdminSource:'none',systemAdminExplicit:false}));
 }
 for(const t of teamsById.values())if((counts.get(t.id)||0)!==t.memberCount)return failure;
 return Object.freeze({status:'VERIFIED_TEAMS',mode:'organizational',workspaceId,actorId,
  revision:raw.revision,canCreateTeams:true,canManageSystemAdmins:false,
  teams:Object.freeze([...teamsById.values()]),members:Object.freeze(members),
  directory:Object.freeze([...people.values()]),content:Object.freeze([])});
}
/** Optional read-only department metadata; never creates a team or member. */
export function withDepartmentReferences(snapshot,reference){
 const {boardId,data,management}=reference||{};
 if(snapshot?.mode!=='organizational'||!uuid.test(boardId||'')||
  data?.contract!=='tt-department-directory-1'||data.boardId!==boardId||
  data.actorId!==snapshot.actorId||data.workspaceId!==snapshot.workspaceId||
  !Array.isArray(data.assignments)||data.assignments.length>10000)return snapshot;
 let departments;
 try{departments=parseOrganizationalDepartments(data,{boardId,actorId:snapshot.actorId,workspaceId:snapshot.workspaceId});}
 catch{return snapshot;}
 // The canonical adapter already checks its existing TimeTracker management role.
 // Retain only eligible IDs and department names, never replace the Teams directory.
 const scoped=value=>value?.userId===snapshot.actorId&&value.workspaceId===snapshot.workspaceId&&value.boardId===boardId;
 const catalog=management?.departmentCatalog,employees=management?.employees;
 const authorized=scoped(management)&&['System Admin','IT Administrator'].includes(management.moduleRole)&&
  scoped(catalog)&&catalog.scope==='SIGNED_TIMETRACKER_DEPARTMENT_CATALOG'&&
  scoped(employees)&&employees.scope==='SIGNED_TIMETRACKER_EMPLOYEES'&&employees.departmentsReady===true&&
  Array.isArray(catalog.departments)&&catalog.departments.length<=500&&Array.isArray(employees.members)&&
  employees.members.length<=10000;
 const names=authorized?catalog.departments.map(d=>d.name):[];
 const validNames=names.every(n=>typeof n==='string'&&n.trim()&&n.length<=250)&&new Set(names).size===names.length;
 const eligible=new Set(authorized&&validNames?employees.members.map(m=>m.id):[]);
 const decorate=p=>Object.freeze({...p,department:departments.get(p.userId)||null,
  canAssignDepartment:eligible.has(p.userId)&&names.length>0});
 return Object.freeze({...snapshot,departmentReferenceReady:true,departmentBoardId:boardId,
  departmentNames:Object.freeze(validNames?names:[]),members:Object.freeze(snapshot.members.map(decorate)),
  directory:Object.freeze(snapshot.directory.map(decorate))});
}
const missingRpc=error=>error?.status===404&&error?.code==='PGRST202';
/** OJT intern identities (CP-CRM-TEAMS-07). Interns use one shared OJT login and are
 * not workspace users; they come from the TimeTracker OJT roster and can belong
 * to organizational teams. Directory-only: membership grants no access. */
export const OJT_UNAVAILABLE=Object.freeze({available:false,identities:Object.freeze([]),members:Object.freeze([])});
export function validateOjtTeamsSnapshot(raw,{workspaceId,actorId,revision,teamIds}={}){
 if(raw?.contract!=='apsyntra-organizational-teams-ojt-v1'||raw.workspaceId!==workspaceId||raw.actorId!==actorId||
  !Number.isSafeInteger(raw.revision)||raw.revision!==revision||!Array.isArray(raw.identities)||!Array.isArray(raw.members)||
  raw.identities.length>5000||raw.members.length>50000)return null;
 const ids=new Set(),teams=teamIds instanceof Set?teamIds:new Set(teamIds||[]);
 const identities=[];
 for(const i of raw.identities){
  if(!uuid.test(i?.internId||'')||ids.has(i.internId)||typeof i.name!=='string'||!i.name.trim()||i.name.length>100||
   !uuid.test(i.sharedUserId||'')||typeof i.sharedEmail!=='string'||i.sharedEmail.length>320)return null;
  ids.add(i.internId);
  identities.push(Object.freeze({internId:i.internId,name:i.name,sharedUserId:i.sharedUserId,sharedEmail:i.sharedEmail}));
 }
 const pairs=new Set(),members=[];
 for(const m of raw.members){
  const key=m?.teamId+'|'+m?.internId;
  if(!teams.has(m?.teamId)||!ids.has(m?.internId)||pairs.has(key))return null;
  pairs.add(key);members.push(Object.freeze({teamId:m.teamId,internId:m.internId}));
 }
 return Object.freeze({available:true,identities:Object.freeze(identities),members:Object.freeze(members)});
}
const ojtActions=new Set(['add_ojt','remove_ojt','add_all_ojt']);
export class TeamsClient {
 constructor(api){this.api=api;}
 async snapshot({workspaceId,actorId}={}){
  if(!uuid.test(workspaceId||'')||!uuid.test(actorId||''))
   throw Error('Signed workspace identity unavailable');
  let raw;
  try{
   raw=await this.api.rpc('apsyntra_teams_snapshot',{p_workspace_id:workspaceId});
  }catch(error){
   if(!missingRpc(error))throw error;
   // Only a missing legacy RPC selects the separate native organizational service.
   // Denied or malformed legacy responses never fall through to another contract.
   try{
    raw=await this.api.rpc('apsyntra_org_teams_snapshot',{p_workspace_id:workspaceId});
   }catch(orgError){
    if(missingRpc(orgError))return failure;
    throw orgError;
   }
   const org=validateOrganizationalTeamsSnapshot(raw,{workspaceId,actorId});
   if(org.status!=='VERIFIED_TEAMS')throw Error('Organizational Teams snapshot did not pass signed scope and consistency checks');
   return org;
  }
  const result=validateTeamsSnapshot(raw,{workspaceId,actorId});
  if(result.status!=='VERIFIED_TEAMS')
   throw Error('Teams snapshot did not pass signed scope and consistency checks');
  return result;
 }
 /** Intern identities for an organizational snapshot. Never throws for a missing or
  * inconsistent intern read: Teams still works for registered users. */
 async ojtSnapshot({workspaceId,actorId,revision,teamIds}={}){
  let raw;
  try{raw=await this.api.rpc('apsyntra_org_teams_ojt_snapshot',{p_workspace_id:workspaceId});}
  catch(error){if(missingRpc(error))return OJT_UNAVAILABLE;throw error;}
  return validateOjtTeamsSnapshot(raw,{workspaceId,actorId,revision,teamIds});
 }
 async ojtChange({workspaceId,actorId,action,teamId,internId=null,expectedRevision}={}){
  if(!uuid.test(workspaceId||'')||!uuid.test(actorId||'')||!ojtActions.has(action)||!uuid.test(teamId||'')||
   (action==='add_all_ojt')!==(internId===null)||(internId!==null&&!uuid.test(internId))||
   !Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('Invalid OJT Teams mutation input');
  const result=await this.api.rpc('apsyntra_org_teams_ojt_change',{p_workspace_id:workspaceId,p_action:action,
   p_team_id:teamId,p_intern_id:internId,p_expected_revision:expectedRevision});
  if(result?.contract!=='apsyntra-organizational-teams-ojt-change-v1'||result.state!=='committed'||
   result.workspaceId!==workspaceId||result.actorId!==actorId||result.action!==action||result.teamId!==teamId||
   result.revision!==expectedRevision+1)throw Error('OJT Teams change acknowledgement could not be verified');
  return result;
 }
 async change({workspaceId,actorId,action,teamId=null,userId=null,
   destinationTeamId=null,name=null,contentType=null,contentId=null,
   accessLevel=null,assetUrl=null,expectedRevision,mode='native'}={}){
  if(!uuid.test(workspaceId||'')||!uuid.test(actorId||'')||
    !['native','organizational'].includes(mode)||!actions.has(action)||
    (mode==='organizational'&&(!orgActions.has(action)||contentType!==null||contentId!==null||accessLevel!==null||assetUrl!==null))||
    !Number.isSafeInteger(expectedRevision)||
    expectedRevision<0||
    (teamId!==null&&!uuid.test(teamId))||
    (userId!==null&&!uuid.test(userId))||
    (destinationTeamId!==null&&!uuid.test(destinationTeamId))||
    (contentId!==null&&!uuid.test(contentId))||
    (name!==null&&(typeof name!=='string'||name.trim().length<1||name.length>100))||
    (contentType!==null&&!kinds.has(contentType))||
    (accessLevel!==null&&!levels.has(accessLevel))||
    (assetUrl!==null&&!validUrl(assetUrl)))
    throw Error('Invalid Teams mutation input');
  const org=mode==='organizational';
  if(org&&((action==='create')!==(teamId===null)||
    ['create','rename'].includes(action)!==(name!==null)||
    ['add_member','remove_member','move_member','add_other_team'].includes(action)!==(userId!==null)||
    ['move_member','add_other_team'].includes(action)!==(destinationTeamId!==null)))
   throw Error('Invalid organizational Teams action arguments');
  const result=org?await this.api.rpc('apsyntra_org_teams_change',{
   p_workspace_id:workspaceId,p_action:action,p_team_id:teamId,p_user_id:userId,
   p_destination_team_id:destinationTeamId,p_name:name,p_expected_revision:expectedRevision
  }):await this.api.rpc('apsyntra_teams_change',{
   p_workspace_id:workspaceId,p_action:action,p_team_id:teamId,
   p_target_user_id:userId,p_destination_team_id:destinationTeamId,
   p_name:name,p_content_type:contentType,p_content_id:contentId,
   p_access_level:accessLevel,p_asset_url:assetUrl,
   p_expected_revision:expectedRevision
  });
  if(result?.contract!==(org?'apsyntra-organizational-teams-change-v1':'apsyntra-teams-change-v1')||
    (org&&(!uuid.test(result?.teamId||'')||(action!=='create'&&result.teamId!==teamId)))||
    result.state!=='committed'||result.workspaceId!==workspaceId||
    result.actorId!==actorId||result.action!==action||
    result.revision!==expectedRevision+1)
   throw Error('Teams mutation acknowledgement could not be verified');
  return result;
 }
}
