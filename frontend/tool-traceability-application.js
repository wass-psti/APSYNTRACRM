import { createToolTraceabilityRepository } from './apps/ToolTraceability/repository.js?v=cp-crm-role-ui-01a4-theme-01-cp-role-inline-center-01';
import { mountToolTraceability } from './apps/ToolTraceability/dashboard.js?v=cp-crm-role-ui-01a4-theme-01-cp-role-inline-center-01';

// Native signed runtime; no fixture fallback.
export {TOOL_TRACEABILITY_ROUTE} from './tool-traceability-route.js';

export function mountToolTraceabilityApplication(container, context) {
  const doc = container.ownerDocument;
  const href = new URL('./apps/ToolTraceability/dashboard.css?v=cp-crm-role-ui-01a4-theme-01-cp-role-inline-center-01', import.meta.url).href;
  if (!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link => link.href === href)) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.append(link);
  }
  return mountToolTraceability(container, createToolTraceabilityRepository(context));
}
