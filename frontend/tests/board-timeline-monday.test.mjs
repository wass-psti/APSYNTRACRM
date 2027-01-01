import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timelineRange, timelineDays, timelineLabel, timelineProgress, timelineCellMarkup,
  timelineSummaryMarkup} from '../board/presentation/timeline-picker.js';
import {groupColumnSummaryMarkup} from '../board/inline/inline-items.js';

const today = '2026-12-24';

test('only a complete range with end on or after start is a timeline', () => {
  assert.deepEqual(timelineRange({start: '2026-12-15', end: '2026-12-22'}), {start: '2026-12-15', end: '2026-12-22'});
  assert.deepEqual(timelineRange({start: '2026-12-15', end: '2026-12-15'}), {start: '2026-12-15', end: '2026-12-15'});
  assert.equal(timelineRange({start: '2026-12-22', end: '2026-12-15'}), null);
  assert.equal(timelineRange({start: '2026-12-15'}), null);
  assert.equal(timelineRange({start: '2026-02-30', end: '2026-03-02'}), null);
  assert.equal(timelineRange(null), null);
});

test('labels read like the reference boards and add years only when needed', () => {
  assert.equal(timelineLabel({start: '2026-12-15', end: '2026-12-22'}, today), 'Dec 15 - 22');
  assert.equal(timelineLabel({start: '2026-11-28', end: '2026-12-04'}, today), 'Nov 28 - Dec 4');
  assert.equal(timelineLabel({start: '2026-12-28', end: '2027-01-08'}, today), "Dec 28, '26 - Jan 8, '27");
  assert.equal(timelineLabel({start: '2026-12-24', end: '2026-12-24'}, today), 'Dec 24');
});

test('day count includes both ends and progress is the elapsed share, clamped', () => {
  assert.equal(timelineDays({start: '2026-12-22', end: '2026-12-26'}), 5);
  assert.equal(timelineDays({start: '2026-12-28', end: '2027-01-08'}), 12);
  assert.equal(timelineProgress({start: '2026-12-22', end: '2026-12-26'}, today), 60);
  assert.equal(timelineProgress({start: '2027-01-01', end: '2027-01-10'}, today), 0);
  assert.equal(timelineProgress({start: '2026-12-01', end: '2026-12-10'}, today), 100);
});

test('cells show a dash with "Set dates" when empty and the range with its day count when set', () => {
  const empty = timelineCellMarkup(null, {today});
  assert.match(empty, /mb146-tl-pill is-empty/);
  assert.match(empty, /Set dates/);
  const set = timelineCellMarkup({start: '2026-12-22', end: '2026-12-26'}, {today});
  assert.match(set, /data-mb146-progress="60"/);
  assert.match(set, />Dec 22 - 26</);
  assert.match(set, />5d</);
  assert.ok(!/style=/.test(set + empty), 'no inline styles under the CSP');
  assert.match(timelineCellMarkup({start: '<x>', end: '"'}, {today}), /is-empty/);
});

test('the group footer shows the overall range of its items', () => {
  const markup = timelineSummaryMarkup([{start: '2026-12-20', end: '2026-12-22'}, null,
    {start: '2026-12-15', end: '2026-12-18'}, {start: '2026-12-21', end: '2026-12-31'}], {today});
  assert.match(markup, />Dec 15 - 31</);
  const column = {id: '11111111-0000-4000-8000-000000000106', data_type: 'timeline', system_key: null, config: {}};
  const items = [{id: 'a'}, {id: 'b'}];
  const out = groupColumnSummaryMarkup({items, columns: [{key: 'col:' + column.id}], detail: {columns: [column],
    values: [{item_id: 'a', column_id: column.id, value: {start: '2026-12-15', end: '2026-12-31'}}]}});
  assert.match(out['col:' + column.id], /mb146-tl-pill/);
});

test('Timeline cells open the reference picker and save through the inline queue', () => {
  const app = readFileSync('frontend/app.js', 'utf8');
  assert.match(app, /\['status','people','date','dropdown','timeline','files','checkbox','connect','formula'\]\.includes\(col\?\.data_type\)/);
  assert.match(app, /openTimelinePicker\(trigger,\{column:col,value,mountAvatars:hydrateEssentialAvatars,onChoose:next=>saveCell\(next\)\}\)/);
  assert.match(app, /if\(type==='timeline'&&definition\?\.id&&definition\.system_key==null\)return timelineCellMarkup\(value\);/);
  const picker = readFileSync('frontend/board/presentation/timeline-picker.js', 'utf8');
  assert.match(picker, /<h4>Set dates<\/h4>/);
  assert.match(picker, /\{keepOpen: true\}/);
  assert.match(picker, /first_day === 'sunday' \? 'sunday' : 'monday'/);
  const css = readFileSync('frontend/board/presentation/essential-monday.css', 'utf8');
  assert.match(css, /\.mb146-tl-fill\[data-mb146-progress="100"\]\{width:100%\}/);
  assert.match(css, /var\(--mb-group-current, #579bfc\)/);
});
