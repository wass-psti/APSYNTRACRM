import {normalizedSpreadsheetColumnConfig} from '../board/import/spreadsheet-board.js?v=cp-board-import-parity-01b-cp-board-import-parity-01d2';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {prepareHierarchyTypedReview,hierarchyManifest,hierarchySuggestedTypes} from '../board/import/monday-hierarchy-plan.js';
import {executeHierarchyImport} from '../board/import/monday-hierarchy-execution.js';
import {buildMondayHierarchyReviewModel} from '../board/import/monday-hierarchy-review-model.js';
const uuid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
export const workspaceId=uuid(1),actorId=uuid(2),folderId=uuid(3);
export const raw={name:'Synthetic',entries:[
 {number:1,values:['Synthetic hierarchy']},{number:2,values:['First group']},
 {number:3,values:['Name','Subitems','Note','Status','Item ID (auto generated)']},
 {number:4,values:['Duplicate item','Child one','First note','Open','123']},
 {number:5,values:['Subitems','Name','Status','Date','Item ID (auto generated)']},
 {number:6,values:['','Child one','In progress','2026-12-30','099']},
 {number:7,values:['Duplicate item','','','Open','122']},
 {number:8,values:['','','Retained note','','']},
 {number:10,values:['Second group']},
 {number:11,values:['Name','Subitems','Note','Status','Item ID (auto generated)']},
 {number:12,values:['Duplicate item','','Second note','Closed','121']}
],formulaWarnings:[]};
const defaults={raw,decisions:[{row:8,action:'retain',reason:'Synthetic verified destination',mappings:[{sourceColumn:2,targetSourceId:'122',targetColumn:2}]}],
 workbookSha256:'a'.repeat(64),types:['item','skip','text','text','skip'],name:'Synthetic hierarchy',description:'',
 workspaceId,actorId,childMappings:{2:{action:'status',values:{'In progress':'working'}},3:{action:'due_date'}}};
export const plan=()=>prepareHierarchyTypedReview(defaults);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const copy=structuredClone;
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m};}
function fixture(){
 const store=storage(),mutations=[],calls=[],parentReceipts=new Map(),childReceipts=new Map(),items=[],values=[],subitems=new Map();
 let createReceipt=null,createArgs=null,revision=0,id=100;
 let failKind=null,abortAt=null; const rev=()=>new Date(Date.UTC(2027,0,1,0,0,revision)).toISOString();
 const auth={userId:actorId,getVerifiedUser:async()=>({id:actorId})};
 const api={
  context:async()=>({user_id:actorId,workspace_id:workspaceId,profile:{status:'active'}}),
  board:async(board)=>({board:{id:board,workspace_id:workspaceId,name:createArgs.p_name,description:createArgs.p_description,status:'active',updated_at:rev()},
   groups:createReceipt.groups.map((g,i)=>({id:g.groupId,title:g.name,position:i})),
   columns:createReceipt.columns.map((c,i)=>({id:c.id,name:c.name,data_type:c.type,config:c.config,system_key:c.systemKey,position:i,visible:true,required:false})),items:copy(items),values:copy(values)}),
  rpc:async(name,args)=>{
   calls.push([name,copy(args)]);
   if(name.endsWith('digests_v1'))return args.p_values.map(digest);
   if(name.endsWith('create_once_v1')){
    if(createReceipt){assert.deepEqual(args,createArgs);return copy(createReceipt);}
    createArgs=copy(args);const groups=args.p_manifest.groups.map(g=>({sourceRow:g.sourceRow,name:g.name,groupId:uuid(id++)}));
    const columns=args.p_columns.map(c=>({id:uuid(id++),name:c.name,type:c.data_type,config:normalizedSpreadsheetColumnConfig(c),systemKey:null}));
    createReceipt={contract:'wm-spreadsheet-hierarchy-create-v1',boardId:uuid(id++),requestId:args.p_request_id,manifestDigest:digest(args.p_manifest),
      groups,columns,mappings:args.p_manifest.mappings.map(m=>m.action==='item'?m:{source:m.source,action:'existing',columnId:columns.find(c=>c.name===m.columnName).id}),
      parentCount:args.p_manifest.groups.reduce((n,g)=>n+g.parents.length,0),childCount:args.p_manifest.groups.reduce((n,g)=>n+g.parents.reduce((k,p)=>k+p.children.length,0),0),updatedAt:rev()};
    mutations.push('create');
    if(failKind==='create'){failKind=null;throw Error('Lost create acknowledgement');}
    return copy(createReceipt);
   }
   if(name.endsWith('hierarchy_progress_v1'))return {...createReceipt,contract:'wm-spreadsheet-hierarchy-progress-v1',parents:[...parentReceipts.values()].flatMap(x=>x.receipt.hierarchyRows),children:[...childReceipts.values()].flatMap(x=>x.receipt.children.map(c=>({sourceRow:c.sourceRow,sourceId:c.sourceId,subitemId:c.subitemId,parentId:c.parentId})))};
   if(name.endsWith('parent_batch_once_v1')){
    const start=args.p_payload.attachmentRowStart,existing=parentReceipts.get(start);
    if(existing){assert.deepEqual(args,existing.args);return copy(existing.receipt);}
    assert.equal(args.p_expected_updated_at,rev()); const groupId=args.p_payload.group.groupId;
    const receipts=args.p_payload.rows.map((r,i)=>{
     const itemId=uuid(id++);items.push({id:itemId,group_id:groupId,title:r.title,position:items.filter(x=>x.group_id===groupId).length,archived_at:null});
     for(const [source,value] of Object.entries(r.values))values.push({item_id:itemId,column_id:createReceipt.mappings.find(m=>m.source===source).columnId,value});
     return {...args.p_sources[i],ordinal:start+i,itemId,groupId};
    });
    const receipt={created:receipts.length,createdItemIds:receipts.map(x=>x.itemId),attachmentRowStart:start,hierarchyRows:receipts};
    parentReceipts.set(start,{args:copy(args),receipt});revision++;mutations.push('parent');
    if(abortAt==='parent'){abortAt=null;controller.abort();}
    if(failKind==='parent'){failKind=null;throw Error('Lost parent acknowledgement');}
    return copy(receipt);
   }
   if(name.endsWith('subitems_once_v1')){
    const existing=childReceipts.get(args.p_parent_source_id);
    if(existing){assert.deepEqual(args,existing.args);return copy(existing.receipt);}
    assert.equal(args.p_expected_updated_at,rev());
    const children=args.p_children.map(c=>({sourceRow:c.sourceRow,sourceId:c.sourceId,subitemId:uuid(id++),parentId:args.p_parent_id}));
    subitems.set(args.p_parent_id,children.map((c,i)=>({id:c.subitemId,parent_id:args.p_parent_id,...args.p_children[i].patch,archived_at:null})));
    const receipt={contract:'wm-spreadsheet-hierarchy-children-v1',boardId:args.p_board_id,requestId:args.p_request_id,parentId:args.p_parent_id,children};
    childReceipts.set(args.p_parent_source_id,{args:copy(args),receipt});revision++;mutations.push('child');
    if(failKind==='child'){failKind=null;throw Error('Lost child acknowledgement');}
    return copy(receipt);
   }
   if(name==='wm_board_subitems_read_v2')return {board_id:args.p_board_id,parent_id:args.p_parent_id,items:copy(subitems.get(args.p_parent_id)||[])};
   assert.fail('Unexpected RPC '+name);
  }
 };
 const controller=new AbortController();
 const run=(p=plan(),options={})=>executeHierarchyImport({api,auth,plan:p,folderId,storage:store,crypto:webcrypto,
  locks:{request:async(_k,_o,fn)=>fn({name:'exclusive'})},enabled:true,...options});
 return {run,store,mutations,calls,items,values,subitems,controller,api,setFailure:k=>failKind=k,setAbort:k=>abortAt=k};
}
test('physical rows, zero-leading source ID and duplicate names preserved; retained exact typed value',()=>{
 const p=plan();assert.equal(p.sourceRowCount,11);assert.deepEqual(p.parents.map(r=>[r.sourceRow,r.sourceId,r.ordinal]),[[4,'123',0],[7,'122',1],[12,'121',2]]);
 assert.deepEqual(p.children.map(c=>[c.sourceRow,c.sourceId,c.parentSourceId]),[[6,'099','123']]);
 assert.deepEqual(p.groups.map(g=>g.sourceRow),[2,10]);assert.deepEqual(p.structuralRows,[1,3,5,11]);
 assert.equal(p.review.decisions[0].mappings[0].reviewedValue,'Retained note');
 assert.equal(p.parents[1].payload.values.Note,'Retained note');assert.equal(p.children[0].patch.status,'working');
 assert.equal(p.children[0].patch.due_date,'2026-12-30');
});
test('unresolved row, unsupported child, skipped parent and retained-to-skipped all block',()=>{
 assert.throws(()=>prepareHierarchyTypedReview({...defaults,decisions:[]}),/Resolve all/);
 assert.throws(()=>prepareHierarchyTypedReview({...defaults,childMappings:{}}),/Review subitem/);
 assert.throws(()=>prepareHierarchyTypedReview({...defaults,types:['item','skip','skip','text','skip']}),/Explain exclusion/);
 assert.throws(()=>prepareHierarchyTypedReview({...defaults,types:['item','skip','skip','text','skip'],parentExclusions:{2:'Explicit exclusion'}}),/Retained row/);
 const p=prepareHierarchyTypedReview({...defaults,decisions:[{row:8,action:'exclude',reason:'Explicit review'}],childMappings:{2:{action:'exclude',reason:'Unsupported source label'},3:{action:'exclude',reason:'Not a native date'}}});
 assert.equal(p.children[0].patch.title,'Child one');assert.equal(p.children[0].patch.status,undefined);assert.equal(p.review.decisions[0].action,'exclude');
});
test('signed digest read shape and no write; unique payload identities',async()=>{
 const p=plan();let calls=0;const m=await hierarchyManifest(p,{rpc:async (name,args)=>{assert.match(name,/digests_v1$/);calls++;return args.p_values.map(digest);},crypto:webcrypto});
 assert.equal(calls,1);assert.equal(m.groups[0].parents[0].payloadDigest,digest(p.parents[0].payload));assert.equal(m.groups[0].parents[0].children[0].payloadDigest,digest(p.children[0].patch));
 assert.equal(m.review.decisions[0].mappings[0].reviewedKey,'Note');
});
test('one create, bounded groups and child; actual readback checks exact duplicate-title UUIDs',async()=>{
 const f=fixture();const r=await f.run();
 assert.deepEqual([r.groups,r.rows,r.subitems],[2,3,1]);assert.deepEqual(f.mutations,['create','parent','parent','child']);
 assert.equal(new Set(f.items.map(x=>x.id)).size,3);assert.equal(f.store.m.size,0);
});
for(const kind of ['create','parent','child'])test('lost '+kind+' acknowledgement resumes exact intent without duplicate writes',async()=>{
 const f=fixture();f.setFailure(kind);await assert.rejects(f.run(),/Lost/);assert.equal(f.store.m.size,1);
 const saved=[...f.store.m.values()][0];assert.ok(!saved.includes('Retained note')&&!saved.includes('Duplicate item'));
 await assert.rejects(f.run({...plan(),workbookSha256:'b'.repeat(64)}),/unresolved import/);
 await f.run();assert.deepEqual(f.mutations,['create','parent','parent','child']);assert.equal(f.store.m.size,0);
});
test('precommit cancel and disabled entry never write or create marker',async()=>{
 const f=fixture(),controller=new AbortController();controller.abort();
 await assert.rejects(f.run(plan(),{signal:controller.signal}),{name:'AbortError'});await assert.rejects(f.run(plan(),{enabled:false}),/not released/);
 assert.equal(f.calls.length,0);assert.equal(f.store.m.size,0);assert.deepEqual(f.mutations,[]);
});
test('in-flight pause preserves exact pending revision and resumes no duplicate rows',async()=>{
 const f=fixture();f.setAbort('parent');await assert.rejects(f.run(plan(),{signal:f.controller.signal}),{name:'AbortError'});
 assert.deepEqual(f.mutations,['create','parent']);assert.match([...f.store.m.values()][0],/"kind":"parent"/);
 await f.run();assert.deepEqual(f.mutations,['create','parent','parent','child']);
});
test('newer ordinary edits stop resume before any further write',async()=>{
 const f=fixture();f.setFailure('parent');await assert.rejects(f.run(),/Lost/);f.values[0].value='newer ordinary value';
 await assert.rejects(f.run(),/authoritative parent cell differs/);assert.deepEqual(f.mutations,['create','parent']);
 assert.equal(f.store.m.size,1);
});
test('exclusive lock denial does not create an intent',async()=>{
 const f=fixture();await assert.rejects(f.run(plan(),{locks:{request:async(_k,_o,fn)=>fn(null)}}),/another tab/);
 assert.deepEqual(f.mutations,[]);assert.equal(f.store.m.size,0);
});
test('suggestions cannot map hierarchy metadata to physical columns',()=>{
 const types=hierarchySuggestedTypes(buildMondayHierarchyReviewModel(raw,{decisions:defaults.decisions}));
 assert.equal(types[0],'item');assert.equal(types[1],'skip');assert.equal(types[4],'skip');
});

test('a definitive fresh create rejection clears only its own recovery marker',async()=>{
 const f=fixture(),rpc=f.api.rpc;f.api.rpc=async(name,args)=>{if(name.endsWith('create_once_v1'))throw Object.assign(Error('Invalid folder'),{status:400});return rpc(name,args);};
 await assert.rejects(f.run(),error=>error.canEditReview===true&&error.message==='Invalid folder');
 assert.equal(f.store.m.size,0);assert.deepEqual(f.mutations,[]);
});
test('unfinished flat recovery stops hierarchy before digest or write',async()=>{
 const f=fixture();f.store.setItem('apsyntra:spreadsheet-board:'+actorId+':'+workspaceId,'prior marker');
 await assert.rejects(f.run(),/unfinished flat/);assert.equal(f.calls.length,0);assert.deepEqual(f.mutations,[]);
});
