import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChatroomApi } from "./protocol.ts";
import type { UnreadMention } from "./mention-contract.ts";
import { loadUnreadMentions } from "./mention-inbox-service.ts";

type MentionRows = Record<string, UnreadMention[]>;
const EMPTY: MentionRows = {};

function createQueue() {
  return {
    rows: {} as MentionRows,
    known: new Set<string>(),
    pending: new Set<string>(),
    supported: false,
    attempted: false,
    legacy: false,
    inFlight: null as string | null,
    failed: new Set<string>(),
    running: false,
    active: true,
    generation: 0,
    error: "",
  };
}

/** One scoped, serialized queue; reuse the existing Chatroom refresh triggers. */
export function useMentionInbox(
  api: ChatroomApi | null,
  workspaceId: string,
  userId: string,
) {
  const queue = useMemo(createQueue, [api, workspaceId, userId]);
  const [snapshot, setSnapshot] = useState<{
    queue: ReturnType<typeof createQueue>;
    rows: MentionRows;
    supported: boolean;
    error: string;
  } | null>(null);

  useEffect(() => {
    queue.active = true;
    return () => {
      queue.active = false;
      queue.generation++;
      queue.pending.clear();
    };
  }, [queue]);

  const refresh = useCallback(
    async (ids: string[], targets: string[] = []) => {
      if (!api || !workspaceId || !userId || !queue.active) return;
      queue.known = new Set(ids);
      const publish = () => {
        if (queue.active)
          setSnapshot({
            queue,
            rows: { ...queue.rows },
            supported: queue.supported,
            error: queue.error,
          });
      };
      for (const id of Object.keys(queue.rows))
        if (!queue.known.has(id)) delete queue.rows[id];
      for (const id of queue.pending)
        if (!queue.known.has(id)) queue.pending.delete(id);
      for (const id of queue.failed)
        if (!queue.known.has(id)) queue.failed.delete(id);
      const full = targets.includes("all");
      const invalidated = new Set(targets);

      // A missing legacy RPC is probed once, then retried only by the
      // existing full recovery refresh (not once per conversation).
      if (queue.legacy || (queue.attempted && !queue.supported && !full)) {
        publish();
        return;
      }
      for (const id of ids)
        if (
          full ||
          invalidated.has(id) ||
          (!(id in queue.rows) && queue.inFlight !== id)
        )
          queue.pending.add(id);
      if (queue.running || !queue.pending.size) {
        publish();
        return;
      }
      queue.running = true;
      const generation = queue.generation;
      const current = () => queue.active && queue.generation === generation;
      try {
        while (current() && queue.pending.size) {
          const id = queue.pending.values().next().value!;
          queue.pending.delete(id);
          queue.inFlight = id;
          queue.attempted = true;
          try {
            const rows = await loadUnreadMentions(api, workspaceId, id);
            if (!current()) return;
            if (queue.known.has(id)) queue.rows[id] = rows;
            queue.supported = true;
            queue.failed.delete(id);
          } catch (error) {
            if (!current()) return;
            if (!queue.known.has(id)) continue;
            if (!queue.supported) {
              const failure = error as { status?: number; code?: string };
              queue.legacy =
                failure?.status === 404 || failure?.code === "PGRST202";
              queue.pending.clear();
              break;
            }
            queue.failed.add(id);
          } finally {
            queue.inFlight = null;
          }
          queue.error = queue.failed.size
            ? "Mention counts could not refresh. Try reopening Chatroom."
            : "";
          publish();
        }
      } finally {
        queue.running = false;
        if (current()) publish();
      }
    },
    [api, workspaceId, userId, queue],
  );

  const scoped = snapshot?.queue === queue ? snapshot : null;
  return {
    rows: scoped?.rows ?? EMPTY,
    supported: scoped?.supported ?? false,
    error: scoped?.error ?? "",
    refresh,
  };
}
