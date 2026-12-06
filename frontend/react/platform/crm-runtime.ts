import {
  createContext,
  createElement,
  useContext,
  type ReactNode,
} from "react";
import type {
  CreateCrmRuntimeOptions,
  CrmRuntime,
  WorkspaceContext,
} from "./contracts.ts";

const CrmRuntimeContext = createContext<CrmRuntime | null>(null);

/**
 * Build a lightweight view of the existing CRM services.
 * No clients, sessions, subscriptions, or network requests are created here.
 */
export function createCrmRuntime({
  auth,
  api,
  workspace,
}: CreateCrmRuntimeOptions): CrmRuntime {
  return { auth, api, workspace };
}

export interface CrmRuntimeProviderProps {
  runtime: CrmRuntime;
  children?: ReactNode;
}

export function CrmRuntimeProvider({
  runtime,
  children,
}: CrmRuntimeProviderProps) {
  return createElement(
    CrmRuntimeContext.Provider,
    { value: runtime },
    children,
  );
}

/**
 * Return the runtime when a component is hosted by APSYNTRA CRM.
 * Standalone React components can use this hook without requiring a provider.
 */
export function useOptionalCrmRuntime(): CrmRuntime | null {
  return useContext(CrmRuntimeContext);
}

/**
 * Read the CRM runtime and explain the missing host when used outside it.
 */
export function useCrmRuntime(): CrmRuntime {
  const runtime = useOptionalCrmRuntime();
  if (runtime === null) {
    throw new Error(
      "useCrmRuntime must be used inside a CrmRuntimeProvider.",
    );
  }
  return runtime;
}

export function useCrmAuth() {
  return useCrmRuntime().auth;
}

export function useCrmApi() {
  return useCrmRuntime().api;
}

export function useCrmWorkspace(): WorkspaceContext {
  return useCrmRuntime().workspace;
}
