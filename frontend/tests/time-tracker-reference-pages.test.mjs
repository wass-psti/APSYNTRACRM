import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderReferenceOverview,renderReferenceReports,renderReferenceCalendar,renderReferenceHours,renderReferenceMonitor} from '../time-tracker-reference-pages.js';
const now=new Date('2026-11-25T06:00:00Z');
const owner='cloud:actor';
const row={id:'record-1',ownerId:owner,name:'Example <operator>',department:'Engineering',location:'Office-Base Duty',clockIn:'2026-11-25T00:00:00Z',clockOut:'2026-11-25T10:00:00Z',classification:'On time',status:'Completed',creditedMs:9*3600000,lateMinutes:0};
const s={access:{userId:'actor',otContractActive:true,overviewDirectory:[{id:'actor',status:'active',display_name:'Example <operator>'},{id:'other',status:'active',display_name:'Other'}]},records:[row],log:{rows:[row]},otRequests:[{id:'ot',ownerId:owner,date:'2026-11-25',status:'Approved',durationMinutes:120,name:row.name}],overview:{scope:'OWN_ATTENDANCE_ONLY',people:[row],rows:[row],activeCount:0,peopleCount:1,lateCount:0,averageCreditedMs:row.creditedMs,stagnantCount:0,hourly:[{hour:'08',count:1}]}};
test('five reference pages render escaped signed data and retain legacy controls',()=>{
 const pages=[renderReferenceOverview(s,now,'legacy'),renderReferenceReports(s,now,'all',{},'legacy'),renderReferenceCalendar(s,now,'2026-11','2026-11-25','legacy'),renderReferenceHours(s,now,0,'2026-11','','legacy'),renderReferenceMonitor(s,now,'legacy')];
 for(const html of pages){assert.match(html,/tt-reference-pages/);assert.match(html,/ttr-metrics/);assert.match(html,/legacy/);assert.doesNotMatch(html,/<operator>/);assert.doesNotMatch(html,/Other/);}
 assert.match(pages[0],/Leave data unavailable/);
 assert.match(pages[1],/Approved overtime/);
 assert.match(pages[2],/data-action="tt-calendar-day"/);
 assert.match(pages[3],/45h expected/);
 assert.match(pages[4],/data-action="tt-reference-monitor-filter"/);
 assert.match(pages[4],/Break data unavailable/);
});
test('settings password update sends current password via signed provider request, not a new sign-in',()=>{
 const source=readFileSync('frontend/session.js','utf8');
 const method=source.slice(source.indexOf('async changePasswordWithCurrent('),source.indexOf('async passwordRecovery('));
 assert.match(method,/current_password:currentPassword/);
 assert.match(method,/accessToken:token/);
 assert.match(method,/actor!==this.userId/);
 assert.doesNotMatch(method,/signIn\(|\.save\(|localStorage|sessionStorage/);
});
