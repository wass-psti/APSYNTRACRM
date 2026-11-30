import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTimeTrackerOjtView,renderTimeTrackerNative} from '../time-tracker-ui.js';

const selected={id:'intern-a',name:'Test Intern'};
const result={status:'VERIFIED_READ',access:{userId:'shared',moduleRole:'Employee',attendanceWritesAccepted:false},
 ojtRoster:{mode:'SHARED_LOGIN',interns:[selected]},records:[{id:'shared-record'}]};
const personal={internId:selected.id,name:selected.name,records:[{
 id:'session-a',clockIn:'2026-11-30T00:00:00Z',clockOut:null,location:'Office-Base Duty',workNote:'',status:'Active'
 }]};

test('verified intern opens the standard Clock and employee tabs without a second identity selector',()=>{
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:personal});
 for(const tab of ['overview','clock','log','ot','reports','calendar','hours','monitor'])
  assert.ok(html.includes('data-target="'+tab+'"'),tab);
 assert.match(html,/id="tt-clock-hours"/);
 assert.match(html,/data-action="tt-ojt-clock"/);
 assert.doesNotMatch(html,/tt-ojt-intern-select|Intern attendance|data-target="employees"|data-target="gps"/);
});
test('missing or mismatched verified selection cannot display another intern or normal clock controls',()=>{
 assert.equal(projectTimeTrackerOjtView(result,selected,{...personal,internId:'other'}),null);
 const html=renderTimeTrackerNative({result,ojtSelected:selected});
 assert.doesNotMatch(html,/tt-ojt-intern-select|tt-ojt-clock|tt-clock-form/);
});
test('personal hours and clock projection excludes shared account history and ordinary write authority',()=>{
 const view=projectTimeTrackerOjtView(result,selected,personal);
 assert.equal(view.records.length,1);
 assert.equal(view.active.id,'ojt:session-a');
 assert.equal(view.access.attendanceWritesAccepted,false);
 assert.equal(view.access.ojtReadOnly,true);
 assert.equal(view.records[0].name,selected.name);
 assert.equal(result.access.userId,'shared');
});
