import test from 'node:test';
import assert from 'node:assert/strict';
import {TimeTrackerNativeClient,projectTimeTrackerSharedRead,projectOwnAttendance} from '../time-tracker-native.js';
import {timeTrackerLogRowsForSnapshot,renderTimeTrackerLog} from '../time-tracker-log.js';
import {renderTimeTrackerOjtSharedRead} from '../time-tracker-ui.js';
import {renderTimeTrackerOvertime} from '../time-tracker-overtime.js';

// CP-TT-OT-UI-02: the screen opens on "Filed today"; these tests inspect every request.
const {renderTimeTrackerOvertime:renderOvertimeScreen}=await import('../time-tracker-overtime.js');
const renderAll=(opts={})=>renderOvertimeScreen({...opts,filters:{status:'All',...(opts.filters||{})}});

const self='21000000-0000-4000-8000-000000000001';
const peer='21000000-0000-4000-8000-000000000002';
const intern='21000000-0000-4000-8000-000000000004';
const access={userId:self,workspaceId:'10000000-0000-4000-8000-000000000001',
 boardId:'46bf4ee7-368a-4c35-842c-8593ea1f6ac3',moduleRole:'Employee'};
const now=new Date('2026-11-27T08:00:00Z');
const record=(id,user)=>({id,ownerId:'cloud:'+user,clockIn:{
 timestamp:'2026-11-27T00:00:00Z',location:'Office-Base Duty',department:'Engineering'},clockOut:null});
const response={contract:'tt-shared-read-1',actorId:self,workspaceId:access.workspaceId,
 boardId:access.boardId,internId:null,directory:[
 {id:self,status:'active',display_name:'Self Person'},{id:peer,status:'active',display_name:'Peer Person'}],
 attendance:{version:1,records:[record('self',self),record('peer',peer)]},
 internAttendance:[{id:'41000000-0000-4000-8000-000000000001',internId:intern,name:'Intern Person',
 clockIn:'2026-11-27T00:00:00Z',clockOut:null,location:'Office-Base Duty'}],
 overtime:[{id:'peer-ot',ownerId:'cloud:'+peer,name:'Peer Person',date:'2026-11-27',
 status:'Submitted',durationMinutes:120,otPolicy:'duration-v1',canReviewOt:true,
 canReviewDuration:true,canWithdraw:true}]};

test('signed peer projection includes regular and intern records without altering personal Clock',()=>{
 const sharedRead=projectTimeTrackerSharedRead(response,access);
 const rows=timeTrackerLogRowsForSnapshot({status:'VERIFIED_READ',access,sharedRead});
 assert.deepEqual(rows.map(r=>r.id),['self','peer','ojt:41000000-0000-4000-8000-000000000001']);
 assert.deepEqual(projectOwnAttendance(response.attendance,self).map(r=>r.id),['self']);
 assert.equal(sharedRead.log.scope,'AUTHORIZED_WORKSPACE_TEAM');
 const html=renderTimeTrackerLog({records:rows,scope:sharedRead.log.scope,now});
 assert.match(html,/Peer Person/);
 assert.match(html,/Intern Person/);
 assert.doesNotMatch(html,/data-action="tt-log-admin-(edit|correct-time|delete)"/);
});
test('peer OT capability flags cannot grant decisions or removal',()=>{
 const sharedRead=projectTimeTrackerSharedRead(response,access);
 assert.equal(sharedRead.overtime[0].canReviewOt,false);
 assert.equal(sharedRead.overtime[0].canReviewDuration,false);
 assert.equal(sharedRead.overtime[0].canWithdraw,false);
 const html=renderAll({requests:sharedRead.overtime,access,now});
 assert.match(html,/Peer Person/);
 assert.doesNotMatch(html,/data-action="tt-ot-(approve|reject|withdraw)"/);
});
test('reject mismatched signed actor, board, workspace and selected intern',()=>{
 for(const key of ['actorId','workspaceId','boardId','internId','contract'])
  assert.throws(()=>projectTimeTrackerSharedRead({...response,[key]:'mismatch'},access),/identity or schema mismatch/);
 assert.throws(()=>projectTimeTrackerSharedRead(response,access,intern),/identity or schema mismatch/);
 assert.throws(()=>projectTimeTrackerSharedRead({...response,internAttendance:[{...response.internAttendance[0],id:'bad-id'}]},access),/OJT attendance schema mismatch/);
});
test('selected OJT shared views show peers and only read controls',()=>{
 const sharedRead=projectTimeTrackerSharedRead({...response,internId:intern},access,intern);
 const html=renderTimeTrackerOjtSharedRead(sharedRead);
 assert.match(html,/Attendance Log/);
 assert.match(html,/Overtime/);
 assert.match(html,/Peer Person/);
 assert.match(html,/Intern Person/);
 assert.match(html,/Pending/);
 assert.doesNotMatch(html,/data-action="tt-(log-admin|ot-approve|ot-reject|ot-withdraw)/);
});

test('selected-intern Clock requires the signed shared-read RPC instead of silently falling back',async()=>{
 const missing={rpc:async()=>{throw new Error('PGRST202 Could not find the function timetracker_shared_read_snapshot');}};
 const client=new TimeTrackerNativeClient({auth:{},api:missing});
 await assert.rejects(client.sharedReadSnapshot(access.boardId,access,intern),
  error=>error.message.includes('20261127160000_cp_tt_shared_read_visibility.sql'));
 assert.equal(await client.sharedReadSnapshot(access.boardId,access,null),null,
  'ordinary optional shared-read callers retain predeployment compatibility');
});

test('regular employees get a public, read-only Overview of everyone today with arrival labels',async()=>{
 const {timeTrackerReferenceOverviewModel,renderReferenceOverview}=await import('../time-tracker-reference-pages.js');
 const today=new Date();
 const at=(h,m)=>{const d=new Date(today);const manila=new Date(d.getTime()+8*3600000).toISOString().slice(0,10);
  return new Date(Date.parse(manila+'T00:00:00Z')+(h-8)*3600000+m*60000).toISOString();};
 const rec=(id,user,ts)=>({id,ownerId:'cloud:'+user,clockIn:{timestamp:ts,location:'Office-Base Duty',department:'Engineering'},clockOut:null});
 const live={...response,attendance:{version:1,records:[rec('self',self,at(7,50)),rec('peer',peer,at(8,30))]}};
 for(const role of ['Employee','Supervisor','Finance']){
  const sharedRead=projectTimeTrackerSharedRead(live,{...access,moduleRole:role});
  assert.equal(sharedRead.overview.scope,'AUTHORIZED_WORKSPACE_TEAM');
  assert.deepEqual(sharedRead.overview.rows.map(r=>[r.name,r.classification]).sort(),
   [['Peer Person','Late'],['Self Person','On time']]);
  assert.deepEqual(sharedRead.directory.map(u=>u.id),[self,peer]);
 }
 const sharedRead=projectTimeTrackerSharedRead(live,access);
 const snapshot={status:'VERIFIED_READ',access:{...access,overviewDirectory:[{id:self,status:'active',display_name:'Self Person'}]},
  sharedRead,overview:sharedRead.overview,log:sharedRead.log,records:[],otRequests:[]};
 const model=timeTrackerReferenceOverviewModel(snapshot,today);
 assert.deepEqual(model.people.map(p=>p.name).sort(),['Peer Person','Self Person']);
 const html=renderReferenceOverview(snapshot,today);
 assert.match(html,/Peer Person/);
 assert.doesNotMatch(html,/>Unknown</);
 // Name beside the avatar circle, never inside it.
 assert.match(html,/<span class="ttr-avatar">[^<]*<\/span><strong>Peer Person<\/strong>/);
 assert.doesNotMatch(html,/data-action="tt-log-admin-/);
});
test('the designated shared OJT intern read does not produce a workspace Overview',()=>{
 assert.equal(projectTimeTrackerSharedRead({...response,internId:intern},access,intern).overview,null);
});

test('arrival projection uses the same scoped employee rules for every viewer',async()=>{
 const {projectTimeTrackerLatePolicy,setTimeTrackerLatePolicy}=await import('../apps/TimeTracker/time-tracker-late-policy.js');
 const {projectTimeTrackerLog}=await import('../time-tracker-history.js');
 const {timeTrackerLogArrival}=await import('../time-tracker-log.js');
 const extended='21000000-0000-4000-8000-000000000003';
 const at=(hour,minute)=>new Date(Date.UTC(2026,11,21,hour-8,minute)).toISOString();
 const rec=(id,user,ts)=>({...record(id,user),clockIn:{...record(id,user).clockIn,timestamp:ts}});
 const live={...response,directory:[...response.directory,{id:extended,status:'active',display_name:'Extended Person'}],
  attendance:{version:1,records:[rec('standard',self,at(8,30)),rec('flexible',peer,at(9,13)),
   rec('extended-in',extended,at(9,59)),rec('extended-late',extended,at(10,1))]}};
 const raw={contract:'tt-late-policy-1',workspaceId:access.workspaceId,boardId:access.boardId,actorId:self,canManage:false,
  employees:[{userId:self,rule:'standard',override:null,department:null},
   {userId:peer,rule:'flexible',override:null,department:null},{userId:extended,rule:'extended',override:null,department:null}],
  otDays:[]};
 const policy=projectTimeTrackerLatePolicy(raw,access);
 assert.ok(policy);
 // An unrelated or incomplete global policy must not override the signed read.
 setTimeTrackerLatePolicy(null);
 const expected={'standard':'Late','flexible':'On-Time','extended-in':'On-Time','extended-late':'Late'};
 const labels=rows=>Object.fromEntries(rows.map(r=>[r.id,timeTrackerLogArrival(r.classification)]));
 try{
  for(const moduleRole of ['Employee','Supervisor','Finance','HR','IT Administrator','System Admin']){
   const view={...access,moduleRole};
   const shared=projectTimeTrackerSharedRead(live,view,null,policy);
   assert.deepEqual(labels(shared.log.rows),expected,moduleRole);
   if(['HR','IT Administrator','System Admin'].includes(moduleRole)){
    const admin=projectTimeTrackerLog({value:live.attendance,directory:live.directory,userId:self,moduleRole,latePolicy:policy});
    assert.deepEqual(labels(admin.rows),expected,moduleRole+' full log');
   }
  }
  const internView=projectTimeTrackerSharedRead({...live,internId:intern},access,intern,policy);
  assert.deepEqual(labels(internView.log.rows),expected);
 }finally{setTimeTrackerLatePolicy(null);}
});

test('peer rule migration preserves signed scope, privileged metadata and existing OT and shift rules',async()=>{
 const {readFileSync}=await import('node:fs');
 const sql=readFileSync(new URL('../../supabase/migrations/20261221141000_cp_tt_arrival_policy_read_parity.sql',import.meta.url),'utf8');
 assert.match(sql,/private\.tt_role_in_workspace\(m\.user_id,v_ws\) IS NOT NULL/);
 assert.match(sql,/'override',CASE WHEN v_all OR m\.user_id=v_actor THEN/);
 assert.match(sql,/'department',CASE WHEN v_all OR m\.user_id=v_actor THEN/);
 assert.match(sql,/m\.workspace_id=v_ws AND m\.active AND pr\.status='active'/);
 assert.match(sql,/r\.ot_date>=.*AND \(v_all OR r\.owner_id=v_actor\)/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.timetracker_late_policy_snapshot\(uuid\) TO authenticated/);
 assert.doesNotMatch(sql,/\b(?:INSERT INTO|UPDATE public\.|DELETE FROM)\b/i);
});
