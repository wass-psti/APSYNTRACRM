import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { createReactHostAdapter } from "./create-react-host-adapter.js";

export { createReactHostAdapter };

export const mountReactHost = createReactHostAdapter({
  createElement,
  createRoot,
});
