/**
 * Bounded, secret-redacting non-fatal error ring buffer for APSYNTRA CRM.
 * Replaces silent catch {} blocks without leaking tokens, emails, or PII.
 */
const MAX_ENTRIES = 100;
const RATE_WINDOW_MS = 5000;
const entries = [];
const lastSeenByKey = new Map();

function redactText(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[JWT_REDACTED]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]')
    .slice(0, 240);
}

export function reportNonFatalError(scope, error, { context = '', now = Date.now() } = {}) {
  try {
    const safeScope = typeof scope === 'string' && scope.trim() ? scope.trim().slice(0, 80) : 'unknown';
    const name = typeof error?.name === 'string' ? error.name.slice(0, 60) : 'Error';
    const code = typeof error?.code === 'string' ? error.code.slice(0, 60) : '';
    const message = redactText(typeof error?.message === 'string' ? error.message : String(error ?? ''));
    const safeContext = redactText(typeof context === 'string' ? context : '');
    const dedupeKey = safeScope + '|' + name + '|' + code + '|' + message;
    if (lastSeenByKey.has(dedupeKey) && now - lastSeenByKey.get(dedupeKey) < RATE_WINDOW_MS) {
      return null;
    }
    lastSeenByKey.set(dedupeKey, now);
    if (lastSeenByKey.size > MAX_ENTRIES * 2) {
      const oldest = lastSeenByKey.keys().next().value;
      if (oldest !== undefined) lastSeenByKey.delete(oldest);
    }
    const record = Object.freeze({
      timestamp: now,
      scope: safeScope,
      name,
      code,
      message,
      context: safeContext,
    });
    entries.push(record);
    if (entries.length > MAX_ENTRIES) entries.shift();
    return record;
  } catch {
    return null;
  }
}

export function getNonFatalErrors() {
  return entries.map((entry) => ({ ...entry }));
}

export function clearNonFatalErrors() {
  entries.length = 0;
  lastSeenByKey.clear();
}
