import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {valueAsType} from '../board/import/import-core.js';
import {parseImportFile} from '../board/import/import-parse.js';
import {SUPPORTED_COLUMN_TYPE_IDS} from '../board/columns/column-catalog.js';
import {evaluateFormula,parseFormula,showFormula} from '../board/columns/formula.js';
import {spreadsheetHeaderChoices,selectSpreadsheetHeader,suggestSpreadsheetTypes,
 reviewSpreadsheetBoard,createSpreadsheetBoard,spreadsheetBoardTypes} from '../board/import/spreadsheet-board.js';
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
function normalizeConfigFixture(c){
 const validation={required:false,rules:[]};
 if(c.data_type==='formula'||c.data_type==='number')return {...(c.data_type==='formula'?{formula:c.config.formula,refs:c.config.refs}:{}),unit:{symbol:'',position:'right'},decimals:'auto',thousands:true,separator:'comma_period',function:'sum',validation};
 if(c.data_type==='date')return {include_time:c.config.include_time===true,first_day:'sunday',validation};
 if(c.data_type==='status')return {labels:c.config.labels.map((l,position)=>({...l,position})),default_label_id:c.config.labels[0].id,validation};
 if(c.data_type==='dropdown')return {...c.config,validation};
 if(c.data_type==='people')return {max:c.config.max??null,validation};
 if(c.data_type==='timeline')return {show_as_milestone:false,include_weekends:true,deadline:false,duration_column_id:null,reminder_days:null,validation};
 return {validation};
}
function service({loseCreate=false,loseBatch=false,stopAt=0,rejectCreate=[],rejectReplay=0}={}){
 let detail,writes=0,creates=0,createAttempts=0,batchAttempts=0,blocked=false;
 const receipts=new Map(),intents=new Map(),memory=new Map();
 const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 const api={context:async()=>context,allowed:async()=>true,board:async()=>structuredClone(detail),
  rpc:async(name,args)=>{
   if(name==='apsyntra_teams_v2')return {contract:'apsyntra-teams-v2',actorId:actor,workspaceId:ws,people:[{id:actor,name:'Person One'}]};
   if(name==='wm_board_ui_read')return {board_id:bid};
   if(name==='wm_spreadsheet_board_progress')return [...receipts.values()].reduce((n,r)=>n+r.created,0);
   if(name==='wm_spreadsheet_board_create_once'||name==='wm_spreadsheet_formula_board_create_once'){
    createAttempts++;
    const reject=rejectCreate.shift();if(reject){const error=Error('Rejected creation');error.status=reject;throw error;}
    const old=intents.get(args.p_request_id);if(old){if(JSON.stringify(old)!==JSON.stringify(args)){const error=Error('Original intent digest differs');error.status=409;throw error;}if(rejectReplay){const error=Error('Rejected replay');error.status=rejectReplay;throw error;}return bid;}
    creates++;intents.set(args.p_request_id,structuredClone(args));
    assert.equal(args.p_folder_id,folder);assert.equal(args.p_workspace_id,ws);
    detail={board:{id:bid,name:args.p_name,description:args.p_description,status:'active',workspace_id:ws,updated_at:'2026-12-25T00:00:00Z'},
     columns:args.p_columns.map((c,i)=>({...c,config:normalizeConfigFixture(c),id:uid(20+i),column_key:'col_'+i,system_key:null,position:i,visible:true})),
     groups:[{id:gid,title:'Main group'}],items:[],values:[]};
    if(name==='wm_spreadsheet_formula_board_create_once'){
     for(const spec of args.p_formulas){
      const target=detail.columns[spec.position],refs={};
      assert.equal(target.data_type,'formula');assert.deepEqual(args.p_columns[spec.position].config,{});
      const formula=spec.parts.map(part=>{
       if(typeof part==='string')return part;
       if(part.record)return '{record}';
       const ref=detail.columns[part.position];refs[ref.id]=ref.name;
       return '{'+ref.id+(part.suffix?'#'+part.suffix:'')+'}';
      }).join('');
      target.config=normalizeConfigFixture({...target,config:{formula,refs}});
     }
    }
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
     if(m.action==='existing'&&Object.hasOwn(row.values,m.source))detail.values.push({item_id:id,column_id:m.columnId,value:typeof row.values[m.source]==="object"&&row.values[m.source]?.start?{end:row.values[m.source].end,start:row.values[m.source].start}:row.values[m.source]});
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


const coreTypeSheet=()=>({headers:['Name','Text','Description','Amount','Status','Email','Date','Checked','Link','Timeline'],
 rows:[['First','note alpha','Line 1\nLine 2','1234.50','Open','QA@EXAMPLE.TEST','2026-12-31T15:45:00Z','yes','https://example.test/a','2026-12-01..2026-12-31'],
 ['Second','note beta','a'.repeat(1500),'0.1','import_1','SECOND@EXAMPLE.TEST','2027-01-01','false','http://example.test/b','2027-01-01..2027-01-05']],
 rowNumbers:[2,3],worksheet:'Typed source',formulaWarnings:[],omittedRows:[]});
const coreTypes=['item','text','long_text','number','status','email','date','checkbox','url','timeline'];
test('all nine native core types review, normalize and persist exact values after duplicate transport retries',async()=>{
 const sheet=coreTypeSheet();
 assert.equal(spreadsheetBoardTypes.length,11);
 const suggested=suggestSpreadsheetTypes(sheet,0);
 assert.deepEqual(suggested.slice(2),coreTypes.slice(2));
 assert.throws(()=>reviewSpreadsheetBoard({sheet,types:coreTypes,name:'Nine types',workspaceId:ws}),/Select Date only or Date and time explicitly/);
 const review=reviewSpreadsheetBoard({sheet,types:coreTypes,name:'Nine types',workspaceId:ws,dateModes:{6:'date-time'}});
 const f=service({loseCreate:true,loseBatch:true});
 const result=await createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});
 assert.deepEqual(result,{boardId:bid,rows:2,columns:9});
 assert.deepEqual(review.columns.map(c=>c.data_type),coreTypes.slice(1));
 assert.equal(review.columns[5].config.include_time,true);
 assert.ok(f.detail.columns.every(c=>c.config.validation.required===false&&c.config.validation.rules.length===0));
 assert.deepEqual(f.detail.columns[8].config,{show_as_milestone:false,include_weekends:true,deadline:false,duration_column_id:null,reminder_days:null,validation:{required:false,rules:[]}});
 const values=f.detail.values.slice(0,9).map(v=>v.value);
 const ids=review.columns[3].config.labels.map(l=>l.id);
 assert.notEqual(ids[0],ids[1]);assert.ok(!ids.includes('import_1'));
 assert.deepEqual(values,['note alpha','Line 1\nLine 2',1234.5,ids[0],'qa@example.test','2026-12-31T15:45',true,'https://example.test/a',{end:'2026-12-31',start:'2026-12-01'}]);
 assert.deepEqual(f.detail.values.slice(9).map(v=>v.value),['note beta','a'.repeat(1500),0.1,ids[1],'second@example.test','2027-01-01',false,'http://example.test/b',{end:'2027-01-05',start:'2027-01-01'}]);
 assert.equal(f.creates,1);assert.equal(f.writes,1);assert.equal(f.createAttempts,2);assert.equal(f.batchAttempts,2);
});
test('unsafe integer and rounded decimal are rejected; ordinary numeric money and exact fractional values remain valid',()=>{
 for(const v of ['9007199254740993','9007199254740992','0.123456789012345678','9007199254740991.5','-0.'+'0'.repeat(350)+'1']){
  assert.throws(()=>valueAsType(v,'number'),/cannot be represented exactly/);
 }
 for(const [input,expected] of [['9007199254740991',9007199254740991],['$1,234.50',1234.5],['0.1',0.1],['(50.25)',-50.25],['0.0000001',1e-7],['0002.000',2]])
  assert.equal(valueAsType(input,'number'),expected);
 const sheet={headers:['Name','Amount'],rows:[['First','9007199254740993']],rowNumbers:[2],formulaWarnings:[]};
 assert.deepEqual(suggestSpreadsheetTypes(sheet,0),['item','text']);
 assert.throws(()=>reviewSpreadsheetBoard({sheet,types:['item','number'],name:'QA',workspaceId:ws}),/Choose Text/);
 assert.doesNotThrow(()=>reviewSpreadsheetBoard({sheet,types:['item','text'],name:'QA',workspaceId:ws}));
});
test('Date-only preserves historical calendar and explicit Date+time rejects minute-loss and offset ambiguity',()=>{
 assert.equal(valueAsType('2026-12-31T15:45:00Z','date',{include_time:true}),'2026-12-31T15:45');
 assert.equal(valueAsType('2026-12-31 15:45:00 UTC','date',{include_time:true}),'2026-12-31T15:45');
 assert.equal(valueAsType('2026-12-31T15:45','date',{include_time:true}),'2026-12-31T15:45');
 assert.equal(valueAsType('2026-12-31','date',{include_time:true}),'2026-12-31');
 assert.equal(valueAsType('2026-12-31T15:45:59Z','date'),'2026-12-31');
 for(const bad of ['2026-12-31T15:45:59Z','2026-12-31T15:45:00.123Z','2026-12-31T15:45:00+08:00','2026-12-31T25:00:00Z'])
  assert.throws(()=>valueAsType(bad,'date',{include_time:true}),/Date and time/);
 const sheet=coreTypeSheet();
 const review=reviewSpreadsheetBoard({sheet,types:coreTypes,name:'Date only',workspaceId:ws,dateModes:{6:'date-only'}});
 assert.equal(review.columns[5].config.include_time,undefined);
});
test('Status allows 50 labels, rejects 51 and case collisions, and empty configured Status preserves blanks',async()=>{
 const sheet=count=>({headers:['Name','Status'],rows:Array.from({length:count},(_,i)=>['Row '+i,'Label '+i]),formulaWarnings:[]});
 assert.equal(reviewSpreadsheetBoard({sheet:sheet(50),types:['item','status'],name:'Fifty',workspaceId:ws}).columns[0].config.labels.length,50);
 assert.throws(()=>reviewSpreadsheetBoard({sheet:sheet(51),types:['item','status'],name:'QA',workspaceId:ws}),/50 unambiguous/);
 const empty={headers:['Name','Status'],rows:[['A','']],rowNumbers:[2],formulaWarnings:[]};
 const review=reviewSpreadsheetBoard({sheet:empty,types:['item','status'],name:'Blank',workspaceId:ws});
 assert.equal(review.columns[0].config.labels[0].name,'Default Label');
 const f=service();await createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});assert.deepEqual(f.detail.values,[]);
});
test('Checkbox markers, long text, Link and Timeline suggestions preserve typed source; invalid choices reject',()=>{
 const sheet={headers:['Name','Flag'],rows:[['A','v'],['B','']],formulaWarnings:[]};
 assert.deepEqual(suggestSpreadsheetTypes(sheet,0),['item','checkbox']);
 for(const [type,value] of [['checkbox','maybe'],['url','ftp://example.test'],['timeline','2027-01-02..2027-01-01'],['long_text','x'.repeat(5001)]]){
  const s={headers:['Name','Value'],rows:[['A',value]],formulaWarnings:[]};
  assert.throws(()=>reviewSpreadsheetBoard({sheet:s,types:['item',type],name:'QA',workspaceId:ws}));
 }
});


test('recovery detects swapped columns and extra unused Status label on empty Board before first batch',async()=>{
 const {review}=await fixture();for(const mutation of ['position','labels','number','date','validation']){
  const f=service();const original=f.api.rpc;
  f.api.rpc=async(name,args)=>{
   const result=await original(name,args);
   if(name==='wm_spreadsheet_board_create_once'){
    const columns=f.detail.columns;
    if(mutation==='position')[columns[0].position,columns[1].position]=[columns[1].position,columns[0].position];
    if(mutation==='labels')columns[1].config.labels.push({id:'extra',name:'Unused',color:'#000000',active:true,description:'',position:2});
    if(mutation==='number')columns[0].config.decimals='2';
    if(mutation==='date')columns[3].config.first_day='monday';
    if(mutation==='validation')columns[0].config.validation.required=true;
   }
   return result;
  };
  await assert.rejects(()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage}),/column order or configuration differs/);
  assert.equal(f.writes,0);assert.equal(f.creates,1);assert.equal(f.memory.size,1);
 }
});
test('partial prefix cannot resume if unused options or normalized default change',async()=>{
 const {review}=await fixture(420);const f=service({stopAt:1});
 const run=()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});
 await assert.rejects(run,/Cancelled by fixture/);
 f.detail.columns[1].config.default_label_id='import_2';
 await assert.rejects(run,/column order or configuration differs/);
 assert.equal(f.writes,1);assert.equal(f.detail.items.length,200);
 f.detail.columns[1].config.default_label_id='import_1';
 assert.equal((await run()).rows,420);
 assert.equal(f.creates,1);
});
test('legacy lost create acknowledgement with colliding Status IDs retains marker after exact replay conflict',async()=>{
 const sheet={headers:['Name','Status'],rows:[['A','Open'],['B','import_1']],rowNumbers:[2,3],formulaWarnings:[]};
 const review=reviewSpreadsheetBoard({sheet,types:['item','status'],name:'Legacy intent',workspaceId:ws});
 const legacy={...review,columns:review.columns.map(c=>({...c,config:{labels:c.config.labels.map((l,i)=>({...l,id:'import_'+(i+1)}))}}))};
 const f=service({loseCreate:true,rejectReplay:409});
 const run=r=>createSpreadsheetBoard({api:f.api,auth,review:r,folderId:folder,storage:f.storage});
 await assert.rejects(()=>run(legacy));
 const marker=[...f.memory.values()][0];assert.ok(marker);
 await assert.rejects(()=>run(review),/cannot be replayed exactly/);
 assert.equal([...f.memory.values()][0],marker);assert.equal(f.creates,1);assert.equal(f.writes,0);
});

test('eleven native types including literal Dropdown and reviewed People persist exact arrays after lost replies',async()=>{
 const sheet=coreTypeSheet();
 sheet.headers.push('Department','Assignee');
 sheet.rows[0].push('Finance, AP','Person One');
 sheet.rows[1].push('HR; Admin',actor);
 const types=[...coreTypes,'dropdown','people'];
 const peopleDirectory={actorId:actor,workspaceId:ws,people:[{id:actor,name:'Person One',email:'person@example.test'}]};
 const input={sheet,types,name:'QA eleven',workspaceId:ws,dateModes:{6:'date-time'},peopleDirectory,dropdownLimits:{10:true},peopleLimits:{11:1}};
 assert.throws(()=>reviewSpreadsheetBoard(input),/explicitly map/);
 assert.throws(()=>reviewSpreadsheetBoard({...input,peopleDirectory:{...peopleDirectory,workspaceId:bid}}),/signed workspace/);
 const review=reviewSpreadsheetBoard({...input,peopleMappings:new Map([['Person One',actor]])});
 const f=service({loseCreate:true,loseBatch:true});
 assert.deepEqual(await createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage}),{boardId:bid,rows:2,columns:11});
 assert.equal(f.creates,1);assert.equal(f.writes,1);assert.equal(f.createAttempts,2);assert.equal(f.batchAttempts,2);
 const dropdown=f.detail.columns.find(c=>c.data_type==='dropdown'),people=f.detail.columns.find(c=>c.data_type==='people');
 assert.deepEqual(dropdown.config.options.map(o=>o.label),['Finance, AP','HR; Admin']);
 assert.deepEqual(f.detail.values.filter(v=>v.column_id===dropdown.id).map(v=>v.value),[['import_dd_1'],['import_dd_2']]);
 assert.deepEqual(f.detail.values.filter(v=>v.column_id===people.id).map(v=>v.value),[[actor],[actor]]);
 assert.equal(f.memory.size,0);
});
test('People review rejects unresolved and ambiguous names and foreign UUID; blank remains blank',()=>{
 const sheet={headers:['Name','People'],rows:[['First','Same']],rowNumbers:[2],formulaWarnings:[]};
 const input={sheet,types:['item','people'],name:'QA',workspaceId:ws,peopleDirectory:{actorId:actor,workspaceId:ws,people:[{id:actor,name:'Same'},{id:bid,name:'SAME'}]}};
 assert.throws(()=>reviewSpreadsheetBoard(input),/Ambiguous/);
 sheet.rows[0][1]=uid(999);assert.throws(()=>reviewSpreadsheetBoard(input),/not in the verified/);
 sheet.rows[0][1]='';assert.equal(reviewSpreadsheetBoard(input).preview.newItems,1);
});

test('departed reviewed person aborts before Board creation or recovery marker',async()=>{
 const sheet={headers:['Name','People'],rows:[['First',actor]],rowNumbers:[2],formulaWarnings:[]};
 const review=reviewSpreadsheetBoard({sheet,types:['item','people'],name:'QA',workspaceId:ws,peopleDirectory:{actorId:actor,workspaceId:ws,people:[{id:actor,name:'Person One'}]}});
 const f=service(),rpc=f.api.rpc;
 f.api.rpc=(name,args)=>name==='apsyntra_teams_v2'?Promise.resolve({contract:'apsyntra-teams-v2',actorId:actor,workspaceId:ws,people:[]}):rpc(name,args);
 await assert.rejects(()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage}),/no longer an active workspace member/);
 assert.equal(f.creates,0);assert.equal(f.writes,0);assert.equal(f.memory.size,0);
});
test('partial eleven-identity import detects changed canonical array and preserves recovery marker',async()=>{
 const sheet={headers:['Name','Dropdown','People'],rows:Array.from({length:420},(_,i)=>['Item '+i,i%2?'HR; Admin':'Finance, AP',actor]),rowNumbers:Array.from({length:420},(_,i)=>i+2),formulaWarnings:[]};
 const review=reviewSpreadsheetBoard({sheet,types:['item','dropdown','people'],name:'QA choice prefix',workspaceId:ws,peopleDirectory:{actorId:actor,workspaceId:ws,people:[{id:actor,name:'Person One'}]}});
 const f=service({stopAt:1}),run=()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage});
 await assert.rejects(run,/Cancelled by fixture/);
 const dropdown=f.detail.columns[0];
 f.detail.values.find(v=>v.column_id===dropdown.id).value=['import_dd_2'];
 await assert.rejects(run,/contains changed values/);
 assert.equal(f.creates,1);assert.equal(f.writes,1);assert.equal(f.memory.size,1);
});

// The native Board catalog grew independently of Spreadsheet Import 01D.2.
test('native catalog additions are not silently imported as scalar cells',()=>{
 assert.equal(SUPPORTED_COLUMN_TYPE_IDS.length,15);
 assert.equal(spreadsheetBoardTypes.length,11);
 assert.ok(spreadsheetBoardTypes.every(type=>SUPPORTED_COLUMN_TYPE_IDS.includes(type)));
 assert.deepEqual(SUPPORTED_COLUMN_TYPE_IDS.filter(type=>!spreadsheetBoardTypes.includes(type)).sort(),['connect','doc','files','formula']);
 for(const type of ['connect','doc','files','formula']){
  const sheet={headers:['Name','Unsupported'],rows:[['A','Unverified value']],rowNumbers:[2],formulaWarnings:[]};
  assert.throws(()=>reviewSpreadsheetBoard({sheet,types:['item',type],name:'QA',workspaceId:ws}),/supported column types/);
 }
});

test('an unresolved hierarchy intent blocks flat creation without altering either recovery marker',async()=>{
 const {review}=await fixture(),f=service(),hierarchyKey='apsyntra:monday-hierarchy:v1:'+actor+':'+ws;
 f.storage.setItem(hierarchyKey,'prior hierarchy marker');
 await assert.rejects(()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage}),/unfinished hierarchy/);
 assert.equal(f.createAttempts,0);assert.equal(f.writes,0);assert.equal(f.storage.getItem(hierarchyKey),'prior hierarchy marker');
 assert.equal(f.memory.size,1);
});


async function formulaFixture(count=3,expression='{Cost}*2'){
 const raw=await parse('Name,Cost,Total,Tax\n'+Array.from({length:count},(_,i)=>['Item '+(i+1),i+1,'999','888'].join(',')).join('\n'));
 const sheet=selectSpreadsheetHeader(raw,1),types=['item','number','formula','formula'];
 return reviewSpreadsheetBoard({sheet,types,name:'Formula import',workspaceId:ws,
  formulaExpressions:{Total:expression,Tax:'{Total}+1'},formulaResultsConfirmed:true,stagedFormulaReview:true});
}
test('native Formula review requires explicit use of expressions and stays staged by default',async()=>{
 const review=await formulaFixture();
 assert.deepEqual(review.columns.map(c=>c.data_type),['number','formula','formula']);
 assert.deepEqual(review.columns.slice(1).map(c=>c.config),[{},{}]);
 assert.deepEqual(review.formulaReview.manifest,[{position:1,parts:[{position:0},'*2']},{position:2,parts:[{position:1},'+1']}]);
 assert.throws(()=>reviewSpreadsheetBoard({sheet:review.sheet,types:review.types,name:review.name,workspaceId:ws,
  formulaExpressions:review.formulaReview.expressions,stagedFormulaReview:true}),/Confirm that native Formula/);
 const f=service();
 await assert.rejects(()=>createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage}),/not yet certified/);
 assert.equal(f.creates,0);assert.equal(f.memory.size,0);
});
test('typed atomic creation simulation persists actual Formula UUIDs, not spreadsheet results, across lost create and batch responses',async()=>{
 const review=await formulaFixture(),f=service({loseCreate:true,loseBatch:true});
 const result=await createSpreadsheetBoard({api:f.api,auth,review,folderId:folder,storage:f.storage,formulaCreationEnabled:true});
 assert.deepEqual(result,{boardId:bid,rows:3,columns:3});
 assert.equal(f.creates,1);assert.equal(f.createAttempts,2);assert.equal(f.writes,1);assert.equal(f.batchAttempts,2);
 const [cost,total,tax]=f.detail.columns;
 assert.equal(total.config.formula,'{'+cost.id+'}*2');assert.equal(tax.config.formula,'{'+total.id+'}+1');
 assert.deepEqual(total.config.refs,{[cost.id]:'Cost'});assert.deepEqual(tax.config.refs,{[total.id]:'Total'});
 assert.equal(f.detail.values.length,3);assert.ok(f.detail.values.every(v=>v.column_id===cost.id));
 assert.equal(evaluateFormula(parseFormula(total.config.formula),ref=>ref===cost.id?3:null),6);
 assert.equal(evaluateFormula(parseFormula(tax.config.formula),ref=>ref===total.id?6:null),7);
 assert.equal(showFormula(total.config,[{ref:cost.id,name:'Revised Cost'}]),'{Revised Cost}*2');
 assert.equal(f.memory.size,0);
});
test('interrupted typed row import recovers original Formula configuration and rejects changed expressions or config',async()=>{
 const review=await formulaFixture(420),f=service({stopAt:1});
 const run=rev=>createSpreadsheetBoard({api:f.api,auth,review:rev,folderId:folder,storage:f.storage,formulaCreationEnabled:true});
 await assert.rejects(()=>run(review),/Cancelled by fixture/);
 assert.equal(f.detail.items.length,200);assert.equal(f.creates,1);
 const changed=await formulaFixture(420,'{Cost}*3');
 await assert.rejects(()=>run(changed),/prior spreadsheet/);
 const formula=f.detail.columns[1].config.formula;
 f.detail.columns[1].config.formula='1';
 await assert.rejects(()=>run(review),/column order or configuration differs/);
 assert.equal(f.writes,1);assert.equal(f.detail.items.length,200);
 f.detail.columns[1].config.formula=formula;
 assert.equal((await run(review)).rows,420);
 assert.equal(f.creates,1);assert.equal(f.writes,3);assert.equal(f.detail.items.length,420);
 assert.equal(f.detail.values.length,420);assert.equal(f.memory.size,0);
});

test('released new Board route passes both native Formula flags without changing generic staged defaults',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const route=app.slice(app.indexOf('async function openSpreadsheetImport('),app.indexOf('function contentEditModel()'));
 assert.match(route,/await openSpreadsheetBoardWizard\(\{api:db,auth,workspaceId,workspaceLabel,\s*stagedFormulaReview:true,formulaCreationEnabled:true,\s*folderId:/);
 const wizard=readFileSync(new URL('../board/import/spreadsheet-board-ui.js',import.meta.url),'utf8');
 assert.match(wizard,/stagedFormulaReview=false,formulaCreationEnabled=false/);
});
