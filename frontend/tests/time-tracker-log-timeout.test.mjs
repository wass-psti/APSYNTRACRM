import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTimeTrackerNative} from '../time-tracker-ui.js';

test('a signed attendance timeout offers retry without claiming access was denied', () => {
 const html=renderTimeTrackerNative({view:'log',error:'canceling statement due to statement timeout'});
 assert.match(html,/Attendance temporarily unavailable/);
 assert.match(html,/data-action="tt-refresh"/);
 assert.doesNotMatch(html,/Signed access required|Attendance access needs verification|Clock actions pending backend acceptance/);
 assert.doesNotMatch(html,/data-action="tt-clock-(in|out)"/);
});

test('a genuine access error still requires signed access', () => {
 const html=renderTimeTrackerNative({view:'log',error:'Signed TimeTracker application, board or workspace access denied'});
 assert.match(html,/Signed access required/);
 assert.match(html,/Attendance access needs verification/);
 assert.doesNotMatch(html,/Attendance temporarily unavailable/);
});
