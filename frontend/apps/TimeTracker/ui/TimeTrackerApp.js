import { createElement as h, useLayoutEffect } from "react";
import {
  CrmRuntimeProvider,
  useCrmRuntime,
} from "../../../react/platform/crm-runtime.ts";
import "./styles.css";

/**
 * React owns the TimeTracker application surface while the established CRM
 * controller continues to provide its existing, escaped native view markup.
 *
 * This is an intentional migration seam: existing delegated CRM events,
 * attendance forms, and native workflows remain authoritative until each
 * screen is migrated into focused React components.
 */
function TimeTrackerSurface({ html, onReady }) {
  useCrmRuntime();

  useLayoutEffect(() => {
    onReady?.();
  }, [onReady]);

  return h("div", {
    className: "tt-react-host",
    "data-tt-react-root": "",
    dangerouslySetInnerHTML: { __html: html },
  });
}

export function TimeTrackerApp({ runtime, html = "", onReady }) {
  return h(CrmRuntimeProvider, {
    runtime,
    children: h(TimeTrackerSurface, { html, onReady }),
  });
}
