import test from 'node:test';
import assert from 'node:assert/strict';
import {connectFuelTrans,callStationRpc} from '../fueltrans/supabase-client.js';

const ws='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const save=()=>callStationRpc('fueltrans_station_save_v1',{p_workspace_id:ws,p_station:{siteId:'TEST'},p_expected_revision:0});
function setup(t){
 const ctx={workspaceId:ws,userId:'u',boardId:'b',isCurrent:()=>true,
  auth:{getVerifiedUser:async()=>({id:'u'}),token:async()=>'test'},
  api:{context:async()=>({user_id:'u',workspace_id:ws}),board:async()=>({board:{name:'FuelTrans Standalone',workspace_id:ws}}),
   allowed:async()=>true,rpc:async name=>name==='has_module_access'}};
 t.after(connectFuelTrans(ctx));
 const send=t.mock.method(globalThis,'fetch',async()=>Response.json({id:'saved'}));
 return {ctx,send};
}

for(const phase of ['user','edit','list'])test('late '+phase+' access cannot start a request',async t=>{
 const {ctx,send}=setup(t);
 t.mock.timers.enable({apis:['setTimeout']});
 const gate=Promise.withResolvers();
 if(phase==='edit')ctx.api.allowed=async(_,role)=>role==='edit'?gate.promise:true;
 else ctx.auth.getVerifiedUser=()=>gate.promise;
 const pending=phase==='list'?callStationRpc('fueltrans_station_list_v1',{p_workspace_id:ws}):save();
 const check=assert.rejects(pending,/timed out/);
 t.mock.timers.tick(10000);
 await check;
 gate.resolve(phase==='edit'?true:{id:'u'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(send.mock.callCount(),0);
});

test('save overlaps access checks but waits for both and posts once',async t=>{
 const {ctx,send}=setup(t);
 const gate=Promise.withResolvers();
 let edit=false;
 ctx.auth.getVerifiedUser=()=>gate.promise;
 ctx.api.allowed=async(_,role)=>{if(role==='edit')edit=true;return true;};
 const pending=save();
 assert.equal(edit,true);
 assert.equal(send.mock.callCount(),0);
 gate.resolve({id:'u'});
 assert.deepEqual(await pending,{id:'saved'});
 assert.equal(send.mock.callCount(),1);
 const options=send.mock.calls[0].arguments[1];
 assert.equal(options.method,'POST');
 assert.equal(options.headers.Authorization,'Bearer test');
});

for(const denied of ['view','edit'])test('denied '+denied+' blocks station save',async t=>{
 const {ctx,send}=setup(t);
 ctx.api.allowed=async(_,role)=>role!==denied;
 await assert.rejects(save(),/access changed|permission is required/);
 assert.equal(send.mock.callCount(),0);
});

test('lost response warns to check the station without replaying the write',async t=>{
 const {send}=setup(t);
 send.mock.mockImplementation(async()=>{throw new DOMException('timeout','AbortError');});
 await assert.rejects(save(),/check the station ID/);
 assert.equal(send.mock.callCount(),1);
});
