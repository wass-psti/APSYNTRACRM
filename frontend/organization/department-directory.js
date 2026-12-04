/** Shared current organizational department projection.
 * The existing signed workspace assignment RPC is authoritative. Application
 * rosters, reporting units, permissions and historical snapshots remain separate.
 */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validOrganizationalDepartmentName(name){
 return typeof name==='string'&&name===name.trim()&&
  name.length>=2&&name.length<=60&&!/[\u0000-\u001f\u007f]/.test(name);
}
export function parseOrganizationalDepartments(raw,{actorId,workspaceId,boardId}={}){
 if(![actorId,workspaceId,boardId].every(id=>uuid.test(id||''))||
  raw?.contract!=='tt-department-directory-1'||raw.actorId!==actorId||
  raw.workspaceId!==workspaceId||raw.boardId!==boardId||
  !Array.isArray(raw.assignments)||raw.assignments.length>10000)
  throw Error('Signed organizational department scope is invalid');
 const assignments=new Map();
 for(const row of raw.assignments){
  if(!uuid.test(row?.userId||'')||assignments.has(row.userId)||
     !validOrganizationalDepartmentName(row.department))
   throw Error('Signed organizational department assignment is invalid');
  assignments.set(row.userId,row.department);
 }
 return assignments;
}
/** A complete reference requires both the registered Teams roster and its signed
 * department projection. Missing assignments are not inferred from team names.
 */
export function buildOrganizationalReference(teams,raw,scope){
 if(teams?.status!=='VERIFIED_TEAMS'||teams.mode!=='organizational'||
    teams.workspaceId!==scope?.workspaceId||teams.actorId!==scope?.actorId||
    !Array.isArray(teams.directory))throw Error('Verified organizational Teams directory required');
 const assignments=parseOrganizationalDepartments(raw,scope);
 const people=new Map();
 for(const person of teams.directory){
  if(!uuid.test(person?.userId||'')||people.has(person.userId))
   throw Error('Invalid organizational user identity');
  people.set(person.userId,assignments.get(person.userId)??null);
 }
 // A concurrent membership change can alter either projection. A reference
 // is incomplete rather than falsely presenting an unknown user as assigned.
 for(const id of assignments.keys())if(!people.has(id))
  throw Error('Organizational roster changed; refresh');
 // Team membership is a separate projection, never an inferred department.
 const teamsById=new Map(teams.teams.map(t=>[t.id,Object.freeze({id:t.id,name:t.name})]));
 const teamsByUser=new Map([...people.keys()].map(id=>[id,[]]));
 for(const member of teams.members)teamsByUser.get(member.userId).push(teamsById.get(member.teamId));
 for(const [id,items] of teamsByUser)teamsByUser.set(id,Object.freeze(items.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))));
 return Object.freeze({actorId:scope.actorId,workspaceId:scope.workspaceId,people,teamsByUser});
}
/** Only decorate records already returned by the application's signed read.
 * Do not import extra people, match display names/email, change local fields,
 * or supply current department values to historical transaction writes.
 */
export function decorateOrganizationalPeople(rows,reference,{actorId,workspaceId,idKey}={}){
 if(!reference||reference.actorId!==actorId||reference.workspaceId!==workspaceId||
    !(reference.people instanceof Map))return rows;
 return rows.map(row=>{
  const id=row?.[idKey];
  return uuid.test(id||'')&&reference.people.has(id)?
   {...row,organizationalDepartment:reference.people.get(id)}:row;
 });
}

/** Additive global self-context contract. A null result means not activated or
 * unavailable; a valid result with null name means verified unassigned. Never infer from
 * local profile or role labels and never expose other people.
 */
export function currentOrganizationalDepartment(context){
 const org=context?.organization;
 if(org?.contract!=='apsyntra-self-organization-v1'||context.profile?.status!=='active'||
    !uuid.test(context.user_id||'')||!uuid.test(context.workspace_id||'')||
    org.actorId!==context.user_id||org.workspaceId!==context.workspace_id)return null;
 if(org.departmentId===null&&org.departmentName===null)
  return Object.freeze({id:null,name:null});
 if(!uuid.test(org.departmentId||'')||!validOrganizationalDepartmentName(org.departmentName))return null;
 return Object.freeze({id:org.departmentId,name:org.departmentName});
}

/** Reuse the verified Teams reference for already-authorized application rows.
 * An empty array means verified no membership; absent metadata means unknown.
 */
export function decorateOrganizationalTeams(rows,reference,{actorId,workspaceId,idKey}={}){
 if(!reference||reference.actorId!==actorId||reference.workspaceId!==workspaceId||
    !(reference.teamsByUser instanceof Map))return rows;
 return rows.map(row=>reference.teamsByUser.has(row?.[idKey])?
  {...row,organizationalTeams:reference.teamsByUser.get(row[idKey])}:row);
}
