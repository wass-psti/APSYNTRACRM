import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  canApplyTimeTrackerBackgroundSnapshot,
  timeTrackerBackgroundSnapshotSignature
} from '../time-tracker-native.js';

const actor='10000000-0000-4000-8000-000000000001';
const workspace='20000000-0000-4000-8000-000000000001';
const board='30000000-0000-4000-8000-000000000001';

function snapshot(overrides={}) {
  return {
    status:'VERIFIED_READ',
    clockOnly:false,
    revision:4,
    access:{
      userId:actor,
      workspaceId:workspace,
      boardId:board,
      moduleRole:'HR',
      attendanceWritesAccepted:true,
      latePolicy:{byUser:new Map([['worker',{rule:'standard'}]])}
    },
    records:[{id:'record-1',clockIn:'2026-12-15T00:00:00Z',clockOut:null,status:'Active'}],
    active:{id:'record-1',clockIn:'2026-12-15T00:00:00Z'},
    overview:{rows:[{id:'record-1',status:'On time',lateMinutes:0}]},
    log:{rows:[{id:'record-1',status:'Active'}]},
    otRequests:[{id:'ot-1',status:'Submitted'}],
    autoClockout:{
      status:'MONITORING',
      nextAt:'2026-12-15T10:00:00Z',
      lastEvaluatedAt:'2026-12-15T09:00:00Z'
    },
    autoClockoutUnavailable:false,
    sharedRead:null,
    ojtSharedAttendance:null,
    ojtPeerReadUnavailable:false,
    ojtRoster:null,
    ojtAdmin:null,
    ojtAdminAttendance:null,
    ...overrides
  };
}

function canApply(current,fresh,view='log') {
  return canApplyTimeTrackerBackgroundSnapshot({
    snapshotAtRead:current,
    currentSnapshot:current,
    viewAtRead:view,
    currentView:view,
    runAtRead:8,
    currentRun:8,
    fresh
  });
}

test('unchanged signed snapshots have a stable presentation signature',()=>{
  const first=snapshot();
  const second=snapshot({
    autoClockout:{
      ...first.autoClockout,
      lastEvaluatedAt:'2026-12-15T09:00:45Z'
    }
  });
  assert.equal(
    timeTrackerBackgroundSnapshotSignature(first),
    timeTrackerBackgroundSnapshotSignature(second)
  );
});

test('same-revision attendance, overview, log, overtime, directory and late-policy changes alter the presentation signature',()=>{
  const current=snapshot();
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      records:[{...current.records[0],status:'Completed'}]
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      overview:{...current.overview,rows:[{id:'record-1',status:'On time',lateMinutes:15}]}
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      log:{...current.log,rows:[{id:'record-1',status:'Completed'}]}
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      log:{...current.log,rows:[{
        ...current.log.rows[0],
        noteHistory:[{note:'Updated note',changedAt:'2026-12-15T09:30:00Z',changedByName:'Admin'}]
      }]}
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      log:{...current.log,rows:[{
        ...current.log.rows[0],
        timeHistory:[{field:'clockOut',previous:null,next:'2026-12-15T10:00:00Z',changedAt:'2026-12-15T09:31:00Z'}]
      }]}
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      otRequests:[{id:'ot-1',status:'Approved'}]
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      access:{...current.access,employees:[{id:'worker'}]}
    }))
  );
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(snapshot({
      access:{
        ...current.access,
        latePolicy:{byUser:new Map([['worker',{rule:'extended'}]])}
      }
    }))
  );
});

test('OJT shared attendance changes are detected without serializing duplicate main attendance rows',()=>{
  const current=snapshot({
    sharedRead:{
      internId:null,
      ojtParity:true,
      directory:[{id:'intern-1',display_name:'OJT Member',status:'active'}],
      internAttendance:[{
        id:'session-1',internId:'intern-1',name:'OJT Member',
        clockIn:'2026-12-15T00:00:00Z',clockOut:null,
        location:'Office',shiftPolicy:{start:'08:00'}
      }],
      overtime:[]
    }
  });
  const changed=snapshot({
    sharedRead:{
      internId:null,
      ojtParity:true,
      directory:[{id:'intern-1',display_name:'OJT Member',status:'active'}],
      internAttendance:[{
        id:'session-1',internId:'intern-1',name:'OJT Member',
        clockIn:'2026-12-15T00:00:00Z',clockOut:null,
        location:'Office',shiftPolicy:{start:'09:00'}
      }],
      overtime:[]
    }
  });
  assert.notEqual(
    timeTrackerBackgroundSnapshotSignature(current),
    timeTrackerBackgroundSnapshotSignature(changed)
  );
});

test('same-scope signed background snapshots can be applied without replacing the route',()=>{
  const current=snapshot();
  assert.equal(canApply(current,snapshot({revision:5})),true);
  assert.equal(canApply(current,snapshot({
    otRequests:[{id:'ot-1',status:'Approved'}]
  })),true);
});

test('stale, cross-scope, invalid and wrong-view clock-only snapshots are rejected',()=>{
  const current=snapshot();
  assert.equal(canApply(current,snapshot({revision:3})),false);
  assert.equal(canApply(current,snapshot({
    access:{...current.access,workspaceId:'other'}
  })),false);
  assert.equal(canApply(current,snapshot({
    access:{...current.access,userId:'other'}
  })),false);
  assert.equal(canApply(current,{...snapshot(),status:'DENIED'}),false);
  assert.equal(canApply(current,snapshot({clockOnly:true}),'log'),false);
  assert.equal(canApply(current,snapshot({clockOnly:true}),'clock'),true);
});

test('platform-sync integration rerenders only when the TimeTracker presentation changes',()=>{
  const app=readFileSync('frontend/app.js','utf8');
  assert.ok(app.includes('timeTrackerBackgroundSnapshotSignature(state.ttAttendance)'));
  assert.ok(app.includes("time-tracker-native.js?v=cp-platform-auto-refresh-01b6-20261216"));
  assert.ok(app.includes("tab==='attendance'&&moduleByBoardName(detail.board.name)?.key==='timetracker'"));
  assert.ok(app.includes("changed||changedBoards||presentationChanged)deferVisibleBoardContent()"));
  assert.ok(app.includes("function deferVisibleBoardContent()"));
  assert.ok(app.includes('platformSyncEditInProgress()||!canApplyTimeTrackerBackgroundSnapshot'));
});
