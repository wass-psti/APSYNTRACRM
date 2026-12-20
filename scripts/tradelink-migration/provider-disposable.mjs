// Disposable fixture only. A persistent psql process preserves transaction identity.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {postgresMigrationDatabase} from './postgres.ts';
import {persistHistorical} from './persist.ts';

const container = process.argv[2];
assert.match(container, /^cp-native04a-tl-\d+$/);
const board='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
const workspace='00000000-0000-4000-8000-000000000001';
function connect(){
 const child=spawn('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','tl_historical']);
 const lines=createInterface({input:child.stdout});
 let pending;
 let errors='';
 child.stderr.on('data',chunk=>{errors+=chunk.toString();});
 child.on('error',error=>pending?.reject(error));
 child.on('exit',code=>pending?.reject(Error('psql exited '+code)));
 lines.on('line',line=>{
  if(!pending)return;
  if(line===pending.marker){
   const current=pending;pending=undefined;
   clearTimeout(current.timer);
   if(current.failed)current.reject(Error(errors||'SQL failed'));
   else current.resolve({rows:current.rows});
  }else if(line==='SQL_FAILED')pending.failed=true;
  else if(line.startsWith('{'))pending.rows.push(JSON.parse(line));
 });
 function query(sql,values=[]){
  assert.ok(!pending,'Only one query per connection');
  // psql variables are not used: fixture parameters are quoted SQL literals.
  const bound=sql.replace(/\$(\d+)/g,(_,n)=>{
   const value=values[Number(n)-1];assert.equal(typeof value,'string');
   const tag='$fixture_'+randomUUID().replaceAll('-','')+'$';
   return tag+value+tag;
  });
  const output=/^SELECT /i.test(bound)?'SELECT row_to_json(q) FROM ('+bound+') q':bound;
  return new Promise((resolve,reject)=>{
   const marker='END_'+randomUUID();
   errors='';
   const timer=setTimeout(()=>{child.kill();reject(Error('SQL timeout'));},30000);
   pending={marker,resolve,reject,rows:[],failed:false,timer};
   child.stdin.write(output+';\n\\if :ERROR\n\\echo SQL_FAILED\n\\endif\n\\echo '+marker+'\n');
  });
 }
 return {query,close(){child.stdin.end();}};
}
const a=connect(),b=connect();
try{
 for(const c of [a,b]){
  await c.query("SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false)");
  await c.query("SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',false)");
 }
 const db=postgresMigrationDatabase(a,board,workspace);
 const db2=postgresMigrationDatabase(b,board,workspace);
 const command={documentId:randomUUID(),sourceId:'synthetic-provider',number:'Q-900001',payload:{documentType:'quotation',documentNumber:'Q-900001',customerName:'Synthetic provider',verifiedBy:'Sales Supervisor',verifiedByEmail:'aacsenagan@watchdogautomation.com.ph',approvedBy:'Management',approvedByEmail:'dsenagan@watchdogautomation.com.ph',items:[{id:'line',kind:'item',description:'Synthetic',quantity:2,unitPrice:50}]},evidence:{originalStatus:'Approved'}};
 const receipts=await Promise.all([persistHistorical(db,command),persistHistorical(db2,command)]);
 assert.equal(receipts.filter(r=>r.idempotent).length,1);
 const read=await b.query("SELECT d.content, d.workflow_state, e.command FROM public.tradelink_documents d JOIN private.tradelink_historical_import_evidence e ON e.document_id=d.id WHERE d.id=$1::uuid",[command.documentId]);
 assert.equal(read.rows.length,1);
 assert.deepEqual(read.rows[0].content,command.payload);
 assert.deepEqual(read.rows[0].command,command);
 assert.equal(read.rows[0].workflow_state,'draft');
 const counts=async()=> (await b.query("SELECT (SELECT count(*)::int FROM public.tradelink_documents) AS documents,(SELECT count(*)::int FROM public.work_board_items) AS projections,(SELECT count(*)::int FROM public.tradelink_document_events) AS events,(SELECT count(*)::int FROM private.tradelink_historical_import_evidence) AS evidence")).rows[0];
 const before=await counts();
 const competing={...command,documentId:randomUUID(),sourceId:'synthetic-number-conflict'};
 const conflicting={...command,documentId:randomUUID(),number:'Q-900003',payload:{...command.payload,documentNumber:'Q-900003'}};
 const results=await Promise.allSettled([persistHistorical(db,competing),persistHistorical(db2,conflicting)]);
 assert.ok(results.every(r=>r.status==='rejected'));
 assert.match(results[0].reason.message,/number collision/);
 assert.match(results[1].reason.message,/replay conflict/);
 assert.deepEqual(await counts(),before);
 const eventRows=await b.query('SELECT to_jsonb(e) AS event FROM public.tradelink_document_events e WHERE document_id=$1::uuid',[command.documentId]);
 assert.equal(eventRows.rows.length,1);
 const failed={...command,documentId:randomUUID(),sourceId:'synthetic-failure',number:'Q-900002',payload:{...command.payload,documentNumber:'Q-900002'}};
 const failing=postgresMigrationDatabase({query(sql,values){if(sql.startsWith('INSERT INTO private.tradelink_historical_import_evidence'))return a.query('SELECT 1/0');return a.query(sql,values);}},board,workspace);
 await assert.rejects(persistHistorical(failing,failed));
 assert.equal((await b.query('SELECT count(*)::int AS n FROM public.tradelink_documents WHERE id=$1::uuid',[failed.documentId])).rows[0].n,0);
 assert.deepEqual(await counts(),before);
 const next=await b.query("SELECT private.tl03_create_document($1::uuid,$2::uuid,$3::jsonb,'draft') AS receipt",[board,randomUUID(),JSON.stringify({...command.payload,documentNumber:''})]);
 assert.equal(next.rows[0].receipt.documentNumber,'Q-900002');
 console.log('HISTORICAL_TYPESCRIPT_PROVIDER_PASS');
}finally{a.close();b.close();}
