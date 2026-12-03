import { createElement as h, useEffect, useRef, useState } from "react";
import { ErrorState, LoadingState } from "./components.js";
import "./styles/foundation.css";

export function IntracomApp({ module, mode, props, onReady }) {
  const mountRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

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
        setStatus("ready");
        onReady?.();
      } catch (cause) {
        if (disposed) return;
        const message = cause?.message || "INTRACOM could not be loaded.";
        setError(message);
        setStatus("error");
        onReady?.(cause);
      }
    }

    void start();

    return () => {
      disposed = true;
      mounted?.dispose?.();
    };
  }, [module, mode, props, onReady]);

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
        })
      : null,
    h("div", {
      ref: mountRef,
      className: "ic-legacy-mount",
      "data-ic-legacy-mount": "",
    }),
  );
}
