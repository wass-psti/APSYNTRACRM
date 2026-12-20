import test from 'node:test';
import assert from 'node:assert/strict';
import {monthRange,shiftMonth} from '../presentation/board-archive-history.js';
test('month ranges respect leap years and month lengths',()=>{
 assert.deepEqual(monthRange(2024,1),{start:'February 1',end:'February 29'});
 assert.equal(monthRange(2026,1).end,'February 28');
 assert.equal(monthRange(2026,10).end,'November 30');
});
test('month arrows roll over year boundaries',()=>{
 assert.deepEqual(shiftMonth(2026,0,-1),{year:2025,month:11});
 assert.deepEqual(shiftMonth(2026,11,1),{year:2027,month:0});
});
import {filterHistoryRecords,historyErrorMessage} from '../presentation/board-archive-history.js';
test('board and type filters intersect; selected IDs distinguish identical board names',()=>{
 const records=[{type:'Boards',board_id:'a',title:'Plan',board_name:'Sales'},{type:'Items',board_id:'b',title:'Draft',board_name:'Sales'},{type:'Items',board_id:'a',title:'Final',board_name:'Sales'}];
 assert.deepEqual(filterHistoryRecords(records,{boards:new Set(['a']),types:new Set(['Items'])}),[records[2]]);
 assert.deepEqual(filterHistoryRecords(records,{query:'DRAFT'}),[records[1]]);
 assert.deepEqual(filterHistoryRecords(records),records);
});
test('failure states distinguish missing RPC, permission, and temporary errors without leaking raw messages',()=>{
 assert.match(historyErrorMessage({code:'PGRST202',status:404}),/Revision 55 migration/);
 assert.match(historyErrorMessage({code:'42501'}),/denied/);
 assert.match(historyErrorMessage({code:'REQUEST_TIMEOUT'}),/temporarily unavailable/);
 assert.match(historyErrorMessage({code:'42703',message:'secret'}),/42703/);
 assert.doesNotMatch(historyErrorMessage({message:'secret'}),/secret/);
});
import {trashDateMatches,trashRelativeDate} from '../presentation/board-archive-history.js';
test('trash date filters use local calendar days and Monday-start weeks',()=>{
 const now=new Date(2026,10,29,15), iso=(d)=>new Date(2026,10,d,12).toISOString();
 assert.equal(trashDateMatches(iso(29),new Set(['Today']),now),true);
 assert.equal(trashDateMatches(iso(28),new Set(['Yesterday']),now),true);
 assert.equal(trashDateMatches(iso(22),new Set(['This week']),now),false);
 assert.equal(trashDateMatches(iso(22),new Set(['Last week']),now),true);
 assert.equal(trashDateMatches(iso(1),new Set(['This month']),now),true);
 assert.equal(trashDateMatches(iso(28),new Set(['Today','Yesterday']),now),true);
 assert.equal(trashRelativeDate(iso(28),now),'1 day ago');
});
