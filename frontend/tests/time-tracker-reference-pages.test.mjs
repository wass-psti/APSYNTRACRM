import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderReferenceOverview,renderReferenceReports,renderReferenceCalendar,renderReferenceHours,renderReferenceMonitor} from '../time-tracker-reference-pages.js';
const now=new Date('2026-11-25T06:00:00Z');
const owner='cloud:actor';
const row={id:'record-1',ownerId:owner,name:'Example <operator>',department:'Engineering',location:'Office-Base Duty',clockIn:'2026-11-25T00:00:00Z',clockOut:'2026-11-25T10:00:00Z',classification:'On time',status:'Completed',creditedMs:9*3600000,lateMinutes:0};
const s={access:{userId:'actor',otContractActive:true,overviewDirectory:[{id:'actor',status:'active',display_name:'Example <operator>'},{id:'other',status:'active',display_name:'Other'}]},records:[row],log:{rows:[row]},otRequests:[{id:'ot',ownerId:owner,date:'2026-11-25',status:'Approved',durationMinutes:120,name:row.name}],overview:{scope:'OWN_ATTENDANCE_ONLY',people:[row],rows:[row],activeCount:0,peopleCount:1,lateCount:0,averageCreditedMs:row.creditedMs,stagnantCount:0,hourly:[{hour:'08',count:1}]}};
test('five reference pages render escaped signed data without duplicate legacy layouts',()=>{
 const pages=[renderReferenceOverview(s,now),renderReferenceReports(s,now,'all',{}),renderReferenceCalendar(s,now,'2026-11','2026-11-25','legacy'),renderReferenceHours(s,now,0,'2026-11','','legacy'),renderReferenceMonitor({},'legacy')];
 for(const html of pages){assert.match(html,/tt-reference-pages/);assert.match(html,/ttr-metrics/);assert.doesNotMatch(html,/ttr-legacy|>legacy</);assert.doesNotMatch(html,/<operator>/);assert.doesNotMatch(html,/>Other<\/(?:strong|option)>|value="cloud:other"/);}
 assert.match(pages[0],/Leave data unavailable/);
 assert.match(pages[1],/Overtime hours/);assert.match(pages[1],/id="tt-report-employee"/);
 assert.match(pages[2],/data-action="tt-calendar-day"/);
 assert.match(pages[3],/45h expected/);
 assert.match(pages[4],/data-action="tt-monitor-refresh"/);
 assert.match(pages[4],/Not checked yet/);
 assert.doesNotMatch(pages[4],/Search employee|Clocked in|attendance log/i);
 assert.doesNotMatch(pages[0],/data-target="monitor"/);
});
test('reference monitor presents only existing signed diagnostics and controls',()=>{
 const result={status:'VERIFIED',sampledAt:now.toISOString(),checks:[{name:'Supabase Auth identity',status:'PASS',durationMs:42,detail:'Verified signed response'}],network:{successful:1,total:1,sampleMs:42}};
 const html=renderReferenceMonitor({result,history:[result]},'legacy');
 assert.match(html,/HEALTHY AT CHECK/);
 assert.match(html,/Supabase Auth identity/);
 assert.match(html,/42 ms/);
 assert.match(html,/data-action="tt-monitor-clear"/);
 assert.doesNotMatch(html,/Example|Clocked in|Search employee/);
 const loading=renderReferenceMonitor({result,loading:true},'legacy');
 assert.match(loading,/data-action="tt-monitor-refresh" disabled/);
});
test('settings retains the existing signed password update contract',()=>{
 const source=readFileSync('frontend/session.js','utf8');
 const app=readFileSync('frontend/app.js','utf8');
 // The standalone account Settings form keeps its original password contract.
 // The Boards Profile has a separate current-credential verification path.
 const legacy=source.slice(source.indexOf('  async changePassword(newPassword){'),source.indexOf('  // Verify current credentials'));
 const handler=app.slice(app.indexOf(" if(event.target.id==='settings-change-password-form'){"),app.indexOf(" if(event.target.matches('[data-tradelink-draft-form]'))"));
 assert.match(legacy,/body:\{password:newPassword\}/);
 assert.match(handler,/auth\.changePassword\(password\)/);
 assert.doesNotMatch(handler,/changePasswordWithCurrent/);
 assert.doesNotMatch(legacy,/current_password/);
});

test('custom report dates and exact owner filters use the same report filtering as CSV',async()=>{
 const {filterTimeTrackerReportRows}=await import('../time-tracker-reports.js');
 const other={...row,id:'record-2',ownerId:'cloud:other',name:'Another employee',clockIn:'2026-11-24T00:00:00Z',clockOut:'2026-11-24T09:00:00Z'};
 const rows=[row,other],filters={ownerId:owner,start:'2026-11-25',end:'2026-11-25'};
 assert.deepEqual(filterTimeTrackerReportRows(rows,{period:'custom',filters,now}).map(r=>r.id),[row.id]);
 assert.deepEqual(filterTimeTrackerReportRows(rows,{period:'custom',filters:{...filters,ownerId:'cloud:other'},now}),[]);
 const html=renderReferenceReports({...s,log:{rows}},now,'custom',filters);
 assert.match(html,/id="tt-report-start"/);assert.match(html,/id="tt-report-end"/);
 assert.match(html,/value="cloud:actor" selected/);
 assert.match(html,/1 matching sessions/);
 assert.doesNotMatch(html,/<td[^>]*>Another employee/);
});

test('report reference has one filter toolbar, compact records and real classification breakdown',()=>{
 const html=renderReferenceReports(s,now,'all',{});
 assert.equal((html.match(/class="ttr-filterbar ttr-report-toolbar"/g)||[]).length,1);
 assert.match(html,/id="tt-report-period"/);assert.match(html,/Status breakdown/);
 assert.match(html,/100% on time/);
 assert.match(html,/<th scope="col" aria-sort="descending"><button type="button" class="tt-sort-header" data-action="tt-report-sort-toggle"[^>]*><span>Date<\/span>/);assert.doesNotMatch(html,/Overtime by employee/);
 // CP-TT-REPORTS-40: Hours split into Regular, OT and Total, as in the Log.
 assert.match(html,/<th scope="col">Regular<\/th><th scope="col">OT<\/th><th scope="col">Total<\/th>/);
 assert.match(html,/Regular hours/);assert.match(html,/Overtime hours/);
});

test('report Regular + OT always equals Total, matching the Log split',async()=>{
 const {timeTrackerLogHours,timeTrackerLogOtDays}=await import('../time-tracker-log.js');
 const html=renderReferenceReports(s,now,'all',{});
 const rows=[...html.matchAll(/<tr><td[^>]*><span class="ttr-avatar">[\s\S]*?<\/tr>/g)].map(m=>[...m[0].matchAll(/<td[^>]*>(?:<strong>)?([0-9]{2}:[0-9]{2}:[0-9]{2})(?:<\/strong>)?<\/td>/g)].map(x=>x[1]));
 const secs=t=>t.split(':').reduce((n,x)=>n*60+Number(x),0);
 assert.ok(rows.length>0);
 for(const [regular,ot,total] of rows)assert.equal(secs(regular)+secs(ot),secs(total));
 assert.equal(typeof timeTrackerLogHours,'function');assert.equal(typeof timeTrackerLogOtDays,'function');
});
