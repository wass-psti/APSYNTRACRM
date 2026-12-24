/** Essential column value shapes and display formatting.
 *
 * Mirrors public.work_board_normalize_column_config and
 * public.work_board_validate_column_value so the grid renders exactly what the
 * database will accept and store. Every reader tolerates the pre-multi-select
 * shapes (a bare people uuid, a bare dropdown label) so boards written before
 * this revision keep rendering without a backfill.
 */
import {STATUS_PALETTE} from '../presentation/status-picker.js';

/** Dropdown labels reuse the board status palette so one board reads as one system. */
export const OPTION_PALETTE = STATUS_PALETTE;
const PALETTE_HEX = OPTION_PALETTE.map(entry => entry[0]);
export const DEFAULT_OPTION_COLOR = '#579bfc';

const text = value => String(value ?? '');
const hex = value => /^#[0-9a-f]{6}$/i.test(text(value)) ? text(value).toLowerCase() : null;

export const paletteColor = index =>
  PALETTE_HEX[((Number(index) || 0) % PALETTE_HEX.length + PALETTE_HEX.length) % PALETTE_HEX.length];

/* ------------------------------------------------------------------ people */

export function peopleSettings(config = {}) {
  const raw = Number(config?.max);
  return {max: Number.isInteger(raw) && raw >= 1 && raw <= 50 ? raw : null};
}

/** Always an array, whatever the stored shape, with blanks and repeats dropped. */
export function peopleList(value) {
  const raw = Array.isArray(value) ? value : value == null || value === '' ? [] : [value];
  const seen = new Set();
  for (const entry of raw) {
    const id = text(entry).trim();
    if (id) seen.add(id);
  }
  return [...seen];
}

export function peopleMembers(value, members = []) {
  const index = new Map(members.filter(m => m?.user_id).map(m => [String(m.user_id), m]));
  return peopleList(value).map(id => {
    const member = index.get(id);
    return {
      id,
      name: text(member?.display_name || member?.name || member?.email || '').trim(),
      email: text(member?.email || '').trim(),
      known: !!member
    };
  });
}

/** Two initials at most, taken from the display name and falling back to the email. */
export function personInitials({name = '', email = ''} = {}) {
  // A bare email contributes only its local part; the domain is not a name.
  const source = text(name).trim() || text(email).trim().split('@')[0];
  if (!source) return '?';
  const words = source.replace(/[^\p{L}\p{N}\s._-]/gu, ' ').split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return '?';
  const letters = words.length === 1
    ? words[0].slice(0, 2)
    : words[0][0] + words[words.length - 1][0];
  return letters.toLocaleUpperCase();
}

/** A stable per-person avatar tint, so the same member keeps one colour board-wide. */
/** Revision 148: people without a profile picture show white initials on the
 * reference blue, the same for everyone. */
export const PERSON_INITIALS_COLOR = '#0073ea';
export function personColor() {
  return PERSON_INITIALS_COLOR;
}

/* ---------------------------------------------------------------- dropdown */

/** Normalizes legacy string options and object options to one shape. */
export function dropdownOptions(config = {}) {
  const raw = Array.isArray(config?.options) ? config.options : [];
  const out = [];
  const ids = new Set();
  raw.forEach((entry, index) => {
    const isObject = entry && typeof entry === 'object';
    const label = text(isObject ? entry.label ?? entry.name : entry).trim();
    if (!label) return;
    let id = text(isObject ? entry.id : '').trim();
    if (!id || ids.has(id)) id = 'dd_local_' + index;
    ids.add(id);
    out.push({id, label, color: hex(isObject ? entry.color : null) || paletteColor(index)});
  });
  return out;
}

export function dropdownSettings(config = {}) {
  return {limitOne: config?.limit_one === true};
}

/** Resolves a stored cell to option ids, accepting legacy label text. */
export function dropdownList(value, config = {}) {
  const options = dropdownOptions(config);
  const raw = Array.isArray(value) ? value : value == null || value === '' ? [] : [value];
  const picked = [];
  for (const entry of raw) {
    const token = text(entry).trim();
    if (!token) continue;
    const match = options.find(o => o.id === token) ||
      options.find(o => o.label.toLocaleLowerCase() === token.toLocaleLowerCase());
    const id = match ? match.id : token;
    if (!picked.includes(id)) picked.push(id);
  }
  return picked;
}

export function dropdownChips(value, config = {}) {
  const options = dropdownOptions(config);
  return dropdownList(value, config).map(id => {
    const option = options.find(o => o.id === id);
    return option || {id, label: id, color: '#c4c4c4', missing: true};
  });
}

/* ------------------------------------------------------------------ number */

export const NUMBER_SEPARATORS = Object.freeze({
  comma_period: {group: ',', decimal: '.', label: 'Comma, period (1,000.00)'},
  period_comma: {group: '.', decimal: ',', label: 'Period, comma (1.000,00)'},
  space_comma: {group: ' ', decimal: ',', label: 'Space, comma (1 000,00)'},
  space_period: {group: ' ', decimal: '.', label: 'Space, period (1 000.00)'},
  none: {group: '', decimal: '.', label: 'None (1000.00)'}
});

export const NUMBER_FUNCTIONS = Object.freeze([
  ['none', 'None'], ['sum', 'Sum'], ['average', 'Average'],
  ['median', 'Median'], ['min', 'Min'], ['max', 'Max'], ['count', 'Count']
]);

export function numberSettings(config = {}) {
  const unit = config?.unit && typeof config.unit === 'object' ? config.unit : {};
  const decimals = text(config?.decimals || 'auto');
  const separator = text(config?.separator || 'comma_period');
  const fn = text(config?.function || 'sum');
  return {
    symbol: text(unit.symbol ?? config?.unit_symbol ?? '').slice(0, 8),
    position: (unit.position ?? config?.unit_position) === 'left' ? 'left' : 'right',
    decimals: ['auto', '0', '1', '2', '3', '4'].includes(decimals) ? decimals : 'auto',
    thousands: config?.thousands !== false,
    separator: Object.hasOwn(NUMBER_SEPARATORS, separator) ? separator : 'comma_period',
    fn: NUMBER_FUNCTIONS.some(entry => entry[0] === fn) ? fn : 'sum'
  };
}

/** Formats a finite number for display; anything else renders as an em dash. */
export function formatNumber(value, config = {}) {
  const amount = typeof value === 'number' ? value : Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(amount)) return '—';
  const settings = numberSettings(config);
  const marks = NUMBER_SEPARATORS[settings.separator];
  const fixed = settings.decimals === 'auto'
    ? String(Math.abs(amount))
    : Math.abs(amount).toFixed(Number(settings.decimals));
  const [whole, fraction = ''] = fixed.split('.');
  const grouped = settings.thousands && marks.group
    ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, marks.group)
    : whole;
  const body = (amount < 0 ? '-' : '') + grouped + (fraction ? marks.decimal + fraction : '');
  if (!settings.symbol) return body;
  return settings.position === 'left' ? settings.symbol + body : body + ' ' + settings.symbol;
}

/** Shown live in the settings panel so the format is visible before saving. */
export const numberPreview = config => formatNumber(1234.56, config);

/** Group and board summaries use the configured function. */
export function summarizeNumbers(values, config = {}) {
  const numbers = values.map(Number).filter(Number.isFinite);
  const settings = numberSettings(config);
  if (settings.fn === 'none') return null;
  if (settings.fn === 'count') return {label: 'Count', text: String(numbers.length)};
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const total = numbers.reduce((sum, n) => sum + n, 0);
  const middle = Math.floor(sorted.length / 2);
  const result = {
    sum: total,
    average: total / numbers.length,
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    min: sorted[0],
    max: sorted[sorted.length - 1]
  }[settings.fn];
  const names = {sum: 'Sum', average: 'Average', median: 'Median', min: 'Min', max: 'Max'};
  return {label: names[settings.fn], text: formatNumber(result, config)};
}

/* -------------------------------------------------------------------- date */

export function dateSettings(config = {}) {
  return {
    includeTime: config?.include_time === true,
    firstDay: config?.first_day === 'monday' ? 'monday' : 'sunday'
  };
}

/** Splits a stored date cell into its calendar date and optional wall-clock time. */
export function splitDate(value) {
  const raw = text(value).trim();
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(raw);
  return match ? {date: match[1], time: match[2] || ''} : {date: '', time: ''};
}

export function isValidCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text(value))) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monday shows "Dec 24"; the year appears only when it is not the current one. */
export function formatDateCell(value, config = {}, today = new Date()) {
  const {date, time} = splitDate(value);
  if (!isValidCalendarDate(date)) return '—';
  const [year, month, day] = date.split('-').map(Number);
  const label = MONTHS[month - 1] + ' ' + day +
    (year === today.getFullYear() ? '' : ', ' + year);
  return dateSettings(config).includeTime && time ? label + ' ' + time : label;
}

export const isoToday = (now = new Date()) =>
  [now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');

/** The 42 cells of a month grid, honouring the configured first weekday. */
export function monthGrid(year, month, firstDay = 'sunday') {
  const offset = firstDay === 'monday' ? 1 : 0;
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() - offset + 7) % 7;
  const cells = [];
  for (let i = 0; i < 42; i += 1) {
    const cursor = new Date(Date.UTC(year, month, 1 - lead + i));
    cells.push({
      iso: cursor.toISOString().slice(0, 10),
      day: cursor.getUTCDate(),
      outside: cursor.getUTCMonth() !== ((month % 12) + 12) % 12
    });
  }
  return cells;
}

export const WEEKDAY_LABELS = Object.freeze({
  sunday: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
  monday: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
});

export const MONTH_NAMES = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December']);
