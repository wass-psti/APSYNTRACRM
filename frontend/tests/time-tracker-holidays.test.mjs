// CP-TT-HOLIDAYS-01: HR-kept Philippine holidays, per office by clock-in GPS, shown in Log, Reports and Calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {builtinTimeTrackerHolidays,projectTimeTrackerHolidays,renderTimeTrackerHolidayManager,timeTrackerHolidaysOn,
 timeTrackerRecordHoliday,withTimeTrackerHolidays} from '../apps/TimeTracker/time-tracker-holidays.js';
import {renderTimeTrackerLog,timeTrackerLogCsv,timeTrackerLogRowsForSnapshot} from '../time-tracker-log.js';
import {renderReferenceCalendar,renderReferenceReports} from '../time-tracker-reference-pages.js';
import {timeTrackerCalendarData} from '../time-tracker-calendar.js';

const U='a1208d7e-8d27-4f77-947a-9c6fcd742ed0',WS='00000000-0000-4000-8000-000000000001',B='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
const CEBU='c0000000-0000-4000-8000-0000000000c1',MAKATI='c0000000-0000-4000-8000-0000000000a2';
const hid=n=>'d0000000-0000-4000-8000-00000000000'+n;
const raw=(over={})=>({contract:'tt-holidays-1',actorId:U,workspaceId:WS,boardId:B,canManage:true,
 sites:[{id:CEBU,name:'Cebu Office'},{id:MAKATI,name:'Makati Office'}],
 holidays:[{id:hid(1),day:'2027-01-01',name:'New Year’s Day',kind:'regular',siteId:null,siteName:null,source:'Proclamation No. 1427, s. 2026'},
  {id:hid(2),day:'2027-01-14',name:'Cebu City Charter Day',kind:'special_non_working',siteId:CEBU,siteName:'Cebu Office',source:null},
  {id:hid(3),day:'2027-02-25',name:'EDSA Anniversary',kind:'special_working',siteId:null,siteName:null,source:null}],
 recordOffices:{'cebu-in':CEBU,'makati-in':MAKATI},...over});
const access={userId:U,workspaceId:WS,boardId:B};
const model=projectTimeTrackerHolidays(raw(),access);
const rec=(id,day,extra={})=>({id,ownerId:'cloud:'+U,name:'Ana Cruz',clockIn:new Date(day+'T08:00:00+08:00').toISOString(),
 clockOut:new Date(day+'T18:00:00+08:00').toISOString(),status:'Completed',classification:'On time',location:'Office-Base Duty',department:'Engineering',creditedMs:32400000,...extra});

test('the server read is bound to the signed scope and validated',()=>{
 assert.equal(model.source,'server');assert.equal(model.canManage,true);assert.equal(model.holidays.length,3);
 for(const k of ['actorId','workspaceId','boardId'])assert.equal(projectTimeTrackerHolidays(raw({[k]:hid(9)}),access),null);
 assert.equal(projectTimeTrackerHolidays(raw({holidays:[{...raw().holidays[0],kind:'payday'}]}),access),null);
 assert.equal(projectTimeTrackerHolidays({...raw(),contract:'x'},access),null);
 const builtin=builtinTimeTrackerHolidays();
 assert.equal(builtin.holidays.length,38);assert.equal(builtin.canManage,false);
 assert.deepEqual(builtin.holidays.find(h=>h.day==='2026-02-25'),{id:'builtin:2026-02-25',day:'2026-02-25',name:'EDSA People Power Revolution Anniversary',kind:'special_working',siteId:null,siteName:null,source:null});
});
test('national applies to everyone; an office holiday only to clock-ins its GPS matched',()=>{
 assert.equal(timeTrackerRecordHoliday(model,rec('x','2027-01-01')).label,'Regular holiday');
 const cebu=timeTrackerRecordHoliday(model,rec('cebu-in','2027-01-14'));
 assert.equal(cebu.name,'Cebu City Charter Day');assert.equal(cebu.local,true);assert.equal(cebu.basis,'Cebu Office (from clock-in GPS)');
 assert.equal(timeTrackerRecordHoliday(model,rec('makati-in','2027-01-14')),null);
 assert.equal(timeTrackerRecordHoliday(model,rec('home','2027-01-14',{location:'Offsite (Home)'})),null);
 assert.equal(timeTrackerRecordHoliday(model,rec('ojt:cebu-in','2027-01-14')),null);
 assert.equal(timeTrackerRecordHoliday(model,rec('x','2027-01-02')),null);
 assert.equal(timeTrackerRecordHoliday(model,{...rec('x','2027-01-01'),leave:{type:'Vacation'}}),null);
 // Late-night clock-in on the 13th (Manila) is not the 14th.
 assert.equal(timeTrackerRecordHoliday(model,{...rec('cebu-in','2027-01-13'),clockIn:'2027-01-13T15:59:00Z'}),null);
 assert.deepEqual(timeTrackerHolidaysOn(model,'2027-01-14','all').map(h=>h.name),['Cebu City Charter Day']);
 assert.deepEqual(timeTrackerHolidaysOn(model,'2027-01-14').map(h=>h.name),[]);
 const rows=[rec('cebu-in','2027-01-14')];
 assert.equal(withTimeTrackerHolidays(rows,model),withTimeTrackerHolidays(rows,model));
});
test('Log: own Holiday column after Status, a Holiday card in the details, and a CSV column',()=>{
 const r={...rec('cebu-in','2027-01-14'),holiday:timeTrackerRecordHoliday(model,rec('cebu-in','2027-01-14'))};
 const html=renderTimeTrackerLog({records:[r],now:new Date('2027-01-15T02:00:00Z'),filters:{},expandedRecordIds:['cebu-in']});
 assert.match(html,/<span class="tt-log-row-status">[\s\S]*?<\/span><\/span><span class="tt-log-row-holiday" title="Cebu City Charter Day · Special non-working day · Cebu Office \(from clock-in GPS\)"><span class="tt-log-manual-badge tt-log-holiday tt-log-holiday-special">Special non-working<\/span><small class="tt-log-holiday-name">Cebu City Charter Day<\/small><\/span><\/summary>/);
 // CP-TT-LOG-HOLIDAY-COL-01: nothing holiday-related under Clock In any more.
 const clock=html.slice(html.indexOf('tt-log-row-clock'),html.indexOf('tt-log-row-person'));
 assert.doesNotMatch(clock,/tt-log-holiday/);
 assert.match(html,/data-tt-holiday[\s\S]*Cebu City Charter Day[\s\S]*Local holiday · Cebu Office \(from clock-in GPS\)/);
 const csv=timeTrackerLogCsv([r]).trim().split('\r\n');
 assert.match(csv[0],/"Holiday"$/);assert.match(csv[1],/"Cebu City Charter Day \(Special non-working day, Cebu Office \(from clock-in GPS\)\)"$/);
 assert.doesNotMatch(renderTimeTrackerLog({records:[rec('a','2027-01-02')],now:new Date('2027-01-15T02:00:00Z'),filters:{},expandedRecordIds:['a']}),/tt-log-holiday |data-tt-holiday/);
});
const snapshot=(holidays=model)=>({status:'VERIFIED_READ',access:{userId:U,moduleRole:'HR'},otRequests:[],holidays,
 records:[rec('cebu-in','2027-01-14'),rec('makati-in','2027-01-14',{ownerId:'cloud:'+WS,name:'Ben Reyes'}),rec('ny','2027-01-01')]});
test('rows from the snapshot carry the holiday, for every screen',()=>{
 const rows=timeTrackerLogRowsForSnapshot(snapshot());
 assert.deepEqual(rows.map(r=>r.holiday?.name||null),['Cebu City Charter Day',null,'New Year’s Day']);
 assert.equal(timeTrackerLogRowsForSnapshot({...snapshot(),holidays:undefined})[0].holiday,undefined);
});
test('Reports: chip on the date and a "Worked on holidays" table per employee',()=>{
 const html=renderReferenceReports(snapshot(),new Date('2027-01-20T02:00:00Z'),'all',{});
 assert.match(html,/ttr-chip ttr-holiday-special[^>]*>Special non-working</);
 assert.match(html,/ttr-chip ttr-holiday-regular[^>]*>Regular holiday</);
 const panel=html.slice(html.indexOf('Worked on holidays'));
 assert.match(panel,/Regular holiday<\/th>[\s\S]*Special non-working<\/th>[\s\S]*Special working<\/th>/);
 assert.match(panel,/Ana Cruz[\s\S]*?<td[^>]*>1<\/td><td[^>]*>1<\/td><td[^>]*>—<\/td>/);
 assert.doesNotMatch(panel.slice(0,panel.indexOf('</section>')),/Ben Reyes/);
});
test('Calendar: HR list with type and place; Manage holidays only for HR; built-in list without the migration',()=>{
 const html=renderReferenceCalendar(snapshot(),new Date('2027-01-20T02:00:00Z'),'2027-01','');
 assert.match(html,/Cebu City Charter Day \(Cebu Office\)/);
 assert.match(html,/<td[^>]*>Cebu City Charter Day<\/td><td[^>]*> <span class="ttr-chip ttr-holiday-special"[^>]*>Special non-working<\/span><\/td><td[^>]*>Cebu Office<\/td>/);
 assert.match(html,/data-action="tt-holiday-manage"/);assert.match(html,/National and office holidays/);
 const employee=renderReferenceCalendar(snapshot({...model,canManage:false}),new Date('2027-01-20T02:00:00Z'),'2027-01','');
 assert.doesNotMatch(employee,/tt-holiday-manage/);
 assert.equal(timeTrackerCalendarData([], '2026-12', new Date('2026-12-20T00:00:00Z')).holidays.length,5);
});
test('HR dialog: year list, add and edit form with type, place, source and reason',()=>{
 assert.equal(renderTimeTrackerHolidayManager({...model,canManage:false},{year:2027}),'');
 const list=renderTimeTrackerHolidayManager(model,{year:2027});
 assert.match(list,/3 in 2027/);assert.match(list,/Cebu Office only/);assert.doesNotMatch(list,/data-tt-holiday-form/);
 const edit=renderTimeTrackerHolidayManager(model,{year:2027,editing:hid(2)});
 assert.match(edit,/data-tt-holiday-form data-id="d0000000-0000-4000-8000-000000000002"/);
 assert.match(edit,/id="tt-holiday-day"[^>]*value="2027-01-14"/);
 assert.match(edit,/<option value="special_non_working" selected>Special non-working day<\/option>/);
 assert.match(edit,/<option value="c0000000-0000-4000-8000-0000000000c1" selected>Cebu Office only<\/option>/);
 assert.match(edit,/data-action="tt-holiday-delete"/);
 assert.doesNotMatch(renderTimeTrackerHolidayManager(model,{year:2027,editing:'new'}),/tt-holiday-delete/);
 assert.match(renderTimeTrackerHolidayManager(model,{year:2027,error:'<x>'}),/role="alert">&lt;x&gt;</);
});
test('the migration keeps edits to HR / System Admin, audits them, and seeds the national list',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261225150000_cp_tt_holidays_01.sql',import.meta.url),'utf8');
 assert.match(sql,/IN \('HR','System Admin'\)/);
 assert.match(sql,/INSERT INTO private\.tt_holiday_audit/);
 assert.equal((sql.match(/'Proclamation No\. 14?\d+, s\. 202[56]'\)/g)||[]).length,38);
 assert.match(sql,/r\.value#>>'\{clockIn,location\}'='Office-Base Duty'/);
 assert.doesNotMatch(sql.slice(sql.indexOf('RETURN pg_catalog.jsonb_build_object(\'contract\',\'tt-holidays-1\'')).split('END;')[0],/latitude/);
});
