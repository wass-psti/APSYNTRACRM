// CP-TT-LOG-RANGE-01: From–To date range with quick picks in the Log.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterTimeTrackerLogRows,renderTimeTrackerLog,timeTrackerLogPresetRange,timeTrackerLogRange,timeTrackerLogRangeLabel} from '../time-tracker-log.js';

// Thursday 2026-12-24, 11:30 PM Philippine time (still the 24th in Manila).
const now=new Date('2026-12-24T15:30:00Z');
const rec=(id,day,time='08:00')=>({id,ownerId:'cloud:a1208d7e-8d27-4f77-947a-9c6fcd742ed0',name:'Ana',
 clockIn:new Date(day+'T'+time+':00+08:00').toISOString(),clockOut:null,status:'Completed',location:'Office-Base Duty',department:'Engineering'});
const rows=[rec('nov30','2026-11-30'),rec('dec01','2026-12-01'),rec('dec14','2026-12-14'),rec('dec20','2026-12-20'),
 rec('dec21','2026-12-21','00:05'),rec('dec23','2026-12-23'),rec('dec24','2026-12-24','23:10')];
const ids=f=>filterTimeTrackerLogRows(rows,f,now).map(r=>r.id).sort();

test('quick picks resolve to Philippine days; the week starts on Monday',()=>{
 assert.deepEqual(timeTrackerLogPresetRange('today',now),{start:'2026-12-24',end:'2026-12-24'});
 assert.deepEqual(timeTrackerLogPresetRange('yesterday',now),{start:'2026-12-23',end:'2026-12-23'});
 assert.deepEqual(timeTrackerLogPresetRange('last7',now),{start:'2026-12-18',end:'2026-12-24'});
 assert.deepEqual(timeTrackerLogPresetRange('week',now),{start:'2026-12-21',end:'2026-12-24'});
 assert.deepEqual(timeTrackerLogPresetRange('lastweek',now),{start:'2026-12-14',end:'2026-12-20'});
 assert.deepEqual(timeTrackerLogPresetRange('month',now),{start:'2026-12-01',end:'2026-12-24'});
 assert.deepEqual(timeTrackerLogPresetRange('lastmonth',now),{start:'2026-11-01',end:'2026-11-30'});
 assert.deepEqual(timeTrackerLogPresetRange('lastmonth',new Date('2027-01-05T02:00:00Z')),{start:'2026-12-01',end:'2026-12-31'});
 assert.equal(timeTrackerLogPresetRange('all',now),null);
});
test('From–To is inclusive, open-ended on either side, and reversed dates are swapped',()=>{
 assert.deepEqual(ids({period:'custom',start:'2026-12-14',end:'2026-12-21'}),['dec14','dec20','dec21']);
 assert.deepEqual(ids({period:'custom',start:'2026-12-23'}),['dec23','dec24']);
 assert.deepEqual(ids({period:'custom',end:'2026-12-01'}),['dec01','nov30']);
 assert.deepEqual(ids({period:'custom',start:'2026-12-21',end:'2026-12-14'}),['dec14','dec20','dec21']);
 assert.deepEqual(ids({period:'lastweek'}),['dec14','dec20']);
 assert.equal(ids({}).length,7);
});
test('typed dates that match a quick pick show as that pick; others as Custom dates',()=>{
 assert.equal(timeTrackerLogRange({period:'custom',start:'2026-12-14',end:'2026-12-20'},now).period,'lastweek');
 assert.equal(timeTrackerLogRange({period:'custom',start:'2026-12-02',end:'2026-12-20'},now).period,'custom');
 assert.equal(timeTrackerLogRange({date:'2026-12-24'},now).period,'today');
});
test('CP-TT-LOG-RANGE-02: one Date Range button; From–To and quick picks open in its popover',()=>{
 const html=renderTimeTrackerLog({records:rows,now,filters:{period:'custom',start:'2026-12-02',end:'2026-12-20'}});
 assert.match(html,/<details class="tt-log-range tt-log-range-popover is-set"><summary class="tt-log-range-trigger" aria-label="Date range, Philippine time: Dec 2 – Dec 20, 2026">/);
 assert.match(html,/<p class="tt-log-range-title">Select range<\/p><div class="tt-log-range-fields"><label class="tt-log-range-field"><span>From<\/span><input type="date" id="tt-log-from" value="2026-12-02" max="2026-12-20"><\/label><label class="tt-log-range-field"><span>To<\/span><input type="date" id="tt-log-to" value="2026-12-20" min="2026-12-02"><\/label>/);
 assert.match(html,/data-action="tt-log-date-clear">Clear dates</);
 // One date control only: no separate single-date select.
 assert.doesNotMatch(html,/id="tt-log-period"|tt-log-date-picker|Any date/);
 const picks=[...html.matchAll(/data-action="tt-log-period-pick" data-period="([a-z0-9]+)"/g)].map(m=>m[1]);
 assert.deepEqual(picks,['today','yesterday','last7','week','lastweek','month','lastmonth']);
 const panel=html.slice(html.indexOf('tt-log-filter-panel'));
 assert.doesNotMatch(panel,/tt-log-start|tt-log-end|tt-log-from|Custom range/);
 const plain=renderTimeTrackerLog({records:rows,now,filters:{}});
 assert.match(plain,/<details class="tt-log-range tt-log-range-popover"><summary[^>]*>[\s\S]*?<span class="tt-log-range-label">Date Range<\/span>/);
 assert.doesNotMatch(plain,/Clear dates|aria-pressed="true" data-action="tt-log-period-pick"/);
 const week=renderTimeTrackerLog({records:rows,now,filters:{period:'week'}});
 assert.match(week,/<span class="tt-log-range-label">This week<\/span>/);
 assert.match(week,/class="tt-log-range-pick is-current" aria-pressed="true" data-action="tt-log-period-pick" data-period="week"/);
});
test('CP-TT-LOG-RANGE-02: the button names the range',()=>{
 assert.equal(timeTrackerLogRangeLabel({period:'all',start:'',end:''}),'Date Range');
 assert.equal(timeTrackerLogRangeLabel({period:'lastmonth',start:'2026-11-01',end:'2026-11-30'}),'Last month');
 assert.equal(timeTrackerLogRangeLabel({period:'custom',start:'2026-12-02',end:'2026-12-02'}),'Dec 2, 2026');
 assert.equal(timeTrackerLogRangeLabel({period:'custom',start:'2025-12-29',end:'2026-01-04'}),'Dec 29, 2025 – Jan 4, 2026');
 assert.equal(timeTrackerLogRangeLabel({period:'custom',start:'2026-12-02',end:''}),'From Dec 2, 2026');
 assert.equal(timeTrackerLogRangeLabel({period:'custom',start:'',end:'2026-12-20'}),'Until Dec 20, 2026');
});
test('the app handles the new controls and keeps dates when other filters are applied',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/\['tt-log-from','tt-log-to'\]\.includes\(event\.target\.id\)/);
 assert.match(app,/case 'tt-log-period-pick':/);
 assert.match(app,/if\(period==='all'\|\|period==='custom'\|\|!TT_LOG_PERIODS\.some/);
 const dropdowns=readFileSync('frontend/dropdown-experience.js','utf8');
 assert.match(dropdowns,/'\.tt-log-range-popover'/);assert.match(dropdowns,/':scope > \.tt-log-range-panel'/);
 assert.match(app,/for\(const key of \['status','location','department','sort'\]\)/);
});
