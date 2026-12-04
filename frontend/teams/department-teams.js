/** Organizational directory only; never represents a permission-bearing team. */
export function projectDepartmentTeams(source,{workspaceId,actorId,boardId}={}){
 const directory=source?.employees,catalog=source?.departmentCatalog;
 const validScope=value=>value?.userId===actorId&&value.workspaceId===workspaceId&&value.boardId===boardId;
 if(!workspaceId||!actorId||!boardId||!validScope(source)||!validScope(directory)||!validScope(catalog)||
    directory.scope!=='SIGNED_TIMETRACKER_EMPLOYEES'||directory.departmentsReady!==true||
    catalog.scope!=='SIGNED_TIMETRACKER_DEPARTMENT_CATALOG'||!Array.isArray(directory.members)||
    !Array.isArray(catalog.departments))throw Error('Verified TimeTracker employee and department directory required.');
 const groups=new Map(),ids=new Set(),members=[];
 function group(name){
  const key=name===null?'unassigned':'department:'+name;
  if(!groups.has(key))groups.set(key,{id:key,name:name??'Unassigned',members:[]});
  return groups.get(key);
 }
 for(const department of catalog.departments){
  if(typeof department.name!=='string'||!department.name.trim())throw Error('Invalid department catalog.');
  group(department.name);
 }
 for(const employee of directory.members){
  if(typeof employee.id!=='string'||!employee.id||ids.has(employee.id)||
     typeof employee.name!=='string'||!employee.name.trim()||typeof employee.role!=='string'||
     (employee.department!==null&&(typeof employee.department!=='string'||!employee.department.trim())))
   throw Error('Invalid or duplicate TimeTracker employee.');
  ids.add(employee.id);
  const member=Object.freeze({id:employee.id,name:employee.name,role:employee.role,department:employee.department});
  members.push(member);group(member.department).members.push(member);
 }
 const teams=[...groups.values()].sort((a,b)=>a.id==='unassigned'?1:b.id==='unassigned'?-1:a.name.localeCompare(b.name))
  .map(team=>Object.freeze({...team,members:Object.freeze(team.members)}));
 return Object.freeze({workspaceId,actorId,boardId,teams:Object.freeze(teams),members:Object.freeze(members)});
}
