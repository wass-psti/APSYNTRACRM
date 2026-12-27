import { createElement as h, useEffect, useRef, useState } from "react";
import { SmilePlus, Plus, Minus } from "lucide-react";
import {
  ownReaction,
  REACTIONS,
  type ReactionKind,
  type ReactionState,
} from "./reaction-contract.ts";

export function ReactionControls({
  state,
  userId,
  onChange,
  shortcuts,
}: {
  state: ReactionState;
  userId: string;
  shortcuts?: ReactionKind[];
  onChange: (
    desired: ReactionKind | null,
    expected: ReactionKind | null,
  ) => Promise<void>;
}) {
  const [panel, setPanel] = useState<"picker" | "people" | null>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (panel !== "picker") setMore(false);
  }, [panel]);
  const picks = shortcuts
    ? more
      ? REACTIONS
      : shortcuts.map((kind) => REACTIONS.find((r) => r.kind === kind)!)
    : REACTIONS.slice(0, 6);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const own = ownReaction(state, userId);
  useEffect(() => {
    if (!panel) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPanel(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [panel]);
  useEffect(() => {
    const bubble = root.current?.closest(".chatroom-message-bubble");
    if (!bubble) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let startX = 0,
      startY = 0;
    const cancel = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const down = (event: Event) => {
      const pointer = event as PointerEvent;
      if (
        pointer.pointerType !== "touch" ||
        !(pointer.target as Element)?.closest(".chatroom-message-text")
      )
        return;
      cancel();
      startX = pointer.clientX;
      startY = pointer.clientY;
      timer = setTimeout(() => {
        setPanel("picker");
        timer = null;
      }, 500);
    };
    const move = (event: Event) => {
      const pointer = event as PointerEvent;
      if (Math.hypot(pointer.clientX - startX, pointer.clientY - startY) > 10)
        cancel();
    };
    bubble.addEventListener("pointerdown", down);
    bubble.addEventListener("pointermove", move);
    for (const event of ["pointerup", "pointercancel", "pointerleave"])
      bubble.addEventListener(event, cancel);
    return () => {
      cancel();
      bubble.removeEventListener("pointerdown", down);
      bubble.removeEventListener("pointermove", move);
      for (const event of ["pointerup", "pointercancel", "pointerleave"])
        bubble.removeEventListener(event, cancel);
    };
  }, []);
  async function choose(kind: ReactionKind) {
    if (busyRef.current) return;
    setError("");
    busyRef.current = true;
    setBusy(true);
    try {
      await onChange(own === kind ? null : kind, own);
      setPanel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save reaction.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return h(
    "div",
    {
      className: "chatroom-reactions",
      ref: root,
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key === "Escape" && panel) {
          event.stopPropagation();
          setPanel(null);
          trigger.current?.focus();
        }
      },
    },
    h(
      "div",
      { className: "chatroom-reaction-anchors" },
      h(
        "button",
        {
          ref: trigger,
          type: "button",
          className: "chatroom-reaction-trigger",
          "aria-label": "React to message",
          "aria-expanded": panel === "picker",
          title: "React to message",
          onClick: () => setPanel(panel === "picker" ? null : "picker"),
        },
        h(SmilePlus, { size: 16, "aria-hidden": true }),
      ),
      state.entries.length
        ? h(
            "button",
            {
              type: "button",
              className:
                "chatroom-reaction-badge" + (own ? " is-own-reaction" : ""),
              "aria-label":
                "View " + state.entries.length + " message reactions",
              "aria-expanded": panel === "people",
              onClick: () => setPanel(panel === "people" ? null : "people"),
            },
            ...REACTIONS.filter(({ kind }) =>
              state.entries.some((entry) => entry.reaction === kind),
            ).map(({ kind, emoji }) =>
              h("span", { key: kind, "aria-hidden": true }, emoji),
            ),
            h("span", null, state.entries.length),
          )
        : null,
    ),
    panel === "picker"
      ? h(
          "div",
          {
            className: "chatroom-reaction-tray",
            role: "group",
            "aria-label": "Choose reaction",
          },
          ...picks.map(({ kind, emoji, label }) =>
            h(
              "button",
              {
                type: "button",
                key: kind,
                disabled: busy,
                "aria-label": label,
                "aria-pressed": own === kind,
                title: own === kind ? "Remove " + label : label,
                onClick: () => void choose(kind),
              },
              emoji,
            ),
          ),
          shortcuts
            ? h(
                "button",
                {
                  type: "button",
                  "aria-label": more ? "Fewer reactions" : "More reactions",
                  title: more ? "Fewer reactions" : "More reactions",
                  onClick: () => setMore((v) => !v),
                },
                h(more ? Minus : Plus, { size: 16, "aria-hidden": true }),
              )
            : null,
        )
      : null,
    panel === "people"
      ? h(
          "div",
          {
            className: "chatroom-reaction-people",
            role: "group",
            "aria-label": "People who reacted",
          },
          ...state.entries.map((entry) =>
            h(
              "div",
              { key: entry.userId },
              h(
                "span",
                { "aria-hidden": true },
                REACTIONS.find((r) => r.kind === entry.reaction)?.emoji,
              ),
              h("span", null, entry.userId === userId ? "You" : entry.name),
            ),
          ),
        )
      : null,
    error
      ? h(
          "span",
          { role: "alert", className: "chatroom-reaction-error" },
          error,
        )
      : null,
  );
}
