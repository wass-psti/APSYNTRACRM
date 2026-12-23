import type { ComponentType } from "react";
import type { Root } from "react-dom/client";

export interface ReactHostReadyProps {
  onReady?: () => void;
}

export interface ReactHostMount {
  readonly ready: Promise<boolean>;
  update(nextProps?: Record<string, unknown>): boolean;
  dispose(): void;
}

export type ReactHostMountFunction = <Props extends object>(
  container: Element | DocumentFragment,
  Component: ComponentType<Props & ReactHostReadyProps>,
  props?: Props,
) => ReactHostMount;

export interface ReactHostAdapterDependencies {
  createElement: typeof import("react").createElement;
  createRoot: (
    container: Element | DocumentFragment,
  ) => Pick<Root, "render" | "unmount">;
  flushSync?: (commit: () => void) => void;
}

export function createReactHostAdapter(
  dependencies: ReactHostAdapterDependencies,
): ReactHostMountFunction;

export const mountReactHost: ReactHostMountFunction;
