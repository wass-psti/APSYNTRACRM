/** Revision 146: the reference Timeline column.
 *
 * Cell: a rounded pill. Empty, it is grey with a dash and reads "Set dates" on
 * hover. Filled, it shows the range ("Dec 15 - 22"); the elapsed share is
 * painted in the group's colour and the rest stays dark, and on hover it
 * shows the number of days instead.
 *
 * Picker: "Set dates", a Start date and an End date field (the active one is
 * highlighted), month and year menus with arrows and a month grid. The first
 * click sets the start, the second sets the end and saves; while choosing the
 * end the days in between preview the range. Typed dates (MM/DD/YYYY) work in
 * both fields. Each complete range is saved through the host's queue, so the
 * picker stays open for another change.
 *
 * Everything is CSP-safe: no style attributes, sizes are data attribute steps.
 */
import {mountPopup, guardedSave, errorLine, icon, esc, refocus} from './essential-popup.js';
import {isValidCalendarDate, isoToday, monthGrid, WEEKDAY_LABELS} from '../columns/essential-formats.js';
import {parseTypedDate} from './essential-pickers.js';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86400000;
const usDate = iso => iso ? iso.slice(5, 7) + '/' + iso.slice(8, 10) + '/' + iso.slice(0, 4) : '';
const dayNumber = iso => Date.parse(iso + 'T00:00:00Z') / DAY_MS;

/** A stored timeline, or null when it is not a complete valid range. */
export function timelineRange(value) {
  if (!value || typeof value !== 'object') return null;
  const start = String(value.start || ''), end = String(value.end || '');
  if (!isValidCalendarDate(start) || !isValidCalendarDate(end) || end < start) return null;
  return {start, end};
}

/** Days in the range, both ends included. */
export const timelineDays = ({start, end}) => dayNumber(end) - dayNumber(start) + 1;

/** "Dec 15 - 22", "Dec 28 - Jan 4", and the years when they differ from today's. */
export function timelineLabel({start, end}, today = isoToday()) {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const year = Number(today.slice(0, 4));
  const showYears = sy !== year || ey !== year;
  const yr = y => (showYears ? ", '" + String(y).slice(2) : '');
  if (start === end) return MONTH_SHORT[sm - 1] + ' ' + sd + yr(sy);
  if (sy === ey && sm === em) return MONTH_SHORT[sm - 1] + ' ' + sd + ' - ' + ed + yr(sy);
  if (sy === ey) return MONTH_SHORT[sm - 1] + ' ' + sd + ' - ' + MONTH_SHORT[em - 1] + ' ' + ed + yr(sy);
  return MONTH_SHORT[sm - 1] + ' ' + sd + yr(sy) + ' - ' + MONTH_SHORT[em - 1] + ' ' + ed + yr(ey);
}

/** Whole-percent share of the range that has passed by the end of today. */
export function timelineProgress({start, end}, today = isoToday()) {
  const total = timelineDays({start, end});
  const done = dayNumber(today) - dayNumber(start) + 1;
  return Math.max(0, Math.min(100, Math.round(done * 100 / total)));
}

/** Cell markup for a Timeline value. */
export function timelineCellMarkup(value, {today = isoToday()} = {}) {
  const range = timelineRange(value);
  if (!range) {
    return '<span class="mb146-tl-pill is-empty" aria-label="No dates set">' +
      '<span class="mb146-tl-text" aria-hidden="true">-</span>' +
      '<span class="mb146-tl-hover" aria-hidden="true">Set dates</span></span>';
  }
  const days = timelineDays(range);
  const label = timelineLabel(range, today);
  const progress = timelineProgress(range, today);
  return '<span class="mb146-tl-pill" role="img" aria-label="' + esc(label + ', ' + days + ' day' + (days === 1 ? '' : 's')) +
    '" title="' + esc(range.start + ' to ' + range.end) + '">' +
    '<span class="mb146-tl-fill" data-mb146-progress="' + progress + '" aria-hidden="true"></span>' +
    '<span class="mb146-tl-text" aria-hidden="true">' + esc(label) + '</span>' +
    '<span class="mb146-tl-hover" aria-hidden="true">' + days + 'd</span></span>';
}

/** Footer summary: the group's overall range in the same pill. */
export function timelineSummaryMarkup(values, {today = isoToday()} = {}) {
  const ranges = values.map(timelineRange).filter(Boolean);
  if (!ranges.length) return '';
  const start = ranges.map(r => r.start).sort()[0];
  const end = ranges.map(r => r.end).sort().at(-1);
  return timelineCellMarkup({start, end}, {today});
}

/**
 * Opens the Timeline picker on a cell. onChoose receives {start, end} or null
 * (cleared); it may return a promise, which the picker awaits for errors.
 */
export function openTimelinePicker(trigger, {column, value, onChoose, mountAvatars} = {}) {
  const shell = mountPopup(trigger, {
    className: 'mb146-tl-popup', label: 'Set dates', mountAvatars, onEscape: () => false
  });
  if (!shell) return;

  // The reference Timeline calendar starts on Monday unless the column says otherwise.
  const firstDay = column?.config?.first_day === 'sunday' ? 'sunday' : 'monday';
  const stored = timelineRange(value);
  let start = stored?.start || '';
  let end = stored?.end || '';
  // Which field the next calendar click fills.
  let field = start && !end ? 'end' : 'start';
  let hover = '';
  const today = isoToday();
  const anchor = start || today;
  let year = Number(anchor.slice(0, 4));
  let month = Number(anchor.slice(5, 7)) - 1;

  const inRange = iso => {
    const to = end || (field === 'end' && start ? hover : '');
    if (!start || !to) return false;
    const [a, b] = to < start ? [to, start] : [start, to];
    return iso >= a && iso <= b;
  };

  function draw() {
    const cells = monthGrid(year, month, firstDay);
    const years = [];
    for (let y = year - 10; y <= year + 10; y += 1) years.push(y);
    const input = (name, label, iso) =>
      '<label class="mb146-tl-field' + (field === name ? ' is-active' : '') + '">' +
        '<span>' + label + '</span>' +
        '<input type="text" inputmode="numeric" autocomplete="off" placeholder="MM/DD/YYYY" data-field="' + name +
          '" aria-label="' + label + ', month day year" value="' + esc(usDate(iso)) + '">' +
      '</label>';
    const previewEnd = end || (field === 'end' && start && hover >= start ? hover : '');
    shell.paint(
      '<div class="mb146-tl-head"><h4>Set dates</h4>' +
        (start || end
          ? '<button type="button" class="mb144-clear" data-clear aria-label="Clear dates" title="Clear dates">' +
              icon('x', 14) + '</button>'
          : '') +
      '</div>' +
      '<div class="mb146-tl-fields">' + input('start', 'Start date', start) + input('end', 'End date', end) + '</div>' +
      '<div class="mb144-cal-head">' +
        '<label class="mb144-select"><span class="sr-only">Month</span><select data-month aria-label="Month">' +
          MONTH_SHORT.map((name, index) => '<option value="' + index + '"' + (index === month ? ' selected' : '') +
            '>' + name + '</option>').join('') + '</select>' + icon('chevron-down', 14) + '</label>' +
        '<label class="mb144-select"><span class="sr-only">Year</span><select data-year aria-label="Year">' +
          years.map(y => '<option value="' + y + '"' + (y === year ? ' selected' : '') + '>' + y + '</option>').join('') +
          '</select>' + icon('chevron-down', 14) + '</label>' +
        '<span class="mb144-cal-nav">' +
          '<button type="button" data-step="-1" aria-label="Previous month">' + icon('chevron-left', 18) + '</button>' +
          '<button type="button" data-step="1" aria-label="Next month">' + icon('chevron-right', 18) + '</button>' +
        '</span>' +
      '</div>' +
      '<div class="mb144-cal-weekdays" aria-hidden="true">' +
        WEEKDAY_LABELS[firstDay].map(day => '<span>' + day + '</span>').join('') + '</div>' +
      '<div class="mb144-cal-grid mb146-tl-grid" role="grid" aria-label="' + MONTH_SHORT[month] + ' ' + year + '">' +
        cells.map(cell => {
          const edge = cell.iso === start ? ' data-edge="start"' : cell.iso === previewEnd ? ' data-edge="end"' : '';
          const focusDay = (field === 'end' ? end || start : start) || today;
          return '<button type="button" role="gridcell" data-pick="' + cell.iso + '"' +
            (cell.outside ? ' data-outside="true"' : '') +
            (cell.iso === today ? ' data-today="true"' : '') +
            (inRange(cell.iso) ? ' data-in-range="true"' : '') + edge +
            ' aria-selected="' + (cell.iso === start || cell.iso === end) + '" aria-label="' + cell.iso + '"' +
            ' tabindex="' + (cell.iso === focusDay ? '0' : '-1') + '"><span>' + cell.day + '</span></button>';
        }).join('') +
      '</div>' + errorLine(shell.state.error)
    );
  }

  const jumpTo = iso => { year = Number(iso.slice(0, 4)); month = Number(iso.slice(5, 7)) - 1; };
  const save = () => guardedSave(shell, draw, () => onChoose(start && end ? {start, end} : null), {keepOpen: true});

  /** Applies one chosen day to the active field, the way the reference picker does. */
  async function choose(iso) {
    if (field === 'start' || !start) {
      start = iso;
      if (end && end < start) end = '';
      field = 'end';
      draw();
      if (end) await save();
      return;
    }
    if (iso < start) { start = iso; draw(); if (end) await save(); return; }
    end = iso;
    hover = '';
    field = 'start';
    await save();
  }

  shell.popup.addEventListener('change', event => {
    if (event.target.hasAttribute('data-year')) year = Number(event.target.value);
    else if (event.target.hasAttribute('data-month')) month = Number(event.target.value);
    else return;
    draw();
  });

  shell.popup.addEventListener('focusin', event => {
    const name = event.target.dataset?.field;
    if (!name || name === field) return;
    field = name;
    const caret = event.target.selectionStart;
    draw();
    refocus(shell.popup, '[data-field="' + name + '"]', caret);
  });

  shell.popup.addEventListener('pointerover', event => {
    const day = event.target.closest?.('[data-pick]')?.dataset.pick || '';
    if (field !== 'end' || !start || end || day === hover) return;
    hover = day;
    for (const cell of shell.popup.querySelectorAll('[data-pick]')) {
      cell.toggleAttribute('data-in-range', inRange(cell.dataset.pick));
      if (cell.dataset.edge !== 'start') {
        if (cell.dataset.pick === hover && hover >= start) cell.dataset.edge = 'end';
        else delete cell.dataset.edge;
      }
    }
  });

  shell.popup.addEventListener('keydown', async event => {
    const target = event.target;
    const name = target.dataset?.field;
    if (name && event.key === 'Enter') {
      event.preventDefault();
      const raw = target.value.trim();
      if (!raw) {
        if (name === 'start') start = ''; else end = '';
        draw();
        if (!start && !end) await save();
        return;
      }
      const iso = parseTypedDate(raw);
      if (!iso) {
        shell.state.error = 'Enter a date as MM/DD/YYYY.';
        draw();
        refocus(shell.popup, '[data-field="' + name + '"]', raw.length);
        return;
      }
      shell.state.error = '';
      if (name === 'start') { start = iso; if (end && end < start) end = ''; field = 'end'; }
      else {
        if (start && iso < start) { shell.state.error = 'The end date must be on or after the start date.'; draw(); return; }
        end = iso;
      }
      jumpTo(iso);
      draw();
      if (start && end) await save();
      refocus(shell.popup, '[data-field="' + field + '"]');
      return;
    }
    if (target.hasAttribute('data-pick') &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const step = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[event.key];
      const [y, m, d] = target.dataset.pick.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1, d + step)).toISOString().slice(0, 10);
      if (field === 'end' && start && !end) hover = next;
      jumpTo(next);
      draw();
      shell.popup.querySelector('[data-pick="' + next + '"]')?.focus();
    }
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;
    if ('pick' in data) {
      await choose(data.pick);
      shell.popup.querySelector('[data-pick="' + data.pick + '"]')?.focus({preventScroll: true});
      return;
    }
    if ('clear' in data) {
      start = ''; end = ''; field = 'start'; hover = '';
      await save();
      refocus(shell.popup, '[data-field="start"]');
      return;
    }
    if ('step' in data) {
      const next = new Date(Date.UTC(year, month + Number(data.step), 1));
      year = next.getUTCFullYear();
      month = next.getUTCMonth();
    }
    draw();
  });

  draw();
  const first = shell.popup.querySelector('[data-field="' + field + '"]');
  if (first) { first.focus({preventScroll: true}); first.select(); }
}
