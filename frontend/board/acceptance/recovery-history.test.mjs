import test from 'node:test';
import assert from 'node:assert/strict';
import {readRecoveryHistory,recoveryMonthBounds} from '../services/recovery-history.js';
import {readFileSync} from 'node:fs';
const id='c2a7b6aa-1331-4000-8000-000000000001', boardId='c2a7b6aa-1331-4000-8000-000000000002';
const filter={tab:'archive',year:2026,month:11};
const row={id,board_id:boardId,type:'Items',title:'Archived item',board_name:'Ordinary board',occurred_at:'2026-11-15T10:30:00Z',updated_at:'2026-11-16T10:30:00Z',can_restore:true};
test('uses actual archive event date and exact local month bounds',async()=>{
 const bounds=recoveryMonthBounds(2026,11);
 const api={rpc:async(name,args)=>{assert.equal(name,'wm_board_recovery_history');assert.deepEqual(args,{p_tab:'archive',...bounds});return [row];}};
 const [record]=await readRecoveryHistory(api,filter);assert.equal(record.occurred_at,row.occurred_at);assert.equal(record.updated_at,row.updated_at);assert.equal(record.tab,'archive');assert.equal(record.date,new Date(row.occurred_at).toLocaleString());
});
test('calendar boundaries and invalid filters',()=>{
 const {p_from,p_to}=recoveryMonthBounds(2024,2);assert.equal(new Date(p_from).getDate(),1);assert.equal(new Date(p_to).getMonth(),2);assert.throws(()=>recoveryMonthBounds(2026,13));
});
test('fails closed for wrong record type, wrong month, duplicates and bad response',async()=>{
 for(const [rows,f] of [[[row],{...filter,tab:'trash'}],[[{...row,occurred_at:'2026-10-15T00:00:00Z'}],filter],[[row,row],filter],[null,filter],[[{...row,can_restore:'true'}],filter]]){
  await assert.rejects(readRecoveryHistory({rpc:async()=>rows},f));
 }
 await assert.rejects(readRecoveryHistory({rpc:async()=>{throw new Error('Denied');}},filter));
 assert.deepEqual(await readRecoveryHistory({rpc:async()=>[]},filter),[]);
});
test('terminology uses signed host only, and history reuses existing guarded writers',()=>{
 const ui=readFileSync(new URL('../presentation/board-terminology.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 assert.doesNotMatch(ui,/localStorage|btn\.textContent/);assert.match(ui,/await host\.save\(term\)/);
 assert.match(app,/await savePrimaryHeaderLabel\(term,origin\)/);assert.match(app,/await boardCardLifecycle\.restore\(board\)/);assert.match(app,/await client\.apply\(board,'restore'/);
});
import {readTrashHistory} from '../services/recovery-history.js';
test('trash loader uses signed shell timestamp across months and gates delete, without guessing actor',async()=>{
 const ws='c2a7b6aa-1331-4000-8000-000000000003',board={id:boardId,workspace_id:ws,name:'Trash board',status:'trashed',updated_at:'2026-10-04T12:00:02Z',trashed_at:'2026-10-04T12:00:00Z'};
 const api={boards:async status=>{assert.equal(status,'trashed');return [board]},board:async()=>({board}),allowed:async()=>true,boardEvents:async()=>[{event_type:'board.trashed',entity_type:'board',entity_id:boardId,created_at:'2026-10-04T12:00:03Z',actor_name:'Verified actor'}]};
 const options={workspaceId:ws,canMutate:true,protectedBoard:()=>false};
 const [r]=await readTrashHistory(api,options);assert.equal(r.can_delete,true);assert.equal(r.actor_name,'Verified actor');assert.equal(r.occurred_at,board.trashed_at);
 assert.equal((await readTrashHistory(api,{...options,protectedBoard:()=>true}))[0].can_delete,false);
 assert.equal((await readTrashHistory({...api,boardEvents:async()=>{throw Error('denied')}},options))[0].actor_name,'');
 await assert.rejects(readTrashHistory({...api,board:async()=>({board:{...board,workspace_id:id}})},options));
 await assert.rejects(readTrashHistory({...api,board:async()=>({board:{...board,trashed_at:null}})},options));
});
