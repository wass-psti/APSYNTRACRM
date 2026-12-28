import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createActivityRepository} from '../apps/DailyDepartmentActivity/activity-repository.js';
import {createActivityController} from '../apps/DailyDepartmentActivity/activity-controller.js';
const digest='a'.repeat(64),digest2='b'.repeat(64);
const workspaceId='w',userId='u';
const journal='aps.dda.pending.v1:'+JSON.stringify([workspaceId,userId])+':pending';
function fixture(){
 const data=new Map(),calls=[],auth={isSignedIn:true,userId};
 let server={workspaceId,revision:0,directory:{departments:[{id:'d',name:'Operations'}],people:[{id:'p',name:'Person',departmentId:'d'}],unassigned:[]},categories:[],records:[]};
 let currentDigest=digest,hold=null,failure=null,manual=false,wrongActor=false,organizationReads=0;
 const storage={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const api={async rpc(name,args){
  calls.push({name,args});
  if(name==='dda_snapshot_v1')return structuredClone(server);
  assert.equal(name,'dda_refresh_v1','unexpected write or full snapshot');
  if(hold)await hold;
  if(failure)throw failure;
  const common={contract:'dda-refresh-v1',actorId:wrongActor?'foreign':userId,workspaceId,revision:server.revision,directoryDigest:currentDigest};
  if(manual)return {...common,state:'manual',reason:'task-capacity'};
  if(args.p_known_revision===server.revision&&args.p_known_directory_digest===currentDigest)return {...common,state:'unchanged'};
  return {...common,state:'changed',snapshot:structuredClone(server)};
 }};
 const repository=createActivityRepository({auth,api,workspaceId,storage,loadOrganization:async()=>{organizationReads++;return null;}});
 const controller=createActivityController({repository,workspaceId,userId,draftStorage:storage});
 return {controller,repository,calls,data,storage,auth,get server(){return server;},get organizationReads(){return organizationReads;},
  change(){server.records=[{id:'t',personId:'p',departmentId:'d',date:'2026-12-28',title:'Task',details:'',status:'Pending',categoryId:null}];server.revision++;},
  directoryChange(){server.directory.unassigned=[{id:'q',name:'New person'}];currentDigest=digest2;},
  failure(v){failure=v;},manual(v){manual=v;},wrongActor(v){wrongActor=v;},
  hold(){let resolve;hold=new Promise(r=>resolve=r);return ()=>{hold=null;resolve();};}};
}
test('first probe seeds digest without repaint; 20 unchanged, task change, independent directory change',async()=>{
 const f=fixture(),c=f.controller;
 await c.load();
 assert.equal(await c.refreshQuiet(),null);
 for(let i=0;i<20;i++)assert.equal(await c.refreshQuiet(),null);
 assert.equal(f.calls.filter(x=>x.name==='dda_refresh_v1').length,21);
 assert.equal(f.organizationReads,1);
 f.change();
 const changed=await c.refreshQuiet();
 assert.equal(changed.state,'changed');assert.equal(c.getRecords()[0].title,'Task');
 f.directoryChange();const directory=await c.refreshQuiet();
 assert.equal(directory.state,'changed');assert.equal(c.getSnapshot().revision,1);
 assert.equal(c.getSnapshot().directory.unassigned[0].name,'New person');
 assert.equal(f.organizationReads,1);
 assert.equal(f.data.size,0);
});
test('quiet path neither replays nor removes pending or malformed journals',async()=>{
 const f=fixture(),c=f.controller;await c.load();
 f.data.set(journal,JSON.stringify({command:{workspaceId,requestId:'pending',expectedRevision:0,action:'save-activity',record:{id:'t'}},draftScope:null}));
 const prior=f.calls.length,raw=f.data.get(journal);
 assert.equal(await c.refreshQuiet(),null);assert.equal(f.calls.length,prior);
 assert.equal(f.data.get(journal),raw);
 f.data.set(journal,'invalid json');
 assert.equal(await c.refreshQuiet(),null);assert.equal(f.calls.length,prior);
 f.data.clear();
 const release=f.hold(),pending=c.refreshQuiet();f.data.set(journal,raw);release();
 assert.equal(await pending,null);assert.equal(f.data.get(journal),raw);
});
test('manual capacity suppresses later reads until foreground load; no recovery or writes',async()=>{
 const f=fixture(),c=f.controller;await c.load();f.manual(true);
 assert.deepEqual(await c.refreshQuiet(),{state:'manual'});const prior=f.calls.length;
 for(let i=0;i<20;i++)assert.equal(await c.refreshQuiet(),null);
 assert.equal(f.calls.length,prior);
 f.manual(false);await c.load();assert.equal(await c.refreshQuiet(),null);
 assert.equal(f.organizationReads,2);
});
test('stale route and concurrent foreground load discard response; denied clears and transient propagates',async()=>{
 const f=fixture(),c=f.controller;await c.load();f.change();
 let valid=true;let release=f.hold(),pending=c.refreshQuiet(()=>valid);valid=false;release();
 assert.equal(await pending,null);assert.equal(c.getSnapshot().revision,0);
 release=f.hold();pending=c.refreshQuiet();await c.load();release();
 assert.equal(await pending,null);assert.equal(c.getSnapshot().revision,1);
 f.failure(Object.assign(Error('offline'),{status:503}));
 await assert.rejects(c.refreshQuiet(),/offline/);assert.equal(c.getSnapshot().revision,1);
 f.failure(Object.assign(Error('denied'),{code:'42501',status:403}));
 assert.deepEqual(await c.refreshQuiet(),{state:'denied'});assert.throws(()=>c.getSnapshot(),/Load DDA/);
});
test('reject wrong actor receipt, no data replacement',async()=>{
 const f=fixture(),c=f.controller;await c.load();f.wrongActor(true);
 await assert.rejects(c.refreshQuiet(),/Invalid DDA refresh response/);
 assert.equal(c.getSnapshot().revision,0);
});

test('actual DomainApi bounded WorkTracer reads preserve Board and context caches',async()=>{
 const {DomainApi}=await import('../data.js');
 const source=fixture();const calls=[];const data=new Map();
 const storage={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem(){throw Error('Unexpected write')},removeItem(){throw Error('Unexpected remove')}};
 const auth={isSignedIn:true,userId,accessToken:'signed-fixture',authorized:async(path,options)=>{
  const name=path.split('/').at(-1);calls.push({name,options});
  if(name==='dda_snapshot_v1')return structuredClone(source.server);
  assert.equal(name,'dda_refresh_v1');
  const common={contract:'dda-refresh-v1',actorId:userId,workspaceId,revision:source.server.revision,directoryDigest:digest};
  return options.body.p_known_directory_digest===digest?{...common,state:'unchanged'}:{...common,state:'changed',snapshot:structuredClone(source.server)};
 }};
 const api=new DomainApi(auth),board='11111111-1111-4111-8111-111111111111';
 const repository=createActivityRepository({auth,api,workspaceId,storage});const controller=createActivityController({repository,workspaceId,userId,draftStorage:storage});
 await controller.load();api.boardReadCache.set(board,{value:{board:{id:board}}});
 const before=[api.boardReadGeneration,api.contextReadGeneration],events=[];api.onBoardMutation=event=>events.push(event);calls.length=0;
 for(let i=0;i<20;i++)assert.equal(await controller.refreshQuiet(),null);
 assert.equal(calls.length,20);assert.ok(calls.every(c=>c.name==='dda_refresh_v1'&&c.options.requestKind==='read'&&c.options.retryableRead===false));
 assert.equal(api.boardReadCache.has(board),true);assert.deepEqual([api.boardReadGeneration,api.contextReadGeneration],before);assert.deepEqual(events,[]);assert.equal(api.uncategorizedPending.size,0);
});
