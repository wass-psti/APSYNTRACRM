import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTimeTrackerOjtView,renderTimeTrackerNative} from '../time-tracker-ui.js';
import {reconcileOjtAttendanceSnapshot} from '../apps/TimeTracker/time-tracker-ojt.js';

const internA='21000000-0000-4000-8000-000000000001';
const internB='21000000-0000-4000-8000-000000000002';
const selected={id:internA,name:'Clive Owen N. Delima'};
const other={id:internB,name:'Other Intern'};
const roster={mode:'SHARED_LOGIN',interns:[selected,other]};
const result={status:'VERIFIED_READ',access:{userId:'shared',moduleRole:'Employee',attendanceWritesAccepted:false},
 ojtRoster:roster,records:[{id:'shared-record'}]};
const now=new Date('2026-11-30T07:21:00.000Z');
const cliveRow={id:'41000000-0000-4000-8000-000000000001',internId:internA,
 name:selected.name,clockIn:'2026-11-30T01:00:57.000Z',clockOut:null,
 location:'Offsite (Home)',workNote:'Working on UI design for boards'};
const otherRow={id:'41000000-0000-4000-8000-000000000002',internId:internB,
 name:other.name,clockIn:'2026-11-30T02:00:00.000Z',clockOut:'2026-11-30T06:00:00.000Z',
 location:'Office-Base Duty',workNote:''};
const sharedRead={internId:internA,log:{scope:'AUTHORIZED_WORKSPACE_TEAM',rows:[]},
 internAttendance:[cliveRow,otherRow],overtime:[]};
const personalEmpty={internId:internA,name:selected.name,records:[],active:null};

test('Clive Clock hydrates an existing active session from the signed Log snapshot',()=>{
 const attendance=reconcileOjtAttendanceSnapshot(personalEmpty,sharedRead,internA);
 const view=projectTimeTrackerOjtView(result,selected,attendance,now);
 assert.equal(view.active.id,'ojt:'+cliveRow.id);
 assert.equal(view.records.length,1);
 assert.equal(view.access.attendanceWritesAccepted,false);
 assert.equal(view.access.ojtReadOnly,true);
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:attendance,now});
 assert.match(html,/data-session-state="active"/);
 assert.match(html,/End session/);
 assert.doesNotMatch(html,/Not clocked in/);
 assert.match(html,/Sessions today<\/span><strong>1<\/strong>/);
 assert.match(html,/data-tt-live-total=/);
 for(const tab of ['overview','clock','log','ot','reports','calendar','hours','monitor'])
  assert.ok(html.includes('data-target="'+tab+'"'),tab);
 assert.match(html,/data-action="tt-ojt-clock"/);
 assert.doesNotMatch(html,/tt-ojt-intern-select|Intern attendance|data-target="employees"|data-target="gps"/);
});

test('another intern cannot inherit Clive active session; switching back restores Clive only',()=>{
 const otherPersonal={internId:internB,name:other.name,records:[],active:null};
 const otherShared={...sharedRead,internId:internB};
 const otherAttendance=reconcileOjtAttendanceSnapshot(otherPersonal,otherShared,internB);
 const otherView=projectTimeTrackerOjtView(result,other,otherAttendance,now);
 assert.equal(otherView.active,null);
 assert.deepEqual(otherView.records.map(row=>row.id),['ojt:'+otherRow.id]);
 assert.equal(otherView.records.some(row=>row.id==='ojt:'+cliveRow.id),false);
 const otherHtml=renderTimeTrackerNative({result,ojtSelected:other,ojtAttendance:otherAttendance,now});
 assert.match(otherHtml,/data-session-state="idle"/);
 assert.match(otherHtml,/Not clocked in/);
 assert.doesNotMatch(otherHtml,/End session/);
 const cliveAgain=reconcileOjtAttendanceSnapshot(personalEmpty,sharedRead,internA);
 assert.equal(projectTimeTrackerOjtView(result,selected,cliveAgain,now).active.id,'ojt:'+cliveRow.id);
});

test('missing authoritative shared-read does not render a false idle Clock',()=>{
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:null,
  ojtError:'The signed shared OJT attendance read is not deployed. Apply the migration, then refresh.'});
 assert.match(html,/signed shared OJT attendance read is not deployed/i);
 assert.match(html,/data-action="tt-refresh"/);
 assert.doesNotMatch(html,/data-session-state="idle"/);
});
test('signed shared-read completion overrides a stale active personal snapshot',()=>{
 const personal={internId:internA,name:selected.name,records:[{
  id:cliveRow.id,clockIn:cliveRow.clockIn,clockOut:null,location:cliveRow.location,
  workNote:cliveRow.workNote,status:'Active'
 }],active:{id:cliveRow.id,status:'Active'}};
 const completed={...cliveRow,clockOut:'2026-11-30T07:00:00.000Z'};
 const attendance=reconcileOjtAttendanceSnapshot(personal,
  {...sharedRead,internAttendance:[completed,otherRow]},internA);
 const view=projectTimeTrackerOjtView(result,selected,attendance,now);
 assert.equal(view.active,null);
 assert.equal(view.records[0].status,'Completed');
});
