import { createElement as h, useEffect, useRef, useState } from "react";
import { ErrorState, LoadingState } from "./components.js";
import "./styles/foundation.css";

export function IntracomApp({ module, mode, props, onReady }) {
  const mountRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;
    let mounted = null;

    async function start() {
      try {
        const mount =
          mode === "native"
            ? module?.mountNativeIntracom
            : module?.mountIntracom;

        if (typeof mount !== "function") {
          throw new Error("The INTRACOM renderer is unavailable.");
        }

        mounted = mount(mountRef.current, props);
        if (mode === "native") await mounted?.ready;

        if (disposed) return;
        setError("");
        setStatus("ready");
        onReady?.();
      } catch (cause) {
        if (disposed) return;
        console.error("[INTRACOM] Renderer initialization failed", cause);
        const message = cause?.message || "INTRACOM could not be loaded.";
        setError(message);
        setStatus("error");

        // Keep the React error interface mounted. The host owns only failures
        // that happen before the React application can render.
        onReady?.();
      }
    }

    void start();

    return () => {
      disposed = true;
      mounted?.dispose?.();
    };
  }, [module, mode, props, onReady, attempt]);

  function retry() {
    setError("");
    setStatus("loading");
    setAttempt((current) => current + 1);
  }

  return h(
    "div",
    {
      className: "ic-react-root",
      "data-ic-react-root": "",
      "data-mode": mode,
      "aria-busy": status === "loading" ? "true" : "false",
    },
    status === "loading"
      ? h(LoadingState, { label: "Loading INTRACOM…" })
      : null,
    status === "error"
      ? h(ErrorState, {
          title: "INTRACOM could not load",
          description: error,
          onRetry: retry,
          retryLabel: "Retry INTRACOM",
        })
      : null,
    h("div", {
      ref: mountRef,
      className: "ic-legacy-mount",
      "data-ic-legacy-mount": "",
    }),
  );
}
