import {
  createElement as h,
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  CrmRuntimeProvider,
  useCrmRuntime,
} from "../../../react/platform/crm-runtime.ts";
import { TimeTrackerOverview } from "./TimeTrackerOverview.js";
import "./styles.css";

/**
 * React owns the TimeTracker application surface. The established CRM
 * controller continues to render the surrounding shell and a native Overview
 * fallback. When the React bundle is ready, the Overview fallback is replaced
 * by the focused React component tree through a portal.
 */
function TimeTrackerSurface({
  html,
  overview = null,
  access = null,
  now = new Date(),
  filters = {},
  onReady,
}) {
  useCrmRuntime();

  const hostRef = useRef(null);
  const [overviewTarget, setOverviewTarget] = useState(null);

  useLayoutEffect(() => {
    const target = hostRef.current?.querySelector(
      "[data-tt-react-overview-mount]",
    );

    if (target && overview) {
      target.replaceChildren();
      setOverviewTarget(target);
    } else {
      setOverviewTarget(null);
      onReady?.();
    }
  }, [html, overview, onReady]);

  useLayoutEffect(() => {
    if (overviewTarget) onReady?.();
  }, [overviewTarget, onReady]);

  return h(
    Fragment,
    null,
    h("div", {
      ref: hostRef,
      className: "tt-react-host",
      "data-tt-react-root": "",
      dangerouslySetInnerHTML: { __html: html },
    }),
    overviewTarget && overview
      ? createPortal(
          h(TimeTrackerOverview, { overview, access, now, filters }),
          overviewTarget,
        )
      : null,
  );
}

export function TimeTrackerApp({
  runtime,
  html = "",
  overview = null,
  access = null,
  now = new Date(),
  filters = {},
  onReady,
}) {
  return h(CrmRuntimeProvider, {
    runtime,
    children: h(TimeTrackerSurface, {
      html,
      overview,
      access,
      now,
      filters,
      onReady,
    }),
  });
}
