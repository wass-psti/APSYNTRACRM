import { createElement as h, useLayoutEffect } from "react";
import {
  CrmRuntimeProvider,
  useCrmRuntime,
} from "../../../react/platform/crm-runtime.ts";
import "./styles.css";
import { TimeTrackerOverviewScreen } from "./components/TimeTrackerOverview.js";
import { TimeTrackerClockScreen } from "./components/TimeTrackerClockScreen.js";
import { TimeTrackerLogScreen } from "./components/TimeTrackerLogScreen.js";

/**
 * React owns the migrated Overview, Clock and Log screens. Other TimeTracker screens continue
 * through the existing native-renderer fallback until their own migration.
 * The existing CRM controller remains responsible for delegated workflows.
 */
function TimeTrackerSurface({ html, screen = null, onReady }) {
  useCrmRuntime();

  useLayoutEffect(() => {
    onReady?.();
  }, [onReady]);

  const content =
    screen?.type === "overview"
      ? h(TimeTrackerOverviewScreen, screen)
      : screen?.type === "clock"
        ? h(TimeTrackerClockScreen, screen)
        : screen?.type === "log"
          ? h(TimeTrackerLogScreen, screen)
          : h("div", {
              dangerouslySetInnerHTML: { __html: html },
            });

  return h(
    "div",
    {
      className: "tt-react-host",
      "data-tt-react-root": "",
    },
    content,
  );
}

export function TimeTrackerApp({ runtime, html = "", screen = null, onReady }) {
  return h(CrmRuntimeProvider, {
    runtime,
    children: h(TimeTrackerSurface, { html, screen, onReady }),
  });
}
