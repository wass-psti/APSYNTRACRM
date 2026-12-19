import "./styles.css";
import "./reference-ui.css";
import { createComponent, type Component } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import { render } from "solid-js/web";
import { FundTrackerApprovalCards } from "./components/FundTrackerApprovalCards";
import { FundTrackerDetailNavigation } from "./components/FundTrackerDetailNavigation";
import { FundTrackerVoucherNavigation } from "./components/FundTrackerVoucherNavigation";
import {
  FundTrackerRequestWizard,
  type WizardController,
} from "./components/FundTrackerRequestWizard";
import { FundTrackerWizardProgress } from "./components/FundTrackerWizardProgress";
import { FundTrackerApp } from "./FundTrackerApp";
import { zipFRTAttachmentFiles } from "./attachment-zip";

function mountComponent<T extends object>(
  container: HTMLElement,
  ComponentView: Component<T>,
  initialProps: T,
) {
  let updateState: ((next: T) => void) | undefined;
  const dispose = render(() => {
    const [state, setState] = createStore(initialProps);
    updateState = (next) => setState(reconcile(next));
    return createComponent(ComponentView, state);
  }, container);
  return {
    update(next: T) {
      updateState?.(next);
      return true;
    },
    dispose,
  };
}

export function mountFundTrackerWizardProgress(
  container: HTMLElement,
  props: any,
) {
  return mountComponent(container, FundTrackerWizardProgress, props);
}
export function mountFundTrackerHost(container: HTMLElement, props: any) {
  let resolveReady: (ready: boolean) => void = () => {};
  const ready = new Promise<boolean>((resolve) => {
    resolveReady = resolve;
  });
  const mounted = mountComponent(container, FundTrackerApp, {
    result: props.result,
    model: props.model,
    busy: props.busy,
    detailBusy: props.detailBusy,
    searchQuery: props.searchQuery,
    detailResult: props.detailResult,
    selectedRequestId: props.selectedRequestId,
    view: props.view,
    loadReactDashboard: props.loadReactDashboard,
    onReady: () => {
      resolveReady(true);
      props.onReady?.();
    },
  });
  return { ...mounted, ready };
}
export { zipFRTAttachmentFiles };

export function mountFundTrackerDetailNavigation(container: HTMLElement) {
  const panel = container.closest<HTMLElement>("[data-frt-detail-root]");
  const body = panel?.querySelector<HTMLElement>(".frt-reference-detail-body");
  const navigate = (section: string) => {
    const target = body?.querySelector<HTMLElement>(
      '[data-frt-detail-section="' + section + '"]',
    );
    if (!target || !body) return;
    body.scrollTop +=
      target.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    const heading = target.querySelector("h3");
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
  return mountComponent(container, FundTrackerDetailNavigation, { navigate });
}
export function mountFundTrackerVoucherNavigation(container: HTMLElement) {
  const documentRoot = container.closest<HTMLElement>(
    "[data-frt-voucher-document]",
  );
  const panel = container.closest<HTMLElement>(".frt-collab-panel");
  const navigate = (section: string) => {
    const target = documentRoot?.querySelector<HTMLElement>(
      '[data-frt-voucher-section="' + section + '"]',
    );
    if (!target || !panel) return;
    const header = panel.querySelector<HTMLElement>(".modal-head");
    panel.scrollTop +=
      target.getBoundingClientRect().top -
      panel.getBoundingClientRect().top -
      (header?.offsetHeight || 0) -
      12;
    const heading = target.querySelector("h1,h3");
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
  return mountComponent(container, FundTrackerVoucherNavigation, { navigate });
}
export function mountFundTrackerApprovalCards(
  container: HTMLElement,
  props: any,
) {
  return mountComponent(container, FundTrackerApprovalCards, props);
}

export function mountFundTrackerRequestWizard(
  container: HTMLElement,
  props: Omit<Parameters<typeof FundTrackerRequestWizard>[0], "onController">,
) {
  let controller: WizardController | undefined;
  const dispose = render(
    () => (
      <FundTrackerRequestWizard
        {...props}
        onController={(value) => {
          controller = value;
        }}
      />
    ),
    container,
  );
  if (!controller) {
    dispose();
    throw Error("Wizard controller unavailable");
  }
  return { controller, dispose };
}
