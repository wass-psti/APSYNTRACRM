import { createElement, type ComponentType } from "react";
import {
  mountReactHost,
  type ReactHostMount,
  type ReactHostMountFunction,
  type ReactHostReadyProps,
} from "./mount-react-host.js";
import { CrmRuntimeProvider } from "../platform/crm-runtime.ts";
import type { CrmRuntime } from "../platform/contracts.ts";

export interface CrmReactHostDependencies {
  createElement?: typeof createElement;
  mountHost?: ReactHostMountFunction;
}

export type CrmReactHostMountFunction = <Props extends object>(
  container: Element | DocumentFragment,
  Component: ComponentType<Props & ReactHostReadyProps>,
  runtime: CrmRuntime,
  props: Props,
) => ReactHostMount;

/**
 * Add the shared CRM runtime around a React component while delegating all
 * root creation, readiness, error handling, and disposal to the existing host.
 */
export function createCrmReactHostAdapter({
  createElement: makeElement = createElement,
  mountHost = mountReactHost,
}: CrmReactHostDependencies = {}): CrmReactHostMountFunction {
  return function mountCrmReactHost<Props extends object>(
    container: Element | DocumentFragment,
    Component: ComponentType<Props & ReactHostReadyProps>,
    runtime: CrmRuntime,
    props: Props,
  ): ReactHostMount {
    function CrmRuntimeRoot(rootProps: Props & ReactHostReadyProps) {
      return makeElement(
        CrmRuntimeProvider,
        { runtime },
        makeElement(Component, rootProps),
      );
    }

    return mountHost(container, CrmRuntimeRoot, props);
  };
}

export const mountCrmReactHost = createCrmReactHostAdapter();
