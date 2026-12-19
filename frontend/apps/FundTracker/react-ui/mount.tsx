import "../ui/reference-ui.css";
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

import { FundTrackerRequestWizard, type WizardController } from "./RequestWizard";
export function mountFundTrackerReactRequestWizard(container: HTMLElement, props: Omit<Parameters<typeof FundTrackerRequestWizard>[0], "onController">) {
  const previousDisplay = container.style.display;
  // Preserve the native form’s flex layout across the React root boundary.
  container.style.display = "contents";
  try {
    let controller: WizardController | undefined;
    const host = mount(container, FundTrackerRequestWizard, { ...props, onController: (value: WizardController) => { controller = value; } });
    if (!controller) { host.dispose(); throw new Error("Wizard controller unavailable"); }
    return { controller, dispose: () => { host.dispose(); container.style.display = previousDisplay; } };
  } catch (error) {
    container.style.display = previousDisplay;
    throw error;
  }
}
