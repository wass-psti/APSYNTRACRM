import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createReactHostAdapter } from "../../../react/host/create-react-host-adapter.js";
import { WizardProgress } from "./WizardProgress";

const mount = createReactHostAdapter({ createElement, createRoot, flushSync });

export function mountFundTrackerReactWizardProgress(container: HTMLElement, props: Parameters<typeof WizardProgress>[0]) {
  const { onReady, ...initial } = props;
  const host = mount(container, WizardProgress, initial);
  void host.ready.then((ready: boolean) => { if (ready) onReady?.(); });
  return host;
}
