// Existing version-2 settings RPC contract. Do not create a replacement period authority.
const WINDOW_STATES = ['Open', 'Grace Period', 'Closed'];
export function readPeriodSettings(settings) {
  if (!settings || typeof settings !== 'object' || !Number.isSafeInteger(settings.revision) ||
      settings.revision < 1 || !WINDOW_STATES.includes(settings.evaluation_window) ||
      typeof settings.active_period !== 'string' || !settings.active_period.trim()) {
    throw Error('Evaluation period is not initialized.');
  }
  return {
    revision: settings.revision,
    activePeriod: settings.active_period,
    evaluationWindow: settings.evaluation_window,
    windowOpenDate: checkedDate(settings.window_open_date, 'opening date'),
    windowCloseDate: checkedDate(settings.window_close_date, 'closing date'),
    gracePeriodDays: settings.grace_period_days
  };
}

function checkedDate(value, field) {
  if (value == null || String(value).trim() === '') return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw Error('Enter a valid ' + field + '.');
  return parsed.toISOString();
}

export function buildPeriodPatch(settings, fields) {
  const old = readPeriodSettings(settings);
  const activePeriod = String(fields.activePeriod ?? '').trim();
  // The existing evaluation-save RPC allows 100 characters, not 120.
  if (!activePeriod || activePeriod.length > 100) throw Error('Period name must contain 1–100 characters.');
  if (!WINDOW_STATES.includes(fields.evaluationWindow)) throw Error('Select a supported period state.');
  const gracePeriodDays = Number(fields.gracePeriodDays);
  if (!Number.isInteger(gracePeriodDays) || gracePeriodDays < 0 || gracePeriodDays > 3650 ||
      String(fields.gracePeriodDays).trim() === '') throw Error('Grace period must be 0–3650 whole days.');
  const windowOpenDate = checkedDate(fields.windowOpenDate, 'opening date');
  const windowCloseDate = checkedDate(fields.windowCloseDate, 'closing date');
  if (windowOpenDate && windowCloseDate && windowCloseDate < windowOpenDate) {
    throw Error('Closing date must not precede opening date.');
  }
  const values = {activePeriod, evaluationWindow: fields.evaluationWindow,
    windowOpenDate, windowCloseDate, gracePeriodDays};
  const patch = {revision: old.revision};
  // Only send changed keys. Preserve stored timestamp precision on untouched dates.
  for (const [key, value] of Object.entries(values)) {
    if (value !== old[key]) patch[key] = value;
  }
  return Object.keys(patch).length > 1 ? patch : null;
}
