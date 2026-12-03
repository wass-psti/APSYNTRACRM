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

  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });

  function onReady() {
    if (settled) return;
    settled = true;
    resolveReady(true);
  }

  try {
    root.render(h(IntracomApp, { module, mode, props, onReady }));
  } catch (error) {
    settled = true;
    root.unmount();
    throw error;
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
