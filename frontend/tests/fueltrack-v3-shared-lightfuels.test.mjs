import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeFuelTrackSharedSummary,projectFuelTrackLightFuels} from '../fueltrack-v3-backend-projections.js';
import {fuelTrackLightFuelsModel,renderFuelTrackLightFuels} from '../fueltrack-v3-lightfuels.js';

const board='7af78b3f-67bf-4600-9aa1-9006d19d486e';
const workspace='11111111-1111-4111-8111-111111111111';
const mine='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const shared='bbbbbbbb-bbbb-4bbb-8bbb-cccccccccccc';
const mineDone='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const done='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const activeAt='2026-12-19T02:00:00Z';
const sharedAt='2026-12-18T02:00:00Z';
const mineDoneAt='2026-12-17T02:00:00Z';
const doneAt='2026-12-16T02:00:00Z';
const ownCompletedAt='2026-12-17T02:30:00Z';
const sharedRow=(id,state,reference,createdAt,updatedAt=createdAt)=>({
 id,kind:'vehicle',state,revision:1,requestor_name:'Shared Employee',
 reference,created_at:createdAt,updated_at:updatedAt,
 completed_at:state==='completed'?createdAt===mineDoneAt?ownCompletedAt:doneAt:null,
 is_mine:id===mine||id===mineDone
});
const personal={
 status:'VERIFIED_READ',boardId:board,workspaceId:workspace,role:'User',
 rows:[
  {id:mine,kind:'vehicle',state:'approved',revision:1,requestor_name:'Dionny',
   details:{plate:''},created_at:activeAt,updated_at:activeAt,is_mine:true},
  {id:mineDone,kind:'vehicle',state:'completed',revision:1,requestor_name:'Dionny',
   details:{plate:''},created_at:mineDoneAt,updated_at:'2026-12-19T03:00:00Z',is_mine:true}
 ],
 summary:{total:2,submitted:0,approved:1,rejected:0,refuelingDone:0,completed:1}
};
const sharedSummary={
 status:'VERIFIED_SHARED_SUMMARY_READ',boardId:board,workspaceId:workspace,role:'User',
 rows:[
  sharedRow(mine,'approved','YKE 394',activeAt),
  sharedRow(shared,'refueling_done','GAN 8289',sharedAt),
  sharedRow(mineDone,'completed','DIONNY-REF',mineDoneAt,'2026-12-19T03:00:00Z'),
  sharedRow(done,'completed','NBD 4744',doneAt)
 ],
 myRows:[
  sharedRow(mine,'approved','YKE 394',activeAt),
  sharedRow(mineDone,'completed','DIONNY-REF',mineDoneAt,'2026-12-19T03:00:00Z')
 ],
 summary:{total:4,submitted:0,approved:1,rejected:0,refuelingDone:1,completed:2},
 mySummary:{total:2,submitted:0,approved:1,rejected:0,refuelingDone:0,completed:1},
 hasMore:false,hasMoreMine:false,limit:200
};

test('employee LightFuels keeps shared references visible and enables actions only for owned rows',()=>{
 const merged=mergeFuelTrackSharedSummary(personal,sharedSummary);
 assert.ok(merged);
 const light=projectFuelTrackLightFuels(merged);
 assert.equal(light.role,'User');
 assert.equal(light.activeCount,2);
 assert.equal(light.processedCount,2);
 assert.equal(light.completedToday,null);
 assert.deepEqual(light.queue.map(r=>r.reference),['YKE 394','GAN 8289']);
 assert.deepEqual(light.recent.map(r=>r.reference),['DIONNY-REF','NBD 4744']);
 assert.deepEqual(light.queue.map(r=>r.actionable),[true,false]);
 assert.deepEqual(light.recent.map(r=>r.actionable),[true,false]);
 assert.equal(light.recent[0].completedAt,ownCompletedAt);
 assert.equal(light.recent[1].completedAt,doneAt);
 const model=fuelTrackLightFuelsModel({snapshot:light,boardId:board,workspaceId:workspace});
 assert.ok(model);
 const html=renderFuelTrackLightFuels({snapshot:light,boardId:board,workspaceId:workspace,actionEnabled:false});
 for(const reference of ['YKE 394','GAN 8289','DIONNY-REF','NBD 4744'])assert.ok(html.includes(reference));
 assert.doesNotMatch(html,/data-action="(?:ft3-mark-refueled|ft3-open-receipt|ft3-attach-receipt|ft3-view-receipt|ft3-verify-receipt)"/);
 const ownerHtml=renderFuelTrackLightFuels({snapshot:light,boardId:board,workspaceId:workspace,actionEnabled:true});
 assert.equal((ownerHtml.match(/data-action="ft3-mark-refueled"/g)||[]).length,1);
 assert.equal((ownerHtml.match(/data-action="ft3-attach-receipt"/g)||[]).length,1);
 assert.match(ownerHtml,/Only the request owner or Admin can process this request/);
 assert.match(ownerHtml,/Only the request owner or Admin can access this receipt/);
 assert.doesNotMatch(ownerHtml,/data-action="ft3-approve"|data-action="ft3-delete-one"/);
});

test('employee LightFuels projection does not invent Admin-only daily and overdue metrics',()=>{
 const light=projectFuelTrackLightFuels(mergeFuelTrackSharedSummary(personal,sharedSummary));
 assert.equal(light.overdueCount,null);
 assert.equal(light.completedToday,null);
});

test('LightFuels loader invokes both signed reads for dashboard, requests and LightFuels',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/if\(\['dashboard','requests','lightfuels'\]\.includes\(state\.fuelTrackSection\)\)/);
 assert.match(app,/readFuelTrackBackendSnapshot\(client,\{limit:200\}\)/);
 assert.match(app,/client\.sharedSummary\(\{limit\}\)/);
});

test('shared summary migration exposes only reference and completion timestamp without changing request rows',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261219100000_cp_fueltrack_visibility_04_2_5_1_shared_reference.sql',import.meta.url),'utf8');
 assert.match(sql,/r\.details->>'plate'/);
 assert.match(sql,/r\.details->>'containerCount'/);
 assert.match(sql,/r\.completed_at/);
 assert.doesNotMatch(sql,/\b(insert into|update public\.fueltrack_v3_requests|delete from public\.fueltrack_v3_requests)\b/i);
});
