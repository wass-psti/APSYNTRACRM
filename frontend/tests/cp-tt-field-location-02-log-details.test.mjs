import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timeTrackerLogNoteView,renderTimeTrackerLog} from '../time-tracker-log.js';

// CP-TT-FIELD-LOCATION-02 — the place named at clock-in is shown in the log
// details, the way the Offsite (Home) work plan always has been.

const base={id:'rec-1',ownerId:'cloud:u1',name:'Fabian D. Cataytay',department:'Engineering',
 clockIn:'2026-12-22T08:52:41+08:00',clockOut:'2026-12-22T18:00:00+08:00',
 status:'Completed',classification:'Late'};

test('the note view names a field place and keeps the offsite wording',()=>{
 for(const location of ['Local Field Works','Out of Town Assignment','International Field Assignments']){
  const view=timeTrackerLogNoteView({location,workNote:'Shangri-La Mactan, Cebu'});
  assert.equal(view.field,true,location);
  assert.equal(view.visible,true,location);
  assert.equal(view.correctable,true,location);
  assert.equal(view.label,'Specific Field Works Location',location);
  assert.equal(view.inlineLabel,'Specific Field Works Location',location);
  assert.equal(view.text,'Shangri-La Mactan, Cebu',location);
 }
 const home=timeTrackerLogNoteView({location:'Offsite (Home)',workNote:'Drafting the Q1 report'});
 assert.equal(home.field,false);
 assert.equal(home.label,'Offsite work note','established offsite wording is unchanged');
 assert.equal(home.inlineLabel,'Offsite Work Note');
});

test('a location that carries no note shows none, unless one was left behind',()=>{
 const office=timeTrackerLogNoteView({location:'Office-Base Duty',workNote:''});
 assert.equal(office.visible,false);
 assert.equal(office.correctable,false);
 // A note corrected onto a record keeps showing even if the location changed later.
 const corrected=timeTrackerLogNoteView({location:'Office-Base Duty',workNote:'kept',noteHistory:[{at:'2026-12-20'}]});
 assert.equal(corrected.visible,true);
 assert.equal(timeTrackerLogNoteView(null).visible,false,'a missing row must not throw');
 assert.equal(timeTrackerLogNoteView({location:'Local Field Works'}).visible,false,
  'a field log recorded before this rule simply has no place yet');
});

const now=new Date('2026-12-23T09:00:00+08:00');
// The inline detail sits inside each row's <details>; the modal opens on click.
const inlineDetail=row=>renderTimeTrackerLog({records:[row],now});
const modalDetail=row=>renderTimeTrackerLog({records:[row],now,expandedRecordIds:[row.id]});

test('the Log detail shows the field place under its own heading',()=>{
 const row={...base,location:'Local Field Works',workNote:'Shangri-La Mactan, Cebu'};
 const modal=modalDetail(row);
 assert.match(modal,/tt-record-note-card"><h4>Specific Field Works Location<\/h4>/);
 assert.match(modal,/tt-record-note-text">Shangri-La Mactan, Cebu</);
 assert.doesNotMatch(modal,/Offsite work note/);
 const inline=inlineDetail(row);
 assert.match(inline,/tt-log-offsite-note"><strong>Specific Field Works Location<\/strong> Shangri-La Mactan, Cebu/);
});

test('the Log detail still shows an Offsite (Home) work plan exactly as before',()=>{
 const row={...base,location:'Offsite (Home)',workNote:'Drafting the Q1 report'};
 assert.match(modalDetail(row),/tt-record-note-card"><h4>Offsite work note<\/h4>/);
 assert.match(inlineDetail(row),/tt-log-offsite-note"><strong>Offsite Work Note<\/strong> Drafting the Q1 report/);
});

test('office work shows no note section at all',()=>{
 const row={...base,location:'Office-Base Duty',workNote:''};
 assert.doesNotMatch(modalDetail(row),/tt-record-note-card/);
 assert.doesNotMatch(inlineDetail(row),/tt-log-offsite-note/);
});

test('the escaped place cannot inject markup',()=>{
 const row={...base,location:'Local Field Works',workNote:'<img src=x onerror=alert(1)>'};
 for(const html of [modalDetail(row),inlineDetail(row)]){
  assert.doesNotMatch(html,/<img src=x/);
  assert.match(html,/&lt;img src=x/);
 }
});

test('the React detail panel and the HR editors read the same note view',()=>{
 const details=readFileSync(new URL('../apps/TimeTracker/ui/components/TimeTrackerLogDetails.js',import.meta.url),'utf8');
 const editors=readFileSync(new URL('../apps/TimeTracker/ui/components/TimeTrackerLogCorrectionEditors.js',import.meta.url),'utf8');
 const dialogs=readFileSync(new URL('../apps/TimeTracker/ui/components/TimeTrackerLogAdminDialogs.js',import.meta.url),'utf8');
 for(const [name,source] of [['details',details],['editors',editors]]){
  assert.match(source,/timeTrackerLogNoteView/,name+' must use the shared note view');
 }
 // No surface may decide the note by hard-coding the Offsite (Home) location.
 assert.doesNotMatch(details,/location === "Offsite \(Home\)"\s*(\|\||&&)[^\n]*workNote/,
  'the React detail must not gate the note on Offsite (Home)');
 assert.doesNotMatch(details,/"Offsite work note"/,'the heading comes from the note view');
 assert.doesNotMatch(editors,/section\("Offsite note"/,'the section heading comes from the note view');
 assert.match(dialogs,/noteRule\.required/,'the manual dialog requires the note by the shared rule');
});
