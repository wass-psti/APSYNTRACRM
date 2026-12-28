import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=app.indexOf(' // Native registries refresh their current bounded projections in place.');
const end=app.indexOf(" if(view==='foundation'&&sensitive)await refreshFoundation();",start);
assert.ok(start>=0&&end>start);
const routeBranch=app.slice(start,end);

function fixture({view='inventory',sensitive=true,changedBoards=false,roleChanged=false,roleRecheck=false,auxiliaryAccess=true}={}){
 const state={workspaceTransitionPending:false,context:{auxiliary_application_access:{'daily-department-activity':auxiliaryAccess}}};
 let current=true,blocked=false,renders=0,disposed=0,reroutes=0;
 const reads=[];
 let read=async()=>true;
 const host=name=>({refreshQuiet:async args=>{
  reads.push({name,args});
  assert.equal(args.userId,'actor');
  assert.equal(args.workspaceId,'workspace');
  return read(args);
 }});
 const run=new Function('env',`return (async()=>{
  const {view,sensitive,changedBoards,roleChanged,roleRecheck,state,isCurrent,
  platformSyncEditInProgress,renderBackground,syncInventory,syncProjectLeads,syncToolTraceability,syncDda,normalizeAuxiliaryApplicationAccess,onRoute}=env;
  const INVENTORY_SECTION='inventory',PROJECT_LEADS_SECTION='project-leads',TOOL_TRACEABILITY_SECTION='tool-traceability',DDA_ROUTE_SECTION='daily-department-activity';
  const userId='actor',workspaceId='workspace';
  ${routeBranch}
  return 'other route';
 })()`);
 return {reads,state,renders:()=>renders,disposed:()=>disposed,reroutes:()=>reroutes,setRead:fn=>{read=fn;},
  setCurrent:value=>{current=value;},setBlocked:value=>{blocked=value;},
  run:()=>run({view,sensitive,changedBoards,roleChanged,roleRecheck,state,
   isCurrent:()=>current,platformSyncEditInProgress:()=>blocked,
   renderBackground:()=>{renders++;},syncInventory:host('inventory'),syncProjectLeads:host('project-leads'),syncToolTraceability:host('tool-traceability'),syncDda:Object.assign(()=>{disposed++;},host('daily-department-activity')),normalizeAuxiliaryApplicationAccess:x=>x,onRoute:async()=>{reroutes++;}})};
}

for(const view of ['inventory','project-leads','tool-traceability','daily-department-activity']){
 test(view+' uses only its mounted quiet registry on authoritative refresh',async()=>{
  const f=fixture({view});f.setRead(async({canApply})=>{assert.equal(canApply(),true);return false;});
  for(let i=0;i<20;i++)assert.equal(await f.run(),true);
  assert.equal(f.renders(),0);
  assert.deepEqual(f.reads.map(r=>r.name),Array(20).fill(view));
 });
 test(view+' does not treat a board broadcast as native domain invalidation',async()=>{
  const f=fixture({view,sensitive:false});
  assert.equal(await f.run(),true);assert.equal(f.reads.length,0);assert.equal(f.renders(),0);
 });
 test(view+' preserves independent shell metadata changes',async()=>{
  const f=fixture({view,changedBoards:true});
  assert.equal(await f.run(),true);assert.equal(f.renders(),1);assert.equal(f.reads.length,1);
 });
 test(view+' skips blocked work and rejects a stale in-flight response',async()=>{
  const f=fixture({view});f.setBlocked(true);
  assert.equal(await f.run(),false);assert.equal(f.reads.length,0);
  f.setBlocked(false);
  f.setRead(async({canApply})=>{f.setCurrent(false);assert.equal(canApply(),false);return false;});
  assert.equal(await f.run(),false);assert.equal(f.reads.length,1);assert.equal(f.renders(),0);
 });
 test(view+' passes transient failure through shared backoff',async()=>{
  const f=fixture({view});const error=Object.assign(Error('timeout'),{status:503});
  f.setRead(async()=>{throw error;});await assert.rejects(f.run(),err=>err===error);
  assert.equal(f.renders(),0);
 });
}
test('unrelated routes do not invoke any registry',async()=>{
 const f=fixture({view:'board'});assert.equal(await f.run(),'other route');assert.equal(f.reads.length,0);
});

test('explicit WorkTracer revocation uses existing route denial, even when reads would be suspended',async()=>{
 const f=fixture({view:'daily-department-activity',auxiliaryAccess:false});
 assert.equal(await f.run(),false);assert.equal(f.disposed(),1);assert.equal(f.reroutes(),1);assert.equal(f.reads.length,0);
});
