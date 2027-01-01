/** CP-BOARD-COLUMN-TYPES-16: the Formula column. A small language of its own: text is read
 * into a tree and the tree is worked out, so nothing a person types ever runs as code.
 * Columns are kept by id, so renaming a column never breaks a formula. */
export const FORMULA_LIMIT = 4000;
const MAX_TEXT = 5000, DAY = 86400000;
export class FormulaError extends Error { constructor(message) { super(message); this.name = 'FormulaError'; } }
/** An empty date or a blank answer: the cell stays empty instead of showing an error. */
const BLANK = Symbol('blank');
const fail = message => { throw new FormulaError(message); };

// ---- values -------------------------------------------------------------------------
/** A calendar moment without a time zone, like the Date column. */
export class FormulaDate {
  constructor(ms, hasTime = false) { this.ms = ms; this.hasTime = hasTime; }
  static parse(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(text ?? '').trim());
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)), d = new Date(ms);
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? new FormulaDate(ms, !!m[4]) : null;
  }
  get date() { return new Date(this.ms); }
  toString() { const iso = this.date.toISOString(); return this.hasTime ? iso.slice(0, 10) + ' ' + iso.slice(11, 16) : iso.slice(0, 10); }
}
const clean = n => Number.isFinite(n) ? Number(n.toPrecision(14)) : fail('The result is not a number. Check for a division by zero.');
function num(value) {
  if (value === null || value === '') return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof FormulaDate) return fail('A date was used where a number is needed.');
  const n = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : fail('“' + String(value).slice(0, 40) + '” is not a number.');
}
const str = value => value === null ? '' : typeof value === 'number' ? String(clean(value)) : String(value);
const bool = value => value === null || value === '' ? false : typeof value === 'string' ? value.toLowerCase() === 'true' ? true : value.toLowerCase() === 'false' ? false : fail('“' + value.slice(0, 40) + '” is not true or false.') : value instanceof FormulaDate ? true : !!value;
function date(value) {
  if (value === null || value === '') throw BLANK;
  return value instanceof FormulaDate ? value : FormulaDate.parse(value) || fail('“' + String(value).slice(0, 40) + '” is not a date. Use 2027-01-31.');
}
const whole = (value, low, high, name) => { const n = Math.trunc(num(value)); return n >= low && n <= high ? n : fail(name + ' must be from ' + low + ' to ' + high + '.'); };
function compare(a, b) {
  if (a instanceof FormulaDate || b instanceof FormulaDate) {
    if (a === null || b === null || a === '' || b === '') return a === b || !a && !b ? 0 : a ? 1 : -1;
    const x = a instanceof FormulaDate ? a : FormulaDate.parse(a), y = b instanceof FormulaDate ? b : FormulaDate.parse(b);
    return x && y ? Math.sign(x.ms - y.ms) : str(a).localeCompare(str(b));
  }
  const numeric = value => typeof value === 'number' || typeof value === 'boolean' || value === null;
  const like = value => numeric(value) || String(value).trim() !== '' && Number.isFinite(Number(value));
  if (typeof a === 'boolean' && typeof b === 'string' || typeof b === 'boolean' && typeof a === 'string') return str(a).toLowerCase() === str(b).toLowerCase() ? 0 : 1;
  if ((typeof a === 'number' || typeof b === 'number') && like(a) && like(b) || numeric(a) && numeric(b)) return Math.sign(num(a) - num(b));
  return str(a).toLowerCase().localeCompare(str(b).toLowerCase());
}

// ---- reading the text -----------------------------------------------------------------
const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\{([^{}]*)\}|([A-Za-z_][A-Za-z0-9_]*)|(<>|!=|<=|>=|[-+*/^%&=<>(),;]))/y;
function tokens(text) {
  const out = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    if (!text.slice(at).trim()) break;
    const m = TOKEN.exec(text);
    if (!m) fail(/^\s*["']/.test(text.slice(at)) ? 'A text is missing its closing quote.' : /^\s*\{/.test(text.slice(at)) ? 'A column is missing its closing }.' : '“' + text.slice(at).trim()[0] + '” is not expected here.');
    out.push(m[1] !== undefined ? {k: 'n', v: Number(m[1])} : m[2] !== undefined || m[3] !== undefined ? {k: 's', v: (m[2] ?? m[3]).replace(/\\(.)/g, '$1')} :
      m[4] !== undefined ? {k: 'c', v: m[4].trim()} : m[5] !== undefined ? {k: 'w', v: m[5].toUpperCase()} : {k: 'o', v: m[6] === ';' ? ',' : m[6]});
  }
  return out;
}
/** Reads a formula into a tree. Throws a FormulaError a person can act on. */
export function parseFormula(text) {
  const source = String(text ?? '').trim().replace(/^=/, '');
  if (!source) fail('Write a formula first.');
  if (source.length > FORMULA_LIMIT) fail('A formula can have at most 4,000 characters.');
  const list = tokens(source);
  let at = 0, depth = 0;
  const peek = value => list[at]?.k === 'o' && list[at].v === value;
  const take = value => peek(value) && ++at > 0;
  const level = (next, ops) => () => {
    let left = next();
    while (list[at]?.k === 'o' && ops.includes(list[at].v)) { const op = list[at++].v; left = {k: 'op', op, a: left, b: next()}; }
    return left;
  };
  function atom() {
    if (++depth > 400) fail('This formula has too many parts.');
    const t = list[at++];
    if (!t) fail('The formula ends too early.');
    if (t.k === 'n' || t.k === 's') return {k: 'v', v: t.v};
    if (t.k === 'c') return {k: 'c', ref: t.v};
    if (t.k === 'w') {
      if (!peek('(')) return t.v === 'TRUE' || t.v === 'FALSE' ? {k: 'v', v: t.v === 'TRUE'} : fail('“' + t.v + '” is not known. Put text in quotes and columns in { }.');
      const fn = FUNCTIONS[t.v] || fail('There is no function called ' + t.v + '.');
      at++;
      const args = [];
      if (!take(')')) { do args.push(expression()); while (take(',')); if (!take(')')) fail(t.v + ' is missing its closing ).'); }
      if (args.length < fn.min || args.length > fn.max) fail(t.v + ' needs ' + (fn.min === fn.max ? fn.min : fn.max === Infinity ? 'at least ' + fn.min : fn.min + ' to ' + fn.max) + ' value' + (fn.min === 1 && fn.max === 1 ? '' : 's') + ': ' + fn.use);
      return {k: 'f', name: t.v, args};
    }
    if (t.v === '(') { const inner = expression(); if (!take(')')) fail('A ( is missing its closing ).'); return inner; }
    return fail('“' + t.v + '” is not expected here.');
  }
  const percent = () => { let value = atom(); while (take('%')) value = {k: 'op', op: '/', a: value, b: {k: 'v', v: 100}}; return value; };
  const unary = () => take('-') ? {k: 'op', op: '-', a: {k: 'v', v: 0}, b: unary()} : take('+') ? unary() : power();
  const power = () => { const base = percent(); return take('^') ? {k: 'op', op: '^', a: base, b: unary()} : base; };
  const expression = level(level(level(level(unary, ['*', '/']), ['+', '-']), ['&']), ['=', '<>', '!=', '<', '>', '<=', '>=']);
  const tree = expression();
  if (at < list.length) fail('“' + (list[at].v ?? '') + '” is not expected here.');
  return tree;
}
/** Every column a formula reads, as written. */
export function formulaRefs(tree, out = new Set()) {
  if (tree.k === 'c') out.add(tree.ref);
  for (const part of tree.k === 'op' ? [tree.a, tree.b] : tree.args || []) formulaRefs(part, out);
  return out;
}

// ---- functions --------------------------------------------------------------------------
const flat = args => args.flatMap(v => Array.isArray(v) ? v : [v]);
const numbers = args => flat(args).filter(v => v !== null && v !== '').map(num);
const roundTo = (value, digits, how) => { const d = whole(digits ?? 0, -10, 10, 'The number of decimals'), scale = 10 ** d, n = clean(num(value) * scale); return clean(how(n) / scale); };
const away = n => Math.sign(n) * Math.round(Math.abs(n));
const shift = (value, days) => { const d = date(value); return new FormulaDate(d.ms + days * DAY, d.hasTime); };
const dayOf = d => Math.floor(d.ms / DAY);
const weekday = d => new Date(dayOf(d) * DAY).getUTCDay();
function workdaysBetween(from, to) {
  let a = dayOf(from), b = dayOf(to), sign = 1, n = 0;
  if (b < a) { [a, b] = [b, a]; sign = -1; }
  const weeks = Math.floor((b - a + 1) / 7); n = weeks * 5;
  for (let d = a + weeks * 7; d <= b; d++) if (![0, 6].includes(new Date(d * DAY).getUTCDay())) n++;
  return sign * n;
}
function isoWeek(d) {
  const t = new Date(dayOf(d) * DAY); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], two = n => String(n).padStart(2, '0');
export function formatFormulaDate(value, pattern = 'MMM D, YYYY') {
  const d = date(value).date, h = d.getUTCHours();
  return String(pattern).slice(0, 80).replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|A/g, (p, literal) => literal !== undefined ? literal : ({
    YYYY: d.getUTCFullYear(), YY: two(d.getUTCFullYear() % 100), MMMM: MONTHS[d.getUTCMonth()], MMM: MONTHS[d.getUTCMonth()].slice(0, 3), MM: two(d.getUTCMonth() + 1), M: d.getUTCMonth() + 1,
    DD: two(d.getUTCDate()), D: d.getUTCDate(), dddd: DAYS[d.getUTCDay()], ddd: DAYS[d.getUTCDay()].slice(0, 3), HH: two(h), H: h, hh: two(h % 12 || 12), h: h % 12 || 12, mm: two(d.getUTCMinutes()), A: h < 12 ? 'AM' : 'PM'})[p]);
}
function formatNumberText(value, pattern) {
  const p = String(pattern), m = /[#0][#0,]*(?:\.[0#]+)?/.exec(p); if (!m) return p;
  const decimals = (m[0].split('.')[1] || '').length, n = num(value) * (p.includes('%') ? 100 : 1);
  const text = Math.abs(roundTo(n, decimals, away)).toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, m[0].includes(',') ? ',' : '');
  return (n < 0 ? '-' : '') + p.slice(0, m.index) + text + p.slice(m.index + m[0].length);
}
const F = (group, use, about, min, max, run) => ({group, use, about, min, max, run});
const part = (use, about, pick) => F('Date', use, about, 1, 1, ([v]) => pick(date(v)));
/** run(args, now). IF, SWITCH, AND and OR get their values lazily, so an unused branch cannot fail. */
export const FUNCTIONS = Object.freeze({
  IF: {...F('Logic', 'IF(condition, value if true, value if false)', 'Shows one value or another.', 2, 3, ([c, yes, no]) => bool(c()) ? yes() : no ? no() : null), lazy: true},
  SWITCH: {...F('Logic', 'SWITCH(value, match, result, …, otherwise)', 'Picks the result of the first match.', 3, Infinity, args => {
    const value = args[0]();
    for (let i = 1; i + 1 < args.length; i += 2) if (compare(value, args[i]()) === 0) return args[i + 1]();
    return args.length % 2 === 0 ? args.at(-1)() : null;
  }), lazy: true},
  AND: {...F('Logic', 'AND(condition, condition, …)', 'True when everything is true.', 1, Infinity, args => args.every(v => bool(v()))), lazy: true},
  OR: {...F('Logic', 'OR(condition, condition, …)', 'True when anything is true.', 1, Infinity, args => args.some(v => bool(v()))), lazy: true},
  XOR: F('Logic', 'XOR(condition, condition)', 'True when only one of them is true.', 2, Infinity, args => args.filter(bool).length % 2 === 1),
  NOT: F('Logic', 'NOT(condition)', 'Turns true into false.', 1, 1, ([v]) => !bool(v)),
  EXACT: F('Logic', 'EXACT(text, text)', 'True when both texts are the same, capitals included.', 2, 2, ([a, b]) => str(a) === str(b)),
  ISBLANK: F('Logic', 'ISBLANK(value)', 'True when the cell is empty.', 1, 1, ([v]) => v === null || v === ''),
  SUM: F('Numbers', 'SUM(number, number, …)', 'Adds numbers.', 1, Infinity, args => numbers(args).reduce((a, b) => a + b, 0)),
  MINUS: F('Numbers', 'MINUS(number, number)', 'Subtracts the second from the first.', 2, 2, ([a, b]) => num(a) - num(b)),
  MULTIPLY: F('Numbers', 'MULTIPLY(number, number, …)', 'Multiplies numbers.', 1, Infinity, args => flat(args).map(num).reduce((a, b) => a * b, 1)),
  DIVIDE: F('Numbers', 'DIVIDE(number, number)', 'Divides the first by the second.', 2, 2, ([a, b]) => num(a) / num(b)),
  AVERAGE: F('Numbers', 'AVERAGE(number, number, …)', 'The average. Empty cells are left out.', 1, Infinity, args => { const n = numbers(args); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null; }),
  MIN: F('Numbers', 'MIN(number, number, …)', 'The smallest number.', 1, Infinity, args => { const n = numbers(args); return n.length ? Math.min(...n) : null; }),
  MAX: F('Numbers', 'MAX(number, number, …)', 'The largest number.', 1, Infinity, args => { const n = numbers(args); return n.length ? Math.max(...n) : null; }),
  COUNT: F('Numbers', 'COUNT(value, value, …)', 'How many values are filled in.', 1, Infinity, args => flat(args).filter(v => v !== null && v !== '').length),
  ROUND: F('Numbers', 'ROUND(number, decimals)', 'Rounds to the nearest.', 1, 2, ([v, d]) => roundTo(v, d, away)),
  ROUNDUP: F('Numbers', 'ROUNDUP(number, decimals)', 'Rounds up.', 1, 2, ([v, d]) => roundTo(v, d, n => Math.sign(n) * Math.ceil(Math.abs(n)))),
  ROUNDDOWN: F('Numbers', 'ROUNDDOWN(number, decimals)', 'Rounds down.', 1, 2, ([v, d]) => roundTo(v, d, Math.trunc)),
  INT: F('Numbers', 'INT(number)', 'The whole number below.', 1, 1, ([v]) => Math.floor(num(v))),
  ABS: F('Numbers', 'ABS(number)', 'The number without its minus.', 1, 1, ([v]) => Math.abs(num(v))),
  MOD: F('Numbers', 'MOD(number, divisor)', 'What is left after dividing.', 2, 2, ([a, b]) => { const d = num(b); return num(a) - d * Math.floor(num(a) / d); }),
  POWER: F('Numbers', 'POWER(number, power)', 'A number raised to a power.', 2, 2, ([a, b]) => num(a) ** num(b)),
  SQRT: F('Numbers', 'SQRT(number)', 'The square root.', 1, 1, ([v]) => Math.sqrt(num(v))),
  LOG: F('Numbers', 'LOG(number, base)', 'The logarithm. The base is 10 unless given.', 1, 2, ([v, b]) => Math.log(num(v)) / Math.log(b === undefined ? 10 : num(b))),
  PI: F('Numbers', 'PI()', '3.14159…', 0, 0, () => Math.PI),
  VALUE: F('Numbers', 'VALUE(text)', 'Turns a text into a number.', 1, 1, ([v]) => num(v)),
  CONCATENATE: F('Text', 'CONCATENATE(text, text, …)', 'Joins texts.', 1, Infinity, args => flat(args).map(str).join('')),
  LEFT: F('Text', 'LEFT(text, count)', 'The first characters.', 1, 2, ([v, n]) => str(v).slice(0, whole(n ?? 1, 0, MAX_TEXT, 'The count'))),
  RIGHT: F('Text', 'RIGHT(text, count)', 'The last characters.', 1, 2, ([v, n]) => { const c = whole(n ?? 1, 0, MAX_TEXT, 'The count'); return c ? str(v).slice(-c) : ''; }),
  MID: F('Text', 'MID(text, start, count)', 'Characters from the middle.', 3, 3, ([v, s, n]) => { const at = whole(s, 1, MAX_TEXT, 'The start') - 1; return str(v).slice(at, at + whole(n, 0, MAX_TEXT, 'The count')); }),
  LEN: F('Text', 'LEN(text)', 'How many characters.', 1, 1, ([v]) => str(v).length),
  LOWER: F('Text', 'LOWER(text)', 'All small letters.', 1, 1, ([v]) => str(v).toLowerCase()),
  UPPER: F('Text', 'UPPER(text)', 'All capitals.', 1, 1, ([v]) => str(v).toUpperCase()),
  PROPER: F('Text', 'PROPER(text)', 'A capital at the start of each word.', 1, 1, ([v]) => str(v).toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())),
  TRIM: F('Text', 'TRIM(text)', 'Removes extra spaces.', 1, 1, ([v]) => str(v).trim().replace(/ {2,}/g, ' ')),
  REPT: F('Text', 'REPT(text, times)', 'Repeats a text.', 2, 2, ([v, n]) => { const t = str(v), c = whole(n, 0, MAX_TEXT, 'The number of times'); return t.length * c > MAX_TEXT ? fail('The repeated text is too long.') : t.repeat(c); }),
  SEARCH: F('Text', 'SEARCH(find, text, start)', 'Where a text begins, or 0.', 2, 3, ([a, b, s]) => str(b).toLowerCase().indexOf(str(a).toLowerCase(), whole(s ?? 1, 1, MAX_TEXT, 'The start') - 1) + 1),
  SUBSTITUTE: F('Text', 'SUBSTITUTE(text, find, replace with)', 'Replaces every match.', 3, 3, ([v, a, b]) => str(a) ? str(v).split(str(a)).join(str(b)) : str(v)),
  REPLACE: F('Text', 'REPLACE(text, start, count, new text)', 'Replaces part of a text.', 4, 4, ([v, s, n, t]) => { const at = whole(s, 1, MAX_TEXT, 'The start') - 1; return str(v).slice(0, at) + str(t) + str(v).slice(at + whole(n, 0, MAX_TEXT, 'The count')); }),
  TEXT: F('Text', 'TEXT(number, "#,##0.00")', 'Writes a number in a format.', 2, 2, ([v, p]) => v instanceof FormulaDate ? formatFormulaDate(v, str(p)) : formatNumberText(v, str(p))),
  TODAY: F('Date', 'TODAY()', 'Today’s date.', 0, 0, (_, now) => new FormulaDate(Math.floor(now / DAY) * DAY)),
  NOW: F('Date', 'NOW()', 'The date and time now.', 0, 0, (_, now) => new FormulaDate(now, true)),
  DATE: F('Date', 'DATE(year, month, day)', 'Makes a date.', 3, 3, ([y, m, d]) => new FormulaDate(Date.UTC(whole(y, 1, 9999, 'The year'), whole(m, -1200, 1200, 'The month') - 1, whole(d, -40000, 40000, 'The day')))),
  DAYS: F('Date', 'DAYS(end date, start date)', 'Days between two dates.', 2, 2, ([a, b]) => dayOf(date(a)) - dayOf(date(b))),
  WORKDAYS: F('Date', 'WORKDAYS(end date, start date)', 'Monday to Friday days, both ends included.', 2, 2, ([a, b]) => workdaysBetween(date(b), date(a))),
  ADD_DAYS: F('Date', 'ADD_DAYS(date, days)', 'A later date.', 2, 2, ([v, n]) => shift(v, whole(n, -400000, 400000, 'The number of days'))),
  SUBTRACT_DAYS: F('Date', 'SUBTRACT_DAYS(date, days)', 'An earlier date.', 2, 2, ([v, n]) => shift(v, -whole(n, -400000, 400000, 'The number of days'))),
  ADD_MONTHS: F('Date', 'ADD_MONTHS(date, months)', 'The same day some months later.', 2, 2, ([v, n]) => {
    const d = date(v), t = d.date, day = t.getUTCDate(); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() + whole(n, -12000, 12000, 'The number of months'));
    t.setUTCDate(Math.min(day, new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate())); return new FormulaDate(t.getTime(), d.hasTime);
  }),
  WORKDAY: F('Date', 'WORKDAY(date, working days)', 'A date some working days later.', 2, 2, ([v, n]) => {
    const d = date(v); let left = whole(n, -5000, 5000, 'The number of days'), at = d.ms; const step = Math.sign(left);
    while (left) { at += step * DAY; if (![0, 6].includes(new Date(at).getUTCDay())) left -= step; } return new FormulaDate(at, d.hasTime);
  }),
  YEAR: part('YEAR(date)', 'The year.', d => d.date.getUTCFullYear()), MONTH: part('MONTH(date)', 'The month, 1 to 12.', d => d.date.getUTCMonth() + 1), DAY: part('DAY(date)', 'The day of the month.', d => d.date.getUTCDate()),
  WEEKDAY: part('WEEKDAY(date)', 'The day of the week, 1 for Sunday.', d => weekday(d) + 1), ISOWEEKNUM: part('ISOWEEKNUM(date)', 'The week of the year.', isoWeek),
  HOUR: part('HOUR(date)', 'The hour, 0 to 23.', d => d.date.getUTCHours()), MINUTE: part('MINUTE(date)', 'The minute.', d => d.date.getUTCMinutes()),
  FORMAT_DATE: F('Date', 'FORMAT_DATE(date, "MMM D, YYYY")', 'Writes a date in a format.', 1, 2, ([v, p]) => formatFormulaDate(v, p === undefined ? undefined : str(p)))
});

// ---- working it out -----------------------------------------------------------------------
function run(node, read, now) {
  if (node.k === 'v') return node.v;
  if (node.k === 'c') return read(node.ref);
  if (node.k === 'f') {
    const fn = FUNCTIONS[node.name];
    return fn.run(fn.lazy ? node.args.map(arg => () => run(arg, read, now)) : node.args.map(arg => run(arg, read, now)), now);
  }
  const a = run(node.a, read, now), b = run(node.b, read, now);
  switch (node.op) {
    case '+': if (a instanceof FormulaDate && typeof b === 'number') return shift(a, Math.trunc(b)); return num(a) + num(b);
    case '-': if (a instanceof FormulaDate && b instanceof FormulaDate) return dayOf(a) - dayOf(b); if (a instanceof FormulaDate && typeof b === 'number') return shift(a, -Math.trunc(b)); return num(a) - num(b);
    case '*': return num(a) * num(b);
    case '/': return num(b) === 0 ? fail('A number is divided by zero.') : num(a) / num(b);
    case '^': return num(a) ** num(b);
    case '&': return (str(a) + str(b)).slice(0, MAX_TEXT);
    case '=': return compare(a, b) === 0;
    case '<>': case '!=': return compare(a, b) !== 0;
    case '<': return compare(a, b) < 0;
    case '>': return compare(a, b) > 0;
    case '<=': return compare(a, b) <= 0;
    default: return compare(a, b) >= 0;
  }
}
/** What a cell shows: a number, a text, null for blank, or {error}. `now` is local wall-clock time. */
export function evaluateFormula(tree, read, now = Date.now() - new Date().getTimezoneOffset() * 60000) {
  try {
    const value = run(tree, read, now);
    if (value === null || value === '' || value === undefined) return null;
    if (typeof value === 'number') return clean(value);
    return String(value).slice(0, MAX_TEXT);
  } catch (error) {
    if (error === BLANK) return null;
    if (error instanceof FormulaError) return {error: error.message};
    if (error instanceof RangeError) return {error: 'The result is out of range.'};
    throw error;
  }
}
const trees = new Map();
/** The tree of a stored formula, or {error}. Kept, because every row of a column uses the same one. */
export function formulaTree(text) {
  let known = trees.get(text);
  if (!known) {
    try { known = {tree: parseFormula(text)}; } catch (error) { if (!(error instanceof FormulaError)) throw error; known = {error: error.message}; }
    if (trees.size > 200) trees.clear();
    trees.set(text, known);
  }
  return known;
}

// ---- names and ids ------------------------------------------------------------------------
const split = ref => { const at = ref.lastIndexOf('#'); return at > 0 ? [ref.slice(0, at).trim(), ref.slice(at)] : [ref, '']; };
const outsideText = (text, change) => String(text).replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\{([^{}]*)\}/g, (all, ref) => ref === undefined ? all : change(ref.trim()));
/** {Cost} as typed becomes {column id}. columns: [{ref,name}]. Throws when a name is unknown. */
export function storeFormula(text, columns) {
  const refs = {};
  const formula = outsideText(String(text ?? '').trim(), ref => {
    const find = name => columns.find(c => c.name.trim().toLowerCase() === name.toLowerCase());
    let [name, suffix] = [ref, ''], column = find(ref);
    if (!column) { [name, suffix] = split(ref); column = find(name); }
    if (!column) fail('This board has no column called “' + ref.slice(0, 80) + '”.');
    if (suffix && !/^#(start|end)$/i.test(suffix)) fail('Use #Start or #End after a Timeline column.');
    if (/^[0-9a-f-]{36}$/.test(column.ref)) refs[column.ref] = column.name;
    return '{' + column.ref + suffix.toLowerCase() + '}';
  });
  parseFormula(formula);
  return {formula, refs};
}
/** The stored formula with the column names of today. */
export function showFormula(config, columns) {
  return outsideText(config?.formula || '', ref => {
    const [id, suffix] = split(ref), column = resolveColumn(id, config, columns);
    return '{' + (column?.name || config?.refs?.[id] || 'Deleted column') + suffix.replace(/^#(.)/, (_, c) => '#' + c.toUpperCase()) + '}';
  });
}
/** By id, and by the name it had when the board was copied. */
export function resolveColumn(id, config, columns) {
  const name = config?.refs?.[id]?.trim().toLowerCase();
  return columns.find(c => c.ref === id) || name && columns.find(c => c.name.trim().toLowerCase() === name) || null;
}
