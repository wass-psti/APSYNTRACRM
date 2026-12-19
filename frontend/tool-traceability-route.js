// Presentation contract only. Workspace ownership is resolved by the existing manifest.
export const TOOL_TRACEABILITY_SECTION = 'tool-traceability';
export const TOOL_TRACEABILITY_ROUTE = '#/' + TOOL_TRACEABILITY_SECTION;
export const TOOL_TRACEABILITY_HOST_MARKUP = '<div id="tool-traceability-native-host"></div>';

export function toolTraceabilityRecordHref(scope, recordId) {
  if (!['tools', 'requests'].includes(scope) ||
      typeof recordId !== 'string' || !recordId.trim() || recordId.length > 180) return null;
  return TOOL_TRACEABILITY_ROUTE + '/record/' + scope + '/' + encodeURIComponent(recordId);
}

export function parseToolTraceabilityRecordHash(hash, legacyBoardId) {
  const path = hash.split('?')[0];
  const parts = path.split('/');
  const native = parts.length === 5 && parts[0] === '#' &&
    parts[1] === TOOL_TRACEABILITY_SECTION && parts[2] === 'record';
  const legacy = (parts.length === 6 || parts.length === 7) && parts[0] === '#' &&
    parts[1] === 'boards' && !!legacyBoardId && parts[2] === legacyBoardId &&
    parts[3] === 'native' && parts[4] === 'tools';
  if (!native && !legacy) return null;
  try {
    // Old links without a scope used the Tools RPC.
    const [scope, recordId] = native
      ? [parts[3], decodeURIComponent(parts[4])]
      : [parts[6] || 'tools', decodeURIComponent(parts[5] || '')];
    const href = toolTraceabilityRecordHref(scope, recordId);
    return href ? { scope, recordId, href } : null;
  } catch {
    return null;
  }
}
