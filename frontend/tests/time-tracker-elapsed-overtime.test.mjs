import test from 'node:test';
import assert from 'node:assert/strict';
import { creditedAttendanceMs, completedLogWorkDurationMs } from '../time-tracker-policy.js';
import { timeTrackerNineHourThreshold } from '../apps/TimeTracker/time-tracker-auto-clockout.js';

test('elapsed policy includes lunch and preserves overnight duration', () => {
  const start = '2026-12-01T08:00:00+08:00';
  const regular = '2026-12-01T17:00:00+08:00';
  const extended = '2026-12-01T23:00:00+08:00';
  assert.equal(creditedAttendanceMs(start, regular), 9 * 3600000);
  assert.equal(creditedAttendanceMs(start, extended), 15 * 3600000);
  assert.equal(completedLogWorkDurationMs(start, extended), 15 * 3600000);
  assert.equal(timeTrackerNineHourThreshold(start), new Date(regular).toISOString());
  assert.equal(timeTrackerNineHourThreshold('2026-12-01T18:00:00+08:00'),
    '2026-12-01T19:00:00.000Z');
  assert.equal(completedLogWorkDurationMs(start, regular, 3600000), 3600000);
});
