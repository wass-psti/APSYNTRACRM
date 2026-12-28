import {test} from "node:test";
import assert from "node:assert/strict";
import {createRegistryRefresh,registryRefreshBlocked} from "../apps/ProjectLeads/registry-refresh.js";
import {createProjectLeadsHostSync} from "../project-leads-host.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const actor={id:"employee-1",role:"viewer",commercial:false};
function fixture(){
 let state={loading:false,items:[{id:"1",name:"Lead A",count:1}],cursor:{id:"2"},actor,error:"",loadedKey:"page2"};
 let result={items:state.items,nextCursor:state.cursor,actor};
 let current,eligible=true,reads=0,renders=0,fail=null,delay=null;
 const make=()=>current={state,eligible:()=>eligible,read:async()=>{reads++;await delay;if(fail)throw fail;return result}};
 make();
 const refresh=createRegistryRefresh({getCurrent:()=>current,apply:next=>{state=next;renders++;make();}});
 return {refresh,stats:()=>({reads,renders,state}),result:value=>result=value,eligible:value=>eligible=value,fail:value=>fail=value,delay:value=>delay=value,changeScope:make};
}
test("twenty unchanged reads produce zero renders and ordered deep projection changes produce one render",async()=>{
 const f=fixture();
 f.result({items:[{count:1,name:"Lead A",id:"1"}],nextCursor:{id:"2"},actor:{commercial:false,role:"viewer",id:"employee-1"}});
 for(let i=0;i<20;i++)assert.equal(await f.refresh(),false);
 assert.equal(f.stats().reads,20);assert.equal(f.stats().renders,0);
 f.result({items:[{id:"1",name:"Lead B",count:1}],nextCursor:{id:"2"},actor});
 assert.equal(await f.refresh(),true);assert.equal(f.stats().renders,1);
 assert.equal(f.stats().state.loadedKey,"page2");
});
test("ineligible and stale reads never apply; concurrent wakes coalesce",async()=>{
 const f=fixture();f.eligible(false);
 for(let i=0;i<20;i++)assert.equal(await f.refresh(),false);
 assert.equal(f.stats().reads,0);f.eligible(true);
 let release;f.delay(new Promise(r=>release=r));
 f.result({items:[],nextCursor:null,actor});
 const pending=f.refresh();assert.equal(await f.refresh(),false);f.changeScope();release();
 assert.equal(await pending,false);assert.equal(f.stats().reads,1);assert.equal(f.stats().renders,0);
});
test("transient errors propagate for backoff, signed denials clear inaccessible data",async()=>{
 const f=fixture();f.fail(Object.assign(Error("busy"),{status:503}));
 await assert.rejects(f.refresh(),/busy/);assert.equal(f.stats().renders,0);
 f.fail(Object.assign(Error("denied"),{code:"42501"}));
 assert.equal(await f.refresh(),true);assert.deepEqual(f.stats().state.items,[]);assert.equal(f.stats().state.actor,null);
});
test("blocked edit and visibility checks",()=>{
 let focus=null,dialog=false,online=true,visible=true;const forms=new Set();
 const root={isConnected:true,ownerDocument:{get visibilityState(){return visible?"visible":"hidden"},defaultView:{navigator:{get onLine(){return online}}}},querySelector:()=>dialog,contains:x=>!!x,getRootNode:()=>({activeElement:focus})};
 assert.equal(registryRefreshBlocked(root,forms),false);
 focus={closest:()=>true};assert.equal(registryRefreshBlocked(root,forms),true);focus=null;
 dialog=true;assert.equal(registryRefreshBlocked(root,forms),true);dialog=false;
 forms.add({isConnected:true});assert.equal(registryRefreshBlocked(root,forms),true);forms.clear();
 online=false;assert.equal(registryRefreshBlocked(root,forms),true);online=true;
 visible=false;assert.equal(registryRefreshBlocked(root,forms),true);
});
test("outer host refresh requires exact signed scope, mounted host and current parent validation",async()=>{
 const auth={isSignedIn:true,userId:"employee-1"},container={isConnected:true,textContent:""};let calls=0;
 const sync=createProjectLeadsHostSync({load:async()=>({createProjectLeadsHost:()=>({sync:()=>({ready:Promise.resolve(true)}),dispose(){},refreshQuiet:async valid=>{calls++;return valid()}})})});
 const target={userId:auth.userId,workspaceId};
 assert.equal(await sync.refreshQuiet(target),false);
 await sync({container,auth,api:{},workspaceId});
 assert.equal(await sync.refreshQuiet({...target,userId:"other"}),false);
 assert.equal(await sync.refreshQuiet({...target,canApply:()=>false}),false);
 assert.equal(await sync.refreshQuiet(target),true);assert.equal(calls,1);
 auth.isSignedIn=false;assert.equal(await sync.refreshQuiet(target),false);
});
test("a changed next cursor updates explicit next-page navigation without rebasing current window",async()=>{
 const f=fixture();
 const before=f.stats().state;
 const nextCursor={id:"changed-boundary",updatedAt:"2026-12-28T00:00:00Z"};
 f.result({items:before.items,nextCursor,actor});
 assert.equal(await f.refresh(),true);
 assert.equal(f.stats().reads,1);
 assert.equal(f.stats().renders,1);
 assert.equal(f.stats().state.loadedKey,before.loadedKey);
 assert.deepEqual(f.stats().state.cursor,nextCursor);
 assert.deepEqual(f.stats().state.items,before.items);
});
