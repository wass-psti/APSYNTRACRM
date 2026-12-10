import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 renderTimeTrackerOvertime,timeTrackerOtMetrics,TT_OT_DEFAULT_FILTERS,TT_OT_STATUS_FILTERS
} from '../time-tracker-overtime.js';

// CP-TT-OT-UI-02: OT filing and list.
const now=new Date('2026-12-10T06:00:00.000Z'); // 2:00 PM PHT, Dec 10
const self='20000000-0000-4000-8000-000000000001';
const dale='21000000-0000-4000-8000-000000000001';
const rows=[
 {id:'today-pending',ownerId:'cloud:'+dale,name:'Dale Rusiana',date:'2026-12-09',status:'Submitted',
  durationMinutes:300,task:'Server migration',submittedAt:'2026-12-10T01:15:00.000Z',canDeleteRequest:true},
 {id:'old-approved',ownerId:'cloud:'+dale,name:'Dale Rusiana',date:'2026-12-08',status:'Approved',
  durationMinutes:240,task:'Inventory count',submittedAt:'2026-12-08T10:00:00.000Z',
  reviewerName:'Lucky Ampalayohan',decidedAt:'2026-12-09T02:30:00.000Z',canDeleteRequest:true},
 {id:'old-rejected',ownerId:'cloud:'+dale,name:'Dale Rusiana',date:'2026-12-07',status:'Rejected',
  durationMinutes:60,task:'Not needed overtime',submittedAt:'2026-12-07T10:00:00.000Z',
  reviewerName:'Lucky Ampalayohan',decidedAt:'2026-12-08T02:30:00.000Z'}
];
const managerAccess={manualOtManager:true,otContractActive:true,durationOtContractActive:true,userId:self,
 overviewDirectory:[{id:self,status:'active',display_name:'Lucky Ampalayohan'},{id:dale,status:'active',display_name:'Dale Rusiana'}]};
const employeeAccess={otContractActive:true,durationOtContractActive:true,userId:dale};

test('the OT list opens on Filed today and offers All, Pending, Approved and Rejected',()=>{
 assert.equal(TT_OT_DEFAULT_FILTERS.status,'Today');
 assert.deepEqual([...TT_OT_STATUS_FILTERS],['Today','All','Submitted','Approved','Rejected']);
 const m=timeTrackerOtMetrics(rows,{},now);
 assert.equal(m.status,'Today');
 assert.equal(m.filedToday,1);
 assert.deepEqual(m.statusRows.map(r=>r.id),['today-pending']);
 // Filed today ignores the week: a request filed today for last week still shows.
 const lastWeek=timeTrackerOtMetrics([{...rows[0],date:'2026-11-28'}],{},now);
 assert.equal(lastWeek.filedToday,1);
 const html=renderTimeTrackerOvertime({requests:rows,access:employeeAccess,now});
 assert.match(html,/data-status="Today" aria-pressed="true" class="is-active">Filed today <span>1<\/span>/);
 for(const label of ['All','Pending','Approved','Rejected'])assert.match(html,new RegExp('>'+label+' <span>'));
 assert.match(html,/Server migration/);
 assert.doesNotMatch(html,/Inventory count/);
 // Existing filters remain.
 assert.match(html,/data-action="tt-ot-prev"/);
 assert.match(html,/id="tt-ot-range-form"/);
 assert.match(html,/id="tt-ot-search"/);
});

test('requested and final OT are separate columns, final highlighted, with the break policy visible',()=>{
 const html=renderTimeTrackerOvertime({requests:rows,access:employeeAccess,filters:{status:'All'},now});
 assert.match(html,/<span>Requested<\/span><span title="[^"]*">Final OT<\/span>/);
 // 5h requested → 4h 30m final; 4h → 3h 30m; 1h stays 1h.
 assert.match(html,/class="tt-ot-reference-final tt-ot-final-submitted"[^>]*>4h 30m/);
 assert.match(html,/class="tt-ot-reference-final tt-ot-final-approved"[^>]*>3h 30m/);
 assert.match(html,/class="tt-ot-reference-final tt-ot-final-rejected"[^>]*>1h/);
 assert.match(html,/class="tt-ot-break-policy" role="note"><strong>30-minute break policy<\/strong>/);
 assert.match(html,/<span>Approved \(final\)<\/span><strong>3h 30m<\/strong>/);
});

test('filed and decided times show under the employee and the reviewer',()=>{
 const html=renderTimeTrackerOvertime({requests:rows,access:employeeAccess,filters:{status:'All'},now});
 assert.match(html,/<small class="tt-ot-filed">Filed <time datetime="2026-12-10T01:15:00.000Z">Dec 10, 2026, 9:15 AM<\/time><\/small>/);
 assert.match(html,/<small class="tt-ot-decided"><time datetime="2026-12-09T02:30:00.000Z">Dec 9, 2026, 10:30 AM<\/time><\/small>/);
 // Pending requests have no decision time.
 const pending=renderTimeTrackerOvertime({requests:[rows[0]],access:employeeAccess,now});
 assert.doesNotMatch(pending,/tt-ot-decided/);
});

test('one centered File Overtime button: managers file for themselves by default',()=>{
 const employee=renderTimeTrackerOvertime({requests:[],access:employeeAccess,now});
 assert.equal((employee.match(/>\+ File Overtime</g)||[]).length,1);
 assert.match(employee,/class="tt-ot-file-bar"><button type="button" class="tt-ot-reference-primary tt-ot-file-button" data-action="tt-ot-open"/);
 assert.doesNotMatch(employee,/File my overtime|tt-ot-manual-open/);
 const manager=renderTimeTrackerOvertime({requests:[],access:managerAccess,now});
 assert.equal((manager.match(/>\+ File Overtime</g)||[]).length,1);
 assert.match(manager,/tt-ot-file-button" data-action="tt-ot-manual-open"/);
 const form=renderTimeTrackerOvertime({requests:[],access:managerAccess,modalOpen:'manual',form:{},now,selfName:'Lucky Ampalayohan'});
 const select=form.match(/<select id="tt-ot-manual-employee"[\s\S]*?<\/select>/)?.[0]||'';
 assert.match(select,/^<select[^>]*>\s*<option value="20000000-0000-4000-8000-000000000001" selected>Lucky Ampalayohan \(you\)<\/option>/);
 assert.match(select,/<option value="21000000-0000-4000-8000-000000000001">Dale Rusiana<\/option>/);
 assert.doesNotMatch(select,/Select employee/);
 assert.doesNotMatch(form,/placement/i);
 // Another employee stays selected after the manager picks them.
 const other=renderTimeTrackerOvertime({requests:[],access:managerAccess,modalOpen:'manual',form:{employeeId:dale},now});
 assert.match(other,/<option value="21000000-0000-4000-8000-000000000001" selected>Dale Rusiana<\/option>/);
 // The employee's own form names them instead of "Myself" and has no placement.
 const own=renderTimeTrackerOvertime({requests:[],access:employeeAccess,modalOpen:true,form:{},now,selfName:'Dale Rusiana'});
 assert.match(own,/Dale Rusiana/);
 assert.doesNotMatch(own,/placement/i);
});

test('deleting opens an in-app permanent-delete warning, not a browser confirm',()=>{
 const html=renderTimeTrackerOvertime({requests:rows,access:managerAccess,filters:{status:'All'},now,
  modalOpen:'delete',form:{requestId:'old-approved',kind:'delete'}});
 const dialog=html.match(/<section class="tt-ot-modal tt-ot-delete-dialog" role="alertdialog"[\s\S]*?<\/section>/)?.[0]||'';
 assert.ok(dialog,'dialog rendered');
 assert.match(dialog,/permanently deletes the request from the database/);
 assert.match(dialog,/3h 30m of final overtime is taken off the attendance log of Dale Rusiana/);
 assert.match(dialog,/An audit entry is kept/);
 assert.match(dialog,/data-action="tt-ot-delete-confirm" data-id="old-approved" data-kind="delete"/);
 assert.match(dialog,/data-action="tt-ot-close"[^>]*>Cancel</);
 // Unknown request ids render nothing.
 assert.doesNotMatch(renderTimeTrackerOvertime({requests:rows,now,modalOpen:'delete',form:{requestId:'nope'}}),/tt-ot-delete-dialog/);
 const busy=renderTimeTrackerOvertime({requests:rows,now,busy:true,modalOpen:'delete',form:{requestId:'old-approved'}});
 assert.match(busy,/data-action="tt-ot-delete-confirm"[^>]* disabled>Deleting…</);
});

test('app wiring: delete and withdraw go through the dialog; own filing uses the employee RPC',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/case 'tt-ot-delete-confirm'/);
 assert.match(app,/state\.ttOtModalOpen='delete'/);
 assert.match(app,/dataset\.confirmed!=='true'/);
 assert.doesNotMatch(app.slice(app.indexOf("case 'tt-ot-withdraw'"),app.indexOf("case 'tt-ot-withdraw'")+1500),/window\.confirm\(|[^.\w]confirm\(/);
 assert.match(app,/forSelf=draft\.employeeId===/);
 const sql=readFileSync('supabase/migrations/20261210090000_cp_tt_ot_permanent_delete.sql','utf8');
 assert.match(sql,/DELETE FROM public\.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws;/);
 assert.match(sql,/DROP CONSTRAINT IF EXISTS timetracker_ot_audit_request_id_fkey/);
 assert.match(sql,/''permanent'',true/);
 assert.match(sql,/''submittedAt'',r\.filed_at/);
});
