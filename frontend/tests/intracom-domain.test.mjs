import test from 'node:test';
import assert from 'node:assert/strict';
import {DEPARTMENTS,HR,TYPES,STATUSES,makeThread,addReply,changeThread,findThreads,captureToolbox,toolboxQueues,participation,recognition,dateInManila} from '../apps/Intracom/domain.js';
import {createFixtures} from '../apps/Intracom/fixtures.js';
const now=new Date('2026-12-02T02:00:00Z'), actor='demo-2';
const create=(overrides={})=>makeThread({department:DEPARTMENTS[2],type:'Issue',title:'Sample issue',body:'Demo content',...overrides},{id:'test',actor,now});
const change=(thread,input,threads=[])=>changeThread(thread,input,{actor,now,threads});
test('guide enumerations and publication validation',()=>{
  assert.equal(DEPARTMENTS.length,7);assert.equal(TYPES.length,4);assert.equal(STATUSES.length,4);
  assert.throws(()=>create({title:' '}),/required/);assert.throws(()=>create({type:'Other'}),/type/);
  assert.equal(create().status,'Open');assert.equal(create().priority,'Normal');
});
test('assignment, waiting, close, reopen and reclose preserve history',()=>{
  let thread=create();
  assert.throws(()=>change(thread,{action:'update',status:'In Progress'}),/owner/);
  thread=change(thread,{action:'update',status:'In Progress',owner:actor});
  assert.throws(()=>change(thread,{action:'update',status:'Waiting for Input'}),/requires/);
  thread=change(thread,{action:'update',status:'Waiting for Input',waitingOn:'Demo Sales',waitingFor:'Photos'});
  assert.equal(thread.waitingSince,now.toISOString());
  thread=addReply(thread,{body:'Photos received'},actor,now);
  thread=addReply(thread,{body:'Thanks',quote:thread.replies[0].id},actor,now);
  assert.equal(thread.replies[1].quote,thread.replies[0].id);
  assert.throws(()=>change(thread,{action:'close',outcome:'Resolved',summary:''}),/summary/);
  thread=change(thread,{action:'close',outcome:'Resolved',summary:'Done'});
  assert.throws(()=>addReply(thread,{body:'Late'},actor,now),/read-only/);
  assert.throws(()=>change(thread,{action:'reopen',reason:''}),/reason/);
  thread=change(thread,{action:'reopen',reason:'Review again'});
  thread=change(thread,{action:'close',outcome:'Resolved',summary:'Done again'});
  assert.equal(thread.resolutions.length,2);assert.equal(thread.status,'Closed');
  assert.ok(thread.history.some(e=>e.kind==='Reopened'));
});
test('transfer maintains reference and publication department; duplicate requires same audience',()=>{
  const thread=create(), moved=change(thread,{action:'transfer',department:'IT',owner:'demo-3'});
  assert.equal(moved.reference,thread.reference);assert.equal(moved.publicationDepartment,thread.department);
  assert.throws(()=>change(thread,{action:'transfer',department:HR}),/audience/);
  assert.throws(()=>change(thread,{action:'close',outcome:'Duplicate',summary:'Duplicate',duplicate:'missing'}),/canonical/);
});
test('search includes reply and resolution text; shared snapshot excludes HR and remains stable',()=>{
  const threads=createFixtures(now);
  assert.equal(findThreads(threads,{query:'sample outcome'}).length,2);
  assert.equal(findThreads(threads,{query:'Demo progress update'}).length,2);
  assert.equal(findThreads(threads,{groupOnly:true}).length,5);
  const snapshot=captureToolbox(threads,now),queues=toolboxQueues(snapshot);
  assert.deepEqual(STATUSES.map(s=>queues[s].length),[1,1,1,2]);
  threads[0].status='Closed';assert.equal(toolboxQueues(snapshot).Open.length,1);
  assert.equal(toolboxQueues(snapshot,{department:DEPARTMENTS[1]}).Open.length,1);
});
test('participation and recognition use distinct qualifying events and resolver credit',()=>{
  const threads=createFixtures(now),score=participation(threads).find(r=>r.id===actor);
  assert.equal(score.threads,2);assert.equal(score.replies,6);assert.equal(score.total,8);
  assert.ok(!participation(threads).some(r=>r.id==='demo-4'));
  const row=recognition(threads,'2026-12').find(r=>r.id===actor);
  assert.equal(row.closures,2);assert.equal(row.points,18);
  assert.equal(recognition(threads,'2026-12',{finalizedThreadIds:['0004','0005']}).length,0);
  threads[3]=change(threads[3],{action:'reopen',reason:'More work'});
  assert.equal(recognition(threads,'2026-12')[0].points,13);
  assert.equal(dateInManila('2026-12-01T16:00:00Z'),'2026-12-02');
});

import {eventRecipients} from '../apps/Intracom/notifications.js';
test('demo requests do not change lifecycle; revisions and hidden replies preserve audit and reporting',()=>{
  let t=create({owner:actor});
  t=change(t,{action:'request-close',outcome:'Resolved',summary:'Ready'});
  assert.equal(t.status,'Open');
  t=change(t,{action:'edit',body:'Updated description'});
  assert.equal(t.revisions[0].body,'Demo content');
  t=addReply(t,{body:'Searchable reply',mentions:['demo-1']},actor,now);
  assert.equal(findThreads([t],{query:'Searchable reply'}).length,1);
  t=change(t,{action:'hide-reply',reply:t.replies[0].id,reason:'Demo moderation'});
  assert.equal(findThreads([t],{query:'Searchable reply'}).length,0);
  assert.equal(participation([t])[0].replies,0);
  t=change(t,{action:'close',outcome:'Resolved',summary:'Resolved'});
  t=change(t,{action:'request-reopen',reason:'Follow-up'});
  assert.equal(t.status,'Closed');
  assert.equal(t.history.at(-1).kind,'Reopening requested');
});
test('demo notifications deduplicate mentions and followers while direct alerts survive mute',()=>{
  let t=create({owner:'demo-1'});
  t=addReply(t,{body:'Reply',mentions:['demo-1','demo-1']},actor,now);
  assert.deepEqual(eventRecipients(t,'Reply',actor,{preferences:{'demo-1':{mute:true}}}),['demo-1']);
  t=addReply(t,{body:'Routine update'},actor,now);
  assert.deepEqual(eventRecipients(t,'Reply',actor,{preferences:{'demo-1':{mute:true}}}),[]);
  assert.deepEqual(eventRecipients(t,'Reply',actor),['demo-1']);
});
