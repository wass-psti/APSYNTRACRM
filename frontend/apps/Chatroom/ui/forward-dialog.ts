import { Check, Forward, Search, X } from "lucide-react";
import {
  createElement as h,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ChangeEvent,
} from "react";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import type { ChatroomApi } from "./protocol.ts";
import type { ChatroomContact } from "./directory-service.ts";
import type {
  ChatroomConversation,
  ChatroomMessage,
} from "./messaging-service.ts";
import {
  buildForwardTargets,
  discardForwardAttempt,
  forwardChatroomMessage,
  makeForwardMediaReader,
  type ForwardAttempt,
} from "./forwarding-service.ts";

export function ForwardDialog({
  source,
  sourceConversationId,
  api,
  auth,
  workspaceId,
  userId,
  conversations,
  contacts,
  onSent,
  onComplete,
  onClose,
}: {
  source: ChatroomMessage;
  sourceConversationId: string;
  api: ChatroomApi;
  auth: AuthClientPort;
  workspaceId: string;
  userId: string;
  conversations: ChatroomConversation[];
  contacts: ChatroomContact[];
  onSent: (destinationId: string, message: ChatroomMessage) => void;
  onComplete: () => void;
  onClose: () => void;
}) {
  // Freeze the signed choices while a batch is being sent; live list updates
  // must not change selected recipient identities or retry tokens.
  const [targets] = useState(() =>
    buildForwardTargets(conversations, contacts, userId),
  );
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sent, setSent] = useState<string[]>([]);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState("");
  const running = useRef(false);
  const mounted = useRef(true);
  const dialog = useRef<HTMLElement>(null);
  const attempts = useRef(new Map<string, ForwardAttempt>());
  const reader = useMemo(
    () =>
      makeForwardMediaReader(auth, workspaceId, sourceConversationId, source),
    [auth, workspaceId, sourceConversationId, source],
  );
  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized
      ? targets.filter((target) =>
          [target.name, target.detail]
            .join(" ")
            .toLocaleLowerCase()
            .includes(normalized),
        )
      : targets;
  }, [targets, query]);
  const selectedSet = new Set(selected);
  const sentSet = new Set(sent);
  const pending = selected.filter((key) => !sentSet.has(key));
  useEffect(() => {
    mounted.current = true;
    const previous = document.activeElement;
    dialog.current?.querySelector<HTMLInputElement>("input")?.focus();
    return () => {
      mounted.current = false;
      for (const attempt of attempts.current.values())
        void discardForwardAttempt(auth, workspaceId, userId, attempt);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, [auth, workspaceId, userId]);
  function toggle(key: string) {
    if (running.current || sentSet.has(key)) return;
    setSelected((list) =>
      list.includes(key)
        ? list.filter((value) => value !== key)
        : [...list, key],
    );
  }
  async function send() {
    if (running.current || !pending.length) return;
    running.current = true;
    setBusy(true);
    let changed = false;
    try {
      for (const key of pending) {
        if (!mounted.current) break;
        const target = targets.find((t) => t.key === key);
        if (!target) continue;
        let attempt = attempts.current.get(key);
        if (!attempt) {
          attempt = { clientId: crypto.randomUUID() };
          attempts.current.set(key, attempt);
        }
        setCurrent(target.name);
        try {
          const result = await forwardChatroomMessage(
            api,
            auth,
            workspaceId,
            userId,
            sourceConversationId,
            source,
            target,
            attempt,
            reader,
          );
          changed = true;
          if (mounted.current) {
            setSent((list) => (list.includes(key) ? list : [...list, key]));
            setFailed((old) => {
              const next = { ...old };
              delete next[key];
              return next;
            });
            onSent(result.destinationId, result.message);
          }
        } catch (error) {
          if (mounted.current)
            setFailed((old) => ({
              ...old,
              [key]:
                error instanceof Error
                  ? error.message
                  : "Unable to forward message.",
            }));
        }
      }
    } finally {
      running.current = false;
      if (changed && mounted.current) onComplete();
      if (mounted.current) {
        setBusy(false);
        setCurrent("");
      } else
        for (const attempt of attempts.current.values())
          void discardForwardAttempt(auth, workspaceId, userId, attempt);
    }
  }
  function keyboard(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (!running.current) onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const items = event.currentTarget.querySelectorAll<HTMLElement>(
      "button:enabled,input:enabled",
    );
    const first = items[0],
      last = items[items.length - 1];
    if (!first) {
      event.preventDefault();
      event.currentTarget.focus();
      return;
    }
    if (event.shiftKey ? event.target === first : event.target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }
  return h(
    "div",
    { className: "chatroom-group-dialog-backdrop chatroom-forward-backdrop", role: "presentation" },
    h(
      "section",
      {
        ref: dialog,
        tabIndex: -1,
        className: "chatroom-group-dialog chatroom-forward-dialog",
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": "chatroom-forward-title",
        onKeyDown: keyboard,
      },
      h(
        "header",
        { className: "chatroom-group-dialog-header" },
        h(
          "h2",
          { id: "chatroom-forward-title" },
          h(Forward, { size: 19, "aria-hidden": true }),
          " Forward message",
        ),
        h(
          "button",
          {
            type: "button",
            className: "chatroom-icon-button",
            disabled: busy,
            onClick: onClose,
            "aria-label": "Close forward dialog",
          },
          h(X, { size: 20, "aria-hidden": true }),
        ),
      ),
      h(
        "div",
        { className: "chatroom-forward-preview" },
        h("strong", null, "Message"),
        h(
          "p",
          null,
          Array.from(source.body).slice(0, 160).join("") +
            (Array.from(source.body).length > 160 ? "…" : ""),
        ),
        source.media ? h("small", null, source.media.name) : null,
      ),
      h(
        "label",
        { className: "chatroom-forward-search" },
        h(Search, { size: 16, "aria-hidden": true }),
        h("input", {
          className: "chatroom-group-name-input",
          type: "search",
          value: query,
          disabled: busy,
          "aria-label": "Search people and groups",
          placeholder: "Search people and groups",
          onChange: (e: ChangeEvent<HTMLInputElement>) =>
            setQuery(e.target.value),
        }),
      ),
      h(
        "div",
        { className: "chatroom-group-selection-heading" },
        h("strong", null, "Recipients"),
        h("small", null, selected.length + " selected"),
      ),
      h(
        "div",
        {
          className: "chatroom-group-contact-list chatroom-forward-recipients",
          role: "group",
          "aria-label": "Forward recipients",
        },
        visible.length
          ? visible.map((target) =>
              h(
                "label",
                {
                  className: "chatroom-group-contact-option",
                  key: target.key,
                  "data-forward-target": target.key,
                },
                h("input", {
                  type: "checkbox",
                  checked: selectedSet.has(target.key),
                  disabled: busy || sentSet.has(target.key),
                  onChange: () => toggle(target.key),
                  "aria-label": target.name + " · " + target.detail,
                }),
                h(
                  "span",
                  { className: "chatroom-forward-target" },
                  h("strong", null, target.name),
                  h("small", null, target.detail),
                  failed[target.key]
                    ? h(
                        "small",
                        { className: "chatroom-forward-failed", role: "alert" },
                        failed[target.key],
                      )
                    : null,
                ),
                sentSet.has(target.key)
                  ? h(
                      "span",
                      { className: "chatroom-forward-sent" },
                      h(Check, { size: 16, "aria-hidden": true }),
                      "Sent",
                    )
                  : null,
              ),
            )
          : h(
              "p",
              { className: "chatroom-forward-empty" },
              "No matching people or groups.",
            ),
      ),
      h(
        "p",
        { role: "status", className: "chatroom-forward-status" },
        busy
          ? "Forwarding to " + current + "…"
          : sent.length
            ? "Forwarded to " +
              sent.length +
              " chat" +
              (sent.length === 1 ? "" : "s") +
              "."
            : "Choose one or more destinations.",
      ),
      h(
        "footer",
        { className: "chatroom-group-dialog-actions" },
        h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            disabled: busy,
            onClick: onClose,
          },
          sent.length ? "Done" : "Cancel",
        ),
        h(
          "button",
          {
            type: "button",
            className: "chatroom-primary-button",
            disabled: busy || !pending.length,
            onClick: () => void send(),
          },
          busy
            ? "Forwarding…"
            : Object.keys(failed).length
              ? "Retry selected"
              : "Forward" + (pending.length ? " (" + pending.length + ")" : ""),
        ),
      ),
    ),
  );
}
