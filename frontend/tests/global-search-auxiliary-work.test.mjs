import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkAndProjectSearchAdapters,readWorkProjectSearchRecordDetail} from '../global-search-auxiliary-work.js';
import {createNativeSearchRegistry} from '../global-search-adapters.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';

const user='30000000-0000-4000-8000-000000000001';
const actor='30000000-0000-4000-8000-000000000002';
const department='30000000-0000-4000-8000-000000000003';
const person='30000000-0000-4000-8000-000000000004';
const category='30000000-0000-4000-8000-000000000005';
const activity='30000000-0000-4000-8000-000000000006';
const lead='30000000-0000-4000-8000-000000000007';
const activitySnapshot={
 workspaceId,revision:4,
 directory:{departments:[{id:department,name:'Engineering',parentId:null}],
  people:[{id:person,name:'Alex Engineer',departmentId:department}],unassigned:[]},
 categories:[{id:category,name:'Field Work'}],
 records:[{id:activity,personId:person,departmentId:department,ownerId:person,
  categoryId:category,date:'2026-12-10',dueDate:'2026-12-11',status:'Completed',
  title:'Pump inspection',details:'Inspect the pump assembly.'}]
};
const leadRow={id:lead,name:'Pump Station Upgrade',leadNo:'PL-2026-001',
 stage:{key:'qualification',label:'Qualification'},client:{name:'Pump Operations'},
 assignees:[{name:'Alex Engineer'}],type:{label:'Design'},source:{label:'Referral'}};
const leadDetail={...leadRow,version:3,stage:{key:'qualification'},assignees:[]};
function fixture(){
 const calls=[];
 const auth={isSignedIn:true,userId:user,async getVerifiedUser(){calls.push('verified-user');return {id:user};}};
 const api={
  async context(){calls.push('context');return {user_id:user,workspace_id:workspaceId};},
  async rpc(name,args){
   calls.push({name,args});
   if(name==='dda_snapshot_v1')return structuredClone(activitySnapshot);
   if(name==='project_leads_registry_v1')return {contract:'project-leads-registry-v1',
    workspaceId,crmUserId:user,actor:{id:actor,role:'engineer',commercial:false},
    items:[structuredClone(leadRow)],nextCursor:null};
   if(name==='project_leads_lead_overview_v1')return {contract:'project-leads-lead-overview-v1',
    workspaceId,crmUserId:user,actor:{id:actor,role:'engineer',commercial:false},lead:structuredClone(leadDetail)};
   throw new Error('Unexpected RPC '+name);
  }
 };
 return {auth,api,calls};
}

test('WorkTracer and Project Leads adapters use their existing signed read contracts',async()=>{
 const {auth,api,calls}=fixture();
 const adapters=createWorkAndProjectSearchAdapters({auth,api});
 assert.deepEqual(adapters.map(adapter=>adapter.id),['worktracer-activities','project-leads-registry']);
 const registry=createNativeSearchRegistry(adapters,{limit:20});
 const result=await registry.search('pump',{userId:user,workspaceId});
 assert.equal(result.errors.length,0,JSON.stringify(result.errors));
 assert.equal(result.results.length,2);
 assert.ok(result.results.some(row=>row.applicationId==='daily-department-activity'&&row.recordId===activity));
 assert.ok(result.results.some(row=>row.applicationId==='project-leads'&&row.recordId===lead));
 assert.ok(result.results.every(row=>row.href==='#/daily-department-activity'||row.href==='#/project-leads'));
 assert.ok(calls.some(call=>call.name==='dda_snapshot_v1'));
 assert.ok(calls.some(call=>call.name==='project_leads_registry_v1'));
 assert.equal(calls.some(call=>/write|submit|delete|archive/i.test(call.name||'')),false);
});

test('detail readers open the exact activity and project lead through their existing APIs',async()=>{
 const {auth,api,calls}=fixture();
 const activityDetail=await readWorkProjectSearchRecordDetail({
  applicationId:'daily-department-activity',recordId:activity,auth,api,workspaceId
 });
 assert.equal(activityDetail.title,'Pump inspection');
 assert.equal(activityDetail.personName,'Alex Engineer');
 const leadDetailResult=await readWorkProjectSearchRecordDetail({
  applicationId:'project-leads',recordId:lead,auth,api,workspaceId
 });
 assert.equal(leadDetailResult.id,lead);
 assert.equal(leadDetailResult.name,'Pump Station Upgrade');
 assert.ok(calls.some(call=>call.name==='project_leads_lead_overview_v1'));
});

test('search rejects a changed signed workspace and does not return cached records across identities',async()=>{
 const {auth,api}=fixture();
 const adapters=createWorkAndProjectSearchAdapters({auth,api});
 const first=await adapters[0].read('pump',{userId:user,workspaceId});
 assert.equal(first.length,1);
 api.context=async()=>({user_id:user,workspace_id:'30000000-0000-4000-8000-000000000099'});
 await assert.rejects(adapters[0].read('pump',{userId:user,workspaceId}),/context changed/);
});

test('WorkTracer results remain bounded by the requested result limit',async()=>{
 const {auth,api}=fixture();
 const adapter=createWorkAndProjectSearchAdapters({auth,api})[0];
 const result=await adapter.read('pump',{userId:user,workspaceId,limit:1});
 assert.equal(result.length,1);
 assert.equal(result[0].id,activity);
});

test('Project Leads registry follows one bounded continuation cursor',async()=>{
 const {auth,api}=fixture();
 const secondLead={...leadRow,id:'30000000-0000-4000-8000-000000000008',
  name:'Pump Controls Upgrade',leadNo:'PL-2026-002'};
 const originalRpc=api.rpc.bind(api);
 let pageCount=0;
 api.rpc=async(name,args)=>{
  if(name==='project_leads_registry_v1'){
   pageCount++;
   return {contract:'project-leads-registry-v1',workspaceId,crmUserId:user,
    actor:{id:actor,role:'engineer',commercial:false},
    items:[structuredClone(pageCount===1?leadRow:secondLead)],
    nextCursor:pageCount===1?{id:lead,updatedAt:'2026-12-10T09:00:00.000Z'}:null};
  }
  return originalRpc(name,args);
 };
 const adapter=createWorkAndProjectSearchAdapters({auth,api})[1];
 const result=await adapter.read('pump',{userId:user,workspaceId});
 assert.equal(result.length,2);
 assert.equal(pageCount,2);
});
