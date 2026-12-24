import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeShiftAttendance47,renderShiftHandover01,shiftAvailability27,shiftState01,normalizeRoster01} from '../fueltrans/roles01.js';
import {previewTicketId,formatTicketId,manilaYear,TICKET_PREFIXES} from '../fueltrans/ticket-id39.js';
import {LOGO_FILES27,filterLogos27,formatBytes27,renderLogoFiles27,renderLogoDialog27} from '../fueltrans/logo-files27.js';

const WS='11111111-1111-4111-8111-111111111111';
const id=n=>`a0000000-0000-4000-8000-00000000000${n}`;
const member=(n,role,status,extra={})=>({userId:id(n),name:'Person '+n,avatarPath:null,role,status,clockInAt:null,clockOutAt:null,
 shiftStartAt:null,regularEndAt:null,overtimeMinutes:0,overtimeEndAt:null,...extra});
// 2026-12-17 in Manila: shift 08:00–18:00 (00:00–10:00Z); OT to 21:00 (13:00Z).
const shift={clockInAt:'2026-12-16T23:52:00Z',shiftStartAt:'2026-12-17T00:00:00Z',regularEndAt:'2026-12-17T10:00:00Z'};
const ot={overtimeMinutes:180,overtimeEndAt:'2026-12-17T13:00:00Z'};
const v2=members=>({contract:'fueltrans-shift-attendance-v2',workspaceId:WS,day:'2026-12-17',generatedAt:'2026-12-17T03:00:00Z',members});

test('Available only when not on leave and currently inside the shift or approved overtime',()=>{
 const at=iso=>Date.parse(iso);
 const on=normalizeShiftAttendance47(v2([member(1,'global_l1_support','active',shift)]),WS).members[0];
 assert.equal(shiftAvailability27(on,at('2026-12-17T03:00:00Z')),'available');
 assert.equal(shiftAvailability27(on,at('2026-12-17T10:30:00Z')),'shift_ended','no OT: shift over at 18:00');
 const withOt=normalizeShiftAttendance47(v2([member(1,'local_l2_support','active',{...shift,...ot})]),WS).members[0];
 assert.equal(shiftAvailability27(withOt,at('2026-12-17T10:30:00Z')),'overtime','approved OT keeps an L2 engineer available');
 assert.equal(shiftAvailability27(withOt,at('2026-12-17T13:00:00Z')),'shift_ended');
 const leave=normalizeShiftAttendance47(v2([member(3,'call_center_specialist','active',{...shift,onLeave:true,leaveType:'Sick Leave',leavePaid:true,onShift:false})]),WS).members[0];
 assert.equal(leave.onLeave,true);assert.equal(leave.leaveType,'Sick Leave');
 assert.equal(shiftAvailability27(leave,at('2026-12-17T03:00:00Z')),'on_leave','on approved leave is never available, even if clocked in');
 const out=normalizeShiftAttendance47(v2([member(4,'global_l1_support','clocked_out',shift)]),WS).members[0];
 assert.equal(shiftAvailability27(out,at('2026-12-17T03:00:00Z')),'clocked_out');
});

test('Shift Handover lists Call Center, labels leave and OT, and counts only available members',()=>{
 const roster={canManage:false,members:[]};
 const attendance=normalizeShiftAttendance47(v2([
  member(1,'global_l1_support','active',{...shift,...ot}),
  member(2,'local_l2_support','active',shift),
  member(3,'call_center_specialist','active',{...shift,onLeave:true,leaveType:'Vacation Leave',leavePaid:false}),
  member(4,'call_center_specialist','not_clocked_in')]),WS);
 const html=renderShiftHandover01({roster,attendance,shift:shiftState01(new Date('2026-12-17T10:30:00Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q',now:Date.parse('2026-12-17T10:30:00Z')});
 assert.match(html,/1 available/);
 assert.match(html,/Call Center <span class="ft-shift-count">\(0\/2 available\)/);
 assert.match(html,/Available · OT/);
 assert.match(html,/Shift ended/);
 assert.match(html,/>On leave</);assert.match(html,/Vacation Leave today \(without pay\)/);
 assert.match(html,/Available means clocked in, not on approved leave/);
});

test('without TimeTracker the roster still lists Call Center but marks nobody Available',()=>{
 const roster=normalizeRoster01({contract:'fueltrans-role-roster-v1',workspaceId:WS,canManage:false,members:[
  {userId:id(1),name:'Benjie R. Go',role:'global_l1_support',enabled:true},
  {userId:id(3),name:'Brendaline Señagan',role:'call_center_specialist',enabled:true}]},WS);
 const html=renderShiftHandover01({roster,attendance:null,attendanceError:'TimeTracker attendance could not be read (boom).',shift:shiftState01(new Date('2026-12-17T03:00:00Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q'});
 assert.match(html,/Brendaline Señagan/);assert.match(html,/Call Center/);
 assert.match(html,/Status unknown/);assert.doesNotMatch(html,/>Available</);
 assert.match(html,/could not be read \(boom\)/);
});

test('attendance and ticket-ID RPCs pass the workspace check before any request is sent',()=>{
 const client=readFileSync('frontend/fueltrans/supabase-client.js','utf8');
 assert.match(client,/role_roster_v1\$\|shift_attendance_v\[12\]\$\|next_ticket_number_v1\$/);
 assert.match(client,/fueltrans_shift_attendance_v2:\{params:\['p_workspace_id'\],read:true\}/);
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(app,/callRoleRpc\('fueltrans_shift_attendance_v2'/);
 assert.match(app,/return callRoleRpc\('fueltrans_shift_attendance_v1'/);
});

test('ticket IDs follow CLIENT_TAG-YEAR-INDEX in Philippine time, -001 first, at least 3 digits',()=>{
 assert.deepEqual(TICKET_PREFIXES,{UNIOIL:'UNI',ARAMCO:'ARA',REPHIL:'REP',PETRON:'PET'});
 assert.equal(formatTicketId('UNIOIL',2027,1),'UNI-2027-001');
 assert.equal(formatTicketId('ARAMCO',2027,1000),'ARA-2027-1000');
 assert.equal(manilaYear(new Date('2026-12-31T15:59:59Z')),2026);
 assert.equal(manilaYear(new Date('2026-12-31T16:00:00Z')),2027,'Jan 1 00:00 in Manila is already 2027');
});

test('the Ticket ID box uses the database counter and falls back to an estimate',async()=>{
 const year=manilaYear();
 assert.deepEqual(await previewTicketId(async()=>({ticketNumber:`REP-${year}-001`}),async()=>[],'REPHIL'),{ticketNumber:`REP-${year}-001`,exact:true});
 assert.deepEqual(await previewTicketId(async()=>{throw Error('PGRST202');},async()=>[{ticket_number:`PET-${year}-041`}],'PETRON'),{ticketNumber:`PET-${year}-042`,exact:false});
 assert.equal((await previewTicketId(async()=>({ticketNumber:'UNI-1999-005'}),async()=>[],'UNIOIL')).exact,false,'a wrong-year answer is not trusted');
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(app,/previewTicketId\(c=>readNextTicketNumber\(idWorkspace,c\),select,client\)/);
 assert.match(app,/setInterval\(\(\)=>\{\n  if\(disposed\|\|!form\.isConnected\)/);
 const sql=readFileSync('supabase/migrations/20261224123000_cp_ft_next_ticket_number_preview.sql','utf8');
 assert.match(sql,/AT TIME ZONE 'Asia\/Manila'/);
 assert.match(sql,/private\.fueltrans_ticket_number_counters/);
 assert.match(sql,/anchor drift/);
});

test('sidebar is shown on every load; collapse lasts only for the session; burger expands in place',()=>{
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(app,/let sidebarCollapsed27=false;/);
 assert.match(app,/localStorage\?\.removeItem\(COLLAPSE_KEY46\)/);
 assert.doesNotMatch(app,/localStorage\?\.setItem\(COLLAPSE_KEY46/);
 assert.match(app,/if\(app\.hasAttribute\('data-nav-collapsed'\)&&wideLayout27\(app\)\)\{\n    writeCollapsed46\(false\)/);
});

test('logo gallery previews repository assets with category filters and a detail dialog',()=>{
 assert.equal(LOGO_FILES27.length,8);
 for(const logo of LOGO_FILES27){
  assert.match(logo.src,/\/fueltrans\/assets\/(clients|brand)\//,logo.name);
  assert.doesNotMatch(logo.src,/monday\.com/);
  assert.match(readFileSync('frontend/fueltrans/ui27.css','utf8'),new RegExp(`\\[data-logo-id="${logo.id}"\\] \\{ --logo-color:${logo.color}; \\}`));
 }
 assert.equal(filterLogos27(LOGO_FILES27,{filter:'client'}).length,4);
 assert.equal(filterLogos27(LOGO_FILES27,{filter:'internal',search:'watchdog'}).length,2);
 assert.equal(formatBytes27(172275),'168 KB');
 const page=renderLogoFiles27({filter:'all',search:'',view:'grid'});
 assert.match(page,/8 logos available/);
 assert.equal((page.match(/<img src=/g)||[]).length,8,'every card shows its image');
 assert.match(page,/class="ft-logo27-hover">.*Preview/);
 assert.doesNotMatch(page,/style=/,'CSP forbids style attributes');
 const dialog=renderLogoDialog27(LOGO_FILES27.find(l=>l.id==='wass'));
 assert.match(dialog,/WASS Logo/);assert.match(dialog,/#0D9488/);assert.match(dialog,/Open Original/);assert.doesNotMatch(dialog,/style=/);
 assert.doesNotMatch(page+dialog,/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u,'no emoji icons');
});
