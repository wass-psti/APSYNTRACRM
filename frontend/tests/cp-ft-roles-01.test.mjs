import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeRoster01,engineers01,shiftState01,renderShiftHandover01,normalizeShiftAttendance47,renderRoleConfiguration01,avatar01} from '../fueltrans/roles01.js';

const WS='00000000-0000-4000-8000-0000000000aa';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const member=(n,name,role,extra={})=>({userId:id(n),name,email:`u${n}@example.ph`,avatarPath:null,role,enabled:Boolean(role),status:role?'active':null,clientManaged:false,protected:false,updatedAt:role?'2026-12-07T05:00:00.123456+00:00':null,...extra});
const data={contract:'fueltrans-role-roster-v1',workspaceId:WS,canManage:true,members:[
 member(1,'Lex Mariun B. Señagan','admin',{protected:true}),
 member(2,'Lucky Ampalayohan','admin',{protected:true}),
 member(3,'Jelou Enson','global_l1_support',{avatarPath:id(3)+'/'+id(99)+'.webp'}),
 member(4,'Benjie R. Go','global_l1_support'),
 member(5,'Dale M. Rusiana','local_l2_support'),
 member(6,'Julian Seth Pagsuguiron','local_l2_support'),
 member(7,'Client User','unioil',{clientManaged:true}),
 member(8,'New Hire',null)
]};

test('roster contract is validated and avatar paths must belong to the member', () => {
 assert.throws(()=>normalizeRoster01({...data,contract:'x'},WS));
 assert.throws(()=>normalizeRoster01(data,id(5)));
 const bad={...data,members:[member(9,'Spoof','viewer',{avatarPath:id(3)+'/'+id(99)+'.webp'})]};
 assert.equal(normalizeRoster01(bad,WS).members[0].avatarPath,null);
 const roster=normalizeRoster01(data,WS);
 assert.equal(roster.members[2].avatarPath,id(3)+'/'+id(99)+'.webp');
 const {l1,l2,admins}=engineers01(roster.members);
 assert.deepEqual(l1.map(m=>m.name),['Benjie R. Go','Jelou Enson']);
 assert.equal(l2.length,2);assert.equal(admins.length,2);
});

test('Shift A runs 06:00–18:00 Manila with a handover countdown and no night coverage', () => {
 const day=shiftState01(new Date('2026-12-07T05:37:14Z')); // 13:37:14 PHT
 assert.equal(day.onShift,true);assert.equal(day.countdown,'04:22:46');
 const night=shiftState01(new Date('2026-12-07T12:00:00Z')); // 20:00 PHT
 assert.equal(night.onShift,false);assert.equal(night.countdown,'10:00:00');
 const early=shiftState01(new Date('2026-12-06T21:00:00Z')); // 05:00 PHT
 assert.equal(early.onShift,false);assert.equal(early.countdown,'01:00:00');
});

test('Shift Handover renders roster from the database with CRM avatar slots', () => {
 const roster=normalizeRoster01(data,WS);
 const html=renderShiftHandover01({roster,shift:shiftState01(new Date('2026-12-07T05:37:14Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q/tickets'});
 assert.match(html,/On Shift Now/);
 // CP-FT-UI-27: without TimeTracker nobody is marked Available (clock-in and leave unknown).
 assert.match(html,/Status unknown/);assert.doesNotMatch(html,/>Available</);
 assert.match(html,/No night shift coverage/);
 assert.match(html,/No tickets flagged for handover\. All clear\./);
 assert.match(html,/data-avatar-path="[^"]+\.webp" data-avatar-user-id="/);
 assert.ok(!html.includes('Lucky Ampalayohan'),'admins are not listed as on-shift engineers');
 assert.ok(!html.includes('Client User'));
});

test('role editor locks protected admins, own account and client-managed members', () => {
 const roster=normalizeRoster01(data,WS);
 const html=renderRoleConfiguration01(roster,id(2));
 assert.equal((html.match(/class="ft-role-form"/g)||[]).length,5);
 assert.ok(!html.includes(`data-role-user="${id(1)}"`));
 assert.ok(!html.includes(`data-role-user="${id(2)}"`));
 assert.ok(!html.includes(`data-role-user="${id(7)}"`));
 assert.match(html,/Protected System Admin/);
 const readOnly=renderRoleConfiguration01({...roster,canManage:false},id(2));
 assert.ok(!readOnly.includes('class="ft-role-form"'));
 assert.match(renderRoleConfiguration01(roster,id(2),{filter:'l2'}),/Dale M\. Rusiana/);
 assert.ok(!renderRoleConfiguration01(roster,id(2),{filter:'l2'}).includes('Jelou Enson'));
 assert.match(avatar01({userId:id(4),name:'Benjie R. Go',avatarPath:null}),/>BR</);
});

test('IT issue reporting is removed from the FuelTrans portal', () => {
 const app=readFileSync(new URL('../fueltrans/app.js',import.meta.url),'utf8');
 for(const gone of ['IT Issue Queue','Report Issue',"'it-issues'","'report-bug'",'sharedIssueQueue','submitSharedIssue'])
  assert.ok(!app.includes(gone),gone+' should be removed');
 // CP-WS-APP-ROLES-05: roles moved to Manage workspace -> Teams -> App roles.
 assert.doesNotMatch(app,/\['users','Users & Roles'/);assert.match(app,/href=\"#\/workspace\/teams\/app-roles\">Manage workspace → Teams → App Role Configuration<\/a>/);
});

test('migration seeds roster and protects system admins', () => {
 const sql=readFileSync(new URL('../../supabase/migrations/20261207130000_cp_ft_roles_01_role_configuration.sql',import.meta.url),'utf8');
 for(const s of ['lmsenagan@watchdogautomation.com.ph','lampalayohan@watchdogautomation.com.ph',"('jelou', 'enson', 'global_l1_support')","('dale', 'rusiana', 'local_l2_support')",'Protected FuelTrans system administrator'])
  assert.ok(sql.includes(s),s);
});

test('TimeTracker banner title has a transparent background', () => {
 const css=readFileSync(new URL('../apps/TimeTracker/time-tracker-reference-shell.css',import.meta.url),'utf8');
 const rule=css.slice(css.indexOf('#app .tt-application[data-tt-page-titled] .tt-page-banner > .tt-page-title {'));
 assert.match(rule.slice(0,rule.indexOf('}')),/background: transparent/);
});


test('Shift Handover shows live TimeTracker status for L1, L2, call center and System Admins', () => {
 const roster=normalizeRoster01(data,WS);
 const member=(n,role,status,extra={})=>({userId:id(n),name:'Person '+n,avatarPath:null,role,status,clockInAt:null,clockOutAt:null,shiftStartAt:null,regularEndAt:null,overtimeMinutes:0,overtimeEndAt:null,...extra});
 const raw={contract:'fueltrans-shift-attendance-v1',workspaceId:WS,day:'2026-12-17',members:[
  member(1,'global_l1_support','active',{clockInAt:'2026-12-16T23:52:00Z',shiftStartAt:'2026-12-17T00:00:00Z',regularEndAt:'2026-12-17T10:00:00Z',overtimeMinutes:180,overtimeEndAt:'2026-12-17T13:00:00Z'}),
  member(2,'local_l2_support','clocked_out',{clockInAt:'2026-12-16T22:30:00Z',clockOutAt:'2026-12-17T08:59:00Z',shiftStartAt:'2026-12-16T23:00:00Z',regularEndAt:'2026-12-17T09:00:00Z'}),
  member(3,'call_center_specialist','active',{clockInAt:'2026-12-17T00:41:00Z',shiftStartAt:'2026-12-17T00:41:00Z',regularEndAt:'2026-12-17T10:00:00Z'}),
  member(4,'admin','not_clocked_in'),
  member(5,'global_l1_support','active',{clockInAt:'2026-12-16T01:00:00Z'})]};
 const attendance=normalizeShiftAttendance47(raw,WS);
 const html=renderShiftHandover01({roster,attendance,shift:shiftState01(new Date('2026-12-17T03:00:00Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q',now:Date.parse('2026-12-17T03:00:00Z')});
 assert.match(html,/3 available/);
 for(const title of ['L1 Support','L2 Escalation','Call Center','System Admins'])assert.match(html,new RegExp(title));
 assert.match(html,/In 07:52 AM/);assert.match(html,/9-hour shift 08:00 AM – 06:00 PM/);assert.match(html,/Approved OT until 09:00 PM \(3h\)/);
 assert.match(html,/Clocked out/);assert.match(html,/Not clocked in/);assert.match(html,/since 2026-12-16/);
 assert.match(html,/Live from TimeTracker/);assert.match(html,/Leave is not checked yet/);
 assert.doesNotMatch(html,/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u,'no emoji icons');
 assert.throws(()=>normalizeShiftAttendance47({...raw,members:[member(6,'unioil','active')]},WS));
 assert.throws(()=>normalizeShiftAttendance47({...raw,workspaceId:id(9)},WS));
 const fallback=renderShiftHandover01({roster,attendance:null,attendanceError:'The TimeTracker attendance link is not installed yet.',shift:shiftState01(new Date('2026-12-07T05:37:14Z')),flaggedCount:0,flaggedHtml:'',queueHref:'#/q'});
 assert.match(fallback,/not installed yet\. Nobody is marked Available/);assert.doesNotMatch(fallback,/>Available</);
});
