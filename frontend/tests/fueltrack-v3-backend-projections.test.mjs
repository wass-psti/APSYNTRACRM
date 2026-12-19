import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyFuelTrackBackendSnapshot,verifyFuelTrackSharedSummary,mergeFuelTrackSharedSummary,projectFuelTrackApprovals,projectFuelTrackLightFuels} from '../fueltrack-v3-backend-projections.js';
import {fuelTrackApprovalModel} from '../fueltrack-v3-approvals.js';
import {fuelTrackLightFuelsModel,renderFuelTrackLightFuels} from '../fueltrack-v3-lightfuels.js';
import {modelFuelTrackSignedRequests} from '../fueltrack-v3-signed-views.js';
const board='7af78b3f-67bf-4600-9aa1-9006d19d486e';
const workspace='11111111-1111-4111-8111-111111111111';
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const row={id,kind:'vehicle',details:{plate:'GAN 8289',owner:'Person A',origin:'Mandaue',destination:'Cebu City',purpose:'Equipment delivery to project site',odometer:12000,distance:18.5},state:'submitted',
 revision:1,requestor_name:'Person A',created_at:'2026-11-09T10:00:00Z'};
const summary={total:1,submitted:1,approved:0,rejected:0,refuelingDone:0,completed:0,
 approvedToday:0,rejectedToday:0,decisionsToday:0,pendingCount:1,
 activeQueue:0,completedToday:0,overdueCount:0};
const snap={status:'VERIFIED_READ',boardId:board,workspaceId:workspace,role:'Admin',
 rows:[row],summary};
test('strict workspace and board evidence are required',()=>{
 assert.equal(verifyFuelTrackBackendSnapshot({...snap,workspaceId:'foreign'},board,workspace),null);
 assert.equal(verifyFuelTrackBackendSnapshot({...snap,boardId:'foreign'},board,workspace),null);
 assert.equal(verifyFuelTrackBackendSnapshot({...snap,status:'UNVERIFIED'},board,workspace),null);
 assert.equal(verifyFuelTrackBackendSnapshot({...snap,rows:[row,row]},board,workspace),null);
 assert.equal(verifyFuelTrackBackendSnapshot(snap,board,workspace),snap);
});
test('Admin signed reads project correctly into existing Approvals model',()=>{
 const p=projectFuelTrackApprovals(verifyFuelTrackBackendSnapshot(snap,board,workspace));
 const model=fuelTrackApprovalModel({snapshot:p,boardId:board,workspaceId:workspace});
 assert.equal(model.pendingCount,1);
 assert.equal(model.pending[0].id,id);
 assert.equal(model.pending[0].revision,1);
 assert.equal(model.pending[0].requestorName,'Person A');
 assert.equal(model.pending[0].requestType,'vehicle');
 assert.equal(model.pending[0].reference,'GAN 8289');
 assert.equal(model.pending[0].purpose,'Equipment delivery to project site');
 assert.equal(model.pending[0].origin,'Mandaue');
 assert.equal(model.pending[0].destination,'Cebu City');
 assert.equal(model.pending[0].odometer,12000);
 assert.equal(model.pending[0].distance,18.5);
});
test('User cannot infer Admin approvals but receives a safe LightFuels summary projection',()=>{
 const visible=verifyFuelTrackBackendSnapshot({...snap,role:'User'},board,workspace);
 assert.equal(projectFuelTrackApprovals(visible),null);
 const projected=projectFuelTrackLightFuels(visible);
 assert.ok(projected);
 assert.equal(projected.activeCount,0);
 assert.deepEqual(projected.queue,[]);
});
test('Approved requests flow to the existing LightFuels model without Board inference',()=>{
 const visible=verifyFuelTrackBackendSnapshot({...snap,rows:[{...row,state:'approved'}],
  summary:{...summary,submitted:0,approved:1,pendingCount:0,activeQueue:1}},board,workspace);
 const p=projectFuelTrackLightFuels(visible);
 const model=fuelTrackLightFuelsModel({snapshot:p,boardId:board,workspaceId:workspace});
 assert.equal(model.activeCount,1);
 assert.equal(model.queue[0].status,'Awaiting Refueling');
 assert.equal(model.queue[0].purpose,row.details.purpose);
});
test('unrecognized status or invalid counts fail closed',()=>{
 assert.equal(verifyFuelTrackBackendSnapshot({...snap,rows:[{...row,state:'fabricated'}]},board,workspace),null);
 assert.equal(verifyFuelTrackBackendSnapshot({...snap,summary:{...summary,total:-1}},board,workspace),null);
});

test('container approval projection preserves verified quantity and responsible person',()=>{
 const container={...row,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',kind:'container',
  details:{containerCount:4,responsiblePerson:'Fleet Supervisor',purpose:'Emergency generator reserve'}};
 const visible=verifyFuelTrackBackendSnapshot({...snap,rows:[container]},board,workspace);
 const projected=projectFuelTrackApprovals(visible);
 const model=fuelTrackApprovalModel({snapshot:projected,boardId:board,workspaceId:workspace});
 assert.equal(model.pending[0].requestType,'container');
 assert.equal(model.pending[0].containerCount,4);
 assert.equal(model.pending[0].responsiblePerson,'Fleet Supervisor');
 assert.equal(model.pending[0].purpose,'Emergency generator reserve');
});

test('User LightFuels uses shared safe summaries without exposing details or enabling actions',()=>{
 const sharedRow=(id,state)=>({
  id,kind:'vehicle',state,revision:2,requestor_name:'Peer Employee',
  created_at:'2026-12-18T10:00:00Z',updated_at:'2026-12-18T11:00:00Z',
  is_mine:false,details:{},summary_only:true
 });
 const snapshot={
  status:'VERIFIED_READ',boardId:board,workspaceId:workspace,role:'User',
  rows:[sharedRow('11111111-1111-4111-8111-111111111111','approved'),
   sharedRow('22222222-2222-4222-8222-222222222222','refueling_done')],
  summary:{total:2,submitted:0,approved:1,rejected:0,refuelingDone:1,completed:0}
 };
 const projected=projectFuelTrackLightFuels(snapshot);
 const model=fuelTrackLightFuelsModel({snapshot:projected,boardId:board,workspaceId:workspace});
 assert.equal(model.activeCount,2);
 assert.equal(model.queue.length,2);
 assert.equal(model.queue[0].reference,'FT-111111111111');
 assert.equal(model.queue[0].requestor,'Peer Employee');
 assert.equal(model.queue[0].revision,undefined);
 assert.equal(model.completedToday,null);
 const html=renderFuelTrackLightFuels({snapshot:projected,boardId:board,workspaceId:workspace,actionEnabled:false});
 assert.match(html,/Peer Employee/);
 assert.doesNotMatch(html,/data-action="ft3-mark-refueled"/);
 assert.doesNotMatch(html,/data-action="ft3-open-receipt"/);
 assert.doesNotMatch(html,/Vehicle plate|Purpose/);
});
test('Admin LightFuels retains full operational queue and completion metrics',()=>{
 const approved={...row,state:'approved'};
 const visible={...snap,rows:[approved],summary:{...summary,approved:1,submitted:0,
  activeQueue:1,completed:0,completedToday:0,overdueCount:0}};
 const projected=projectFuelTrackLightFuels(visible);
 assert.equal(projected.activeCount,1);
 assert.equal(projected.queue[0].reference,'GAN 8289');
 assert.equal(projected.queue[0].revision,1);
 assert.equal(projected.completedToday,0);
});

test('Employee All Requests and LightFuels use the same shared records after signed-summary merge',()=>{
 const peerId='33333333-3333-4333-8333-333333333333';
 const sharedRow={id:peerId,kind:'vehicle',state:'approved',revision:3,
  requestor_name:'Rodulfo Ogang Jr.',created_at:'2026-12-19T03:22:00Z',
  updated_at:'2026-12-19T03:23:00Z',is_mine:false};
 const counts={total:1,submitted:0,approved:1,rejected:0,refuelingDone:0,completed:0};
 const shared={status:'VERIFIED_SHARED_SUMMARY_READ',boardId:board,workspaceId:workspace,
  role:'User',rows:[sharedRow],myRows:[],summary:counts,
  mySummary:{total:0,submitted:0,approved:0,rejected:0,refuelingDone:0,completed:0},
  hasMore:false,hasMoreMine:false,limit:200};
 const personal={status:'VERIFIED_READ',boardId:board,workspaceId:workspace,role:'User',
  rows:[],summary:counts};
 assert.equal(verifyFuelTrackSharedSummary(shared,board,workspace),shared);
 const merged=mergeFuelTrackSharedSummary(personal,shared);
 assert.ok(merged);
 assert.equal(merged.sharedSummaryStatus,'VERIFIED_SHARED_SUMMARY_READ');
 const requests=modelFuelTrackSignedRequests(merged,{scope:'all'});
 const light=projectFuelTrackLightFuels(merged);
 const queue=fuelTrackLightFuelsModel({snapshot:light,boardId:board,workspaceId:workspace});
 assert.deepEqual(requests.rows.map(item=>item.id),[peerId]);
 assert.deepEqual(queue.queue.map(item=>item.id),[peerId]);
 assert.equal(requests.rows[0].requestor_name,'Rodulfo Ogang Jr.');
 assert.equal(queue.queue[0].requestor,'Rodulfo Ogang Jr.');
 assert.equal(requests.rows[0].summary_only,true);
 assert.deepEqual(requests.rows[0].details,{});
 assert.equal(queue.queue[0].revision,undefined);
 assert.equal(queue.queue[0].purpose,undefined);
});


test('employee completed transaction history projects all shared completed rows without private receipt or financial fields',()=>{
 const completedIds=[
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd4'
 ];
 const sharedRows=completedIds.map((completedId,index)=>({
  id:completedId,kind:'vehicle',state:'completed',revision:4,
  requestor_name:['Dionny P. Señagan','Prospero C. Pajulas','Archie P. Abucay','Lex Mariun Señagan'][index],
  created_at:'2026-12-10T10:00:00Z',
  updated_at:`2026-12-${11+index}T10:30:00Z`,
  is_mine:index===0,details:{},summary_only:true
 }));
 const counts={total:4,submitted:0,approved:0,rejected:0,refuelingDone:0,completed:4};
 const userSnapshot={status:'VERIFIED_READ',boardId:board,workspaceId:workspace,
  role:'User',rows:sharedRows,summary:counts};
 const userProjection=projectFuelTrackLightFuels(userSnapshot);
 assert.equal(userProjection.processedCount,4);
 assert.deepEqual(userProjection.recent.map(r=>r.id),completedIds);
 assert.deepEqual(userProjection.recent.map(r=>r.requestor),[
  'Dionny P. Señagan','Prospero C. Pajulas','Archie P. Abucay','Lex Mariun Señagan'
 ]);
 assert.deepEqual(userProjection.recent.map(r=>r.reference),completedIds.map(value=>
  'FT-'+value.replace(/-/g,'').slice(0,12).toUpperCase()));
 assert.deepEqual(userProjection.recent.map(r=>r.completedAt),sharedRows.map(r=>r.updated_at));
 for(const row of userProjection.recent){
  assert.deepEqual(Object.keys(row).sort(),['completedAt','id','reference','requestor']);
  assert.equal(row.reference.startsWith('FT-'),true);
  assert.equal('receipt' in row,false);
  assert.equal('amount' in row,false);
  assert.equal('details' in row,false);
 }
 assert.equal(new Set(userProjection.recent.map(r=>r.id)).size,4);
});

test('administrator completed transaction projection retains four full records and matches employee IDs',()=>{
 const ids=[
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd4'
 ];
 const adminRows=ids.map((completedId,index)=>({
  id:completedId,kind:'vehicle',state:'completed',revision:4,
  requestor_name:['Dionny P. Señagan','Prospero C. Pajulas','Archie P. Abucay','Lex Mariun Señagan'][index],
  created_at:'2026-12-10T10:00:00Z',updated_at:`2026-12-${11+index}T10:30:00Z`,
  completed_at:`2026-12-${11+index}T10:30:00Z`,is_mine:index===0,summary_only:false,
  details:{plate:['GAN 8289','NBD 4744','G98 6UV','G42 80H'][index],receiptNumber:'PRIVATE-RECEIPT',amount:1234}
 }));
 const adminProjection=projectFuelTrackLightFuels({status:'VERIFIED_READ',boardId:board,
  workspaceId:workspace,role:'Admin',rows:adminRows,
  summary:{total:4,submitted:0,approved:0,rejected:0,refuelingDone:0,completed:4,
   activeQueue:0,completedToday:4,overdueCount:0}});
 assert.equal(adminProjection.processedCount,4);
 assert.deepEqual(adminProjection.recent.map(r=>r.id),ids);
 assert.equal(new Set(adminProjection.recent.map(r=>r.id)).size,4);
 assert.deepEqual(adminProjection.recent.map(r=>r.reference),['GAN 8289','NBD 4744','G98 6UV','G42 80H']);
});
