import { createToolTraceabilityRepository } from './apps/ToolTraceability/repository.js';
import { mountToolTraceability } from './apps/ToolTraceability/dashboard.js';

// Host contract only. Do not replace the existing sidebar entry until the signed
// route and server reservation gates pass. No fixture fallback in production.
export const TOOL_TRACEABILITY_ROUTE = '#/tool-traceability';

export function mountToolTraceabilityApplication(container, context) {
  const doc = container.ownerDocument;
  const href = new URL('./apps/ToolTraceability/dashboard.css', import.meta.url).href;
  if (!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link => link.href === href)) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.append(link);
  }
  return mountToolTraceability(container, createToolTraceabilityRepository(context));
}
