import type { AuthClient } from "../../session.js";
import type { DomainApi } from "../../data.js";

/**
 * These aliases deliberately use the existing CRM service types as their
 * source of truth. React applications receive the real shared instances.
 */
export type AuthClientPort = AuthClient;
export type DomainApiPort = DomainApi;

export interface WorkspaceContext {
  userId: string;
  workspaceId: string;
}

export interface CrmRuntime {
  auth: AuthClientPort;
  api: DomainApiPort;
  workspace: WorkspaceContext;
}

export interface CreateCrmRuntimeOptions {
  auth: AuthClientPort;
  api: DomainApiPort;
  workspace: WorkspaceContext;
}
