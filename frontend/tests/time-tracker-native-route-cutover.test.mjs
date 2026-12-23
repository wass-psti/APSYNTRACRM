import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const index=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
function between(start,end){
 const offset=app.indexOf(start);
 const stop=app.indexOf(end,offset+start.length);
 assert.ok(offset>=0&&stop>offset,'Expected route blocks');
 return app.slice(offset,stop);
}

test('native TimeTracker launch and record links use the same signed entry',()=>{
 const native=between(" if(parts[0]==='time-tracker'){"," if(parts[0]==='material-sourcing'){");
 assert.match(native,/nativeApplicationBoardContext\('time-tracker'\)/);
 assert.match(native,/await loadTimeTrackerRoute\(attendanceBoard.id,timeTrackerContext\)/);
 assert.doesNotMatch(native,/\bloadBoard\(/);
 assert.match(native,/recordType:attendanceRecordId\?'Attendance session':'Overtime request'/);
});

test('old canonical TimeTracker bookmarks enter the signed application before generic Boards routing',()=>{
 const legacy=between('if(parts[1]===WORK_MANAGEMENT_BOARD_IDS.timetracker){','const defaultClock=');
 assert.match(legacy,/section==='attendance'\|\|section==='overtime'/);
 assert.match(legacy,/validUuid\(recordId\)/);
 assert.match(legacy,/history\.replaceState\([^;]+\);\s*return onRoute\(\)/);
 assert.doesNotMatch(legacy,/\bloadBoard\(/);
 assert.match(app,/else await loadBoard\(parts\[1\],requested\)/);
});

test('dedicated TimeTracker entry preserves signed scope and the warm OT-to-Log snapshot',()=>{
 const loader=between('async function loadTimeTrackerRoute(', 'async function loadBoard(');
 assert.match(loader,/state\.context\?\.user_id===actor.*state\.context\?\.workspace_id===workspace/);
 assert.match(loader,/location\.hash===hash/);
 assert.match(loader,/detail\.board\.workspace_id!==workspace/);
 assert.match(loader,/if\(timeTrackerView==='ot'&&!isSharedOjtActor\(\)\)state\.ttView='ot';\s*await loadTimeTracker\(seq,nativeContext\)/);
 assert.match(loader,/await loadTimeTrackerLogGps\(\)/);
 assert.doesNotMatch(loader,/\bloadBoard\(|readVisibleBoardSnapshot|\bboardStructureClient\./);
 assert.match(index,/<script type="module" src="\.\/frontend\/app\.js\?v=[^"]*cp-tt-native-route-01-20261219(?:-[^"]+)?"><\/script>/);
});

test('TimeTracker presentation is not eager and loads alongside signed entry',()=>{
 const native=between(" if(parts[0]==='time-tracker'){"," if(parts[0]==='material-sourcing'){");
 assert.doesNotMatch(app,/^import .*from .*time-tracker-(ui|leave|monitor|calendar|my-hours)\.js/m);
 assert.ok(native.indexOf('timeTrackerUi.prepare()')>=0);
 assert.ok(native.indexOf('timeTrackerUi.prepare()')<native.indexOf("db.nativeApplicationBoardContext('time-tracker')"));
 const loader=between('async function loadTimeTracker(seq=', 'async function openTimeTrackerAdminEditor(');
 assert.match(loader,/timeTracker\.snapshot\(state\.boardId/);
 assert.match(loader,/const \[snapshot\]=await Promise\.all\(\[snapshotRead,presentation\]\)/);
 assert.match(loader,/if\(run===state\.ttRunId&&seq===routeSerial&&auth\.isSignedIn&&/);
 const leave=between('function mountTimeTrackerLeaveManagerIfNeeded()', 'function renderTimeTrackerApplication()');
 assert.match(leave,/if\(leaveHost\.isConnected&&isCurrent\(\)\)return mountLeaveManager/);
});
