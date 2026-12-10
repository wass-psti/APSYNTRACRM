import {createNativeSearchAdapter,createSnapshotReader} from './global-search-adapters.js';
import {validateSnapshot as validateDdaSnapshot} from './apps/DailyDepartmentActivity/activity-controller.js';
import {createProjectLeadsRepository} from './apps/ProjectLeads/native-repository.js';

const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,240);
const terms=query=>clean(query).toLocaleLowerCase().split(/\s+/).filter(Boolean);
const matches=(query,fields)=>{
 const words=terms(query),values=fields.map(value=>String(value??'').toLocaleLowerCase());
 return words.length>0&&words.every(word=>values.some(value=>value.includes(word)));
};
const rows=value=>Array.isArray(value)?value:[];
async function signedScope(auth,api,userId,workspaceId){
 const [user,context]=await Promise.all([auth.getVerifiedUser(),api.context()]);
 if(!auth.isSignedIn||auth.userId!==userId||user?.id!==userId||
    context?.user_id!==userId||context?.workspace_id!==workspaceId)
  throw new Error('Signed native-search workspace context changed.');
 return {userId,workspaceId};
}
function projectLeadStage(row){
 const stage=row?.stage;
 if(typeof stage==='string')return stage;
 return stage?.label||stage?.name||stage?.key||'';
}
function projectLeadClient(row){
 return row?.clientName||row?.client?.name||row?.client?.clientName||'';
}
function projectLeadAssignees(row){
 return rows(row?.assignees).map(person=>person?.name||person?.fullName||person?.displayName||'').filter(Boolean).join(' ');
}
function ddaRows(snapshot){
 const people=new Map([...rows(snapshot.directory.people),...rows(snapshot.directory.unassigned)]
  .map(person=>[person.id,person]));
 const departments=new Map(rows(snapshot.directory.departments).map(department=>[department.id,department]));
 const categories=new Map(rows(snapshot.categories).map(category=>[category.id,category]));
 return snapshot.records.map(record=>({
  ...record,
  personName:people.get(record.personId)?.name||'',
  ownerName:people.get(record.ownerId)?.name||'',
  departmentName:departments.get(record.departmentId)?.name||'',
  categoryName:categories.get(record.categoryId)?.name||''
 }));
}

export function createWorkAndProjectSearchAdapters({auth,api}={}){
 if(!auth||!api||typeof api.rpc!=='function')throw new TypeError('Signed WorkTracer and Project Leads clients are required.');
 const ddaSnapshot=createSnapshotReader(async({userId,workspaceId})=>
  validateDdaSnapshot(await api.rpc('dda_snapshot_v1',{p_workspace_id:workspaceId}),workspaceId),
  {ttlMs:8000,maxEntries:4});
 const projectLeadsSnapshot=createSnapshotReader(async({userId,workspaceId})=>{
  const repository=createProjectLeadsRepository({auth,api,workspaceId,
   isCurrent:()=>auth.isSignedIn&&auth.userId===userId});
  const first=await repository.registry({limit:100,query:''});
  const result=[...first.items];
  let cursor=first.nextCursor,pages=1;
  while(cursor&&pages<2){
   const next=await repository.registry({limit:100,query:'',cursor});
   result.push(...next.items);cursor=next.nextCursor;pages++;
  }
  return result;
 },{ttlMs:8000,maxEntries:4});

 const worktracer=createNativeSearchAdapter({
  id:'worktracer-activities',applicationId:'daily-department-activity',
  name:'WorkTracer Portal',recordType:'Department activity',
  read:async(query,context={})=>{
   const scope=await signedScope(auth,api,context.userId,context.workspaceId);
   const snapshot=await ddaSnapshot(scope);
   return ddaRows(snapshot).filter(row=>matches(query,[
    row.title,row.details,row.status,row.date,row.personName,row.ownerName,
    row.departmentName,row.categoryName,row.dueDate
   ])).slice(0,Math.min(20,context.limit||20));
  },
  getId:row=>row.id,
  getTitle:row=>row.title||'Department activity',
  getSubtitle:row=>[row.personName,row.departmentName,row.date,row.status].filter(Boolean).join(' · '),
  getExcerpt:row=>row.details||'',
  getSearchFields:row=>[row.title,row.details,row.status,row.date,row.personName,
   row.ownerName,row.departmentName,row.categoryName,row.dueDate],
  getHref:()=> '#/daily-department-activity'
 });
 const projectLeads=createNativeSearchAdapter({
  id:'project-leads-registry',applicationId:'project-leads',
  name:'Project Leads Pre-Design Engineering',recordType:'Project lead',
  read:async(query,context={})=>{
   const scope=await signedScope(auth,api,context.userId,context.workspaceId);
   const snapshot=await projectLeadsSnapshot(scope);
   return snapshot.filter(row=>matches(query,[
    row.name,row.leadNo,projectLeadStage(row),projectLeadClient(row),
    projectLeadAssignees(row),row.type?.label,row.source?.label
   ])).slice(0,Math.min(20,context.limit||20));
  },
  getId:row=>row.id,
  getTitle:row=>row.name||row.leadNo||'Project lead',
  getSubtitle:row=>[row.leadNo,projectLeadStage(row)].filter(Boolean).join(' · '),
  getExcerpt:row=>projectLeadClient(row),
  getSearchFields:row=>[row.name,row.leadNo,projectLeadStage(row),projectLeadClient(row),projectLeadAssignees(row)],
  getHref:()=> '#/project-leads'
 });
 return Object.freeze([worktracer,projectLeads]);
}

export async function readWorkProjectSearchRecordDetail({applicationId,recordId,auth,api,workspaceId}={}){
 if(!auth||!api||typeof recordId!=='string'||!recordId||recordId.length>180)
  throw new TypeError('Invalid WorkTracer or Project Leads detail request.');
 const userId=auth.userId;
 await signedScope(auth,api,userId,workspaceId);
 if(applicationId==='daily-department-activity'){
  const snapshot=validateDdaSnapshot(await api.rpc('dda_snapshot_v1',{p_workspace_id:workspaceId}),workspaceId);
  const record=ddaRows(snapshot).find(row=>row.id===recordId);
  if(!record)throw new Error('The WorkTracer activity is no longer available.');
  return record;
 }
 if(applicationId==='project-leads'){
  const repository=createProjectLeadsRepository({auth,api,workspaceId,
   isCurrent:()=>auth.isSignedIn&&auth.userId===userId});
  const result=await repository.leadOverview(recordId);
  if(result?.lead?.id!==recordId)throw new Error('The Project Leads record is no longer available.');
  return result.lead;
 }
 throw new Error('Unsupported WorkTracer or Project Leads record.');
}
