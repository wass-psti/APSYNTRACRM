import {normalizedSpreadsheetColumnConfig} from '../frontend/board/import/spreadsheet-board.js?v=cp-board-import-parity-01b-cp-board-import-parity-01d2';
/** Synthetic receipt model for browser acceptance only; no network. */
import {executeHierarchyImport} from '../frontend/board/import/monday-hierarchy-execution.js';
const uuid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const workspaceId=uuid(1),actorId=uuid(2),folderId=uuid(3),copy=structuredClone;
const digest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(x=>x.toString(16).padStart(2,'0')).join('');
const assert={equal:(a,b)=>{if(a!==b)throw Error('Synthetic revision mismatch');},deepEqual:(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Synthetic exact replay mismatch');},fail:message=>{throw Error(message);}};
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m};}
export function fixture(){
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
   if(name.endsWith('digests_v1'))return Promise.all(args.p_values.map(digest));
   if(name.endsWith('create_once_v1')){
    if(createReceipt){assert.deepEqual(args,createArgs);return copy(createReceipt);}
    createArgs=copy(args);const groups=args.p_manifest.groups.map(g=>({sourceRow:g.sourceRow,name:g.name,groupId:uuid(id++)}));
    const columns=args.p_columns.map(c=>({id:uuid(id++),name:c.name,type:c.data_type,config:normalizedSpreadsheetColumnConfig(c),systemKey:null}));
    createReceipt={contract:'wm-spreadsheet-hierarchy-create-v1',boardId:uuid(id++),requestId:args.p_request_id,manifestDigest:await digest(args.p_manifest),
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
 const run=(p,options={})=>executeHierarchyImport({api,auth,plan:p,folderId,storage:store,crypto:globalThis.crypto,
  locks:{request:async(_k,_o,fn)=>fn({name:'exclusive'})},enabled:true,...options});
 return {run,store,mutations,calls,items,values,subitems,controller,api,setFailure:k=>failKind=k,setAbort:k=>abortAt=k};
}
