import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

test('changing the register status does not discard other draft filters or publish a partial route', () => {
  const start = app.indexOf("if(event.target.id==='frt-status-filter'");
  const end = app.indexOf("if(state.view==='board'&&state.tab==='sourcing'", start);
  assert.ok(start >= 0 && end > start);
  const change = app.slice(start, end);
  assert.match(change, /if\(event\.target\.closest\('\[data-frt-search-form\]'\)\)return;/);
  assert.ok(change.indexOf("closest('[data-frt-search-form]')") < change.indexOf('state.frtStatusFilter='));
  const submitStart = app.indexOf("const form=event.target?.closest?.('[data-frt-search-form]');");
  const submitEnd = app.indexOf('},true);', submitStart);
  assert.ok(submitStart >= 0 && submitEnd > submitStart);
  const submit = app.slice(submitStart, submitEnd);
  for (const field of ['search', 'status', 'filing', 'from', 'to']) {
    assert.ok(submit.includes("values.get('" + field + "')"), field);
  }
  assert.match(submit, /navigateFundTracker\(/);
});
