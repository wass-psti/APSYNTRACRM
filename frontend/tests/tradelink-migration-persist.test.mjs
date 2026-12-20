import test from 'node:test';
import assert from 'node:assert/strict';
import {persistHistorical} from '../../scripts/tradelink-migration/persist.ts';
import {postgresMigrationDatabase} from '../../scripts/tradelink-migration/postgres.ts';
const command={documentId:'00000000-0000-4000-8000-000000000002',sourceId:'synthetic-1',number:'Q-999999',payload:{documentType:'quotation',documentNumber:'Q-999999'},evidence:{originalStatus:'Approved'}};
function fixture({existing=null,collision=false,fail=false}={}){
 const calls=[];
 const connection={async query(sql,values=[]){calls.push({sql,values});let rows=[];
 if(sql.includes('SELECT command FROM')) rows=existing?[{command:existing}]:[];
 if(sql.includes('SELECT EXISTS')) rows=[{found:collision}];
 if(sql.includes('tl03_validate_draft')) rows=[{payload:JSON.parse(values[0])}];
 if(sql.includes('tl03_save')) rows=[{receipt:{documentId:command.documentId,state:'draft'}}];
 if(fail&&sql.startsWith('INSERT INTO private.tradelink_historical_import_evidence')) throw Error('synthetic evidence failure');
 return {rows};}};
 return {calls,db:postgresMigrationDatabase(connection,'board','workspace')};
}
test('native calls and evidence share transaction',async()=>{const {db,calls}=fixture();assert.equal((await persistHistorical(db,command)).idempotent,false);assert.equal(calls[0].sql,'BEGIN');assert.equal(calls.at(-1).sql,'COMMIT');assert.ok(calls[1].sql.includes('pg_advisory_xact_lock'));assert.ok(calls[3].sql.includes('FOR UPDATE'));assert.ok(calls.some(c=>c.sql.includes('tl03_save')));assert.deepEqual(JSON.parse(calls.at(-2).values[4]),command);});
test('identical replay skips save',async()=>{const {db,calls}=fixture({existing:command});assert.equal((await persistHistorical(db,command)).idempotent,true);assert.ok(!calls.some(c=>c.sql.includes('tl03_save')));});
test('conflicting replay rolls back',async()=>{const {db,calls}=fixture({existing:{...command,evidence:{originalStatus:'Other'}}});await assert.rejects(persistHistorical(db,command),/replay conflict/);assert.equal(calls.at(-1).sql,'ROLLBACK');});
test('collision rolls back before save',async()=>{const {db,calls}=fixture({collision:true});await assert.rejects(persistHistorical(db,command),/collision/);assert.ok(!calls.some(c=>c.sql.includes('tl03_save')));assert.equal(calls.at(-1).sql,'ROLLBACK');});
test('evidence failure requests rollback',async()=>{const {db,calls}=fixture({fail:true});await assert.rejects(persistHistorical(db,command),/synthetic evidence failure/);assert.equal(calls.at(-1).sql,'ROLLBACK');});
test('overlapping transactions on one connection rejected',async()=>{const {db}=fixture();let release;const gate=new Promise(resolve=>{release=resolve});const first=db.transaction(async()=>{await gate});try{await assert.rejects(db.transaction(async()=>{}),/separate connection/);}finally{release();await first;}});
