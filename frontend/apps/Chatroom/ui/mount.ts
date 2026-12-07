import "./styles.css";
import { mountCrmReactHost } from "../../../react/host/mount-crm-react-host.ts";
import { createCrmRuntime } from "../../../react/platform/crm-runtime.ts";
import type {
  AuthClientPort,
  DomainApiPort,
} from "../../../react/platform/contracts.ts";
import { ChatroomApp } from "./ChatroomApp.ts";

export interface MountChatroomOptions {
  auth: AuthClientPort;
  api: DomainApiPort;
  userId: string;
  workspaceId: string;
}

export function mountChatroomReactHost(
  container: Element | DocumentFragment,
  { auth, api, userId, workspaceId }: MountChatroomOptions,
) {
  const runtime = createCrmRuntime({
    auth,
    api,
    workspace: { userId, workspaceId },
  });

  return mountCrmReactHost(container, ChatroomApp, runtime, {
    previewMode: false,
  });
}
