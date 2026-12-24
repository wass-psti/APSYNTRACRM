/** Monday-parity cell pickers for the Essential columns: People, Date and
 * Dropdown. Status keeps its own picker in status-picker.js.
 *
 * Every picker is CSP-safe (no interpolated CSS, no inline handlers), saves
 * through the caller's signed handler, and leaves concurrency control to the
 * host so a stale board can never overwrite a newer cell.
 */
import {positionColumnPopup} from './status-picker.js';
import {
  peopleMembers, peopleSettings, personInitials, personColor,
  dropdownOptions, dropdownSettings, dropdownList,
  dateSettings, splitDate, isValidCalendarDate, isoToday,
  monthGrid, WEEKDAY_LABELS, MONTH_NAMES, OPTION_PALETTE, paletteColor
} from '../columns/essential-formats.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const randomId = prefix => prefix + Array.from(crypto.getRandomValues(new Uint8Array(10)),
  byte => byte.toString(16).padStart(2, '0')).join('');

let openPopup = null;
let openTrigger = null;

export function closeEssentialPicker() {
  openPopup?.();
}

/** One popup shell for all three pickers: placement, dismissal and focus. */
function mountPopup(trigger, {className, label, onDraw}) {
  if (openTrigger === trigger) {
    closeEssentialPicker();
    return null;
  }
  closeEssentialPicker();
  const doc = trigger.ownerDocument;
  const win = doc.defaultView;
  const host = trigger.closest('.aps-board-shell');
  if (!host) return null;

  const popup = doc.createElement('section');
  popup.className = className;
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', label);

  const place = () => {
    if (!trigger.isConnected) {
      close();
      return;
    }
    positionColumnPopup(popup, trigger, {center: true});
  };
  const close = () => {
    popup.remove();
    doc.removeEventListener('pointerdown', outside, true);
    doc.removeEventListener('keydown', keys, true);
    doc.removeEventListener('scroll', scrolled, true);
    win.removeEventListener('resize', place);
    trigger.setAttribute('aria-expanded', 'false');
    if (openPopup === close) {
      openPopup = null;
      openTrigger = null;
    }
  };
  const state = {busy: false, error: ''};
  const outside = event => {
    if (!state.busy && !popup.contains(event.target) && !trigger.contains(event.target)) close();
  };
  const keys = event => {
    if (event.key !== 'Escape' || state.busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (onDraw.onEscape?.()) return;
    close();
    trigger.focus();
  };
  const scrolled = event => {
    if (!popup.contains(event.target)) place();
  };

  openPopup = close;
  openTrigger = trigger;
  host.append(popup);
  trigger.setAttribute('aria-expanded', 'true');
  doc.addEventListener('pointerdown', outside, true);
  doc.addEventListener('keydown', keys, true);
  doc.addEventListener('scroll', scrolled, true);
  win.addEventListener('resize', place);

  return {popup, place, close, state, doc};
}

const errorLine = message =>
  message ? '<p role="alert" class="mb140-error">' + esc(message) + '</p>' : '';

/** Disables the surface while a signed save is in flight. */
async function guardedSave(shell, draw, run) {
  shell.state.busy = true;
  shell.popup.querySelectorAll('button,input,textarea,select').forEach(node => {
    node.disabled = true;
  });
  try {
    await run();
    shell.close();
  } catch (error) {
    shell.state.busy = false;
    shell.state.error = error?.message || 'Unable to save. Refresh before retrying.';
    if (shell.popup.isConnected) draw();
  }
}

/* ============================================================== People === */

/**
 * Multi-person assignment with search, avatar chips and the column's
 * "maximum people" limit. onChoose receives the full id array.
 */
export function openPeoplePicker(trigger, {column, value, members = [], canManage = false,
  settings = false, onChoose, onApply} = {}) {
  const shell = mountPopup(trigger, {
    className: 'mb140-people-popup',
    label: 'People',
    onDraw: {onEscape: () => false}
  });
  if (!shell) return;

  const {max} = peopleSettings(column?.config);
  let picked = peopleMembers(value, members).map(person => person.id);
  let query = '';
  let editing = settings && canManage;
  let draftMax = max;

  const roster = members
    .filter(member => member?.user_id)
    .map(member => ({
      id: String(member.user_id),
      name: String(member.display_name || member.name || member.email || 'Member').trim(),
      email: String(member.email || '').trim()
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const chip = person =>
    '<span class="mb140-person-chip">' +
      '<span class="mb140-avatar" data-mb140-paint="' + esc(personColor(person.id)) + '" aria-hidden="true">' +
        esc(personInitials(person)) + '</span>' +
      '<span class="mb140-person-name">' + esc(person.name || person.email || 'Member') + '</span>' +
      '<button type="button" data-remove="' + esc(person.id) + '" ' +
        'aria-label="Remove ' + esc(person.name || person.email || 'member') + '">×</button>' +
    '</span>';

  const atLimit = () => max !== null && picked.length >= max;

  function draw() {
    const chosen = picked
      .map(id => roster.find(person => person.id === id) || {id, name: 'Unknown member', email: ''});
    const needle = query.trim().toLocaleLowerCase();
    const matches = roster.filter(person =>
      !picked.includes(person.id) &&
      (!needle || (person.name + ' ' + person.email).toLocaleLowerCase().includes(needle)));

    shell.popup.innerHTML = editing
      ? '<div class="mb140-settings">' +
          '<h4>People column settings</h4>' +
          '<label class="mb140-field" for="mb140-max">Maximum people allowed in this column</label>' +
          '<div class="mb140-max-choice" role="group" aria-labelledby="mb140-max">' +
            '<button type="button" data-max="" aria-pressed="' + (draftMax === null) + '">Unlimited</button>' +
            '<button type="button" data-max="1" aria-pressed="' + (draftMax === 1) + '">1</button>' +
            '<button type="button" data-max="3" aria-pressed="' + (draftMax === 3) + '">3</button>' +
            '<button type="button" data-max="5" aria-pressed="' + (draftMax === 5) + '">5</button>' +
          '</div>' +
          errorLine(shell.state.error) +
          '<div class="mb140-settings-actions">' +
            '<button type="button" data-cancel-settings>Cancel</button>' +
            '<button type="button" class="mb140-primary" data-apply-settings>Apply</button>' +
          '</div>' +
        '</div>'
      : '<div class="mb140-chips">' + (chosen.length
            ? chosen.map(chip).join('')
            : '<span class="mb140-empty">No one assigned yet</span>') + '</div>' +
        '<input class="mb140-search" data-search type="search" autocomplete="off" ' +
          'placeholder="Search names" aria-label="Search board members" value="' + esc(query) + '" />' +
        '<div class="mb140-person-list" role="listbox" aria-label="Board members">' +
          (matches.length
            ? matches.map(person =>
                '<button type="button" role="option" aria-selected="false" ' +
                  'data-add="' + esc(person.id) + '"' + (atLimit() ? ' disabled' : '') + '>' +
                  '<span class="mb140-avatar" data-mb140-paint="' + esc(personColor(person.id)) + '" ' +
                    'aria-hidden="true">' + esc(personInitials(person)) + '</span>' +
                  '<span class="mb140-person-info"><strong>' + esc(person.name) + '</strong>' +
                    (person.email ? '<small>' + esc(person.email) + '</small>' : '') + '</span>' +
                '</button>').join('')
            : '<p class="mb140-empty">' +
                (!roster.length ? 'No board members to assign.'
                  : needle ? 'No members match this search.'
                  : 'Everyone on this board is already assigned.') +
              '</p>') +
        '</div>' +
        (atLimit()
          ? '<p class="mb140-hint">This column allows ' + max +
              (max === 1 ? ' person.' : ' people.') + '</p>'
          : '') +
        errorLine(shell.state.error) +
        '<div class="mb140-footer">' +
          (picked.length ? '<button type="button" data-clear>Clear</button>' : '') +
          (canManage ? '<button type="button" data-edit>⚙ Settings</button>' : '') +
        '</div>';
    shell.place();
  }

  shell.popup.addEventListener('input', event => {
    if (event.target.hasAttribute('data-search')) {
      query = event.target.value;
      const caret = event.target.selectionStart;
      draw();
      const field = shell.popup.querySelector('[data-search]');
      field?.focus();
      field?.setSelectionRange(caret, caret);
    }
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;

    if ('add' in data || 'remove' in data || 'clear' in data) {
      if ('add' in data) {
        if (max === 1) picked = [data.add];
        else if (!atLimit() && !picked.includes(data.add)) picked.push(data.add);
      } else if ('remove' in data) {
        picked = picked.filter(id => id !== data.remove);
      } else {
        picked = [];
      }
      await guardedSave(shell, draw, () => onChoose(picked));
      return;
    }
    if ('edit' in data) {
      editing = true;
      draftMax = max;
    } else if ('cancelSettings' in data) {
      editing = false;
    } else if ('max' in data) {
      draftMax = data.max === '' ? null : Number(data.max);
    } else if ('applySettings' in data) {
      await guardedSave(shell, draw, () => onApply({max: draftMax}));
      return;
    }
    draw();
  });

  draw();
  shell.popup.querySelector('[data-search]')?.focus({preventScroll: true});
}

/* ================================================================ Date === */

/** Month-grid calendar with Today and Clear, plus optional time of day. */
export function openDatePicker(trigger, {column, value, canManage = false,
  settings = false, onChoose, onApply} = {}) {
  const shell = mountPopup(trigger, {
    className: 'mb140-date-popup',
    label: 'Date',
    onDraw: {onEscape: () => false}
  });
  if (!shell) return;

  const dateConfig = dateSettings(column?.config);
  const initial = splitDate(value);
  let selected = isValidCalendarDate(initial.date) ? initial.date : '';
  let time = initial.time;
  let editing = settings && canManage;
  let draft = {...dateConfig};

  const anchor = selected || isoToday();
  let [cursorYear, cursorMonth] = [Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1];
  // A decade either side of the anchor year covers ordinary planning without
  // turning the dropdown into a scroll marathon.
  const baseYear = Number(anchor.slice(0, 4));
  const years = Array.from({length: 21}, (_, i) => baseYear - 10 + i);

  const compose = () => {
    if (!selected) return null;
    return draftIncludesTime() && time ? selected + 'T' + time : selected;
  };
  const draftIncludesTime = () => dateConfig.includeTime;

  function draw() {
    const today = isoToday();
    const cells = monthGrid(cursorYear, cursorMonth, dateConfig.firstDay);
    // Arrow navigation can walk past the prepared range; keep the current year
    // selectable rather than letting the dropdown fall back to its first entry.
    const yearList = years.includes(cursorYear)
      ? years
      : [...new Set([...years, cursorYear])].sort((x, y) => x - y);

    shell.popup.innerHTML = editing
      ? '<div class="mb140-settings">' +
          '<h4>Date column settings</h4>' +
          '<label class="mb140-toggle"><input type="checkbox" data-include-time' +
            (draft.includeTime ? ' checked' : '') + ' /> Include time of day</label>' +
          '<label class="mb140-field" for="mb140-first-day">First day of the week</label>' +
          '<div class="mb140-max-choice" role="group" aria-labelledby="mb140-first-day">' +
            '<button type="button" data-first="sunday" aria-pressed="' +
              (draft.firstDay === 'sunday') + '">Sunday</button>' +
            '<button type="button" data-first="monday" aria-pressed="' +
              (draft.firstDay === 'monday') + '">Monday</button>' +
          '</div>' +
          errorLine(shell.state.error) +
          '<div class="mb140-settings-actions">' +
            '<button type="button" data-cancel-settings>Cancel</button>' +
            '<button type="button" class="mb140-primary" data-apply-settings>Apply</button>' +
          '</div>' +
        '</div>'
      : '<div class="mb141-cal-entry">' +
          '<input class="mb141-date-input" data-typed type="text" inputmode="numeric" ' +
            'placeholder="YYYY-MM-DD" aria-label="Type a date" value="' + esc(selected) + '" />' +
          (dateConfig.includeTime
            ? '<input class="mb141-time-input" data-time type="time" value="' + esc(time) +
              '" aria-label="Time of day" />'
            : '') +
        '</div>' +
        '<div class="mb141-cal-head">' +
          '<label class="mb141-year"><span class="sr-only">Year</span>' +
            '<select data-year aria-label="Year">' +
              yearList.map(year => '<option value="' + year + '"' +
                (year === cursorYear ? ' selected' : '') + '>' + year + '</option>').join('') +
            '</select></label>' +
          '<span class="mb141-month-name">' + esc(MONTH_NAMES[cursorMonth]) + '</span>' +
          '<span class="mb141-cal-nav">' +
            '<button type="button" data-step="-1" aria-label="Previous month" ' +
              'data-aps-board-tip="Previous month" data-aps-board-tip-side="top">\u2039</button>' +
            '<button type="button" data-step="1" aria-label="Next month" ' +
              'data-aps-board-tip="Next month" data-aps-board-tip-side="top">\u203a</button>' +
          '</span>' +
        '</div>' +
        '<div class="mb141-cal-weekdays" aria-hidden="true">' +
          WEEKDAY_LABELS[dateConfig.firstDay].map(day => '<span>' + day + '</span>').join('') +
        '</div>' +
        '<div class="mb141-cal-grid" role="grid" aria-label="Choose a date">' +
          cells.map(cell =>
            '<button type="button" role="gridcell" data-pick="' + esc(cell.iso) + '"' +
              (cell.outside ? ' data-outside="true"' : '') +
              (cell.iso === today ? ' data-today="true"' : '') +
              ' aria-selected="' + (cell.iso === selected) + '"' +
              ' aria-label="' + esc(cell.iso) + '">' + cell.day + '</button>').join('') +
        '</div>' +
        errorLine(shell.state.error) +
        '<div class="mb141-cal-footer">' +
          '<button type="button" data-today-jump>Today</button>' +
          (selected ? '<button type="button" data-clear>Clear</button>' : '') +
          (canManage ? '<button type="button" data-edit>Settings</button>' : '') +
        '</div>';
    shell.place();
  }

  shell.popup.addEventListener('change', event => {
    if (!event.target.hasAttribute('data-year')) return;
    cursorYear = Number(event.target.value);
    draw();
  });

  shell.popup.addEventListener('input', event => {
    // A typed date only moves the calendar once it is a real day.
    if (event.target.hasAttribute('data-typed')) {
      const typed = event.target.value.trim();
      if (isValidCalendarDate(typed)) {
        selected = typed;
        cursorYear = Number(typed.slice(0, 4));
        cursorMonth = Number(typed.slice(5, 7)) - 1;
        const caret = event.target.selectionStart;
        draw();
        const field = shell.popup.querySelector('[data-typed]');
        field?.focus();
        field?.setSelectionRange(caret, caret);
      }
      return;
    }
    if (event.target.hasAttribute('data-time')) time = event.target.value;    if (event.target.hasAttribute('data-time')) time = event.target.value;
    if (event.target.hasAttribute('data-include-time')) draft.includeTime = event.target.checked;
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;

    if ('pick' in data) {
      selected = data.pick;
      await guardedSave(shell, draw, () => onChoose(compose()));
      return;
    }
    if ('clear' in data) {
      selected = '';
      time = '';
      await guardedSave(shell, draw, () => onChoose(null));
      return;
    }
    if ('step' in data) {
      const next = new Date(Date.UTC(cursorYear, cursorMonth + Number(data.step), 1));
      cursorYear = next.getUTCFullYear();
      cursorMonth = next.getUTCMonth();
    } else if ('todayJump' in data) {
      const today = isoToday();
      cursorYear = Number(today.slice(0, 4));
      cursorMonth = Number(today.slice(5, 7)) - 1;
    } else if ('edit' in data) {
      editing = true;
      draft = {...settings};
    } else if ('cancelSettings' in data) {
      editing = false;
    } else if ('first' in data) {
      draft.firstDay = data.first;
    } else if ('applySettings' in data) {
      await guardedSave(shell, draw, () =>
        onApply({include_time: draft.includeTime, first_day: draft.firstDay}));
      return;
    }
    draw();
  });

  draw();
  shell.popup.querySelector('[data-pick][aria-selected="true"],[data-today="true"]')
    ?.focus({preventScroll: true});
}

/* ============================================================ Dropdown === */

/**
 * Tag-style multi-select with inline label creation, a palette editor and the
 * "limit to one" setting. onChoose receives the full id array; onApply receives
 * the complete option list plus the limit flag.
 */
export function openDropdownPicker(trigger, {column, value, canManage = false,
  settings = false, onChoose, onApply} = {}) {
  const shell = mountPopup(trigger, {
    className: 'mb140-dropdown-popup',
    label: 'Dropdown options',
    onDraw: {onEscape: () => false}
  });
  if (!shell) return;

  const options = dropdownOptions(column?.config);
  const {limitOne} = dropdownSettings(column?.config);
  let picked = dropdownList(value, column?.config);
  let query = '';
  let editing = settings && canManage;
  let draftOptions = options.map(option => ({...option}));
  let draftLimitOne = limitOne;
  let palette = null;

  const labelOf = id => options.find(option => option.id === id);

  function draw() {
    const needle = query.trim().toLocaleLowerCase();
    const matches = options.filter(option =>
      !needle || option.label.toLocaleLowerCase().includes(needle));
    const exact = options.some(option =>
      option.label.toLocaleLowerCase() === needle);

    shell.popup.innerHTML = editing
      ? '<div class="mb140-settings">' +
          '<h4>Dropdown column settings</h4>' +
          '<div class="mb140-label-list">' +
            draftOptions.map((option, index) =>
              '<div class="mb140-label-row">' +
                '<button type="button" data-color="' + index + '" ' +
                  'data-mb140-paint="' + esc(option.color) + '" aria-label="Change option colour"></button>' +
                '<input data-label="' + index + '" maxlength="80" aria-label="Option name" ' +
                  'value="' + esc(option.label) + '" placeholder="Add option" />' +
                '<button type="button" data-delete="' + index + '" ' +
                  'aria-label="Delete option">×</button>' +
              '</div>' +
              (palette === index
                ? '<div class="mb140-palette">' + OPTION_PALETTE.map(([hex, name]) =>
                    '<button type="button" data-pick-color="' + esc(hex) + '" ' +
                      'data-mb140-paint="' + esc(hex) + '" aria-label="' + esc(name) + '" ' +
                      'data-aps-board-tip="' + esc(name) + '"></button>').join('') + '</div>'
                : '')).join('') +
          '</div>' +
          '<button type="button" class="mb140-new-label" data-new-option' +
            (draftOptions.length >= 50 ? ' disabled' : '') + '>+ New option</button>' +
          '<label class="mb140-toggle"><input type="checkbox" data-limit-one' +
            (draftLimitOne ? ' checked' : '') + ' /> Limit selection to 1 item</label>' +
          errorLine(shell.state.error) +
          '<div class="mb140-settings-actions">' +
            '<button type="button" data-cancel-settings>Cancel</button>' +
            '<button type="button" class="mb140-primary" data-apply-settings>Apply</button>' +
          '</div>' +
        '</div>'
      : '<div class="mb140-chips">' + (picked.length
            ? picked.map(id => {
                const option = labelOf(id);
                return '<span class="mb140-tag" data-mb140-paint="' +
                  esc(option?.color || '#c4c4c4') + '">' +
                  esc(option?.label || id) +
                  '<button type="button" data-remove="' + esc(id) + '" ' +
                    'aria-label="Remove ' + esc(option?.label || id) + '">×</button></span>';
              }).join('')
            : '<span class="mb140-empty">Nothing selected</span>') + '</div>' +
        '<input class="mb140-search" data-search type="search" autocomplete="off" ' +
          'placeholder="Search or create" aria-label="Search options" value="' + esc(query) + '" />' +
        '<div class="mb140-option-list" role="listbox" aria-label="Options">' +
          matches.map(option =>
            '<button type="button" role="option" data-toggle="' + esc(option.id) + '" ' +
              'aria-selected="' + picked.includes(option.id) + '">' +
              '<span class="mb140-tag" data-mb140-paint="' + esc(option.color) + '">' +
                esc(option.label) + '</span>' +
              (picked.includes(option.id) ? '<span class="mb140-tick" aria-hidden="true">✓</span>' : '') +
            '</button>').join('') +
          (!matches.length && !needle
            ? '<p class="mb140-empty">No options yet.</p>'
            : '') +
        '</div>' +
        (canManage && needle && !exact
          ? '<button type="button" class="mb140-create" data-create>+ Create "' +
              esc(query.trim()) + '"</button>'
          : '') +
        (limitOne ? '<p class="mb140-hint">This column allows one option.</p>' : '') +
        errorLine(shell.state.error) +
        '<div class="mb140-footer">' +
          (picked.length ? '<button type="button" data-clear>Clear</button>' : '') +
          (canManage ? '<button type="button" data-edit>✎ Edit options</button>' : '') +
        '</div>';
    shell.place();
  }

  shell.popup.addEventListener('input', event => {
    const target = event.target;
    if (target.hasAttribute('data-search')) {
      query = target.value;
      const caret = target.selectionStart;
      draw();
      const field = shell.popup.querySelector('[data-search]');
      field?.focus();
      field?.setSelectionRange(caret, caret);
      return;
    }
    if (target.hasAttribute('data-label')) draftOptions[Number(target.dataset.label)].label = target.value;
    if (target.hasAttribute('data-limit-one')) draftLimitOne = target.checked;
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;

    if ('toggle' in data || 'remove' in data || 'clear' in data) {
      if ('toggle' in data) {
        if (picked.includes(data.toggle)) picked = picked.filter(id => id !== data.toggle);
        else if (limitOne) picked = [data.toggle];
        else picked.push(data.toggle);
      } else if ('remove' in data) {
        picked = picked.filter(id => id !== data.remove);
      } else {
        picked = [];
      }
      await guardedSave(shell, draw, () => onChoose(picked));
      return;
    }
    if ('create' in data) {
      // A new label is a column-schema change, so it saves through onApply and
      // the caller reloads the board before the value is chosen.
      const label = query.trim();
      const next = [...options.map(option => ({...option})),
        {id: randomId('dd_'), label, color: paletteColor(options.length)}];
      await guardedSave(shell, draw, () => onApply({options: next, limit_one: limitOne}));
      return;
    }
    if ('edit' in data) {
      editing = true;
      draftOptions = options.map(option => ({...option}));
      draftLimitOne = limitOne;
      palette = null;
    } else if ('cancelSettings' in data) {
      editing = false;
      palette = null;
    } else if ('color' in data) {
      const index = Number(data.color);
      palette = palette === index ? null : index;
    } else if ('pickColor' in data) {
      if (palette !== null) draftOptions[palette].color = data.pickColor;
      palette = null;
    } else if ('delete' in data) {
      draftOptions.splice(Number(data.delete), 1);
      palette = null;
    } else if ('newOption' in data) {
      draftOptions.push({id: randomId('dd_'), label: '', color: paletteColor(draftOptions.length)});
      palette = null;
    } else if ('applySettings' in data) {
      const cleaned = draftOptions
        .map(option => ({...option, label: option.label.trim()}))
        .filter(option => option.label);
      const names = new Set(cleaned.map(option => option.label.toLocaleLowerCase()));
      if (!cleaned.length) {
        shell.state.error = 'Keep at least one option.';
        draw();
        return;
      }
      if (names.size !== cleaned.length) {
        shell.state.error = 'Option names must be unique.';
        draw();
        return;
      }
      if (draftLimitOne && picked.length > 1) {
        shell.state.error = 'Clear extra selections before limiting this column to one option.';
        draw();
        return;
      }
      await guardedSave(shell, draw, () =>
        onApply({options: cleaned, limit_one: draftLimitOne}));
      return;
    }
    draw();
    if ('newOption' in data) {
      shell.popup.querySelector('[data-label="' + (draftOptions.length - 1) + '"]')?.focus();
    }
  });

  draw();
  shell.popup.querySelector('[data-search]')?.focus({preventScroll: true});
}
