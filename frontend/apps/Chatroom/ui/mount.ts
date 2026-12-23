import "./styles.css";
import "./dialogs.css";
import { mountCrmReactHost } from "../../../react/host/mount-crm-react-host.ts";
import { createCrmRuntime } from "../../../react/platform/crm-runtime.ts";
import type {
  AuthClientPort,
  DomainApiPort,
} from "../../../react/platform/contracts.ts";
import { ChatroomApp } from "./ChatroomApp.ts";
import type { ChatroomRealtimePort } from "./messaging-service.ts";

export interface MountChatroomOptions {
  auth: AuthClientPort;
  api: DomainApiPort;
  userId: string;
  workspaceId: string;
  realtime?: ChatroomRealtimePort;
}

export function mountChatroomReactHost(
  container: Element | DocumentFragment,
  { auth, api, userId, workspaceId, realtime }: MountChatroomOptions,
) {
  const runtime = createCrmRuntime({
    auth,
    api,
    workspace: { userId, workspaceId },
  });

  return mountCrmReactHost(container, ChatroomApp, runtime, {
    realtime,
  });
}
