import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultShiftMinute, formatShiftMinute, manilaMinuteOfDay, shiftTimeProblem} from '../apps/TimeTracker/change-shift.js';

test('Philippine minute of day ignores the device time zone', () => {
 assert.equal(manilaMinuteOfDay(new Date('2026-12-20T20:10:00Z')), 4 * 60 + 10);
 assert.equal(manilaMinuteOfDay(new Date('2026-12-21T15:59:00Z')), 23 * 60 + 59);
});

test('a changed shift must start at a later minute today', () => {
 assert.match(shiftTimeProblem(250, 250), /later than now \(4:10 AM\)/);
 assert.match(shiftTimeProblem(180, 250), /later than now/);
 assert.equal(shiftTimeProblem(251, 250), '');
 assert.equal(shiftTimeProblem(1439, 250), '');
 assert.match(shiftTimeProblem(1440, 250), /Choose a start time/);
});

test('times read as 12-hour Philippine clock, wrapping past midnight', () => {
 assert.equal(formatShiftMinute(0), '12:00 AM');
 assert.equal(formatShiftMinute(14 * 60), '2:00 PM');
 assert.equal(formatShiftMinute(14 * 60 + 600), '12:00 AM');
});

test('the default suggestion is the next half hour, never past 11:30 PM', () => {
 assert.equal(defaultShiftMinute(250), 270);
 assert.equal(defaultShiftMinute(270), 300);
 assert.equal(defaultShiftMinute(1435), 1410);
});
