import test from 'node:test';
import assert from 'node:assert/strict';
import {buildImportPlan,reviewImportSourceRows,initialImportMappings,executeBoardImport} from '../board/import/import-core.js';
import {parseImportFile} from '../board/import/import-parse.js';
import {executeBoardImportBatched} from '../board/import/import-batches.js';
import {sealImportRecovery,verifyImportRecovery,readImportRecovery} from '../board/import/import-durable.js';
import {buildImportOutcomeRows,importOutcomeCsv} from '../board/import/import-outcomes.js';

const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [bid,ws,user,g1,g2,ref,amount,note,item,phone]=Array.from({length:10},(_,i)=>uid(i+1));
const date='2026-12-25T00:00:00.000Z';
const detail={
 board:{id:bid,workspace_id:ws,name:'Parity QA',status:'active',updated_at:date},
 groups:[{id:g1,title:'Imported'},{id:g2,title:'Existing'}],
 columns:[['Reference','text',ref],['Amount','number',amount],['Note','text',note],['Phone','phone',phone]]
  .map(([name,data_type,id])=>({id,name,data_type,column_key:'col_'+name,system_key:null,config:{}})),
 items:[{id:item,board_id:bid,group_id:g2,title:'Existing name',updated_at:date,archived_at:null}],
 values:[{item_id:item,column_id:ref,value:'REF-1'},{item_id:item,column_id:amount,value:10},
  {item_id:item,column_id:note,value:'Original'},{item_id:item,column_id:phone,value:'+12025550100'}]
};
const group={action:'existing',groupId:g1};
const sheet={headers:['Name','Reference','Amount','Note'],rows:[
 ['Renamed','REF-1','','<NULL>'],['New','REF-2','7','Fresh']],rowNumbers:[2,4]};
const mappings=[{source:'Name',action:'item'},...['Reference','Amount','Note'].map((source,i)=>
 ({source,action:'existing',columnId:[ref,amount,note][i]}))];
const matches={behavior:'update',matchColumnId:ref,scope:'board'};
const plan=()=>buildImportPlan({sheet,detail,mappings,group,matches});
test('board-wide Update matches across groups, preserves blank and separates explicit clear from insert',()=>{
 const p=plan();
 assert.deepEqual(p.preview,{newItems:1,updatedItems:1,skippedItems:0,duplicateRows:1,newColumns:0,rowCount:2});
 assert.deepEqual(p.payload.rows[0],{title:'Renamed',values:{Reference:'REF-1',Note:null},expected_item_id:item,expected_item_updated_at:date});
 assert.equal(p.payload.rows[1].expected_item_id,null);
 assert.equal(p.readback.rows[0].matchedGroupId,g2);
 assert.equal(p.readback.rows[0].baselineValues.Amount,10);
 assert.deepEqual(p.readback.baselineItemIds,[item]);
 assert.deepEqual(p.readback.rows.map(row=>row.sourceRow),[2,4]);
 assert.equal(reviewImportSourceRows({sheet,detail,mappings,matches}).rejected.length,0);
 assert.equal(initialImportMappings(sheet,detail,{boardWide:true})[3].action,'existing');
 const createGroup=buildImportPlan({sheet,detail,mappings,group:{action:'create',name:'New import group'},matches});
 assert.equal(createGroup.preview.updatedItems,1);
});
test('legacy update retains group-only, unmatched-skip semantics; board-wide Skip and Add remain distinct',()=>{
 const legacy=buildImportPlan({sheet:{...sheet,rows:sheet.rows.map(r=>r.map(v=>v==='<NULL>'?'':v))},detail,mappings,group,matches:{behavior:'update',matchColumnId:ref}});
 assert.equal(legacy.preview.skippedItems,2);
 assert.equal(legacy.payload.matches.scope,undefined);
 const skip=buildImportPlan({sheet,detail,mappings,group,matches:{...matches,behavior:'skip'}});
 assert.deepEqual(skip.readback.rows.map(r=>r.outcome),['skip','create']);
 assert.equal(skip.readback.rows[0].matchedTitle,'Existing name');
 assert.equal(skip.readback.rows[0].matchedGroupId,g2);
 const add=buildImportPlan({sheet,detail,mappings,group,matches:{...matches,behavior:'add-new'}});
 assert.equal(add.preview.newItems,2);
});
test('numeric and phone matching use typed values; repeated and ambiguous keys are rejected',()=>{
 const numeric={headers:['Name','Amount'],rows:[['Next name','10.00']]};
 const mapped=[{source:'Name',action:'item'},{source:'Amount',action:'existing',columnId:amount}];
 assert.equal(buildImportPlan({sheet:numeric,detail,mappings:mapped,group,matches:{...matches,matchColumnId:amount}}).readback.rows[0].itemId,item);
 const mobile={headers:['Name','Phone'],rows:[['Next name','+12025550100']]};
 assert.equal(buildImportPlan({sheet:mobile,detail,mappings:[mapped[0],{source:'Phone',action:'existing',columnId:phone}],group,matches:{...matches,matchColumnId:phone}}).readback.rows[0].itemId,item);
 const duplicate={...detail,items:[...detail.items,{...detail.items[0],id:uid(20),group_id:g1}],values:[...detail.values,{item_id:uid(20),column_id:ref,value:'REF-1'}]};
 assert.throws(()=>buildImportPlan({sheet,detail:duplicate,mappings,group,matches}),/ambiguous duplicate keys/);
 const repeated={...sheet,rows:[sheet.rows[0],sheet.rows[0]]};
 assert.equal(reviewImportSourceRows({sheet:repeated,detail,mappings,matches}).rejected.length,1);
});
function server({failAt=0}={}){
 let current=structuredClone(detail),calls=0;
 const auth={userId:user,getVerifiedUser:async()=>({id:user})};
 const api={context:async()=>({user_id:user,workspace_id:ws,profile:{status:'active'}}),
  allowed:async()=>true,board:async()=>structuredClone(current),
  rpc:async(name,args)=>{
   if(name==='wm_board_ui_read')return {board_id:bid};
   calls++;
   if(calls===failAt){const e=new Error('atomic rejection');e.status=409;throw e;}
   assert.equal(args.p_payload.matches.scope,'board');
   const receipt={created:0,updated:0,skipped:0,columnsCreated:0,groupsCreated:0};
   for(const row of args.p_payload.rows){
    let dest=current.items.find(i=>i.id===row.expected_item_id);
    if(dest&&(args.p_payload.matches.behavior==='skip'||row.expected_unchanged===true)){receipt.skipped++;continue;}
    if(dest){receipt.updated++;dest.title=row.title;}
    else{receipt.created++;dest={id:uid(100+current.items.length),group_id:g1,board_id:bid,archived_at:null,title:row.title,updated_at:date};current.items.push(dest);}
    for(const [source,value] of Object.entries(row.values)){
     const col=current.columns.find(c=>c.name===source);
     current.values=current.values.filter(v=>v.item_id!==dest.id||v.column_id!==col.id);
     if(value!==null)current.values.push({item_id:dest.id,column_id:col.id,value});
    }
   }
   current.board.updated_at=new Date(Date.parse(current.board.updated_at)+1000).toISOString();
   return receipt;
  }};
 return {api,auth,get current(){return structuredClone(current);},get calls(){return calls;}};
}
test('signed fixture readback proves matched group is unchanged and null clear is distinct from blank',async()=>{
 const f=server();const receipt=await executeBoardImport({...f,plan:plan()});
 assert.equal(receipt.updated,1);assert.equal(receipt.created,1);assert.equal(f.calls,1);
 assert.equal(f.current.items.find(x=>x.id===item).group_id,g2);
 assert.equal(f.current.values.find(x=>x.item_id===item&&x.column_id===amount).value,10);
 assert.equal(f.current.values.some(x=>x.item_id===item&&x.column_id===note),false);
 const skip=server();await executeBoardImport({...skip,plan:buildImportPlan({sheet,detail,mappings,group,matches:{...matches,behavior:'skip'}})});
 assert.equal(skip.current.items.find(x=>x.id===item).title,'Existing name');
});
test('board-wide recovery records only row outcome metadata and cannot re-submit a verified prefix',async()=>{
 const f=server({failAt:2});let checkpoint;
 await assert.rejects(()=>executeBoardImportBatched({...f,detail,sheet,mappings,group,matches,approvedPlan:plan(),batchSize:1,onCheckpoint:c=>{checkpoint=c;}}),/atomic rejection/);
 assert.equal(checkpoint.completed,1);
 const memory=new Map(),storage={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)||null};
 const marker=await sealImportRecovery({checkpoint,fullSheet:sheet,userId:user,matches,storage});
 assert.deepEqual(marker.verifiedOutcomes,[{row:2,outcome:'update'}]);
 assert.equal(JSON.stringify(marker).includes('REF-1'),false);
 assert.equal(readImportRecovery({storage,userId:user,boardId:bid}).scope,'board');
 const remainder=await verifyImportRecovery({marker,fullSheet:sheet,worksheetIndex:0,detail:f.current,mappings,group,matches,userId:user,workspaceId:ws});
 assert.equal(remainder.plan.payload.rows.length,1);
 assert.equal(remainder.plan.payload.rows[0].title,'New');
 await assert.rejects(()=>verifyImportRecovery({marker,fullSheet:sheet,worksheetIndex:0,detail:f.current,mappings,group,matches:{...matches,scope:undefined},userId:user,workspaceId:ws}),/metadata/);
 const resumed=await executeBoardImportBatched({...f,detail:f.current,sheet:remainder.remainder,mappings,group,matches,approvedPlan:remainder.plan,batchSize:1});
 assert.equal(resumed.created,1);assert.equal(f.current.items.length,2);assert.equal(f.calls,3);
});
test('source row summary preserves sheet row numbers and distinguishes rejected, skipped and unverified',async()=>{
 const parsed=await parseImportFile(new File(['Name,Reference\nFirst,A\n\nSecond,B\n'],'fixture.csv'),{includeRowNumbers:true});
 assert.deepEqual(parsed.sheets[0].rowNumbers,[2,4]);
 const results=buildImportOutcomeRows({verified:[{row:2,outcome:'create'},{row:4,outcome:'skip'}],
  rejected:[{row:5,reason:'Invalid value'}],excluded:[6],expectedRows:[2,4,7]});
 assert.deepEqual(results.map(x=>x.status),['created','skipped','validation_error','excluded','unverified']);
 assert.match(importOutcomeCsv(results),/"5","validation_error","Invalid value"/);
 assert.throws(()=>buildImportOutcomeRows({verified:[{row:2,outcome:'create'}],excluded:[2]}),/uniquely reconciled/);
});

test('same-value Update replay is verified unchanged rather than rewriting item or cells',async()=>{
 const f=server();
 await executeBoardImport({...f,plan:plan()});
 const replay=buildImportPlan({sheet,detail:f.current,mappings,group,matches});
 assert.deepEqual(replay.preview,{newItems:0,updatedItems:0,skippedItems:2,duplicateRows:2,newColumns:0,rowCount:2});
 assert.ok(replay.payload.rows.every(row=>row.expected_unchanged===true));
 const before=f.current.items;
 const response=await executeBoardImport({...f,plan:replay});
 assert.equal(response.skipped,2);
 assert.deepEqual(f.current.items,before);
 assert.equal(buildImportOutcomeRows({verified:[{row:2,outcome:'skip',unchanged:true}]} )[0].status,'unchanged');
});
