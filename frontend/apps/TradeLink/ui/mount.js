import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { TradeLinkApp } from "./TradeLinkApp.js";

export function mountTradeLinkReactHost(container, props = {}) {
  const root = createRoot(container);
  let disposed = false;
  let currentProps = { ...props };

  function render(nextProps = {}) {
    if (disposed) return false;
    currentProps = { ...currentProps, ...nextProps };

    flushSync(() => {
      root.render(createElement(TradeLinkApp, currentProps));
    });
    return true;
  }

  try {
    render();
  } catch (error) {
    root.unmount();
    throw error;
  }

  return {
    ready: Promise.resolve(true),
    update(nextProps) {
      return render(nextProps);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.unmount();
    }
  };
}
