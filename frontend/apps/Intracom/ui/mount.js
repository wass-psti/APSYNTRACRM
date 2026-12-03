import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { IntracomApp } from "./IntracomApp.js";

export function mountIntracomReactHost(
  container,
  { module, mode = "demo", props = {} } = {},
) {
  const root = createRoot(container);
  let settled = false;
  let resolveReady;
  let rejectReady;

  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  function onReady(error) {
    if (settled) return;
    settled = true;
    if (error) rejectReady(error);
    else resolveReady(true);
  }

  try {
    root.render(h(IntracomApp, { module, mode, props, onReady }));
  } catch (error) {
    onReady(error);
    root.unmount();
  }

  return {
    ready,
    dispose() {
      if (!settled) {
        settled = true;
        resolveReady(false);
      }
      root.unmount();
    },
  };
}
