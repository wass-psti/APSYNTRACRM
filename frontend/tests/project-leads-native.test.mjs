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
test("inactive native registration has exactly four roles",()=>{assert.equal(PROJECT_LEADS_ENABLED,false);assert.deepEqual(PROJECT_LEADS_APPLICATION.roles,["admin","sales_estimator","engineer","viewer"]);});
test("signed registry uses bounded request and no browser actor",async()=>{const f=fixture();const r=createProjectLeadsRepository({...f,workspaceId});await r.registry();assert.deepEqual(f.calls,[{name:"project_leads_registry_v1",args:{p_workspace_id:workspaceId,p_limit:25,p_query:"",p_stage:null,p_cursor_at:null,p_cursor_id:null}}]);assert.throws(()=>r.registry({limit:101}));});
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
