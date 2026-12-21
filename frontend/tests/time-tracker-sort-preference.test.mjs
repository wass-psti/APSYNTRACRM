import test from 'node:test';
import assert from 'node:assert/strict';
import {readTimeTrackerSortPreference, saveTimeTrackerSortPreference, toggleTimeTrackerSort, timeTrackerSortHeader}
 from '../apps/TimeTracker/time-tracker-sort-preference.js';
import {filterTimeTrackerReportRows} from '../time-tracker-reports.js';
import {filterTimeTrackerLogRows} from '../time-tracker-log.js';

const ws='11111111-1111-4111-8111-111111111111';
const ana={workspaceId:ws,userId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
const ben={workspaceId:ws,userId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
const storage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),m};};

test('newest first is the default; a saved choice persists per surface and per user', () => {
 const s=storage();
 assert.equal(readTimeTrackerSortPreference('log',ana,s),'newest');
 assert.equal(saveTimeTrackerSortPreference('log',ana,'oldest',s),true);
 assert.equal(readTimeTrackerSortPreference('log',ana,s),'oldest');
 assert.equal(readTimeTrackerSortPreference('reports',ana,s),'newest','Reports keeps its own choice');
 assert.equal(readTimeTrackerSortPreference('log',ben,s),'newest','another user is unaffected');
 saveTimeTrackerSortPreference('log',ana,'newest',s);
 assert.equal(readTimeTrackerSortPreference('log',ana,s),'newest');
 assert.equal(s.m.size,0,'the default is not stored');
});

test('invalid scopes and values are ignored', () => {
 const s=storage();
 assert.equal(saveTimeTrackerSortPreference('log',{workspaceId:'x',userId:'y'},'oldest',s),false);
 assert.equal(saveTimeTrackerSortPreference('calendar',ana,'oldest',s),false);
 assert.equal(saveTimeTrackerSortPreference('log',ana,'sideways',s),false);
 s.setItem('apsyntra.crm.tt.sort.v1:log:'+ws+'|'+ana.userId,'garbage');
 assert.equal(readTimeTrackerSortPreference('log',ana,s),'newest');
});

test('a browser that refuses storage still keeps the choice for this visit', () => {
 const broken={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');},removeItem(){throw new Error('denied');}};
 assert.equal(saveTimeTrackerSortPreference('reports',ben,'oldest',broken),false);
 assert.equal(readTimeTrackerSortPreference('reports',ben,broken),'oldest');
});

test('toggle and header labels', () => {
 assert.equal(toggleTimeTrackerSort('newest'),'oldest');
 assert.equal(toggleTimeTrackerSort('oldest'),'newest');
 assert.equal(timeTrackerSortHeader('newest').ariaSort,'descending');
 assert.equal(timeTrackerSortHeader('oldest').ariaSort,'ascending');
});

const rows=[['a','2026-12-19T08:00:00+08:00'],['b','2026-12-21T07:45:00+08:00'],['c','2026-12-20T09:10:00+08:00']]
 .map(([id,clockIn])=>({id,ownerId:'cloud:'+id,name:id,clockIn,clockOut:null,status:'Completed',classification:'On time',department:'HR',location:'Office'}));
const now=new Date('2026-12-21T18:00:00+08:00');

test('Reports and Log order rows by clock-in, newest or oldest first', () => {
 assert.deepEqual(filterTimeTrackerReportRows(rows,{now}).map(r=>r.id),['b','c','a']);
 assert.deepEqual(filterTimeTrackerReportRows(rows,{now,filters:{sort:'oldest'}}).map(r=>r.id),['a','c','b']);
 assert.deepEqual(filterTimeTrackerLogRows(rows,{view:'all'},now).map(r=>r.id),['b','c','a']);
 assert.deepEqual(filterTimeTrackerLogRows(rows,{view:'all',sort:'oldest'},now).map(r=>r.id),['a','c','b']);
});
