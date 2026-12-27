import { createElement as h, useEffect, useRef, useState } from "react";
import { Pin, PinOff, Search, X } from "lucide-react";
import {
  listPins,
  searchMessages,
  setPin,
  type DiscoveryMessage,
} from "./message-discovery.ts";
import {
  loadChatroomMessages,
  type ChatroomMessage,
} from "./messaging-service.ts";
import type { ChatroomApi } from "./protocol.ts";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import { MediaContent } from "./media-ui.ts";

export function DiscoveryPanel({
  api,
  auth,
  subscribeMessageChanges,
  workspace,
  conversation,
  mode,
  revision,
  close,
}: {
  api: ChatroomApi;
  auth: AuthClientPort | null;
  subscribeMessageChanges: (listener: (sequence: number) => void) => () => void;
  workspace: string;
  conversation: string;
  mode: "pins" | "search";
  revision: number;
  close: () => void;
}) {
  const [rows, setRows] = useState<DiscoveryMessage[]>([]);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<ChatroomMessage[]>([]);
  const [target, setTarget] = useState<string | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);
  const [messageRevision, setMessageRevision] = useState(0);
  const knownPins = useRef(new Set<number>());
  const pinListLoading = useRef(false);
  const changesDuringList = useRef(new Set<number>());
  const changesOverflow = useRef(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingContext = useRef<DiscoveryMessage | null>(null);
  const historyRef = useRef<ChatroomMessage[]>([]);
  historyRef.current = history;
  function queuePinRefresh() {
    if (refreshTimer.current !== null) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      setMessageRevision((value) => value + 1);
    }, 50);
  }
  useEffect(() => {
    const unsubscribe = subscribeMessageChanges((sequence) => {
      const opening = pendingContext.current;
      const affectsOpening =
        !!opening &&
        sequence <= opening.sequence + 10 &&
        sequence >= opening.sequence - 39;
      if (
        affectsOpening ||
        historyRef.current.some((message) => message.sequence === sequence)
      ) {
        // Drop stale context immediately; an in-flight original read must not restore it.
        if (affectsOpening) {
          pendingContext.current = null;
          generation.current++;
          pending.current = false;
          setBusy(false);
        }
        setTarget(null);
        setHistory([]);
      }
      if (mode !== "pins") return;
      if (pinListLoading.current) {
        if (changesDuringList.current.size < 256)
          changesDuringList.current.add(sequence);
        else changesOverflow.current = true;
      }
      // Ordinary incoming messages never match a tracked pin.
      if (knownPins.current.has(sequence)) {
        setRows((current) =>
          current.filter((row) => row.sequence !== sequence),
        );
        queuePinRefresh();
      }
    });
    return () => {
      unsubscribe();
      if (refreshTimer.current !== null) clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
      changesDuringList.current.clear();
      changesOverflow.current = false;
    };
  }, [mode, subscribeMessageChanges]);
  const run = async <T>(load: () => Promise<T>, apply: (value: T) => void) => {
    const n = ++generation.current;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const value = await load();
      if (n === generation.current) apply(value);
    } catch (reason) {
      if (n === generation.current)
        setError(
          reason instanceof Error ? reason.message : "Unable to load messages.",
        );
    } finally {
      if (n === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  function applyPins(next: DiscoveryMessage[]) {
    knownPins.current = new Set(next.map((row) => row.sequence));
    const changed = changesDuringList.current;
    const overflow = changesOverflow.current;
    changesDuringList.current = new Set();
    changesOverflow.current = false;
    setRows(overflow ? [] : next.filter((row) => !changed.has(row.sequence)));
    if (overflow || next.some((row) => changed.has(row.sequence)))
      queuePinRefresh();
  }
  useEffect(() => {
    if (mode === "pins") {
      pinListLoading.current = true;
      changesDuringList.current.clear();
      changesOverflow.current = false;
      const request = run(
        () => listPins(api, workspace, conversation),
        applyPins,
      );
      const expected = generation.current;
      void request.finally(() => {
        if (generation.current === expected) pinListLoading.current = false;
      });
    }
    return () => {
      generation.current++;
      pending.current = false;
      pinListLoading.current = false;
      pendingContext.current = null;
    };
  }, [
    api,
    workspace,
    conversation,
    mode,
    mode === "pins" ? revision : 0,
    messageRevision,
  ]);
  useEffect(() => {
    if (target)
      document
        .getElementById("chatroom-discovery-" + target)
        ?.scrollIntoView({ block: "nearest" });
  }, [target, history]);
  function search(append = false) {
    if (pending.current) return;
    const term = append ? submitted : query.trim();
    if (!append) {
      setRows([]);
      setMore(false);
      setSubmitted(term);
    }
    void run(
      () =>
        searchMessages(
          api,
          workspace,
          conversation,
          term,
          append ? (rows.at(-1)?.sequence ?? null) : null,
        ),
      (page) => {
        setRows((old) =>
          append ? [...old.slice(-90), ...page.messages] : page.messages,
        );
        setMore(page.hasMore);
      },
    );
  }
  function open(row: DiscoveryMessage) {
    if (pending.current) return;
    pendingContext.current = row;
    void run(
      () =>
        loadChatroomMessages(
          api,
          workspace,
          conversation,
          row.sequence + 11,
          40,
        ),
      (page) => {
        if (
          !page.messages.some(
            (message) => message.id === row.id && !message.deletedAt,
          )
        )
          throw new Error("Message is no longer available.");
        setHistory(page.messages);
        setTarget(row.id);
      },
    ).finally(() => {
      if (pendingContext.current === row) pendingContext.current = null;
    });
  }
  function unpin(id: string) {
    if (pending.current) return;
    void run(async () => {
      await setPin(api, workspace, conversation, id, false);
      return listPins(api, workspace, conversation);
    }, applyPins);
  }
  return h(
    "section",
    {
      className: "chatroom-discovery",
      "aria-label": mode === "pins" ? "Pinned messages" : "Search conversation",
    },
    h(
      "div",
      { className: "chatroom-discovery-heading" },
      h(mode === "pins" ? Pin : Search, { size: 18, "aria-hidden": true }),
      h(
        "strong",
        null,
        mode === "pins" ? "Pinned messages" : "Search conversation",
      ),
      h(
        "button",
        {
          type: "button",
          className: "chatroom-icon-button",
          "aria-label": "Close message discovery",
          onClick: close,
        },
        h(X, { size: 18, "aria-hidden": true }),
      ),
    ),
    mode === "search"
      ? h(
          "form",
          {
            className: "chatroom-find",
            onSubmit: (event: React.FormEvent) => {
              event.preventDefault();
              search();
            },
          },
          h("input", {
            type: "search",
            autoFocus: true,
            required: true,
            minLength: 3,
            maxLength: 120,
            value: query,
            placeholder: "Search messages",
            "aria-label": "Search conversation messages",
            onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
              setQuery(e.target.value),
          }),
          h(
            "button",
            {
              type: "submit",
              className: "chatroom-secondary-button",
              disabled: busy,
            },
            "Search",
          ),
        )
      : null,
    error
      ? h("p", { role: "alert", className: "chatroom-inline-error" }, error)
      : null,
    busy ? h("p", { role: "status" }, "Loading…") : null,
    !rows.length && !busy && !error && (mode === "pins" || submitted)
      ? h(
          "p",
          { role: "status" },
          mode === "pins" ? "No pinned messages." : "No matching messages.",
        )
      : null,
    h(
      "ul",
      { className: "chatroom-discovery-list" },
      ...rows.map((row) =>
        h(
          "li",
          { key: row.id },
          h(
            "button",
            {
              type: "button",
              className: "chatroom-discovery-result",
              disabled: busy,
              onClick: () => open(row),
              "aria-label": "Go to message from " + row.senderName,
            },
            h("strong", null, row.senderName),
            h(
              "span",
              null,
              row.isPoll && !row.body.startsWith("Poll: ")
                ? "Poll · " + row.body
                : row.body,
            ),
            h("small", null, new Date(row.createdAt).toLocaleString()),
          ),
          mode === "pins"
            ? h(
                "button",
                {
                  type: "button",
                  className: "chatroom-icon-button",
                  disabled: busy,
                  "aria-label": "Unpin message",
                  onClick: () => unpin(row.id),
                },
                h(PinOff, { size: 18, "aria-hidden": true }),
              )
            : null,
        ),
      ),
    ),
    more
      ? h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            disabled: busy,
            onClick: () => search(true),
          },
          "More results",
        )
      : null,
    target
      ? h(
          "section",
          {
            className: "chatroom-discovery-history",
            "aria-label": "Original message context",
          },
          h(
            "div",
            { className: "chatroom-discovery-heading" },
            h("strong", null, "Original message context"),
            h(
              "button",
              {
                type: "button",
                className: "chatroom-secondary-button",
                onClick: () => {
                  setTarget(null);
                  setHistory([]);
                },
              },
              "Back to results",
            ),
          ),
          ...history.map((message) =>
            h(
              "article",
              {
                key: message.id,
                id: "chatroom-discovery-" + message.id,
                "data-search-match": message.id === target ? "true" : undefined,
                className: "chatroom-discovery-result",
              },
              h("strong", null, message.senderName),
              h("p", null, message.body),
              message.media && !message.deletedAt
                ? message.id === target && auth
                  ? h(MediaContent, {
                      key: message.media.objectPath,
                      media: message.media,
                      auth,
                      workspaceId: workspace,
                      conversationId: conversation,
                      senderId: message.senderId,
                    })
                  : h("small", null, message.media.name)
                : null,
              h("small", null, new Date(message.createdAt).toLocaleString()),
            ),
          ),
        )
      : null,
  );
}
