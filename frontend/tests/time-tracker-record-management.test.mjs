import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 buildTimeTrackerAdminPatch,parseTimeTrackerAdminDateTime,
 renderTimeTrackerAdminEditor,renderTimeTrackerAdminDeleteDialog,timeTrackerAdminDateTimeLocal,
 TT_ADMIN_RECORD_LIMIT
} from '../time-tracker-record-management.js';
import {creditedAttendanceRecordMs} from '../time-tracker-policy.js';
import {renderTimeTrackerLog} from '../time-tracker-log.js';
import {renderTimeTrackerNative} from '../time-tracker-ui.js';

const adminId='00000000-0000-4000-8000-000000000003';
const employeeId='00000000-0000-4000-8000-000000000004';
const recordId='00000000-0000-4000-8000-000000000020';
const makeGeo=(latitude=10.3,longitude=123.9,accuracy=35)=>({
 status:'captured',source:'browser-geolocation',latitude,longitude,accuracy,
 capturedAt:'2026-11-16T00:15:00.000Z'
});
const completedRecord=()=>({
 id:recordId,ownerId:`cloud:${employeeId}`,ownerName:'Test Employee',
 clockIn:{timestamp:'2026-11-16T00:15:00.000Z',location:'Office-Base Duty',
  department:'Information Technology',geo:makeGeo()},
 clockOut:{timestamp:'2026-11-16T08:15:00.000Z',location:'Office-Base Duty',
  department:'Information Technology',geo:makeGeo(10.31,123.91,36)},
 creditedMsOverride:null
});
const activeRecord=()=>({...completedRecord(),id:'00000000-0000-4000-8000-000000000023',clockOut:null});
const departmentCatalog=[
 {id:'10000000-0000-4000-8000-000000000101',name:'HR',assignedCount:2},
 {id:'10000000-0000-4000-8000-000000000102',name:'Engineering',assignedCount:4},
 {id:'10000000-0000-4000-8000-000000000103',name:'Finance and Accounting',assignedCount:1},
 {id:'10000000-0000-4000-8000-000000000104',name:'Information Technology',assignedCount:3},
 {id:'10000000-0000-4000-8000-000000000105',name:'OJT',assignedCount:0},
 {id:'10000000-0000-4000-8000-000000000106',name:'Quality Assurance',assignedCount:0}
];
const buildPatch=(data,options={})=>buildTimeTrackerAdminPatch(data,{
 departments:departmentCatalog,...options
});
const form=(values={})=>{
 const data=new FormData();
 for(const [key,value] of Object.entries(values))data.set(key,String(value));
 return data;
};
const geoFields=(prefix,lat=10.32,lon=123.92,accuracy=12)=>({
 [`${prefix}latitude`]:lat,[`${prefix}longitude`]:lon,[`${prefix}accuracy`]:accuracy
});

test('Philippine date-time editor round-trips without depending on device timezone',()=>{
 const value='2026-11-16T08:15:00.000Z';
 assert.equal(timeTrackerAdminDateTimeLocal(value),'2026-11-16T16:15');
 assert.equal(parseTimeTrackerAdminDateTime('2026-11-16T16:15'),value);
 assert.throws(()=>parseTimeTrackerAdminDateTime('2026-02-31T16:15'));
});

test('individual edit builds a sparse patch for employee, timestamps, GPS, status and duration',()=>{
 const record=completedRecord();
 const {patch,reason}=buildPatch(form({
  employeeId:adminId,location:'Local Field Works',department:'Engineering',
  status:'Completed',clockInAt:'2026-11-16T17:00',...geoFields('clockInGeo'),
  clockOutAt:'2026-11-16T18:00',...geoFields('clockOutGeo',10.33,123.93,13),
  durationMode:'manual',durationHours:'01:30:00',reason:'Corrected from signed supporting record'
 }),{mode:'single',record:activeRecord()});
 assert.equal(patch.employeeId,adminId);
 assert.equal(patch.location,'Local Field Works');
 assert.equal(patch.department,'Engineering');
 assert.equal(patch.status,'Completed');
 assert.equal(patch.clockInAt,'2026-11-16T09:00:00.000Z');
 assert.equal(patch.clockOutAt,'2026-11-16T10:00:00.000Z');
 assert.deepEqual(patch.clockInGeo,{latitude:10.32,longitude:123.92,accuracy:12});
 assert.deepEqual(patch.clockOutGeo,{latitude:10.33,longitude:123.93,accuracy:13});
 assert.equal(patch.creditedMsOverride,5400000);
 assert.equal(reason,'Corrected from signed supporting record');
});

test('individual edit leaves unchanged fields out of the patch',()=>{
 const {patch}=buildPatch(form({location:'Local Field Works'}),{
  mode:'single',record:completedRecord()
 });
 assert.deepEqual(patch,{location:'Local Field Works'});
});

test('editing unrelated fields preserves original timestamp seconds and milliseconds',()=>{
 const record=completedRecord();
 record.clockIn.timestamp='2026-11-16T00:15:31.417Z';
 record.clockOut.timestamp='2026-11-16T08:15:42.123Z';
 const {patch}=buildPatch(form({
  department:'Engineering',
  clockInAt:timeTrackerAdminDateTimeLocal(record.clockIn.timestamp,{seconds:true}),
  clockOutAt:timeTrackerAdminDateTimeLocal(record.clockOut.timestamp,{seconds:true})
 }),{mode:'single',record});
 assert.deepEqual(patch,{department:'Engineering'});
});

test('a malformed Clock-Out is treated as active and requires a valid completion fix',()=>{
 const record={...activeRecord(),clockOut:{timestamp:'invalid',geo:null}};
 assert.throws(()=>buildPatch(form({status:'Completed'}),{
  mode:'single',record
 }),/Clock-Out timestamp and GPS/);
 const {patch}=buildPatch(form({
  status:'Completed',clockOutAt:'2026-11-16T17:00',
  ...geoFields('clockOutGeo',10.33,123.93,15)
 }),{mode:'single',record});
 assert.equal(patch.status,'Completed');
 assert.equal(patch.clockOutAt,'2026-11-16T09:00:00.000Z');
});

test('time corrections reject Clock-Out values earlier than Clock-In',()=>{
 assert.throws(()=>buildPatch(form({
  clockInAt:'2026-11-16T18:00',clockOutAt:'2026-11-16T17:00'
 }),{mode:'single',record:completedRecord()}),/Clock-Out must be at or after Clock-In/);
});

test('a location correction also reconciles a differing Clock-Out location',()=>{
 const record=completedRecord();
 record.clockOut.location='Offsite (Home)';
 const {patch}=buildPatch(form({location:'Office-Base Duty'}),{
  mode:'single',record
 });
 assert.deepEqual(patch,{location:'Office-Base Duty'});
});

test('automatic duration clears a previous manual override',()=>{
 const record={...completedRecord(),creditedMsOverride:3600000};
 const {patch}=buildPatch(form({durationMode:'auto'}),{mode:'single',record});
 assert.deepEqual(patch,{creditedMsOverride:null});
});

test('time correction preserves an explicitly selected manual duration override',()=>{
 const {patch}=buildPatch(form({
  clockOutAt:'2026-11-16T18:15',durationMode:'manual',durationHours:'01:00:00'
 }),{mode:'single',record:completedRecord()});
 assert.equal(patch.creditedMsOverride,3600000);
 assert.equal(patch.clockOutAt,'2026-11-16T10:15:00.000Z');
});

test('bulk edit applies only populated fields to every selected record',()=>{
 const {patch}=buildPatch(form({
  location:'Out of Town Assignment',department:'Finance and Accounting'
 }),{mode:'bulk',records:[completedRecord(),activeRecord()]});
 assert.deepEqual(patch,{location:'Out of Town Assignment',department:'Finance and Accounting'});
});

test('bulk completion of active sessions requires common Clock-Out time and GPS',()=>{
 const records=[activeRecord(),completedRecord()];
 assert.throws(()=>buildPatch(form({status:'Completed'}),{
  mode:'bulk',records
 }),/Clock-Out timestamp and GPS/);
 const {patch}=buildPatch(form({
  status:'Completed',clockOutAt:'2026-11-16T17:00',
  ...geoFields('clockOutGeo',10.33,123.93,15)
 }),{mode:'bulk',records});
 assert.equal(patch.status,'Completed');
 assert.equal(patch.clockOutAt,'2026-11-16T09:00:00.000Z');
 assert.deepEqual(patch.clockOutGeo,{latitude:10.33,longitude:123.93,accuracy:15});
});

test('single active record cannot be completed without a new Clock-Out GPS fix',()=>{
 assert.throws(()=>buildPatch(form({status:'Completed',clockOutAt:'2026-11-16T17:00'}),{
  mode:'single',record:activeRecord()
 }),/Clock-Out timestamp and GPS/);
});

test('invalid GPS coordinates, incomplete fixes and excessive duration are rejected',()=>{
 assert.throws(()=>buildPatch(form({
  ...geoFields('clockInGeo',91,123,10)
 }),{mode:'single',record:completedRecord()}),/GPS coordinates/);
 assert.throws(()=>buildPatch(form({
  clockInGeolatitude:10.3,clockInGeolongitude:123.9
 }),{mode:'single',record:completedRecord()}),/requires latitude/);
 assert.throws(()=>buildPatch(form({
  durationMode:'manual',durationHours:'745:00:00'
 }),{mode:'single',record:completedRecord()}),/maximum 744 hours/);
});

test('empty edit is rejected and duration cannot be manually assigned to an active session',()=>{
 assert.throws(()=>buildPatch(form(),{mode:'single',record:completedRecord()}),/No attendance fields/);
 assert.throws(()=>buildPatch(form({durationMode:'manual',durationHours:'01:00:00'}),{
  mode:'single',record:activeRecord()
 }),/completed attendance/);
});

test('rendered System Admin editor exposes correction fields and escapes employee names',()=>{
 const html=renderTimeTrackerAdminEditor({
  editor:{mode:'single',recordIds:[recordId],records:[completedRecord()]},
  directory:[{id:employeeId,displayName:'<img src=x onerror=alert(1)>'}]
 });
 for(const field of ['employeeId','location','department','status','clockInAt','clockInGeolatitude',
  'clockOutAt','clockOutGeolatitude','durationMode','durationHours','reason'])
  assert.match(html,new RegExp(`name="${field}"`));
 assert.match(html,/role="dialog"/);
 assert.match(html,/aria-modal="true"/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
 assert.doesNotMatch(html,/<img src=x/);
});

test('department options follow the signed Employees catalog and include OJT plus newly added departments',()=>{
 const single=renderTimeTrackerAdminEditor({
  editor:{mode:'single',recordIds:[recordId],records:[completedRecord()]},
  departments:departmentCatalog
 });
 const singleOptions=single.match(/<select name="department"[^>]*>([\s\S]*?)<\/select>/)?.[1]||'';
 const singleValues=[...singleOptions.matchAll(/<option value="([^"]*)"/g)].map(match=>match[1]);
 assert.deepEqual(singleValues,departmentCatalog.map(row=>row.name));
 assert.ok(singleValues.includes('OJT'));
 assert.ok(singleValues.includes('Quality Assurance'));
 assert.ok(!singleValues.includes('General Administration'));

 const bulk=renderTimeTrackerAdminEditor({
  editor:{mode:'bulk',recordIds:[recordId,'00000000-0000-4000-8000-000000000023'],
   records:[completedRecord(),activeRecord()]},
  departments:departmentCatalog
 });
 const bulkOptions=bulk.match(/<select name="department"[^>]*>([\s\S]*?)<\/select>/)?.[1]||'';
 const bulkValues=[...bulkOptions.matchAll(/<option value="([^"]*)"/g)].map(match=>match[1]);
 assert.equal(bulkValues[0],'');
 assert.deepEqual(bulkValues.slice(1),departmentCatalog.map(row=>row.name));
});

test('department changes accept OJT and catalog additions but reject values absent from Employees',()=>{
 const ojt=buildPatch(form({department:'OJT'}),{mode:'single',record:completedRecord()});
 assert.deepEqual(ojt.patch,{department:'OJT'});
 const custom=buildPatch(form({department:'Quality Assurance'}),{
  mode:'single',record:completedRecord()
 });
 assert.deepEqual(custom.patch,{department:'Quality Assurance'});
 assert.throws(()=>buildTimeTrackerAdminPatch(form({department:'General Administration'}),{
  mode:'single',record:completedRecord(),departments:departmentCatalog
 }),/TimeTracker Employees list/);
});

test('missing catalog disables department changes while preserving the current historical value',()=>{
 const html=renderTimeTrackerAdminEditor({
  editor:{mode:'single',recordIds:[recordId],records:[completedRecord()]},
  departments:[]
 });
 const select=html.match(/<select name="department"[^>]*>[\s\S]*?<\/select>/)?.[0]||'';
 assert.match(select,/disabled/);
 assert.match(select,/value="Information Technology" selected/);
 const {patch}=buildTimeTrackerAdminPatch(form({location:'Offsite (Home)'}),{
  mode:'single',record:completedRecord(),departments:[]
 });
 assert.deepEqual(patch,{location:'Offsite (Home)'});
});

test('native TimeTracker Log passes the signed Employees department catalog into Edit record',()=>{
 const logRow={
  id:recordId,ownerId:'cloud:'+employeeId,name:'Test Employee',
  clockIn:'2026-11-16T00:15:00.000Z',clockOut:'2026-11-16T08:15:00.000Z',
  location:'Office-Base Duty',department:'Information Technology',
  status:'Completed',classification:'On time',creditedMs:28800000
 };
 const html=renderTimeTrackerNative({
  result:{
   status:'VERIFIED_READ',
   access:{moduleRole:'System Admin',departmentCatalog:{departments:departmentCatalog}},
   log:{scope:'AUTHORIZED_WORKSPACE_TEAM',rows:[logRow]},
   records:[]
  },
  view:'log',adminEligible:true,adminFullAccess:true,
  adminEditor:{mode:'single',recordIds:[recordId],records:[completedRecord()]}
 });
 assert.match(html,/option value="OJT"/);
 assert.match(html,/option value="Quality Assurance"/);
 assert.doesNotMatch(html,/option value="General Administration"/);
});

test('individual and bulk editors expose consistent redesigned context and guidance',()=>{
 const single=renderTimeTrackerAdminEditor({
  editor:{mode:'single',recordIds:[recordId],records:[completedRecord()]}
 });
 assert.match(single,/data-tt-edit-record/);
 assert.match(single,/Test Employee · Office-Base Duty · Nov 16, 2026/);
 assert.match(single,/tt-edit-record-clocks/);
 assert.match(single,/Working duration \(advanced\)/);
 assert.doesNotMatch(single,/tt-admin-record-context|INDIVIDUAL CORRECTION/);
 assert.match(single,/data-tt-admin-dialog/);
 assert.match(single,/Changes are saved to the existing attendance record/);
 const bulk=renderTimeTrackerAdminEditor({
  editor:{mode:'bulk',recordIds:[recordId,'00000000-0000-4000-8000-000000000023'],records:[completedRecord(),activeRecord()]}
 });
 assert.match(bulk,/tt-admin-bulk-guidance/);
 assert.match(bulk,/2 records selected/);
 assert.match(bulk,/BULK CORRECTION/);
 assert.match(bulk,/Blank fields are preserved/);
});

test('individual attendance editor exposes one keyboard-accessible internal scroll region',()=>{
 const html=renderTimeTrackerAdminEditor({
  editor:{mode:'single',recordIds:[recordId],records:[completedRecord()]}
 });
 assert.match(html,/class="tt-admin-editor-body" data-tt-edit-record-scroll-region role="region" aria-label="Attendance record fields" tabindex="0"/);
 const css=readFileSync(new URL('../time-tracker-log-admin.css',import.meta.url),'utf8');
 assert.match(css,/\.tt-admin-editor-fields\{\s*display:flex;flex:1 1 auto;flex-direction:column;min-width:0;min-height:0;\s*overflow:hidden/);
 assert.match(css,/\.tt-admin-editor-body\{\s*display:grid;flex:1 1 auto;min-width:0;min-height:0;width:100%;\s*max-height:calc\(100dvh - 240px\);[\s\S]*?overflow-y:auto;overflow-x:hidden/);
 assert.match(css,/-webkit-overflow-scrolling:touch/);
 assert.match(css,/data-tt-edit-record-scroll-region\]:focus-visible/);
});

test('individual and bulk deletion use a custom accessible confirmation dialog',()=>{
 const single=renderTimeTrackerAdminDeleteDialog({
  confirmation:{recordIds:[recordId],records:[{name:'Test Employee'}]}
 });
 assert.match(single,/role="alertdialog"/);
 assert.match(single,/aria-modal="true"/);
 assert.match(single,/Delete attendance record/);
 assert.match(single,/Test Employee/);
 assert.match(single,/tt-log-admin-delete-confirm/);
 assert.match(single,/Audit evidence is retained/);
 const bulk=renderTimeTrackerAdminDeleteDialog({
  confirmation:{recordIds:[recordId,'00000000-0000-4000-8000-000000000023'],
   records:[{name:'Test Employee'},{name:'Second Employee'}]}
 });
 assert.match(bulk,/Delete selected attendance records/);
 assert.match(bulk,/2 attendance records/);
 assert.match(bulk,/Second Employee/);
 assert.match(bulk,/Delete 2 records/);
 assert.equal(renderTimeTrackerAdminDeleteDialog({confirmation:null}),'');
});

test('bulk editor leaves fields unchanged unless explicitly populated',()=>{
 const html=renderTimeTrackerAdminEditor({
  editor:{mode:'bulk',recordIds:[recordId,'00000000-0000-4000-8000-000000000023'],records:[completedRecord(),activeRecord()]},
  directory:[{id:employeeId,displayName:'Test Employee'}]
 });
 assert.match(html,/2 selected records/);
 assert.match(html,/value="" selected>No change/);
 assert.match(html,/Leave unchanged/);
});

test('attendance Log management controls are absent for non-System Admin users',()=>{
 const html=renderTimeTrackerLog({records:[{
  id:recordId,ownerId:`cloud:${employeeId}`,name:'Test Employee',
  department:'Information Technology',location:'Office-Base Duty',
  clockIn:'2026-11-16T00:15:00.000Z',clockOut:'2026-11-16T08:15:00.000Z',
  status:'Completed',classification:'Late',creditedMs:28800000
 }],now:new Date('2026-11-16T10:00:00.000Z'),adminEligible:false});
 assert.doesNotMatch(html,/tt-log-admin-toolbar/);
 assert.doesNotMatch(html,/data-tt-log-select/);
 assert.doesNotMatch(html,/tt-log-admin-edit/);
 assert.doesNotMatch(html,/tt-log-admin-delete/);
});

test('attendance Log management controls appear only when System Admin eligibility is supplied',()=>{
 const html=renderTimeTrackerLog({records:[{
  id:recordId,ownerId:`cloud:${employeeId}`,name:'Test Employee',
  department:'Information Technology',location:'Office-Base Duty',
  clockIn:'2026-11-16T00:15:00.000Z',clockOut:'2026-11-16T08:15:00.000Z',
  status:'Completed',classification:'Late',creditedMs:28800000
 }],now:new Date('2026-11-16T10:00:00.000Z'),adminEligible:true,
  selectedIds:[recordId],adminDirectory:[{id:employeeId,display_name:'Test Employee'}]});
 assert.match(html,/tt-log-admin-toolbar/);
 assert.match(html,/data-action="tt-log-admin-select-visible"/);
 assert.match(html,/tt-log-filterable aps-record-selectable is-selected board-row-selected/);
 assert.match(html,/data-action="tt-log-open-detail"/);
 assert.doesNotMatch(html,/type="checkbox"/);
 assert.match(html,/data-action="tt-log-admin-edit"/);
 assert.match(html,/data-action="tt-log-admin-delete"/);
 assert.match(html,/data-action="tt-log-admin-bulk-edit"/);
 assert.match(html,/data-action="tt-log-admin-bulk-delete"/);
});

test('manual credited duration overrides the normal break calculation only on completed records',()=>{
 const record={...completedRecord(),creditedMsOverride:5400000};
 assert.equal(creditedAttendanceRecordMs(record,record.clockIn.timestamp,record.clockOut.timestamp),5400000);
 assert.equal(creditedAttendanceRecordMs(activeRecord(),activeRecord().clockIn.timestamp,null),null);
});

test('bulk management limit remains bounded',()=>assert.equal(TT_ADMIN_RECORD_LIMIT,100));

test('IT Administrator time-only editor cannot expose delete, GPS, employee, status or department changes',()=>{
 const completed=renderTimeTrackerAdminEditor({
  editor:{mode:'single',records:[completedRecord()],recordIds:[recordId]},
  timeOnly:true
 });
 for(const name of ['clockInAt','clockOutAt','reason'])
  assert.match(completed,new RegExp('name="'+name+'"'));
 assert.match(completed,/Correction note \(optional\)/);
 assert.doesNotMatch(completed,/minlength="10"|name="reason"[^>]*required/);
 for(const blocked of ['employeeId','clockInGeo','clockOutGeo','durationMode','name="status"'])
  assert.doesNotMatch(completed,new RegExp(blocked));
 const active=renderTimeTrackerAdminEditor({
  editor:{mode:'single',records:[activeRecord()],recordIds:[recordId]},
  timeOnly:true
 });
 assert.match(active,/Active clock-in session/);
 assert.doesNotMatch(active,/name="clockOutAt"/);
 assert.doesNotMatch(active,/Delete record/);
});

test('reference editor uses separate PHT date and 12-hour time fields without changing the sparse patch',()=>{
 const record=completedRecord();
 record.clockIn.timestamp='2026-11-16T00:15:31.417Z';
 record.clockOut.timestamp='2026-11-16T08:15:42.123Z';
 const html=renderTimeTrackerAdminEditor({editor:{mode:'single',records:[record]}});
 assert.match(html,/name="clockInDate" type="date" value="2026-11-16"/);
 assert.match(html,/name="clockInAt" type="text" value="08:15:31 AM"/);
 assert.match(html,/name="clockOutDate" type="date" value="2026-11-16"/);
 assert.match(html,/name="clockOutAt" type="text" value="04:15:42 PM"/);
 const {patch}=buildPatch(form({
  department:'Engineering',clockInDate:'2026-11-16',clockInAt:'08:15:31 AM',
  clockOutDate:'2026-11-16',clockOutAt:'04:15:42 PM',durationMode:'auto'
 }),{mode:'single',record});
 assert.deepEqual(patch,{department:'Engineering'});
 const changed=buildPatch(form({
  clockOutDate:'2026-11-17',clockOutAt:'12:05 AM'
 }),{mode:'single',record});
 assert.equal(changed.patch.clockOutAt,'2026-11-16T16:05:00.000Z');
});
test('reference edit preserves active sessions, manual override visibility, and separate restricted dialogs',()=>{
 const active=activeRecord();
 const html=renderTimeTrackerAdminEditor({editor:{mode:'single',records:[active]},busy:true,error:'Save failed'});
 assert.match(html,/name="clockOutDate" type="date" value=""/);
 assert.match(html,/name="clockOutAt" type="text" value=""/);
 assert.match(html,/fieldset class="tt-admin-editor-fields" disabled/);
 assert.match(html,/role="alert">Save failed/);
 assert.match(html,/Saving changes/);
 const {patch}=buildPatch(form({
  department:'Engineering',clockInDate:'2026-11-16',clockInAt:'08:15 AM',
  clockOutDate:'',clockOutAt:'',status:'Active',durationMode:'auto'
 }),{mode:'single',record:active});
 assert.deepEqual(patch,{department:'Engineering'});
 assert.match(renderTimeTrackerAdminEditor({editor:{mode:'single',records:[{...completedRecord(),creditedMsOverride:3600000}]}}),/<details class="tt-edit-record-advanced" open>/);
 assert.doesNotMatch(renderTimeTrackerAdminEditor({editor:{mode:'single',records:[active]},timeOnly:true}),/data-tt-edit-record/);
 assert.doesNotMatch(renderTimeTrackerAdminEditor({editor:{mode:'bulk',records:[active],recordIds:[active.id]}}),/data-tt-edit-record/);
});


test('second-precision edits preserve untouched milliseconds and accept legacy minute-only input',()=>{
 const record=completedRecord();
 record.clockIn.timestamp='2026-11-16T00:15:31.417Z';
 assert.equal(parseTimeTrackerAdminDateTime('2026-11-16T08:15',{seconds:true}),'2026-11-16T00:15:00.000Z');
 assert.equal(parseTimeTrackerAdminDateTime('2026-11-16 08:15 AM',{seconds:true}),'2026-11-16T00:15:00.000Z');
 assert.throws(()=>parseTimeTrackerAdminDateTime('2026-02-31T08:15:31',{seconds:true}));
 assert.throws(()=>parseTimeTrackerAdminDateTime('2026-11-16T08:15:60',{seconds:true}));
 assert.throws(()=>buildPatch(form({clockInAt:'2026-11-16T08:15:31'}),{record}),/No attendance fields have changed/);
 assert.deepEqual(buildPatch(form({clockInDate:'2026-11-16',clockInAt:'08:15:37 AM'}),{record}).patch,{clockInAt:'2026-11-16T00:15:37.000Z'});
 assert.deepEqual(buildPatch(form({clockInDate:'2026-11-16',clockInAt:'08:15 AM'}),{record}).patch,{clockInAt:'2026-11-16T00:15:00.000Z'});
});
