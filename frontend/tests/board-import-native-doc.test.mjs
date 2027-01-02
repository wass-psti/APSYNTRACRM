import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewAuthorSuppliedDoc} from '../board/import/spreadsheet-doc-review.ts';
import {reviewSpreadsheetBoard,createSpreadsheetBoard} from '../board/import/spreadsheet-board.js';
import {parseImportFile} from '../board/import/import-parse.js';
import {selectSpreadsheetHeader} from '../board/import/spreadsheet-board.js';

const uid=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [workspaceId,actor,boardId,groupId,folderId]=[1,2,3,4,5].map(uid);
const auth={userId:actor,getVerifiedUser:async()=>({id:actor})};
const context={user_id:actor,workspace_id:workspaceId,profile:{status:'active'}};
const native={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Native bold',marks:[{type:'bold'}]}]}]};
const config={validation:{required:false,rules:[]}},number={unit:{symbol:'',position:'right'},decimals:'auto',thousands:true,separator:'comma_period',function:'sum',...config};
const choices={Report:{mode:'literal',title:'Report'},Notes:{mode:'native-json',title:'Notes'}};
function review({mixed=false,docChoices=choices,sheet}={}){
 sheet??={headers:['Name','Report','Notes',...(mixed?['Cost','Total']:[])],
  rows:[['Same','First\n\nline',JSON.stringify(native),...(mixed?['6','900']:[])],['Same','Second','',...(mixed?['7','900']:[])]],
  rowNumbers:[2,3],formulaWarnings:[]};
 return reviewSpreadsheetBoard({sheet,types:['item','doc','doc',...(mixed?['number','formula']:[])],name:'Doc import',workspaceId,stagedDocReview:true,docChoices,docReviewer:reviewAuthorSuppliedDoc,
  ...(mixed?{stagedFormulaReview:true,formulaExpressions:{Total:'{Cost}*2'},formulaResultsConfirmed:true}:{})});
}
function fixture({loseDoc=false,stopDoc=false,swapBeforeDocs=false}={}){
 let detail,createCount=0,batchCount=0,docWrites=0,attempts=0,stopped=false,request;
 const documents=new Map(),memory=new Map(),docAttempts=[],receipts=[];
 const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 const api={context:async()=>context,allowed:async()=>true,board:async()=>structuredClone(detail),
  async rpc(name,args){
   if(name==='wm_board_ui_read')return {board_id:boardId};
   if(name==='wm_spreadsheet_board_progress')return receipts.length;
   if(name==='wm_spreadsheet_attachment_rows_v1')return {contract:'wm-spreadsheet-attachment-rows-v1',boardId:args.p_board_id,requestId:args.p_request_id,rows:structuredClone(receipts)};
   if(name==='wm_spreadsheet_formula_board_create_once'){
    if(request){assert.deepEqual(args,request);return boardId;}
    createCount++;request=structuredClone(args);
    detail={board:{id:boardId,name:args.p_name,description:args.p_description,status:'active',workspace_id:workspaceId,updated_at:'2026-12-25T00:00:00Z'},
      columns:args.p_columns.map((c,i)=>({...c,config:c.data_type==='number'?number:config,id:uid(20+i),column_key:'col_'+i,visible:true,system_key:null,position:i})),
      groups:[{id:groupId,title:'Main group'}],items:[],values:[]};
    for(const spec of args.p_formulas){
     const target=detail.columns[spec.position],refs={};
     const formula=spec.parts.map(part=>{if(typeof part==='string')return part;const ref=detail.columns[part.position];refs[ref.id]=ref.name;return '{'+ref.id+'}';}).join('');
     target.config={...number,formula,refs};
    }
    return boardId;
   }
   if(name==='wm_spreadsheet_board_batch_once'){
    batchCount++;
    assert.equal(args.p_payload.attachmentRowStart,receipts.length);
    const createdIds=[];
    for(const row of args.p_payload.rows){
     const position=detail.items.length,id=uid(100+position);
     detail.items.push({id,board_id:boardId,group_id:groupId,title:row.title,position,archived_at:null,updated_at:detail.board.updated_at});
     receipts.push({ordinal:position,itemId:id});createdIds.push(id);
     for(const mapping of args.p_payload.mappings)if(mapping.action==='existing'&&Object.hasOwn(row.values,mapping.source)){
      assert.notEqual(mapping.type,'doc');assert.notEqual(mapping.type,'formula');
      detail.values.push({item_id:id,column_id:mapping.columnId,value:row.values[mapping.source]});
     }
    }
    detail.board.updated_at=new Date(Date.parse(detail.board.updated_at)+1000).toISOString();
    if(swapBeforeDocs)[detail.items[0].position,detail.items[1].position]=[1,0];
    return {created:args.p_payload.rows.length,updated:0,skipped:0,columnsCreated:0,groupsCreated:0,attachmentRowStart:args.p_payload.attachmentRowStart,createdItemIds:createdIds};
   }
   if(name==='wm_board_doc_read_v1'){
    const key=args.p_item_id+':'+args.p_column_id;
    return {boardId:args.p_board_id,itemId:args.p_item_id,columnId:args.p_column_id,canEdit:true,doc:structuredClone(documents.get(key)??null)};
   }
   if(name==='wm_board_doc_save_v1'){
    attempts++;docAttempts.push(structuredClone(args));
    if(stopDoc&&attempts===2&&!stopped){stopped=true;throw Error('Interrupted Doc transport');}
    const key=args.p_item_id+':'+args.p_column_id;assert.equal(args.p_revision,0);
    assert.equal(documents.has(key),false);assert.deepEqual(args.p_images,{});
    const value={id:args.p_doc_id,title:args.p_title,content:args.p_content,images:{},revision:1,updatedAt:'2027-01-02T00:00:00Z'};
    documents.set(key,value);docWrites++;
    detail.values.push({item_id:args.p_item_id,column_id:args.p_column_id,value:{doc:args.p_doc_id,title:args.p_title}});
    if(loseDoc&&docWrites===1)throw Error('Lost Doc response after commit');
    return {docId:value.id,title:value.title,revision:1,updatedAt:value.updatedAt};
   }
   throw Error('Unexpected fixture operation '+name);
  }};
 return {api,storage,memory,documents,docAttempts,get detail(){return detail},get request(){return request},get createCount(){return createCount},get batchCount(){return batchCount},get docWrites(){return docWrites}};
}
const run=(f,r)=>createSpreadsheetBoard({api:f.api,auth,review:r,folderId,storage:f.storage,docCreationEnabled:true,formulaCreationEnabled:true,docReviewer:reviewAuthorSuppliedDoc});

test('actual new-board review chooses native Doc source, exact tree, duplicate row names and blank cells',()=>{
 const result=review();
 assert.deepEqual(result.columns.map(c=>[c.name,c.data_type,c.config]),[['Report','doc',{}],['Notes','doc',{}]]);
 assert.equal(result.docReview.cells.length,3);
 assert.deepEqual(result.docReview.cells.map(x=>[x.rowIndex,x.sourceIndex,x.title]),[[0,1,'Report'],[1,1,'Report'],[0,2,'Notes']]);
 assert.deepEqual(result.docReview.cells[2].content,reviewAuthorSuppliedDoc({mode:'native-json',title:'Notes',source:JSON.stringify(native)}).content);
 assert.equal(result.docReview.previews[0].text,'First\n\nline');
});

test('ordinary native Doc-only import uses typed creator and exact Doc readback after lost response once',async()=>{
 const r=review(),f=fixture({loseDoc:true});
 const result=await run(f,r);
 assert.deepEqual(result,{boardId,rows:2,columns:2,docs:3});
 assert.deepEqual(f.request.p_formulas,[]);assert.equal(f.createCount,1);assert.equal(f.batchCount,1);assert.equal(f.docWrites,3);
 assert.equal(f.documents.size,3);assert.equal(new Set([...f.documents.values()].map(d=>d.id)).size,3);
 assert.equal(f.detail.values.length,3);assert.ok(f.detail.values.every(v=>typeof v.value.doc==='string'));
 assert.equal(f.memory.size,0);
});

test('mixed native Formula and Doc persists exact native docs and scalar-only input rows',async()=>{
 const r=review({mixed:true}),f=fixture();
 const result=await run(f,r);
 assert.equal(result.docs,3);assert.equal(f.createCount,1);assert.equal(f.batchCount,1);
 const cost=f.detail.columns.find(c=>c.name==='Cost'),formula=f.detail.columns.find(c=>c.name==='Total');
 assert.equal(formula.config.formula,'{'+cost.id+'}*2');
 assert.deepEqual(f.detail.values.filter(v=>v.column_id===cost.id).map(v=>v.value),[6,7]);
 assert.equal(f.detail.values.filter(v=>v.column_id===formula.id).length,0);
});

test('interrupted Doc import resumes exact target and identity without new Board, row or duplicate native Doc',async()=>{
 const r=review(),f=fixture({stopDoc:true});
 await assert.rejects(()=>run(f,r),/Interrupted Doc transport/);
 assert.equal(f.docWrites,1);assert.equal(f.createCount,1);assert.equal(f.batchCount,1);
 const marker=JSON.parse([...f.memory.values()][0]);
 assert.equal(marker.docJournal.completed,1);assert.equal(marker.docJournal.binding.itemIds.length,2);
 assert.doesNotMatch(JSON.stringify(marker),/First|Native bold/);
 assert.equal((await run(f,r)).docs,3);
 assert.equal(f.docAttempts[1].p_doc_id,f.docAttempts[2].p_doc_id);
 assert.equal(f.docWrites,3);assert.equal(f.createCount,1);assert.equal(f.batchCount,1);assert.equal(f.memory.size,0);
});

test('ordinary independent edit of a recovered native Doc is not overwritten',async()=>{
 const r=review(),f=fixture({stopDoc:true});
 await assert.rejects(()=>run(f,r),/Interrupted Doc transport/);
 const existing=[...f.documents.values()][0];existing.revision=2;existing.content=reviewAuthorSuppliedDoc({mode:'literal',title:existing.title,source:'Later edit'}).content;
 await assert.rejects(()=>run(f,r),/changed independently/);
 assert.equal(f.docWrites,1);assert.equal(existing.revision,2);assert.equal(f.memory.size,1);
});

test('ordinary swapped duplicate-title row identities cannot be used to resume',async()=>{
 const r=review(),f=fixture({stopDoc:true});
 await assert.rejects(()=>run(f,r),/Interrupted Doc transport/);
 [f.detail.items[0].position,f.detail.items[1].position]=[1,0];
 await assert.rejects(()=>run(f,r),/identified import row receipt differs/);
 assert.equal(f.docWrites,1);assert.equal(f.memory.size,1);
});

test('literal Doc source parsed through actual CSV entry remains exact, including leading zeros and URL text',async()=>{
 const raw=(await parseImportFile(new File(['Name,Report,Notes\n0007,00123,https://example.invalid/'], 'doc.csv'),{rawRows:true})).sheets[0];
 const sheet=selectSpreadsheetHeader(raw,1);
 const r=review({sheet,docChoices:{Report:{mode:'literal',title:'Report'},Notes:{mode:'literal',title:'Notes'}}});
 assert.equal(r.docReview.previews[0].text,'00123');
 assert.equal(r.docReview.previews[1].text,'https://example.invalid/');
 const f=fixture();await run(f,r);
 assert.equal(f.detail.items[0].title,'0007');assert.equal(f.docWrites,2);
});

test('authoritative row receipt rejects swapped duplicate rows before the initial Doc target journal',async()=>{
 const r=review(),f=fixture({swapBeforeDocs:true});
 await assert.rejects(()=>run(f,r),/identified import row receipt differs/);
 assert.equal(f.docWrites,0);assert.equal(f.memory.size,1);assert.equal(f.createCount,1);assert.equal(f.batchCount,1);
});
