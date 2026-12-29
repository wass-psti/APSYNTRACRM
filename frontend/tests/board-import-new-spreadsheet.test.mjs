import test from 'node:test';
import assert from 'node:assert/strict';
import {parseImportFile} from '../board/import/import-parse.js';
import {spreadsheetHeaderChoices,selectSpreadsheetHeader,suggestSpreadsheetTypes,
 reviewSpreadsheetBoard,createSpreadsheetBoard} from '../board/import/spreadsheet-board.js';
const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [ws,actor,bid,gid,folder]=[1,2,3,4,5].map(uid);
const auth={userId:actor,getVerifiedUser:async()=>({id:actor})};
const context={user_id:actor,workspace_id:ws,profile:{status:'active'}};
const parse=async text=>(await parseImportFile(new File([text],'sample.csv'),{rawRows:true})).sheets[0];
async function fixture(count=3){
 const raw=await parse('Report for December\nAmount,Name,Status,Email,Date\n'+
  Array.from({length:count},(_,i)=>[i+1,'Item '+(i+1),i%2?'Done':'Open','qa@example.test','2026-12-25'].join(',')).join('\n'));
 const sheet=selectSpreadsheetHeader(raw,2),types=suggestSpreadsheetTypes(sheet,1);
 return {raw,sheet,types,review:reviewSpreadsheetBoard({sheet,types,name:'QA import',workspaceId:ws})};
}
test('choose header and non-first item column, preserve source row numbers and five supported types',async()=>{
 const {raw,sheet,types,review}=await fixture();
 assert.equal(spreadsheetHeaderChoices(raw)[0].row,2);
 assert.deepEqual(sheet.omittedAbove,[1]);assert.deepEqual(sheet.rowNumbers,[3,4,5]);
 assert.deepEqual(types,['number','item','status','email','date']);
 assert.equal(review.preview.newItems,3);assert.equal(review.primaryLabel,'Name');
 assert.deepEqual(review.columns.map(c=>c.data_type),['number','status','email','date']);
 assert.deepEqual(review.columns[1].config.labels.map(l=>l.name),['Open','Done']);
});
test('reject bad last-row type and blank selected item before any create',async()=>{
 const f=await fixture();f.sheet.rows.at(-1)[0]='wrong';
 assert.throws(()=>reviewSpreadsheetBoard({sheet:f.sheet,types:f.types,name:'QA',workspaceId:ws}),/number cell/);
 f.sheet.rows.at(-1)[0]='1';f.sheet.rows.at(-1)[1]='';
 assert.throws(()=>reviewSpreadsheetBoard({sheet:f.sheet,types:f.types,name:'QA',workspaceId:ws}),/Item title/);
});
test('source labels differing only by case suggested as Text instead of destructive normalization',async()=>{
 const raw=await parse('Name,Status\nA,Done\nB,done');
 const sheet=selectSpreadsheetHeader(raw,1);
 assert.deepEqual(suggestSpreadsheetTypes(sheet,0),['item','text']);
 assert.throws(()=>reviewSpreadsheetBoard({sheet,types:['item','status'],name:'QA',workspaceId:ws}),/unambiguous labels/);
});
function service({loseCreate=false,loseBatch=false,stopAt=0,rejectCreate=[],rejectReplay=0}={}){
 let detail,writes=0,creates=0,createAttempts=0,batchAttempts=0,blocked=false;
 const receipts=new Map(),intents=new Map(),memory=new Map();
 const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 const api={context:async()=>context,allowed:async()=>true,board:async()=>structuredClone(detail),
  rpc:async(name,args)=>{
   if(name==='wm_board_ui_read')return {board_id:bid};
   if(name==='wm_spreadsheet_board_progress')return [...receipts.values()].reduce((n,r)=>n+r.created,0);
   if(name==='wm_spreadsheet_board_create_once'){
    createAttempts++;
    const reject=rejectCreate.shift();if(reject){const error=Error('Rejected creation');error.status=reject;throw error;}
    const old=intents.get(args.p_request_id);if(old){assert.deepEqual(old,args);if(rejectReplay){const error=Error('Rejected replay');error.status=rejectReplay;throw error;}return bid;}
    creates++;intents.set(args.p_request_id,structuredClone(args));
    assert.equal(args.p_folder_id,folder);assert.equal(args.p_workspace_id,ws);
    detail={board:{id:bid,name:args.p_name,description:args.p_description,status:'active',workspace_id:ws,updated_at:'2026-12-25T00:00:00Z'},
     columns:args.p_columns.map((c,i)=>({...c,id:uid(20+i),column_key:'col_'+i,system_key:null,position:i,visible:true})),
     groups:[{id:gid,title:'Main group'}],items:[],values:[]};
    if(loseCreate)throw Error('Lost creation response');return bid;
   }
   assert.equal(name,'wm_spreadsheet_board_batch_once');batchAttempts++;
   assert.ok(intents.has(args.p_request_id));
   const key=JSON.stringify(args);
   if(receipts.has(key))return receipts.get(key);
   if(stopAt&&writes===stopAt&&!blocked){blocked=true;const error=Error('Cancelled by fixture');error.status=400;throw error;}
   assert.equal(args.p_expected_updated_at,detail.board.updated_at);
   writes++;
   for(const row of args.p_payload.rows){
    const position=detail.items.length,id=uid(100+position);
    detail.items.push({id,board_id:bid,group_id:gid,title:row.title,position,archived_at:null,updated_at:detail.board.updated_at});
    for(const m of args.p_payload.mappings){
     if(m.action==='existing'&&Object.hasOwn(row.values,m.source))detail.values.push({item_id:id,column_id:m.columnId,value:row.values[m.source]});
    }
   }
   detail.board.updated_at=new Date(Date.parse(detail.board.updated_at)+1000).toISOString();
   const result={created:args.p_payload.rows.length,updated:0,skipped:0,columnsCreated:0,groupsCreated:0};
   receipts.set(key,result);
   if(loseBatch&&writes===1)throw Error('Lost batch response');return result;
  }};
 return {api,storage,memory,get detail(){return detail},get creates(){return creates},get writes(){return writes},
  get createAttempts(){return createAttempts},get batchAttempts(){return batchAttempts}};
}
test('lost creation and batch receipts replay exactly once with original intent and rows',async()=>{
 const {review}=await fixture();const f=service({loseCreate:true,loseBatch:true});
 const result=await createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});
 assert.deepEqual(result,{boardId:bid,rows:3,columns:4});
 assert.equal(f.creates,1);assert.equal(f.createAttempts,2);assert.equal(f.writes,1);assert.equal(f.batchAttempts,2);
 assert.equal(f.detail.items.length,3);assert.equal(f.memory.size,0);
});
test('partial failure recovers exact populated prefix and rejects changed source',async()=>{
 const {review}=await fixture(420);const f=service({stopAt:1});
 const run=rev=>createSpreadsheetBoard({api:f.api,auth,review:rev,folderId:folder,storage:f.storage});
 await assert.rejects(()=>run(review),/Cancelled by fixture/);
 assert.equal(f.detail.items.length,200);assert.equal(f.creates,1);assert.equal(f.memory.size,1);
 await assert.rejects(()=>run({...review,name:'wrong name'}),/prior spreadsheet/);
 const result=await run(review);
 assert.equal(result.rows,420);assert.equal(f.creates,1);assert.equal(f.writes,3);
 assert.equal(f.detail.items.length,420);assert.equal(f.detail.items.at(-1).title,'Item 420');
});
test('changed saved row blocks resumed import instead of writing duplicates',async()=>{
 const {review}=await fixture(420);const f=service({stopAt:1});
 const run=()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});
 await assert.rejects(run,/Cancelled by fixture/);
 f.detail.items[0].title='Changed';
 await assert.rejects(run,/Existing row 1 differs/);
 assert.equal(f.detail.items.length,200);assert.equal(f.writes,1);
});

test('matching manually-added prefix without receipt cannot be mistaken for committed import',async()=>{
 const {review}=await fixture(420);const f=service({stopAt:1});
 const run=()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});
 await assert.rejects(run,/Cancelled by fixture/);
 const row=review.sheet.rows[200],id=uid(1000);
 f.detail.items.push({id,board_id:bid,group_id:gid,title:row[1],position:200,archived_at:null,updated_at:f.detail.board.updated_at});
 for(const [i,column] of f.detail.columns.entries())f.detail.values.push({item_id:id,column_id:column.id,value:[201,'import_1','qa@example.test','2026-12-25'][i]});
 await assert.rejects(run,/signed import receipt/);
 assert.equal(f.writes,1);
});

test('ragged two-cell preamble is selectable but invalid; later three-column header correctly reconciles',async()=>{
 const raw=await parse('Report,December\nAmount,Name,Status\n7,First,Open\n9,Second,Done');
 assert.deepEqual(spreadsheetHeaderChoices(raw).slice(0,2).map(c=>c.row),[1,2]);
 assert.throws(()=>selectSpreadsheetHeader(raw,1),/values beyond/);
 assert.equal(selectSpreadsheetHeader(raw,2).rows.length,2);
});
test('fresh definitive 400/403/404/422 frees only its own marker and corrected review can create',async()=>{
 const {review}=await fixture();
 for(const status of [400,403,404,422]){
  const f=service({rejectCreate:[status]});const run=rev=>createSpreadsheetBoard({api:f.api,auth,review:rev,folderId:folder,storage:f.storage});
  await assert.rejects(()=>run(review),e=>e.canEditReview===true);
  assert.equal(f.memory.size,0);assert.equal(f.creates,0);
  assert.equal((await run({...review,name:'Corrected name'})).rows,3);
  assert.equal(f.creates,1);assert.equal(f.memory.size,0);
 }
});
test('ambiguous commit then rejected replay keeps original marker and bars changed review',async()=>{
 const {review}=await fixture();const f=service({loseCreate:true,rejectReplay:403});
 const run=rev=>createSpreadsheetBoard({api:f.api,auth,review:rev,folderId:folder,storage:f.storage});
 await assert.rejects(()=>run(review),e=>!e.canEditReview&&e.status===403);
 assert.equal(f.memory.size,1);assert.equal(f.creates,1);assert.equal(f.writes,0);
 await assert.rejects(()=>run({...review,name:'Changed'}),/prior spreadsheet/);
 await assert.rejects(()=>run(review),e=>!e.canEditReview&&e.status===403);
 assert.equal(f.memory.size,1);assert.equal(f.creates,1);
});
test('fresh conflict or uncertain transport failure retains marker',async()=>{
 const {review}=await fixture();
 for(const rejects of [[409],[503,400]]){
  const f=service({rejectCreate:rejects});const run=rev=>createSpreadsheetBoard({api:f.api,auth,review:rev,folderId:folder,storage:f.storage});
  await assert.rejects(()=>run(review),e=>!e.canEditReview);
  assert.equal(f.memory.size,1);assert.equal(f.creates,0);
  await assert.rejects(()=>run({...review,name:'Changed'}),/prior spreadsheet/);
  assert.equal((await run(review)).rows,3);assert.equal(f.creates,1);
 }
});
test('two tabs cannot queue a duplicate create after first tab releases Web Lock',async()=>{
 const {review}=await fixture();const f=service();let held=false,entered,release;
 const enteredPromise=new Promise(resolve=>{entered=resolve;});
 const blocked=new Promise(resolve=>{release=resolve;});
 const originalRpc=f.api.rpc;
 f.api.rpc=async(name,args)=>{if(name==='wm_spreadsheet_board_create_once'){entered();await blocked;}return originalRpc(name,args);};
 const locks={request:async(_key,options,callback)=>{
  assert.equal(options.ifAvailable,true);
  if(held)return callback(null);held=true;try{return await callback({name:_key});}finally{held=false;}
 }};
 const run=()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage,locks});
 const first=run();await enteredPromise;
 await assert.rejects(run,e=>e.canEditReview===true&&/another tab/.test(e.message));
 release();assert.equal((await first).rows,3);assert.equal(f.creates,1);assert.equal(f.writes,1);
});
test('fallback ownership check never removes another tab marker following a definitive rejection',async()=>{
 const {review}=await fixture();const f=service();const originalRpc=f.api.rpc;
 f.api.rpc=async(name,args)=>{if(name==='wm_spreadsheet_board_create_once'){
  const [key]=f.memory.keys();f.memory.set(key,JSON.stringify({sourceDigest:'other',requestId:uid(9000)}));
  const error=Error('Rejected creation');error.status=400;throw error;
 }return originalRpc(name,args);};
 await assert.rejects(()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage,locks:null}),e=>!e.canEditReview&&e.status===400);
 assert.equal(f.memory.size,1);assert.equal(JSON.parse([...f.memory.values()][0]).sourceDigest,'other');
});
