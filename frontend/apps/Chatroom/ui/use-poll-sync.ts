import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { ChatroomApi } from "./protocol.ts";
import type { ChatroomMessage } from "./messaging-service.ts";
import {
  applyPollUpdates,
  readChatroomPolls,
  setChatroomVote,
  type PollUpdate,
} from "./poll-service.ts";

interface Queue {
  conversationId: string;
  generation: number;
  sequences: Set<number>;
  timer: ReturnType<typeof setTimeout> | null;
  reading: boolean;
  latest: Map<string, PollUpdate>;
}

/** One coalesced signed projection for poll hints, independent of receipts. */
export function usePollSync(
  api: ChatroomApi | undefined | null,
  workspaceId: string,
  userId: string,
  selected: { current: string | null },
  generation: { current: number },
  messages: ChatroomMessage[],
  historyLoading: boolean,
  setMessages: Dispatch<SetStateAction<ChatroomMessage[]>>,
) {
  const queue = useRef<Queue | null>(null);
  const loaded = useRef(messages);
  loaded.current = messages;
  const loading = useRef(historyLoading);
  loading.current = historyLoading;

  useEffect(
    () => () => {
      if (queue.current?.timer) clearTimeout(queue.current.timer);
      queue.current = null;
    },
    [api, workspaceId, userId],
  );

  const enqueue = useCallback(
    (conversationId: string, sequence: number) => {
      if (
        !api ||
        selected.current !== conversationId ||
        !Number.isSafeInteger(sequence) ||
        sequence <= 0 ||
        (!loading.current &&
          !loaded.current.some(
            (m) => m.sequence === sequence && m.poll && !m.deletedAt,
          ))
      )
        return;
      if (
        queue.current?.conversationId !== conversationId ||
        queue.current.generation !== generation.current
      ) {
        if (queue.current?.timer) clearTimeout(queue.current.timer);
        queue.current = {
          conversationId,
          generation: generation.current,
          sequences: new Set(),
          timer: null,
          reading: false,
          latest: new Map(),
        };
      }
      const work = queue.current;
      const valid = () =>
        queue.current === work &&
        selected.current === conversationId &&
        generation.current === work.generation;
      work.sequences.add(sequence);
      const schedule = () => {
        if (!valid() || work.timer || work.reading || !work.sequences.size)
          return;
        work.timer = setTimeout(async () => {
          work.timer = null;
          if (!valid()) return;
          const batch = [...work.sequences].slice(0, 200);
          for (const seq of batch) work.sequences.delete(seq);
          work.reading = true;
          try {
            const updates = await readChatroomPolls(
              api,
              workspaceId,
              conversationId,
              batch,
            );
            if (valid()) {
              // A signed delta can finish before a concurrently loading page.
              // Keep a bounded versioned cache to reconcile that page as well.
              for (const update of updates) {
                const old = work.latest.get(update.messageId);
                if (!old || old.poll.version < update.poll.version) {
                  work.latest.delete(update.messageId);
                  work.latest.set(update.messageId, update);
                }
              }
              while (work.latest.size > 200) {
                const first = work.latest.keys().next().value;
                if (!first) break;
                work.latest.delete(first);
              }
              setMessages((current) => applyPollUpdates(current, updates));
            }
          } catch {
            // Ordinary signed reconnect/focus refresh is the bounded recovery.
            // No retry storm or additional polling is introduced.
          } finally {
            work.reading = false;
            schedule();
          }
        }, 100);
      };
      schedule();
    },
    [api, workspaceId, userId, selected, generation, setMessages],
  );

  const change = useCallback(
    async (
      conversationId: string,
      message: ChatroomMessage,
      desired: number,
      expected: number | null,
    ) => {
      if (
        !api ||
        selected.current !== conversationId ||
        desired === expected ||
        !message.poll ||
        message.deletedAt
      )
        return;
      const started = generation.current;
      try {
        const updated = await setChatroomVote(
          api,
          workspaceId,
          conversationId,
          message.id,
          userId,
          desired,
          expected,
        );
        if (
          selected.current === conversationId &&
          generation.current === started
        )
          setMessages((current) => applyPollUpdates(current, [updated]));
      } catch (error) {
        enqueue(conversationId, message.sequence);
        throw error;
      }
    },
    [api, workspaceId, userId, selected, generation, setMessages, enqueue],
  );

  const reconcile = useCallback(
    (incoming: ChatroomMessage[]) => {
      const work = queue.current;
      return work &&
        work.conversationId === selected.current &&
        work.generation === generation.current
        ? applyPollUpdates(incoming, [...work.latest.values()])
        : incoming;
    },
    [selected, generation],
  );
  return { enqueue, change, reconcile };
}
