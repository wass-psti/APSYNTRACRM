import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

test('Fund Tracker same-board navigation never publishes a new view with the previous signed snapshot', () => {
  const start = app.indexOf('if(reuseFundTrackerBoard){');
  const end = app.indexOf('state.groupEditId=null;', start);
  assert.ok(start >= 0 && end > start);
  const route = app.slice(start, end);
  assert.match(route, /await loadFRTFinance\(/);
  assert.doesNotMatch(route.slice(0, route.indexOf('await loadFRTFinance')), /\brender\s*\(/);
  const load = app.slice(app.indexOf('async function loadFRTFinance('), app.indexOf('// Reuse the existing signed collaboration contracts'));
  assert.match(load, /state\.frtFinanceBusy=true;state\.frtFinance=null;[^\n]*render\(\)/);
  assert.match(load, /state\.frtFinanceBusy=false;renderBackground\(\)/);
});
