import type { ChatroomApi } from "./protocol.ts";
import {
  markChatroomDelivered,
  markChatroomRead,
} from "./messaging-service.ts";

export const CHATROOM_WAKE_COOLDOWN_MS = 3000;

/** A visibility/focus/online cluster represents one foreground transition.
 * Keep the established periodic fallback and allow immediate recovery after
 * a genuinely hidden or offline session, without adding another timer. */
export function createChatroomForegroundGate({
  refresh,
  visible,
  online,
  now = Date.now,
}: {
  refresh: () => void;
  visible: () => boolean;
  online: () => boolean;
  now?: () => number;
}) {
  let lastRun = -Infinity;
  return {
    pause() {
      lastRun = -Infinity;
    },
    wake() {
      if (!visible() || !online()) return false;
      const time = now();
      if (time >= lastRun && time - lastRun < CHATROOM_WAKE_COOLDOWN_MS)
        return false;
      lastRun = time;
      refresh();
      return true;
    },
  };
}

interface ReceiptScope {
  api: ChatroomApi;
  workspaceId: string;
  userId: string;
  conversationId: string;
  generation: number;
  sequence: number;
  visible: () => boolean;
  isCurrent: () => boolean;
}
interface ConfirmedReceipt {
  key: string;
  api: ChatroomApi;
  delivered: number;
  read: number;
  pending: Promise<boolean> | null;
}

/** Retain only genuine, signed receipt acknowledgements within the current
 * selected thread generation. The backend's read operation advances both
 * delivered and read watermarks. Never issue duplicate receipt calls for an
 * unchanged, already confirmed sequence; failures remain retryable. */
export function createChatroomReceiptCoordinator() {
  let active: ConfirmedReceipt | null = null;
  return {
    async acknowledge(request: ReceiptScope): Promise<boolean> {
      const {
        api,
        workspaceId,
        userId,
        conversationId,
        generation,
        sequence,
        visible,
        isCurrent,
      } = request;
      if (!isCurrent() || !Number.isSafeInteger(sequence) || sequence <= 0)
        return false;
      const key = [userId, workspaceId, conversationId, generation].join("|");
      if (!active || active.key !== key || active.api !== api)
        active = { key, api, delivered: 0, read: 0, pending: null };
      const scope = active;
      const valid = () => active === scope && isCurrent();

      // Several reloads can finish together. Share the current receipt call,
      // then see whether a newer sequence still needs acknowledgement.
      while (scope.pending) {
        await scope.pending;
        if (!valid()) return false;
      }
      if (!valid()) return false;
      const wantsRead = visible();
      if ((wantsRead ? scope.read : scope.delivered) >= sequence) return false;

      const send = async () => {
        if (wantsRead) {
          try {
            const confirmed = await markChatroomRead(
              api,
              workspaceId,
              conversationId,
              sequence,
            );
            scope.read = Math.max(scope.read, confirmed);
            scope.delivered = Math.max(scope.delivered, confirmed);
            return true;
          } catch {
            // A failed read confirmation must not prevent delivered status.
            // A later ordinary visible read retries the unconfirmed read.
          }
        }
        if (!valid() || scope.delivered >= sequence) return false;
        try {
          const confirmed = await markChatroomDelivered(
            api,
            workspaceId,
            conversationId,
            sequence,
          );
          scope.delivered = Math.max(scope.delivered, confirmed);
          return true;
        } catch {
          return false;
        }
      };
      const pending = send();
      scope.pending = pending;
      try {
        return await pending;
      } finally {
        if (scope.pending === pending) scope.pending = null;
      }
    },
  };
}
