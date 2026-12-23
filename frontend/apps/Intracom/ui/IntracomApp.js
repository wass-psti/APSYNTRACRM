import { Component, createElement as h, useEffect, useState } from "react";
import { ErrorState } from "./components.js";
import { DemoPortal } from "./DemoPortal.js";
import { NativePortal } from "./NativePortal.js";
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
    this.props.onReady?.();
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

export function IntracomApp({ mode, props = {}, onReady }) {
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (mode !== "native") onReady?.();
  }, [mode, onReady]);

  function retry() {
    setAttempt((current) => current + 1);
  }

  let portal;
  if (mode === "demo") {
    portal = h(DemoPortal, { accountId: props.accountId || "" });
  } else if (mode === "native") {
    portal = h(NativePortal, { ...props, onReady, key: attempt });
  } else {
    portal = h(ErrorState, {
      title: "INTRACOM mode unavailable",
      description: "The requested INTRACOM application mode is not supported.",
      onRetry: retry,
      retryLabel: "Retry INTRACOM",
    });
  }

  return h(
    "div",
    {
      className: "ic-react-root",
      "data-ic-react-root": "",
      "data-mode": mode,
      "aria-busy": mode === "native" ? undefined : "false",
    },
    h(
      PortalErrorBoundary,
      { resetKey: attempt, onRetry: retry, onReady },
      portal,
    ),
  );
}
