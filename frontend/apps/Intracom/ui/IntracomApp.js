import {
  Component,
  createElement as h,
  useEffect,
  useRef,
  useState,
} from "react";
import { ErrorState, LoadingState } from "./components.js";
import { DemoPortal } from "./DemoPortal.js";
import "./styles/foundation.css";

class PortalErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error("[INTRACOM] React portal rendering failed", error);
  }

  componentDidUpdate(previousProps) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return h(ErrorState, {
        title: "INTRACOM could not render",
        description:
          this.state.error.message ||
          "The portal interface encountered an unexpected error.",
        onRetry: this.props.onRetry,
        retryLabel: "Retry INTRACOM",
      });
    }

    return this.props.children;
  }
}

export function IntracomApp({ module, mode, props, onReady }) {
  const mountRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;
    let mounted = null;

    async function start() {
      if (mode === "demo") {
        setStatus("ready");
        return;
      }

      try {
        const mount = module?.mountNativeIntracom;
        if (typeof mount !== "function") {
          throw new Error("The native INTRACOM renderer is unavailable.");
        }

        mounted = mount(mountRef.current, props);
        await mounted?.ready;

        if (disposed) return;
        setError("");
        setStatus("ready");
        onReady?.();
      } catch (cause) {
        if (disposed) return;
        console.error(
          "[INTRACOM] Native renderer initialization failed",
          cause,
        );
        setError(cause?.message || "INTRACOM could not be loaded.");
        setStatus("error");
        onReady?.();
      }
    }

    void start();

    return () => {
      disposed = true;
      mounted?.dispose?.();
    };
  }, [module, mode, props, onReady, attempt]);

  useEffect(() => {
    if (mode === "demo" && status === "ready") {
      onReady?.();
    }
  }, [mode, status, onReady]);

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
    mode === "demo" && status === "ready"
      ? h(
          PortalErrorBoundary,
          { resetKey: attempt, onRetry: retry },
          h(DemoPortal, { accountId: props?.accountId || "" }),
        )
      : null,
    mode === "native"
      ? h("div", {
          ref: mountRef,
          className: "ic-native-mount",
          "data-ic-native-mount": "",
        })
      : null,
  );
}
