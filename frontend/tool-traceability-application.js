import { createToolTraceabilityRepository } from './apps/ToolTraceability/repository.js?v=cp-tt-crm-01a';
import { mountToolTraceability } from './apps/ToolTraceability/dashboard.js?v=cp-tt-crm-01a';

// Native read-only runtime; no fixture fallback or production write path.
export {TOOL_TRACEABILITY_ROUTE} from './tool-traceability-route.js';

export function mountToolTraceabilityApplication(container, context) {
  const doc = container.ownerDocument;
  const href = new URL('./apps/ToolTraceability/dashboard.css?v=cp-tt-crm-01a', import.meta.url).href;
  if (!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link => link.href === href)) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.append(link);
  }
  return mountToolTraceability(container, createToolTraceabilityRepository(context));
}
