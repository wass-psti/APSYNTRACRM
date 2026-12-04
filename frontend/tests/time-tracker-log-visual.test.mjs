import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 renderTimeTrackerLog,filterTimeTrackerLogRows,timeTrackerLogSummary
} from '../time-tracker-log.js';

const now=new Date('2026-11-02T10:00:00Z');
const records=[
 {id:'today',ownerId:'cloud:one',name:'Employee One',
  clockIn:'2026-11-02T01:00:00Z',clockOut:null,
  department:'Engineering',location:'Office-Base Duty',
  status:'Active',classification:'Late',creditedMs:null},
 {id:'older',ownerId:'cloud:two',name:'Employee Two',
  clockIn:'2026-10-27T23:00:00Z',clockOut:'2026-10-28T09:00:00Z',
  department:'HR',location:'Local Field Works',
  status:'Completed',classification:'On time',creditedMs:32400000}
];

test('reference Log sections render on the existing signed history',()=>{
 const html=renderTimeTrackerLog({
  records,scope:'AUTHORIZED_WORKSPACE_TEAM',now
 });
 for(const heading of [
  'LOCATION DISTRIBUTION','DAILY OPERATIONS','SHIFT PROGRESS',
  'Attendance Records','AUDIT DETAILS','SHIFT SUMMARY',
  'DEVICE &amp; LOCATION','Precise GPS maps require a privileged signed session.'
 ])assert.ok(html.includes(heading),heading);
 for(const heading of [
  'Before 8 AM','Late Today','Still Working','No Time-Out',
  'Manual Edits','Stagnant (14h+)'
 ])assert.ok(html.includes(heading),heading);
 assert.match(html,/Oct 28, 2026/);
 assert.match(html,/Nov 2, 2026/);
 assert.match(html,/Employee One/);
 assert.match(html,/Employee Two/);
 assert.match(html,/class="tt-log-detail"/);
});

test('CSP-safe rendering never embeds precise location or invented scores',()=>{
 const html=renderTimeTrackerLog({
  records:[{...records[0],name:'<img src=x onerror=alert(1)>',
   latitude:6.91,longitude:125.49,audit:{score:100}}],
  now
 });
 assert.doesNotMatch(html,/<img src=x/);
 assert.match(html,/&lt;img/);
 assert.doesNotMatch(html,/style="/);
 assert.doesNotMatch(html,/125\.49|6\.91/);
 assert.match(html,/Evidence not independently verified/);
 assert.match(html,/Audit score/);
 assert.match(html,/Precise GPS maps require a privileged signed session/);
 const css=readFileSync('frontend/styles.css','utf8');
 assert.match(css,/CP-TT-LOG-VISUAL-03/);
 assert.match(css,/CP-TT-LOG-WIDTHS-CSP/);
});

test('today operations do not remove old authorized history',()=>{
 const html=renderTimeTrackerLog({records,now});
 assert.match(html,/1 earlier/);
 assert.equal(timeTrackerLogSummary(records,now).historical,1);
 assert.equal(filterTimeTrackerLogRows(records,{period:'all'},now).length,2);
 assert.equal(filterTimeTrackerLogRows(records,{period:'today'},now).length,1);
});

test('privileged signed GPS snapshot displays matching attendance fixes, not raw projection GPS',()=>{
 const gpsData={actorId:'bootstrap',workspaceId:'workspace',boardId:'board',
  ranges:[{from:'2026-11-01',to:'2026-11-02'}],
  events:[{userId:'one',recordId:'today',kind:'in',
    timestamp:'2026-11-02T01:00:00Z',latitude:10.234567,
    longitude:123.987654,accuracyM:12,source:'Browser GPS'},
   {userId:'two',recordId:'older',kind:'in',
    timestamp:'2026-10-28T01:00:00Z',latitude:11.34,
    longitude:124.55,accuracyM:20,source:'Browser GPS'}]};
 const privileged=renderTimeTrackerLog({records,gpsEligible:true,gpsData,now,mapEnabled:true});
 assert.match(privileged,/10\.234567, 123\.987654/);
 assert.match(privileged,/Recorded from signed GPS|Recorded<\/strong>/);
 assert.match(privileged,/Open point on map/);
 assert.match(privileged,/data-action="tt-log-gps-load"/);
 assert.match(privileged,/class="tt-map-host" data-map-scope="log"/);
 const mapped=renderTimeTrackerLog({records,gpsEligible:true,gpsData,now,mapEnabled:true});
 assert.match(mapped,/class="tt-map-host" data-map-scope="log"/);
 assert.doesNotMatch(mapped,/https:\/\/tiles\.openfreemap\.org/);
 assert.doesNotMatch(privileged,/11\.340000, 124\.550000/);
 const ordinary=renderTimeTrackerLog({records,gpsEligible:false,gpsData,now});
 assert.doesNotMatch(ordinary,/10\.234567|123\.987654|href="https:\/\/www\.openstreetmap\.org/);
 assert.doesNotMatch(ordinary,/data-action="tt-log-gps-load"/);
 assert.doesNotMatch(ordinary,/data-action="tt-map-enable"|data-map-scope="log"/);
 const foreign=renderTimeTrackerLog({records,gpsEligible:true,gpsData:{
  events:[{...gpsData.events[0],userId:'other-user'}],ranges:gpsData.ranges},now});
 assert.doesNotMatch(foreign,/10\.234567, 123\.987654/);
});
test('Log GPS loading uses dedicated signed RPC, maintains authorization and no broad GPS scope',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/async function loadTimeTrackerLogGps/);
 assert.match(app,/timeTracker\.gpsEvidence\(boardId,params\)/);
 assert.match(app,/if\(next==='log'\)await loadTimeTrackerLogGps\(\)/);
 assert.match(app,/case 'tt-log-gps-load'/);
 assert.match(app,/state\.ttLogGpsData=null/);
 const raw=readFileSync('frontend/time-tracker-native.js','utf8');
 assert.match(raw,/timetracker_gps_snapshot/);
});

test('GPS load retains expanded audit details and scopes errors to selected record',()=>{
 const pending=renderTimeTrackerLog({records,now,gpsEligible:true,gpsBusy:true,
  expandedRecordIds:['today']});
 assert.match(pending,/data-tt-log-detail-dialog/);
 assert.match(pending,/aria-modal="true"/);
 assert.match(pending,/data-action="tt-log-detail-close"/);
 assert.doesNotMatch(pending,/class="tt-log-detail" data-record-id="today" open/);
 assert.match(pending,/class="tt-log-detail" data-record-id="older"/);
 assert.doesNotMatch(pending,/data-record-id="older" open/);
 assert.match(pending,/Loading signed GPS evidence/);
 const failed=renderTimeTrackerLog({records,now,gpsEligible:true,
  expandedRecordIds:['today'],gpsError:'Signed GPS request failed validation.',
  gpsErrorRecordId:'today'});
 assert.match(failed,/data-tt-log-detail-dialog/);
 assert.equal((failed.match(/Signed GPS request failed validation\./g)||[]).length,1);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/function preserveTimeTrackerLogExpansion/);
  assert.ok(app.includes('state.ttLogExpandedIds=retainTimeTrackerLogDetailIds(state.ttAttendance,state.ttLogExpandedIds)'));
 assert.match(app,/preserveTimeTrackerLogExpansion\(\);/);
 assert.match(app,/state\.ttLogGpsErrorRecordId=record\?\.id/);
 assert.doesNotMatch(app,/state\.ttLogGpsData=null;\s*state\.ttLogGpsError='Signed GPS evidence could not be verified/);
});

test('authorized Log maps are automatically visible, dark theme switches and ordinary users remain redacted',()=>{
 const data={ranges:[{from:'2026-11-01',to:'2026-11-03'}],events:[
  {userId:'one',recordId:'today',kind:'in',timestamp:'2026-11-02T01:00:00Z',
   latitude:10.234567,longitude:123.987654,accuracyM:15,source:'Browser GPS'}]};
 const admin=renderTimeTrackerLog({records,now,gpsEligible:true,gpsData:data,
  expandedRecordIds:['today'],mapEnabled:true,mapTheme:'dark'});
 assert.match(admin,/data-map-scope="log"/);
 assert.match(admin,/data-action="tt-map-style" data-theme="dark" aria-pressed="true"/);
 assert.match(admin,/data-tt-log-detail-dialog/);
 assert.doesNotMatch(admin,/Enable street map/);
 const employee=renderTimeTrackerLog({records,now,gpsEligible:false,
  gpsData:data,mapEnabled:false});
 assert.doesNotMatch(employee,/123\.987654|data-map-scope="log"|data-action="tt-map-style"/);
});

// CP-TT-LOG-02: viewing a log never selects it; selection is the row checkbox only.
test('record click opens an accessible popup; the open row is highlighted but not selected',()=>{
 const html=renderTimeTrackerLog({records,now,expandedRecordIds:['today'],adminEligible:true,
  adminFullAccess:true,selectedIds:['today']});
 assert.match(html,/data-action="tt-log-open-detail" data-record-id="today"/);
 assert.match(html,/tt-log-filterable aps-record-selectable is-selected board-row-selected/);
 assert.match(html,/data-tt-log-detail-dialog data-record-id="today" role="dialog" aria-modal="true"/);
 assert.match(html,/aria-labelledby="tt-log-modal-title"/);
 assert.match(html,/data-action="tt-log-detail-close"/);
 assert.match(html,/data-action="tt-log-admin-select-visible"/);
 assert.doesNotMatch(html,/type="checkbox"|data-tt-log-select-all/);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/case 'tt-log-open-detail'/);
 assert.match(app,/case 'tt-log-detail-close'/);
 assert.match(app,/case 'tt-log-admin-select-visible'/);
 const viewOnly=renderTimeTrackerLog({records,now,expandedRecordIds:['today'],
  adminEligible:false,adminFullAccess:false});
 assert.match(viewOnly,/tt-log-filterable aps-record-selectable is-viewing"/);
 assert.doesNotMatch(viewOnly,/is-selected board-row-selected/);
 const viewed=renderTimeTrackerLog({records,now,expandedRecordIds:['today'],adminEligible:true,adminFullAccess:true});
 assert.match(viewed,/data-action="tt-log-row-select" data-record-id="today"/);
 assert.doesNotMatch(viewed,/aria-checked="true" aria-label="Select Employee One"/);
 assert.doesNotMatch(viewOnly,/data-action="tt-log-admin-edit"/);
});

test('clicking a log only opens its details; it never changes the selection',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const start=app.indexOf("case 'tt-log-open-detail':{");
 const end=app.indexOf("case 'tt-log-detail-close':{",start);
 assert.ok(start>=0&&end>start,'attendance detail handler exists');
 const handler=app.slice(start,end);
 assert.doesNotMatch(handler,/ttLogSelectedIds/);
 assert.match(handler,/state\.ttLogExpandedIds=\[id\];render\(\);/);
 assert.doesNotMatch(app,/case 'tt-log-detail-toggle-select'/);
});

test('admin edit or delete dialog temporarily replaces attendance details modal',()=>{
 const input={records,now,expandedRecordIds:['today'],adminEligible:true,adminFullAccess:true};
 const deleteDialog=renderTimeTrackerLog({...input,adminDeleteConfirm:{
  recordIds:['today'],records:[{name:'Employee One'}]
 }});
 assert.match(deleteDialog,/data-tt-admin-delete-backdrop/);
 assert.doesNotMatch(deleteDialog,/data-tt-log-detail-dialog/);
 const editDialog=renderTimeTrackerLog({...input,adminEditor:{
  mode:'single',timeOnly:true,recordIds:['today'],records:[{
   ownerName:'Employee One',clockIn:{timestamp:'2026-11-02T01:00:00Z'},clockOut:null
  }]
 }});
 assert.match(editDialog,/data-tt-admin-dialog/);
 assert.doesNotMatch(editDialog,/data-tt-log-detail-dialog/);
 const detail=renderTimeTrackerLog(input);
 assert.match(detail,/data-tt-log-detail-dialog/);
});

test('selected record uses responsive shift-first cards and live signed values',()=>{
 const note='<script>work plan</script>';
 const html=renderTimeTrackerLog({records:[{...records[1],location:'Offsite (Home)',workNote:note}],now,
  expandedRecordIds:['older'],adminEligible:true,adminFullAccess:true,selectedIds:['older']});
 const dialog=html.slice(html.indexOf('data-tt-log-detail-dialog'));
 assert.match(dialog,/tt-record-avatar" aria-hidden="true">ET<\/span>/);
 assert.match(dialog,/tt-record-chip-green">Completed/);
 assert.match(dialog,/tt-record-card tt-record-shift/);
 assert.match(dialog,/tt-record-card tt-record-details/);
 assert.match(dialog,/tt-record-card tt-record-evidence/);
 assert.match(dialog,/tt-record-card tt-record-location/);
 assert.match(dialog,/07:00 AM/);
 assert.match(dialog,/05:00 PM/);
 assert.match(dialog,/09:00:00/);
 assert.match(dialog,/&lt;script&gt;work plan&lt;\/script&gt;/);
 assert.doesNotMatch(dialog,/<script>|style="/);
 assert.match(dialog,/Not independently verified/);
 assert.doesNotMatch(dialog,/Remove selection|Select record|tt-log-detail-toggle-select/);
 assert.match(dialog,/tt-record-card tt-record-note-card"><h4>Offsite work note<\/h4>/);
 assert.ok(dialog.indexOf('tt-record-note-card')>dialog.indexOf('tt-record-shift')&&dialog.indexOf('tt-record-note-card')<dialog.indexOf('tt-record-details'),'note sits between Shift and Details');
 assert.match(dialog,/>Edit log<\/button>/);
 assert.match(dialog,/>Delete log<\/button>/);
 assert.match(dialog,/data-action="tt-log-admin-correct-time"/);
 const css=readFileSync('frontend/time-tracker-log-admin.css','utf8');
 assert.match(css,/\.tt-record-body\{[^}]*overflow-x:hidden/);
 assert.match(css,/\.tt-record-grid\{display:flex;flex-direction:column/);
});
