import test from 'node:test';
import assert from 'node:assert/strict';
import {makeThread,changeThread,addReply,participation} from '../apps/Intracom/domain.js';
import {formattedText,searchMatches,daysWaiting,dueLabel,weeklyActivity,departmentGroups} from '../apps/Intracom/presentation.js';
import {createFixtures} from '../apps/Intracom/fixtures.js';
const now=new Date('2026-12-02T01:00:00Z');
test('formatted content escapes markup, allows only explicit HTTP(S) links',()=>{
  assert.equal(formattedText('**bold** *italic* <script>'),'<strong>bold</strong> <em>italic</em> &lt;script&gt;');
  assert.match(formattedText('[Plan](https://example.com/plan)'),/href="https:\/\/example.com\/plan"/);
  assert.doesNotMatch(formattedText('[bad](javascript:alert(1))'),/<a /);
  assert.doesNotMatch(formattedText('[bad](https://user:secret@example.com/)'),/<a /);
  assert.doesNotMatch(formattedText('<img src=x onerror=alert(1)>'),/<img/);
});
test('search excerpts identify exact visible reply and closure; hidden text excluded',()=>{
  let t=makeThread({department:'IT',type:'Issue',title:'Sample',body:'Synthetic',owner:'demo-3'},{id:'test',actor:'demo-3',now});
  t=addReply(t,{body:'Find this keyword'},'demo-3',now);
  assert.equal(searchMatches(t,'keyword')[0].target,t.replies[0].id);
  t=changeThread(t,{action:'hide-reply',reply:t.replies[0].id,reason:'Demo'},{actor:'demo-3',now});
  assert.equal(searchMatches(t,'keyword').length,0);
  t=changeThread(t,{action:'close',outcome:'Resolved',summary:'Resolution keyword'},{actor:'demo-3',now});
  assert.equal(searchMatches(t,'keyword')[0].target,t.resolutions[0].id);
});
test('pin/unpin preserves lifecycle and groups are mutually exclusive',()=>{
  const threads=createFixtures(now);
  const pinned=changeThread(threads[0],{action:'pin'},{actor:'demo-2',now});
  assert.equal(pinned.status,threads[0].status);
  assert.equal(pinned.history.at(-1).kind,'Pinned');
  const groups=departmentGroups([pinned,...threads.slice(1)]);
  assert.equal(groups.pinned.length,1);
  assert.equal(Object.values(groups).flat().length,threads.length);
  assert.equal(changeThread(pinned,{action:'pin'},{actor:'demo-2',now}).pinned,false);
});
test('waiting and due indicators use the snapshot Manila date',()=>{
  const t={status:'Waiting for Input',waitingSince:'2026-12-01T15:59:59Z',targetDate:'2026-12-02'};
  assert.equal(daysWaiting(t,'2026-12-01T16:00:00Z'),1);
  assert.equal(dueLabel(t,'2026-12-01T16:00:00Z'),'Due today');
  assert.equal(dueLabel(t,'2026-12-02T16:00:00Z'),'Overdue');
  assert.equal(dueLabel({...t,status:'Closed'},now),'');
});
test('weekly report reconciles filtered totals with participation and excludes HR',()=>{
  const threads=createFixtures(now),filters={start:'2026-11-23',end:'2026-12-02'};
  const weeks=weeklyActivity(threads,filters),scores=participation(threads,filters);
  assert.equal(weeks.length,2);
  assert.equal(weeks[0].threads+weeks[0].replies,0);
  assert.equal(weeks.reduce((n,w)=>n+w.threads+w.replies,0),scores.reduce((n,r)=>n+r.total,0));
  assert.equal(weeklyActivity(threads,{...filters,department:'HR & Administration'}).reduce((n,w)=>n+w.threads+w.replies,0),0);
});
