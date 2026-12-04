import {validOrganizationalDepartmentName} from '../../../organization/department-directory.js';
import {isWorkspaceId} from '../../../workspace-identity.js';

// Scoped metadata uses existing evaluation employee IDs, not names or emails.
// Only the already-authorized roster may be decorated.
export function parseEvaluationOrganization(raw,{workspaceId,actorId,employees}){
 if(raw?.contract!=='cp-ee-organization-v1'||raw.workspaceId!==workspaceId||
    raw.actorId!==actorId||!Array.isArray(raw.rows)||raw.rows.length>employees.length)return null;
 const ids=new Set(employees.map(row=>row.id)),metadata=new Map(),teamNames=new Map();
 for(const row of raw.rows){
  if(!ids.has(row?.employeeId)||metadata.has(row.employeeId)||
     !(row.departmentName===null||validOrganizationalDepartmentName(row.departmentName))||
     !Array.isArray(row.teams)||row.teams.length>300)return null;
  const seen=new Set(),teams=[];
  for(const team of row.teams){
   if(!isWorkspaceId(team?.id)||seen.has(team.id)||typeof team.name!=='string'||
      !team.name.trim()||team.name.length>100||
      (teamNames.has(team.id)&&teamNames.get(team.id)!==team.name))return null;
   seen.add(team.id);teamNames.set(team.id,team.name);teams.push({id:team.id,name:team.name});
  }
  metadata.set(row.employeeId,{organizationalDepartment:row.departmentName,
    organizationalTeams:teams.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))});
 }
 return metadata;
}
export function organizationalFields(row){
 if(!row)return {};
 const result={};
 for(const key of ['organizationalDepartment','organizationalTeams'])if(Object.hasOwn(row,key))result[key]=row[key];
 return result;
}
export function organizationLabel(row){
 const fields=[];
 if(Object.hasOwn(row,'organizationalDepartment'))fields.push('Current organizational department: '+(row.organizationalDepartment??'Unassigned'));
 if(Array.isArray(row.organizationalTeams))fields.push('Teams: '+(row.organizationalTeams.map(team=>team.name).join(', ')||'No team'));
 return fields.join(' · ');
}
export function organizationMatches(row,team='',department=''){
 const teams=row.organizationalTeams;
 const teamMatch=!team||(team==='none'?Array.isArray(teams)&&teams.length===0:
  team==='unknown'?!Array.isArray(teams):teams?.some(t=>'team:'+t.id===team));
 const hasDepartment=Object.hasOwn(row,'organizationalDepartment');
 const departmentMatch=!department||(department==='none'?hasDepartment&&row.organizationalDepartment===null:
  department==='unknown'?!hasDepartment:hasDepartment&&'department:'+row.organizationalDepartment===department);
 return Boolean(teamMatch&&departmentMatch);
}
export function organizationOptions(rows){
 const teams=new Map(),departments=new Map();
 const add=(map,value,label)=>{const entry=map.get(value);if(entry)entry.count++;else map.set(value,{value,label,count:1});};
 const hasTeams=rows.some(row=>Array.isArray(row.organizationalTeams));
 const hasDepartments=rows.some(row=>Object.hasOwn(row,'organizationalDepartment'));
 for(const row of rows){
  if(hasTeams){
   if(!Array.isArray(row.organizationalTeams))add(teams,'unknown','Unavailable or unlinked');
   else if(!row.organizationalTeams.length)add(teams,'none','No team');
   else for(const team of row.organizationalTeams)add(teams,'team:'+team.id,team.name);
  }
  if(hasDepartments){
   if(!Object.hasOwn(row,'organizationalDepartment'))add(departments,'unknown','Unavailable or unlinked');
   else if(row.organizationalDepartment===null)add(departments,'none','Unassigned');
   else add(departments,'department:'+row.organizationalDepartment,row.organizationalDepartment);
  }
 }
 const sort=map=>[...map.values()].sort((a,b)=>a.label.localeCompare(b.label)||a.value.localeCompare(b.value));
 return {teams:sort(teams),departments:sort(departments)};
}
