import { test } from "node:test";
import assert from "node:assert/strict";
import { createProjectLeadsRepository } from "../apps/ProjectLeads/native-repository.js";
import { PROJECT_LEADS_ENABLED,PROJECT_LEADS_APPLICATION } from "../apps/ProjectLeads/registration.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../workspace-identity.js";
const user="30000000-0000-4000-8000-000000000001",id="20000000-0000-4000-8000-000000000001";
function fixture(){
 const auth={isSignedIn:true,userId:user};let role="engineer";let calls=[];
 const api={rpc:async(name,args)=>{calls.push({name,args});return {contract:name.replaceAll("_","-").replace("project-leads-","project-leads-"),workspaceId,crmUserId:user,actor:{id,role,commercial:["admin","sales_estimator"].includes(role)},items:[],nextCursor:null};}};
 return {auth,api,calls,setRole:r=>role=r};
}
test("activated native registration has exactly four roles",()=>{assert.equal(PROJECT_LEADS_ENABLED,true);assert.deepEqual(PROJECT_LEADS_APPLICATION.roles,["admin","sales_estimator","engineer","viewer"]);});
test("signed registry uses bounded request and no browser actor",async()=>{const f=fixture();const r=createProjectLeadsRepository({...f,workspaceId});await r.registry();assert.deepEqual(f.calls,[{name:"project_leads_registry_v1",args:{p_workspace_id:workspaceId,p_limit:25,p_query:"",p_stage:null,p_cursor_at:null,p_cursor_id:null}}]);assert.throws(()=>r.registry({limit:101}));});
test("advanced filters use a bounded signed request and preserve legacy unfiltered contract",async()=>{
 const f=fixture();
 const api={rpc:async(name,args)=>{f.calls.push({name,args});return {contract:"project-leads-registry-v1",workspaceId,crmUserId:user,actor:{id,role:"engineer",commercial:false},items:[],nextCursor:null};}};
 const r=createProjectLeadsRepository({...f,api,workspaceId});
 const filters={typeKey:"project",sourceKey:"email",clientId:id,assigneeId:id,fromDate:"2026-12-01",toDate:"2026-12-31",stuck:"false",inactiveDays:"7"};
 await r.registry({filters});
 assert.equal(f.calls[0].name,"project_leads_registry_filtered_v1");
 assert.deepEqual(f.calls[0].args.p_filters,{...filters,inactiveDays:7});
 assert.equal(f.calls[0].args.p_limit,25);
 assert.throws(()=>r.registry({filters:{clientId:"invalid"}}));
 assert.throws(()=>r.registry({filters:{inactiveDays:0}}));
 assert.throws(()=>r.registry({filters:{fromDate:"2026-12-31",toDate:"2026-12-01"}}));
 assert.throws(()=>r.registry({filters:{unknown:true}}));
 await r.registry({filters:{typeKey:""}});
 assert.equal(f.calls[1].name,"project_leads_registry_v1");
});
test("reject mismatched workspace and session change during request",async()=>{const f=fixture();assert.throws(()=>createProjectLeadsRepository({...f,workspaceId:id}));const r=createProjectLeadsRepository({...f,workspaceId});const pending=r.registry();f.auth.userId=id;await assert.rejects(pending,/session changed/);});
test("role change and closed repository fail without fallback",async()=>{const f=fixture();const r=createProjectLeadsRepository({...f,workspaceId});await r.registry();f.setRole("viewer");await assert.rejects(r.registry(),/access changed/);await assert.rejects(r.context(),/session changed/);});

import { createProjectLeadsAccessRepository } from "../apps/ProjectLeads/access-repository.js";
test("access and role mutations have separate payloads and preserve the other dimension",async()=>{
 const f=fixture();const target="30000000-0000-4000-8000-000000000002";
 let row={userId:target,projectUserId:id,role:"sales_estimator",enabled:true,revision:1};let calls=[];
 const api={rpc:async(name,args)=>{calls.push({name,args});if(name.includes("snapshot"))return {contract:"project-leads-access-v1",workspaceId,actorCrmId:user,assignments:[row]};row={...row,...(name.includes("set_access")?{enabled:args.p_enabled}:{role:args.p_role}),revision:row.revision+1};return {...row,workspaceId,contract:"project-leads-membership-change-v1"};}};
 const r=createProjectLeadsAccessRepository({auth:f.auth,api,workspaceId});
 const [before]=await r.accessSnapshot();const disabled=await r.setAccess(before,false);const changed=await r.setRole(disabled,"engineer");
 assert.equal(changed.enabled,false);assert.equal(changed.role,"engineer");assert.equal(changed.revision,3);
 assert.equal(Object.hasOwn(calls[1].args,"p_role"),false);assert.equal(Object.hasOwn(calls[2].args,"p_enabled"),false);
 f.auth.userId=target;await assert.rejects(r.accessSnapshot(),/context changed/);
});

import {UserRoleManagementClient} from "../user-role-management.js";
import {planNativeApplicationBatch} from "../user-role-batch.js";
import {nativeApplicationRoleAssignmentPersisted,writeNativeApplicationRoleAssignment} from "../native-application-role-assignment.js";
import {nativeAccessModuleOptions} from "../native-access-policy.js";
test("central signed mapping and bulk dispatch retain roles and integer revisions",async()=>{
 const f=fixture(),target="30000000-0000-4000-8000-000000000002",missing="30000000-0000-4000-8000-000000000003";
 let row={userId:target,projectUserId:id,role:"engineer",enabled:false,revision:7};
 const calls=[];
 const api={rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==="apsyntra_role_user_management_snapshot")return {adminVerified:true,workspaceId,users:[target,missing].map(id=>({id,activeWorkspaceCount:2})),modules:[],moduleAssignments:[],boards:[],boardAssignments:[]};
  if(name==="apsyntra_crm_platform_role_snapshot")return {adminVerified:true,workspaceId,roles:[]};
  if(name==="apsyntra_role_tooltrace_workspace_snapshot")throw Object.assign(Error("not installed"),{status:404,code:"PGRST202"});
  if(name==="project_leads_access_snapshot_v1")return {contract:"project-leads-access-v1",workspaceId,actorCrmId:user,assignments:[row]};
  if(name==="project_leads_set_access_v1"){
   assert.equal(args.p_expected_revision,row.revision);assert.equal(Object.hasOwn(args,"p_role"),false);
   row={...row,enabled:args.p_enabled,revision:row.revision+1};
   return {...row,contract:"project-leads-membership-change-v1",workspaceId};
  }
  throw Error("Unexpected RPC "+name);
 }};
 const inactive=new UserRoleManagementClient(api,{auth:f.auth,projectLeadsEnabled:false});
 assert.equal((await inactive.snapshot(workspaceId)).projectLeadsAccessAvailable,undefined);
 assert.equal(calls.some(c=>c.name.startsWith("project_leads")),false);
 const client=new UserRoleManagementClient(api,{auth:f.auth});
 const snapshot=await client.snapshot(workspaceId);
 assert.equal(nativeAccessModuleOptions([],snapshot)[0][0],"project-leads");
 const plan=planNativeApplicationBatch(snapshot,{userIds:[target,missing],actorUserId:user,applications:[{moduleId:"project-leads",role:null}],enabled:true});
 assert.equal(plan.operations.length,1);assert.equal(plan.skipped.length,1);
 const op=plan.operations[0];assert.equal(op.expectedRevision,7);assert.equal(op.role,"engineer");
 const input={workspaceId,userId:target,moduleId:"project-leads",role:op.role,enabled:true,expectedRevision:op.expectedRevision,expectedProjectUserId:op.expectedProjectUserId,snapshot,operation:"access"};
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(client,{...input,expectedRevision:6}),/revision changed/);
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(client,{...input,operation:"role"}),/revision changed/);
 await writeNativeApplicationRoleAssignment(client,input);
 const refreshed=await client.snapshot(workspaceId);
 assert.equal(refreshed.moduleAssignments[0].revision,8);
 assert.equal(refreshed.moduleAssignments[0].role,"engineer");
 assert.equal(refreshed.moduleAssignments[0].enabled,true);
 assert.equal(nativeApplicationRoleAssignmentPersisted(refreshed,{...input,expectedRevision:8}),true);
 assert.equal(nativeApplicationRoleAssignmentPersisted(refreshed,{...input,expectedRevision:7}),false);
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(client,{...input,expectedProjectUserId:target}),/revision changed/);
 const revoke=planNativeApplicationBatch(refreshed,{userIds:[target],actorUserId:user,applications:[{moduleId:"project-leads",role:null}],enabled:false}).operations[0];
 await writeNativeApplicationRoleAssignment(client,{...input,snapshot:refreshed,enabled:false,expectedRevision:revoke.expectedRevision,expectedProjectUserId:revoke.expectedProjectUserId});
 assert.equal(row.enabled,false);assert.equal(row.role,"engineer");assert.equal(row.revision,9);
});

import {createProjectLeadsHostSync} from "../project-leads-host.js";
test("disabled shell never loads bundle; mounted host is retained and disposed on workspace switch",async()=>{
 const f=fixture(),container={isConnected:true,textContent:""};let loaded=0,disposed=0,mounted=0;
 const load=async()=>{loaded++;return {createProjectLeadsHost:()=>({sync:()=>{mounted++;return {ready:Promise.resolve(true)};},dispose:()=>{disposed++;}})};};
 const input={container,auth:f.auth,api:f.api,workspaceId};
 assert.equal(await createProjectLeadsHostSync({enabled:false,load})(input),false);
 assert.equal(loaded,0);
 const sync=createProjectLeadsHostSync({load});
 assert.equal(await sync(input),true);assert.equal(await sync(input),true);
 assert.equal(loaded,1);assert.equal(mounted,1);
 assert.equal(await sync({...input,workspaceId:id}),false);assert.equal(disposed,1);
});
test("obsolete lazy bundle completion cannot mount after navigation",async()=>{
 const f=fixture();let resolve,mounted=0;
 const load=()=>new Promise(r=>{resolve=r;});
 const sync=createProjectLeadsHostSync({enabled:true,load});
 const pending=sync({container:{isConnected:true,textContent:""},auth:f.auth,api:f.api,workspaceId});
 await Promise.resolve();await sync();
 resolve({createProjectLeadsHost:()=>({sync:()=>{mounted++;}})});
 assert.equal(await pending,false);assert.equal(mounted,0);
});
test("closed or stale workspace repositories reject subsequent responses",async()=>{
 const f=fixture();let current=true;
 const r=createProjectLeadsRepository({...f,workspaceId,isCurrent:()=>current});
 const pending=r.registry();current=false;
 await assert.rejects(pending,/session changed/);
 const a=createProjectLeadsAccessRepository({auth:f.auth,api:f.api,workspaceId});
 a.close();await assert.rejects(a.roleSnapshot(),/context changed/);
});

test("client writes use scoped revisions and reject unexpected mutation readbacks",async()=>{
 const f=fixture(),calls=[];
 let bad=false;
 const api={rpc:async(name,args)=>{calls.push({name,args});return {workspaceId,crmUserId:user,actor:{id,role:"admin",commercial:true},contract:"project-leads-client-mutation-v1",clientId:id,version:bad?7:2,operation:"update",archived:false};}};
 const r=createProjectLeadsRepository({...f,api,workspaceId});
 await r.writeClient("update",{id,version:1,fields:{name:"Revised"}});
 assert.deepEqual(calls[0],{name:"project_leads_write_client_v1",args:{p_workspace_id:workspaceId,p_operation:"update",p_client_id:id,p_expected_version:1,p_fields:{name:"Revised"}}});
 await assert.rejects(r.writeClient("update",{id,version:1.5}),/Invalid client mutation/);
 bad=true;await assert.rejects(r.writeClient("update",{id,version:1}),/Invalid client mutation response/);
});

test("latest Project Leads subsection is queued while its signed bundle loads",async()=>{
 const f=fixture(),container={isConnected:true,textContent:""};
 let finish, initialView;
 const load=()=>new Promise(resolve=>{finish=resolve;});
 const sync=createProjectLeadsHostSync({load});
 const pending=sync({container,auth:f.auth,api:f.api,workspaceId,onNavigation:()=>{}});
 await Promise.resolve();
 assert.equal(sync.select({view:"clients",userId:user,workspaceId}),true);
 assert.equal(sync.select({view:"projects",userId:user,workspaceId}),true);
 assert.equal(sync.select({view:"roles",userId:id,workspaceId}),null);
 finish({createProjectLeadsHost:()=>({
  sync:options=>{initialView=options.initialView;return {ready:Promise.resolve(true)};},
  dispose:()=>{}
 })});
 assert.equal(await pending,true);
 assert.equal(initialView,"projects");
});
