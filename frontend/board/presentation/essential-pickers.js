/** Revision 144: monday.com cell pickers for the Essential columns People,
 * Date and Dropdown. Status lives in status-picker.js; all four share the
 * popup shell in essential-popup.js.
 *
 * Every picker is CSP-safe (no interpolated CSS, no inline handlers), saves
 * through the caller's signed handler, and leaves concurrency control to the
 * host so a stale board can never overwrite a newer cell.
 *
 * Multi-value pickers (People, Dropdown) save each pick at once, as monday.com
 * does. The host re-renders the board after a save and re-opens the picker on
 * the fresh cell (options.reopen), so the next pick is compared against the
 * value that was just stored rather than a stale snapshot.
 */
import {mountPopup, closeOpenPicker, guardedSave, errorLine, icon, esc, randomId,
  refocus, attachRowReorder} from './essential-popup.js';
import {
  peopleMembers, peopleSettings, personInitials, personColor,
  dropdownOptions, dropdownSettings, dropdownList,
  dateSettings, splitDate, isValidCalendarDate, isoToday,
  monthGrid, WEEKDAY_LABELS, paletteColor
} from '../columns/essential-formats.js';

export function closeEssentialPicker() {
  closeOpenPicker();
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ROLE_LABELS = {owner: 'Board owner', editor: 'Editor', viewer: 'Viewer'};

/* ============================================================== People === */

/** Board members are the people invited to the board; nobody else is offered. */
export function peopleRoster(members = []) {
  const seen = new Set();
  return members
    .filter(member => member?.user_id && !seen.has(String(member.user_id)) && seen.add(String(member.user_id)))
    .map(member => ({
      id: String(member.user_id),
      name: String(member.display_name || member.name || member.email || 'Member').trim(),
      email: String(member.email || '').trim(),
      role: ROLE_LABELS[member.role] || ''
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Avatar circle: the member's APSYNTRA profile picture, else tinted initials. */
export function personAvatar(person, avatarContent, size = 'md') {
  const initials = personInitials(person);
  const inner = typeof avatarContent === 'function'
    ? avatarContent(initials, person.id)
    : esc(initials);
  return '<span class="mb144-avatar mb144-avatar-' + size + '" data-mb140-paint="' +
    esc(personColor(person.id)) + '" aria-hidden="true">' + inner + '</span>';
}

/**
 * monday.com People picker: assigned chips on top, "Search names, roles or
 * teams", then "Suggested people" from the board's invited members. Each pick
 * saves at once. When the board owner can invite, the footer offers it, since
 * only invited members can be assigned.
 * onChoose receives the full id array.
 */
export function openPeoplePicker(trigger, {column, value, members = [], canManage = false,
  settings = false, avatarContent, mountAvatars, canInvite = false, onInvite,
  onChoose, onApply, initialQuery = ''} = {}) {
  let editing = settings && canManage;
  const shell = mountPopup(trigger, {
    className: 'mb144-people-popup', label: 'People', mountAvatars,
    onEscape: () => false
  });
  if (!shell) return;

  const {max} = peopleSettings(column?.config);
  let picked = peopleMembers(value, members).map(person => person.id);
  let query = initialQuery;
  let draftMax = max;
  const roster = peopleRoster(members);
  const atLimit = () => max !== null && max !== 1 && picked.length >= max;

  const chip = person =>
    '<span class="mb144-person-chip">' + personAvatar(person, avatarContent, 'sm') +
      '<span class="mb144-person-chip-name">' + esc(person.name || person.email || 'Member') + '</span>' +
      '<button type="button" data-remove="' + esc(person.id) + '" aria-label="Remove ' +
        esc(person.name || 'member') + '">' + icon('x', 12) + '</button>' +
    '</span>';

  function settingsMarkup() {
    return '<div class="mb144-settings">' +
      '<h4>People column settings</h4>' +
      '<p class="mb144-muted" id="mb144-max-label">Maximum people allowed in this column</p>' +
      '<div class="mb144-segmented" role="group" aria-labelledby="mb144-max-label">' +
        [['', 'Unlimited'], ['1', '1'], ['3', '3'], ['5', '5']].map(([key, text]) =>
          '<button type="button" data-max="' + key + '" aria-pressed="' +
            ((key === '' ? null : Number(key)) === draftMax) + '">' + text + '</button>').join('') +
      '</div>' + errorLine(shell.state.error) +
      '<div class="mb144-settings-actions">' +
        '<button type="button" data-cancel-settings>Cancel</button>' +
        '<button type="button" class="mb144-primary" data-apply-settings>Apply</button>' +
      '</div></div>';
  }

  function draw() {
    if (editing) {
      shell.paint(settingsMarkup());
      return;
    }
    const chosen = picked.map(id => roster.find(person => person.id === id) ||
      {id, name: 'Former member', email: '', role: ''});
    const needle = query.trim().toLocaleLowerCase();
    const matches = roster.filter(person => !picked.includes(person.id) &&
      (!needle || (person.name + ' ' + person.email + ' ' + person.role).toLocaleLowerCase().includes(needle)));
    shell.paint(
      (chosen.length ? '<div class="mb144-chip-row">' + chosen.map(chip).join('') + '</div>' : '') +
      '<label class="mb144-search">' + icon('search', 16) +
        '<input data-search type="text" role="searchbox" autocomplete="off" placeholder="Search names, roles or teams" ' +
        'aria-label="Search people" value="' + esc(query) + '"></label>' +
      '<p class="mb144-section-title">Suggested people</p>' +
      '<div class="mb144-person-list" role="listbox" aria-label="People">' +
        (matches.length
          ? matches.map(person =>
              '<button type="button" role="option" aria-selected="false" data-add="' + esc(person.id) + '"' +
                (atLimit() ? ' disabled' : '') + '>' + personAvatar(person, avatarContent) +
                '<span class="mb144-person-label">' + esc(person.name) +
                  (person.role ? ' <span class="mb144-muted">(' + esc(person.role) + ')</span>' : '') +
                '</span></button>').join('')
          : '<p class="mb144-empty">' + (!roster.length ? 'No employees are available yet.'
              : needle ? 'No one matches this search.'
              : 'Everyone is already assigned.') + '</p>') +
      '</div>' +
      (atLimit() ? '<p class="mb144-hint">This column allows ' + max + ' people.</p>' : '') +
      errorLine(shell.state.error) +
      '<hr class="mb144-divider">' +
      '<div class="mb144-footer-actions">' +
        (canInvite && typeof onInvite === 'function'
          ? '<button type="button" class="mb144-text-action" data-invite>' + icon('user', 15) +
              '<span>Invite people to this board</span></button>'
          : '<span></span>') +
        (canManage ? '<button type="button" class="mb144-icon-action" data-edit aria-label="People column settings" ' +
          'title="Column settings">' + icon('settings', 15) + '</button>' : '') +
      '</div>'
    );
  }

  shell.popup.addEventListener('input', event => {
    if (!event.target.hasAttribute('data-search')) return;
    query = event.target.value;
    const caret = event.target.selectionStart;
    draw();
    refocus(shell.popup, '[data-search]', caret);
  });
  shell.popup.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.hasAttribute('data-search')) return;
    event.preventDefault();
    shell.popup.querySelector('[data-add]:not(:disabled)')?.click();
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;
    if ('add' in data || 'remove' in data) {
      let next = [...picked];
      if ('add' in data) next = max === 1 ? [data.add] : [...new Set([...next, data.add])];
      else next = next.filter(id => id !== data.remove);
      await guardedSave(shell, draw, async () => { await onChoose(next, {query}); picked = next; query = ''; }, {keepOpen: true});
      refocus(shell.popup, '[data-search]', 0);
      return;
    }
    if ('invite' in data) {
      shell.close();
      onInvite();
      return;
    }
    if ('edit' in data) { editing = true; draftMax = max; }
    else if ('cancelSettings' in data) editing = false;
    else if ('max' in data) draftMax = data.max === '' ? null : Number(data.max);
    else if ('applySettings' in data) {
      await guardedSave(shell, draw, () => onApply({max: draftMax}));
      return;
    }
    draw();
  });

  draw();
  refocus(shell.popup, editing ? 'button' : '[data-search]', editing ? null : query.length);
}

/* ================================================================ Date === */

const usDate = iso => iso ? iso.slice(5, 7) + '/' + iso.slice(8, 10) + '/' + iso.slice(0, 4) : '';

/** Accepts MM/DD/YYYY (what the field shows) or YYYY-MM-DD. */
export function parseTypedDate(raw) {
  const value = String(raw ?? '').trim();
  let iso = '';
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (us) iso = us[3] + '-' + us[1].padStart(2, '0') + '-' + us[2].padStart(2, '0');
  else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) iso = value;
  return isValidCalendarDate(iso) ? iso : null;
}

/**
 * monday.com Date picker: "Today" and the time toggle on top, the typed date
 * (selected on open), month and year menus with arrows, and the month grid.
 * Picking a day saves and closes. The time toggle shows a time field when the
 * column keeps time of day; a manager can switch that on from here.
 */
export function openDatePicker(trigger, {column, value, canManage = false,
  settings = false, onChoose, onApply, mountAvatars, showTime = false} = {}) {
  let editing = settings && canManage;
  const shell = mountPopup(trigger, {
    className: 'mb144-date-popup', label: 'Date', mountAvatars, onEscape: () => false
  });
  if (!shell) return;

  const config = dateSettings(column?.config);
  const initial = splitDate(value);
  let selected = isValidCalendarDate(initial.date) ? initial.date : '';
  let time = initial.time;
  let timeOpen = config.includeTime && (showTime || !!time);
  let draft = {...config};
  const today = isoToday();
  const anchor = selected || today;
  let year = Number(anchor.slice(0, 4));
  let month = Number(anchor.slice(5, 7)) - 1;

  const compose = day => (config.includeTime && time ? day + 'T' + time : day);

  function settingsMarkup() {
    return '<div class="mb144-settings">' +
      '<h4>Date column settings</h4>' +
      '<label class="mb144-toggle"><input type="checkbox" data-include-time' +
        (draft.includeTime ? ' checked' : '') + '> Include time of day</label>' +
      '<p class="mb144-muted" id="mb144-first-day">First day of the week</p>' +
      '<div class="mb144-segmented" role="group" aria-labelledby="mb144-first-day">' +
        ['monday', 'sunday'].map(day => '<button type="button" data-first="' + day + '" aria-pressed="' +
          (draft.firstDay === day) + '">' + day[0].toUpperCase() + day.slice(1) + '</button>').join('') +
      '</div>' + errorLine(shell.state.error) +
      '<div class="mb144-settings-actions">' +
        '<button type="button" data-cancel-settings>Cancel</button>' +
        '<button type="button" class="mb144-primary" data-apply-settings>Apply</button>' +
      '</div></div>';
  }

  function draw() {
    if (editing) {
      shell.paint(settingsMarkup());
      return;
    }
    const cells = monthGrid(year, month, config.firstDay);
    const years = [];
    for (let y = year - 10; y <= year + 10; y += 1) years.push(y);
    const highlight = selected || today;
    shell.paint(
      '<div class="mb144-date-top">' +
        '<button type="button" class="mb144-outline" data-today-pick>Today</button>' +
        (config.includeTime || canManage
          ? '<button type="button" class="mb144-icon-action" data-time-toggle aria-pressed="' + timeOpen + '" ' +
              'aria-label="' + (timeOpen ? 'Hide time' : 'Add time') + '" title="' +
              (config.includeTime ? (timeOpen ? 'Hide time' : 'Add time') : 'Include time of day in this column') +
              '">' + icon('clock', 18) + '</button>'
          : '') +
      '</div>' +
      '<div class="mb144-date-entry">' +
        '<input data-typed type="text" inputmode="numeric" autocomplete="off" placeholder="MM/DD/YYYY" ' +
          'aria-label="Date, month day year" value="' + esc(usDate(selected)) + '">' +
        (selected ? '<button type="button" class="mb144-clear" data-clear aria-label="Clear date" title="Clear date">' +
          icon('x', 14) + '</button>' : '') +
      '</div>' +
      (timeOpen
        ? '<label class="mb144-time-row">' + icon('clock', 14) + '<span>Time</span>' +
            '<input data-time type="time" value="' + esc(time) + '" aria-label="Time of day"></label>'
        : '') +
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
        WEEKDAY_LABELS[config.firstDay].map(day => '<span>' + day + '</span>').join('') + '</div>' +
      '<div class="mb144-cal-grid" role="grid" aria-label="' + MONTH_SHORT[month] + ' ' + year + '">' +
        cells.map(cell => '<button type="button" role="gridcell" data-pick="' + cell.iso + '"' +
          (cell.outside ? ' data-outside="true"' : '') +
          (cell.iso === today ? ' data-today="true"' : '') +
          ' aria-selected="' + (cell.iso === highlight) + '" aria-label="' + cell.iso + '"' +
          ' tabindex="' + (cell.iso === highlight ? '0' : '-1') + '">' +
          '<span>' + cell.day + '</span></button>').join('') +
      '</div>' + errorLine(shell.state.error)
    );
  }

  const jumpTo = iso => {
    year = Number(iso.slice(0, 4));
    month = Number(iso.slice(5, 7)) - 1;
  };
  const save = day => guardedSave(shell, draw, () => onChoose(day ? compose(day) : null));

  shell.popup.addEventListener('change', event => {
    if (event.target.hasAttribute('data-year')) year = Number(event.target.value);
    else if (event.target.hasAttribute('data-month')) month = Number(event.target.value);
    else if (event.target.hasAttribute('data-time')) {
      time = event.target.value;
      if (selected) void save(selected);
      return;
    } else if (event.target.hasAttribute('data-include-time')) {
      draft.includeTime = event.target.checked;
      return;
    } else return;
    draw();
  });

  shell.popup.addEventListener('input', event => {
    if (!event.target.hasAttribute('data-typed')) return;
    const iso = parseTypedDate(event.target.value);
    if (!iso || iso === selected) return;
    const caret = event.target.selectionStart;
    const typed = event.target.value;
    selected = iso;
    jumpTo(iso);
    draw();
    const field = shell.popup.querySelector('[data-typed]');
    if (field) { field.value = typed; refocus(shell.popup, '[data-typed]', caret); }
  });

  shell.popup.addEventListener('keydown', event => {
    const target = event.target;
    if (target.hasAttribute('data-typed') && event.key === 'Enter') {
      event.preventDefault();
      const raw = target.value.trim();
      if (!raw) { void save(null); return; }
      const iso = parseTypedDate(raw);
      if (!iso) {
        shell.state.error = 'Enter a date as MM/DD/YYYY.';
        draw();
        refocus(shell.popup, '[data-typed]', raw.length);
        return;
      }
      void save(iso);
      return;
    }
    if (target.hasAttribute('data-pick') &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const step = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[event.key];
      const [y, m, d] = target.dataset.pick.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1, d + step)).toISOString().slice(0, 10);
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
    if ('pick' in data) { selected = data.pick; await save(selected); return; }
    if ('todayPick' in data) { selected = today; await save(today); return; }
    if ('clear' in data) { selected = ''; time = ''; await save(null); return; }
    if ('timeToggle' in data) {
      if (!config.includeTime) {
        if (!canManage) return;
        await guardedSave(shell, draw, () => onApply({include_time: true, first_day: config.firstDay},
          {showTime: true}));
        return;
      }
      timeOpen = !timeOpen;
      if (!timeOpen && time) {
        time = '';
        if (selected) { await save(selected); return; }
      }
    } else if ('step' in data) {
      const next = new Date(Date.UTC(year, month + Number(data.step), 1));
      year = next.getUTCFullYear();
      month = next.getUTCMonth();
    } else if ('cancelSettings' in data) editing = false;
    else if ('first' in data) draft.firstDay = data.first;
    else if ('applySettings' in data) {
      await guardedSave(shell, draw, () => onApply({include_time: draft.includeTime, first_day: draft.firstDay}));
      return;
    }
    draw();
    if ('timeToggle' in data && timeOpen) refocus(shell.popup, '[data-time]');
  });

  draw();
  const field = shell.popup.querySelector('[data-typed]');
  if (field) { field.focus({preventScroll: true}); field.select(); }
  else shell.popup.querySelector('button')?.focus({preventScroll: true});
}

/* ============================================================ Dropdown === */

/**
 * monday.com Dropdown picker: chosen labels as chips, "Create or find labels",
 * the remaining labels, "+ Create as a new label" when the typed text is new,
 * and "Edit labels". Picks save at once and the picker stays open.
 * Edit labels renames and removes labels; a label still used on the board
 * cannot be deleted. onChoose receives the full id array; onApply receives the
 * complete option list plus the limit flag; onCreate creates a label and
 * assigns it to this cell in one step.
 */
export function openDropdownPicker(trigger, {column, value, canManage = false,
  settings = false, usedIds = [], mountAvatars, onChoose, onApply, onCreate,
  initialQuery = ''} = {}) {
  let editing = settings && canManage ? 'settings' : '';
  let menuFor = null;
  const shell = mountPopup(trigger, {
    className: 'mb144-dropdown-popup', label: 'Dropdown labels', mountAvatars,
    onEscape: () => {
      if (menuFor !== null) { menuFor = null; draw(); return true; }
      if (editing === 'labels') { editing = ''; draw(); return true; }
      return false;
    }
  });
  if (!shell) return;

  const options = dropdownOptions(column?.config);
  const {limitOne} = dropdownSettings(column?.config);
  const inUse = new Set(usedIds);
  let picked = dropdownList(value, column?.config);
  let query = initialQuery;
  let draftOptions = options.map(option => ({...option}));
  let draftLimitOne = limitOne;
  const labelOf = id => options.find(option => option.id === id);

  function pickMarkup() {
    const needle = query.trim().toLocaleLowerCase();
    const remaining = options.filter(option => !picked.includes(option.id) &&
      (!needle || option.label.toLocaleLowerCase().includes(needle)));
    const exact = options.some(option => option.label.toLocaleLowerCase() === needle);
    const canCreate = canManage && needle && !exact && options.length < 50;
    return (picked.length
        ? '<div class="mb144-chip-row">' + picked.map(id => {
            const option = labelOf(id);
            return '<span class="mb144-dd-chip">' + esc(option?.label || 'Removed label') +
              '<button type="button" data-remove="' + esc(id) + '" aria-label="Remove ' +
                esc(option?.label || 'label') + '">' + icon('x', 12) + '</button></span>';
          }).join('') + '</div>'
        : '') +
      '<input class="mb144-field" data-search type="text" autocomplete="off" ' +
        'placeholder="' + (options.length ? 'Create or find labels' : canManage ? 'Create a label' : 'No labels yet') + '" ' +
        'aria-label="Create or find labels" value="' + esc(query) + '"' +
        (!options.length && !canManage ? ' disabled' : '') + '>' +
      (remaining.length
        ? '<div class="mb144-option-list" role="listbox" aria-label="Labels"' +
            (limitOne ? '' : ' aria-multiselectable="true"') + '>' +
            remaining.map(option => '<button type="button" role="option" aria-selected="false" ' +
              'data-toggle="' + esc(option.id) + '">' + esc(option.label) + '</button>').join('') +
          '</div>'
        : needle && !canCreate ? '<p class="mb144-empty">No labels match this search.</p>' : '') +
      (canCreate
        ? '<button type="button" class="mb144-create" data-create>' + icon('plus', 15) +
            '<span>Create as a new label</span></button>'
        : '') +
      (limitOne && picked.length ? '<p class="mb144-hint">This column allows one label.</p>' : '') +
      errorLine(shell.state.error) +
      (canManage && options.length
        ? '<button type="button" class="mb144-text-action mb144-centered" data-edit-labels>Edit labels</button>'
        : '');
  }

  function labelsMarkup() {
    return '<div class="mb144-edit-list">' + draftOptions.map((option, index) => {
      const used = inUse.has(option.id) || picked.includes(option.id);
      return '<div class="mb144-row-wrap" data-reorder="' + index + '"><div class="mb144-edit-row">' +
        '<button type="button" class="mb144-grip" data-grip aria-label="Move ' + esc(option.label || 'label') +
          '. Use the arrow keys." title="Drag to reorder">' + icon('grip-vertical', 14) + '</button>' +
        '<input data-label="' + index + '" maxlength="80" aria-label="Label name" value="' + esc(option.label) + '">' +
        '<button type="button" class="mb144-row-more" data-menu="' + index + '" aria-label="Label options" ' +
          'aria-haspopup="menu" aria-expanded="' + (menuFor === index) + '">' + icon('ellipsis', 16) + '</button>' +
      '</div>' +
      (menuFor === index
        // The "in use" warning is a tooltip: it shows only while the disabled
        // Delete label item is hovered or keyboard-focused, not when the menu opens.
        ? '<div class="mb144-row-menu" role="menu"><span class="mb144-tip-host">' +
            '<button type="button" role="menuitem" data-delete="' + index + '"' +
            (used ? ' aria-disabled="true" aria-describedby="mb144-delete-tip-' + index + '"' : '') + '>' +
            icon('trash-2', 15) + '<span>Delete label</span></button>' +
            (used ? '<span class="mb144-tip" role="tooltip" id="mb144-delete-tip-' + index +
              '">You can\u2019t delete a label while in use</span>' : '') +
          '</span></div>'
        : '') + '</div>';
    }).join('') + '</div>' +
      '<button type="button" class="mb144-new-label" data-new-option' + (draftOptions.length >= 50 ? ' disabled' : '') +
        '>' + icon('plus', 14) + '<span>New label</span></button>' +
      (editing === 'settings'
        ? '<label class="mb144-toggle"><input type="checkbox" data-limit-one' + (draftLimitOne ? ' checked' : '') +
            '> Limit selection to 1 label</label>'
        : '') +
      errorLine(shell.state.error) +
      '<button type="button" class="mb144-apply" data-apply-labels>Apply</button>';
  }

  function draw() {
    shell.popup.classList.toggle('is-editing', !!editing);
    shell.paint(editing ? labelsMarkup() : pickMarkup());
  }

  const save = next => guardedSave(shell, draw, async () => {
    await onChoose(next, {query: ''});
    picked = next;
    query = '';
  }, {keepOpen: true});

  shell.popup.addEventListener('input', event => {
    const target = event.target;
    if (target.hasAttribute('data-search')) {
      query = target.value;
      const caret = target.selectionStart;
      draw();
      refocus(shell.popup, '[data-search]', caret);
      return;
    }
    if (target.hasAttribute('data-label')) draftOptions[Number(target.dataset.label)].label = target.value;
    if (target.hasAttribute('data-limit-one')) draftLimitOne = target.checked;
  });

  shell.popup.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.hasAttribute('data-search')) return;
    event.preventDefault();
    (shell.popup.querySelector('[data-create]') || shell.popup.querySelector('[data-toggle]'))?.click();
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true' || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;

    if ('toggle' in data) {
      const next = limitOne ? [data.toggle] : [...new Set([...picked, data.toggle])];
      await save(next);
      return;
    }
    if ('remove' in data) {
      const next = picked.filter(id => id !== data.remove);
      await save(next);
      return;
    }
    if ('create' in data) {
      const label = query.trim();
      const created = {id: randomId('dd_'), label, color: paletteColor(options.length)};
      const nextOptions = [...options.map(option => ({...option})), created];
      const nextValue = limitOne ? [created.id] : [...picked, created.id];
      await guardedSave(shell, draw, () => onCreate
        ? onCreate({options: nextOptions, limit_one: limitOne}, nextValue)
        : onApply({options: nextOptions, limit_one: limitOne}));
      return;
    }
    if ('editLabels' in data) {
      editing = 'labels';
      draftOptions = options.map(option => ({...option}));
      draftLimitOne = limitOne;
      menuFor = null;
    } else if ('menu' in data) {
      const index = Number(data.menu);
      menuFor = menuFor === index ? null : index;
    } else if ('delete' in data) {
      draftOptions.splice(Number(data.delete), 1);
      menuFor = null;
    } else if ('newOption' in data) {
      draftOptions.push({id: randomId('dd_'), label: '', color: paletteColor(draftOptions.length)});
      menuFor = null;
    } else if ('applyLabels' in data) {
      const cleaned = draftOptions.map(option => ({...option, label: option.label.trim()}))
        .filter(option => option.label);
      const names = new Set(cleaned.map(option => option.label.toLocaleLowerCase()));
      if (names.size !== cleaned.length) {
        shell.state.error = 'Label names must be unique.';
        draw();
        return;
      }
      const kept = new Set(cleaned.map(option => option.id));
      if ([...inUse, ...picked].some(id => options.some(o => o.id === id) && !kept.has(id))) {
        shell.state.error = 'You can\u2019t delete a label while in use.';
        draw();
        return;
      }
      if (draftLimitOne && picked.length > 1) {
        shell.state.error = 'Remove extra labels from this cell before limiting the column to one.';
        draw();
        return;
      }
      await guardedSave(shell, draw, () => onApply({options: cleaned, limit_one: draftLimitOne}));
      return;
    }
    draw();
    if ('newOption' in data) shell.popup.querySelector('[data-label="' + (draftOptions.length - 1) + '"]')?.focus();
    if ('editLabels' in data) shell.popup.querySelector('[data-label]')?.focus();
  });

  // Drag the grip (or use the arrow keys on it) to reorder labels.
  attachRowReorder(shell.popup, {onReorder: (order, opts = {}) => {
    draftOptions = order.map(i => draftOptions[i]).filter(Boolean);
    menuFor = null;
    draw();
    if (Number.isInteger(opts.focus)) shell.popup.querySelectorAll('[data-reorder] [data-grip]')[order.indexOf(opts.focus)]?.focus();
  }});
  draw();
  refocus(shell.popup, editing ? '[data-label]' : '[data-search]', editing ? null : query.length);
}
