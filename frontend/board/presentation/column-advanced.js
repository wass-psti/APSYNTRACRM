/** Column validation rules, Timeline column settings and saved board views.
 *
 * The operator table here mirrors public.work_board_normalize_column_config
 * exactly: anything offered in this UI is an operator the database will accept
 * and the write path will enforce. Saving is always through the caller's
 * signed handler.
 */
import {positionColumnPopup} from './status-picker.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const randomId = prefix => prefix + Array.from(crypto.getRandomValues(new Uint8Array(8)),
  byte => byte.toString(16).padStart(2, '0')).join('');

/** Operator catalogue, keyed by column type. Must match the database. */
const TEXT_OPERATORS = [['not_empty', 'is not empty', null], ['min_length', 'is at least \u2026 characters', 'number'],
  ['max_length', 'is at most \u2026 characters', 'number'], ['contains', 'contains', 'text'],
  ['starts_with', 'starts with', 'text']];

export const VALIDATION_OPERATORS = Object.freeze({
  text: TEXT_OPERATORS, long_text: TEXT_OPERATORS, url: TEXT_OPERATORS, email: TEXT_OPERATORS,
  number: [['not_empty', 'is not empty', null], ['min', 'is at least', 'number'],
    ['max', 'is at most', 'number'], ['not_zero', 'is not zero', null]],
  date: [['not_empty', 'is not empty', null], ['on_or_after', 'is on or after', 'date'],
    ['on_or_before', 'is on or before', 'date']],
  people: [['not_empty', 'is not empty', null], ['min_items', 'has at least … people', 'number'],
    ['max_items', 'has at most … people', 'number']],
  dropdown: [['not_empty', 'is not empty', null], ['min_items', 'has at least … options', 'number'],
    ['max_items', 'has at most … options', 'number']],
  timeline: [['not_empty', 'is not empty', null], ['min_days', 'spans at least … days', 'number'],
    ['max_days', 'spans at most … days', 'number']],
  status: [['not_empty', 'is not empty', null]],
  checkbox: [['must_be_checked', 'must be checked', null]]
});

export const operatorsFor = type => VALIDATION_OPERATORS[type] || VALIDATION_OPERATORS.status;

export function readValidation(config = {}) {
  const raw = config?.validation && typeof config.validation === 'object' ? config.validation : {};
  const rules = Array.isArray(raw.rules) ? raw.rules : [];
  return {
    required: raw.required === true,
    rules: rules
      .filter(rule => rule && typeof rule === 'object' && rule.operator)
      .map(rule => ({
        id: String(rule.id || randomId('rule_')),
        operator: String(rule.operator),
        value: String(rule.value ?? '')
      }))
  };
}

let active = null;
let activeTrigger = null;

export function closeColumnAdvanced() {
  active?.();
}

/** Shared popup shell: placement, dismissal, busy handling. */
function mount(trigger, className, label) {
  if (activeTrigger === trigger) {
    closeColumnAdvanced();
    return null;
  }
  closeColumnAdvanced();
  const doc = trigger.ownerDocument;
  const win = doc.defaultView;
  const host = trigger.closest('.aps-board-shell');
  if (!host) return null;

  const popup = doc.createElement('section');
  popup.className = className;
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', label);
  const state = {busy: false, error: ''};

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
    if (active === close) {
      active = null;
      activeTrigger = null;
    }
  };
  const outside = event => {
    if (!state.busy && !popup.contains(event.target) && !trigger.contains(event.target)) close();
  };
  const keys = event => {
    if (event.key === 'Escape' && !state.busy) {
      event.preventDefault();
      event.stopPropagation();
      close();
      trigger.focus();
    }
  };
  const scrolled = event => {
    if (!popup.contains(event.target)) place();
  };

  active = close;
  activeTrigger = trigger;
  host.append(popup);
  trigger.setAttribute('aria-expanded', 'true');
  doc.addEventListener('pointerdown', outside, true);
  doc.addEventListener('keydown', keys, true);
  doc.addEventListener('scroll', scrolled, true);
  win.addEventListener('resize', place);
  return {popup, place, close, state};
}

async function save(shell, draw, run) {
  shell.state.busy = true;
  shell.popup.querySelectorAll('button,input,select').forEach(node => {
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

const errorLine = message =>
  message ? '<p role="alert" class="mb141-error">' + esc(message) + '</p>' : '';

/* ==================================================== validation rules === */

/**
 * The "Set column validation" panel. onApply receives a validation object
 * ready to merge into the column config.
 */
export function openColumnValidation(trigger, {column, canManage = false, onApply} = {}) {
  const shell = mount(trigger, 'mb141-validation-popup', 'Column validation rules');
  if (!shell) return;

  const type = column?.data_type || 'text';
  const operators = operatorsFor(type);
  const current = readValidation(column?.config);
  let required = current.required;
  let rules = current.rules.map(rule => ({...rule}));

  const inputKind = operator => (operators.find(entry => entry[0] === operator) || [])[2] || null;

  function draw() {
    shell.popup.innerHTML =
      '<h4 class="mb141-title">Column validation rules</h4>' +
      '<p class="mb141-sub">Values that break a rule are rejected when saved.</p>' +

      '<label class="mb141-check"><input type="checkbox" data-required' +
        (required ? ' checked' : '') + ' /><span>Set column as required</span></label>' +

      '<div class="mb141-rule-list">' +
        (rules.length
          ? rules.map((rule, index) => {
              const kind = inputKind(rule.operator);
              return '<div class="mb141-rule-row">' +
                '<span class="mb141-rule-lead">' + esc(column?.name || 'Value') + '</span>' +
                '<select data-operator="' + index + '" aria-label="Condition">' +
                  operators.map(([op, label]) =>
                    '<option value="' + op + '"' + (rule.operator === op ? ' selected' : '') + '>' +
                      esc(label) + '</option>').join('') +
                '</select>' +
                (kind
                  ? '<input data-value="' + index + '" type="' + kind + '" maxlength="240" ' +
                    'aria-label="Value" value="' + esc(rule.value) + '" />'
                  : '') +
                '<button type="button" data-remove="' + index + '" ' +
                  'aria-label="Remove rule">\u00d7</button>' +
              '</div>';
            }).join('')
          : '<p class="mb141-sub">No rules yet.</p>') +
      '</div>' +

      '<button type="button" class="mb141-add-rule" data-new' +
        (rules.length >= 10 ? ' disabled' : '') + '>+ New rule</button>' +

      errorLine(shell.state.error) +
      '<div class="mb141-actions">' +
        (rules.length ? '<button type="button" data-clear>Remove all</button>' : '') +
        '<button type="button" data-cancel>Cancel</button>' +
        '<button type="button" class="mb141-primary" data-apply' +
          (canManage ? '' : ' disabled') + '>Save</button>' +
      '</div>';
    shell.place();
  }

  shell.popup.addEventListener('input', event => {
    const target = event.target;
    if (target.hasAttribute('data-required')) {
      required = target.checked;
      return;
    }
    if (target.hasAttribute('data-value')) {
      rules[Number(target.dataset.value)].value = target.value;
    }
  });

  shell.popup.addEventListener('change', event => {
    const target = event.target;
    if (!target.hasAttribute('data-operator')) return;
    const index = Number(target.dataset.operator);
    rules[index].operator = target.value;
    // A value carried over from an incompatible operator would fail server-side.
    if (!inputKind(target.value)) rules[index].value = '';
    draw();
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;
    if ('new' in data) {
      rules.push({id: randomId('rule_'), operator: operators[0][0], value: ''});
    } else if ('remove' in data) {
      rules.splice(Number(data.remove), 1);
    } else if ('clear' in data) {
      rules = [];
    } else if ('cancel' in data) {
      shell.close();
      return;
    } else if ('apply' in data) {
      const cleaned = rules.map(rule => ({
        id: rule.id, operator: rule.operator, value: String(rule.value ?? '').trim()
      }));
      const bad = cleaned.find(rule => inputKind(rule.operator) && rule.value === '');
      if (bad) {
        shell.state.error = 'Every rule with a value needs one filled in.';
        draw();
        return;
      }
      await save(shell, draw, () => onApply({required, rules: cleaned}));
      return;
    } else {
      return;
    }
    draw();
  });

  draw();
}

/* =================================================== Timeline settings === */

export function openTimelineSettings(trigger, {column, numberColumns = [],
  canManage = false, onApply} = {}) {
  const shell = mount(trigger, 'mb141-timeline-popup', 'Timeline column settings');
  if (!shell) return;

  const config = column?.config || {};
  let draft = {
    milestone: config.show_as_milestone === true,
    weekends: config.include_weekends !== false,
    deadline: config.deadline === true,
    durationId: typeof config.duration_column_id === 'string' ? config.duration_column_id : '',
    reminder: Number.isInteger(config.reminder_days) ? String(config.reminder_days) : ''
  };

  function draw() {
    shell.popup.innerHTML =
      '<h4 class="mb141-title">Timeline column settings</h4>' +

      '<label class="mb141-check"><input type="checkbox" data-milestone' +
        (draft.milestone ? ' checked' : '') + ' /><span>Show as milestone</span></label>' +
      '<p class="mb141-sub">Renders a single marker when the start and end dates match.</p>' +

      '<label class="mb141-check"><input type="checkbox" data-weekends' +
        (draft.weekends ? ' checked' : '') + ' /><span>Include weekends</span></label>' +

      '<label class="mb141-check"><input type="checkbox" data-deadline' +
        (draft.deadline ? ' checked' : '') + ' /><span>Set as a deadline</span></label>' +

      '<span class="mb141-label" id="mb141-duration-label">Connect with a duration</span>' +
      '<select data-duration aria-labelledby="mb141-duration-label">' +
        '<option value="">No duration column</option>' +
        numberColumns.map(col =>
          '<option value="' + esc(col.id) + '"' +
            (draft.durationId === col.id ? ' selected' : '') + '>' + esc(col.name) + '</option>').join('') +
      '</select>' +
      '<p class="mb141-sub">The chosen Numbers column holds the span in days.</p>' +

      '<span class="mb141-label" id="mb141-reminder-label">Due date reminder</span>' +
      '<select data-reminder aria-labelledby="mb141-reminder-label">' +
        [['', 'No reminder'], ['0', 'On the due date'], ['1', '1 day before'],
         ['2', '2 days before'], ['3', '3 days before'], ['7', '1 week before']].map(([value, label]) =>
          '<option value="' + value + '"' + (draft.reminder === value ? ' selected' : '') + '>' +
            esc(label) + '</option>').join('') +
      '</select>' +

      errorLine(shell.state.error) +
      '<div class="mb141-actions">' +
        '<button type="button" data-cancel>Cancel</button>' +
        '<button type="button" class="mb141-primary" data-apply' +
          (canManage ? '' : ' disabled') + '>Save</button>' +
      '</div>';
    shell.place();
  }

  shell.popup.addEventListener('input', event => {
    const target = event.target;
    if (target.hasAttribute('data-milestone')) draft.milestone = target.checked;
    else if (target.hasAttribute('data-weekends')) draft.weekends = target.checked;
    else if (target.hasAttribute('data-deadline')) draft.deadline = target.checked;
    else if (target.hasAttribute('data-duration')) draft.durationId = target.value;
    else if (target.hasAttribute('data-reminder')) draft.reminder = target.value;
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    if ('cancel' in button.dataset) {
      shell.close();
      return;
    }
    if (!('apply' in button.dataset)) return;
    await save(shell, draw, () => onApply({
      show_as_milestone: draft.milestone,
      include_weekends: draft.weekends,
      deadline: draft.deadline,
      duration_column_id: draft.durationId || null,
      reminder_days: draft.reminder === '' ? null : Number(draft.reminder)
    }));
  });

  draw();
}

/* ======================================================== saved views === */

/**
 * The "Save to new view" surface from the advanced filter panel, plus the list
 * of views already saved on this board.
 */
export function openSavedViews(trigger, {views = [], canManage = false,
  hasFilters = false, onApplyView, onSaveView, onDeleteView} = {}) {
  const shell = mount(trigger, 'mb141-views-popup', 'Saved board views');
  if (!shell) return;

  let name = '';

  function draw() {
    shell.popup.innerHTML =
      '<h4 class="mb141-title">Saved views</h4>' +
      '<div class="mb141-view-list">' +
        (views.length
          ? views.map(view =>
              '<div class="mb141-view-row">' +
                '<button type="button" class="mb141-view-open" data-open="' + esc(view.id) + '">' +
                  esc(view.name) + '</button>' +
                (canManage
                  ? '<button type="button" data-delete="' + esc(view.id) + '" ' +
                    'aria-label="Delete ' + esc(view.name) + ' view">\u00d7</button>'
                  : '') +
              '</div>').join('')
          : '<p class="mb141-sub">No saved views on this board yet.</p>') +
      '</div>' +
      (canManage
        ? '<span class="mb141-label" id="mb141-view-name">Save current filters as</span>' +
          '<div class="mb141-view-save">' +
            '<input data-name maxlength="80" placeholder="View name" ' +
              'aria-labelledby="mb141-view-name" value="' + esc(name) + '" />' +
            '<button type="button" class="mb141-primary" data-save' +
              (name.trim() && hasFilters ? '' : ' disabled') + '>Save</button>' +
          '</div>' +
          (hasFilters ? '' : '<p class="mb141-sub">Add a filter before saving a view.</p>')
        : '') +
      errorLine(shell.state.error);
    shell.place();
  }

  shell.popup.addEventListener('input', event => {
    if (!event.target.hasAttribute('data-name')) return;
    name = event.target.value;
    const caret = event.target.selectionStart;
    draw();
    const field = shell.popup.querySelector('[data-name]');
    field?.focus();
    field?.setSelectionRange(caret, caret);
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;
    if ('open' in data) {
      const view = views.find(entry => entry.id === data.open);
      if (view) await save(shell, draw, () => onApplyView(view));
      return;
    }
    if ('delete' in data) {
      await save(shell, draw, () => onDeleteView(data.delete));
      return;
    }
    if ('save' in data) {
      await save(shell, draw, () => onSaveView(name.trim()));
    }
  });

  draw();
  shell.popup.querySelector('[data-name]')?.focus({preventScroll: true});
}
