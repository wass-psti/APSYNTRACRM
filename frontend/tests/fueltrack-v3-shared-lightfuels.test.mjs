import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeFuelTrackSharedSummary,projectFuelTrackLightFuels} from '../fueltrack-v3-backend-projections.js';
import {fuelTrackLightFuelsModel,renderFuelTrackLightFuels} from '../fueltrack-v3-lightfuels.js';

const board='7af78b3f-67bf-4600-9aa1-9006d19d486e';
const workspace='11111111-1111-4111-8111-111111111111';
const mine='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const shared='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const done='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const stamp='2026-12-19T02:00:00Z';
const sharedRow=(id,state,reference)=>({
 id,kind:'vehicle',state,revision:1,requestor_name:'Shared Employee',
 reference,created_at:stamp,updated_at:stamp,completed_at:state==='completed'?stamp:null,is_mine:id===mine
});
const personal={
 status:'VERIFIED_READ',boardId:board,workspaceId:workspace,role:'User',
 rows:[{id:mine,kind:'vehicle',state:'approved',revision:1,
  requestor_name:'Dionny',details:{plate:'YKE 394'},created_at:stamp,is_mine:true}],
 summary:{total:1,submitted:0,approved:1,rejected:0,refuelingDone:0,completed:0,\n  totalAmount:0,totalLiters:0,approvedToday:0,rejectedToday:0,decisionsToday:0,\n  pendingCount:0,activeQueue:1,completedToday:0,overdueCount:0}
};
const sharedSummary={
 status:'VERIFIED_SHARED_SUMMARY_READ',boardId:board,workspaceId:workspace,role:'User',
 rows:[sharedRow(mine,'approved','YKE 394'),sharedRow(shared,'refueling_done','GAN 8289'),
  sharedRow(done,'completed','NBD 4744')],
 myRows:[sharedRow(mine,'approved','YKE 394')],
 summary:{total:3,submitted:0,approved:1,rejected:0,refuelingDone:1,completed:1},
 mySummary:{total:1,submitted:0,approved:1,rejected:0,refuelingDone:0,completed:0},
 hasMore:false,hasMoreMine:false,limit:200
};

test('employee shared LightFuels projection includes active and completed summaries with matching references',()=>{
 const merged=mergeFuelTrackSharedSummary(personal,sharedSummary);
 assert.ok(merged);
 const light=projectFuelTrackLightFuels(merged);
 assert.equal(light.activeCount,2);
 assert.equal(light.processedCount,1);
 assert.equal(light.completedToday,null);
 assert.deepEqual(light.queue.map(r=>r.reference),['YKE 394','GAN 8289']);
 assert.equal(light.recent.length,1);
 assert.equal(light.recent[0].reference,'NBD 4744');
 assert.equal(light.recent[0].completedAt,stamp);
 assert.equal(light.queue[1].purpose,undefined);
 const model=fuelTrackLightFuelsModel({snapshot:light,boardId:board,workspaceId:workspace});
 assert.ok(model);
 const html=renderFuelTrackLightFuels({snapshot:light,boardId:board,workspaceId:workspace,actionEnabled:false});
 assert.match(html,/YKE 394/);
 assert.match(html,/GAN 8289/);
 assert.match(html,/NBD 4744/);
 assert.doesNotMatch(html,/data-action=\"ft3-mark-refueled\"|data-action=\"ft3-open-receipt\"|data-action=\"ft3-view-receipt\"/);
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
