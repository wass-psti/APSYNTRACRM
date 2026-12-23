import {
  createElement as h,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent,
  type SyntheticEvent,
} from "react";
import {
  mentionCodePointOffset,
  type MentionOccurrence,
} from "./mention-contract.ts";
import {
  findMentionQuery,
  insertMention,
  mentionCandidates,
  reconcileMentionDraft,
  type MentionCandidate,
} from "./mention-draft.ts";

export function MentionComposer({
  value,
  mentions,
  participants,
  userId,
  enabled,
  disabled,
  onChange,
  onSend,
  rows = 1,
  ariaLabel = "Message text",
  inputClassName = "chatroom-composer-input",
  submitOnEnter = true,
}: {
  value: string;
  mentions: MentionOccurrence[];
  participants: MentionCandidate[];
  userId: string;
  enabled: boolean;
  disabled: boolean;
  onChange: (value: string, mentions: MentionOccurrence[]) => void;
  onSend: () => void;
  rows?: number;
  ariaLabel?: string;
  inputClassName?: string;
  submitOnEnter?: boolean;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const listId = useId();
  const [caret, setCaret] = useState({ start: 0, end: 0 });
  const [focused, setFocused] = useState(false);
  const [composing, setComposing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const candidateQuery =
    enabled && !disabled && focused && !composing && !dismissed
      ? findMentionQuery(value, caret.start, caret.end)
      : null;
  const query =
    candidateQuery &&
    !mentions.some((range) => {
      const start = mentionCodePointOffset(value, candidateQuery.start);
      return start >= range.start && start < range.start + range.length;
    })
      ? candidateQuery
      : null;
  const candidates = query
    ? mentionCandidates(participants, userId, query.text)
    : [];
  const selected = Math.min(active, Math.max(0, candidates.length - 1));
  const open = candidates.length > 0;

  useEffect(() => {
    if (open)
      document
        .getElementById(listId + "-" + selected)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, listId, selected]);

  useLayoutEffect(() => {
    const next = pendingCaret.current;
    if (next === null) return;
    pendingCaret.current = null;
    input.current?.focus();
    input.current?.setSelectionRange(next, next);
  }, [value, mentions]);

  function select(person: MentionCandidate) {
    if (!query) return;
    const next = insertMention(value, mentions, query, person);
    if (next.body.length > 10000) return;
    pendingCaret.current = next.caret;
    onChange(next.body, next.ranges);
    setDismissed(true);
    setCaret({ start: next.caret, end: next.caret });
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || composing) return;
    if (open && !event.shiftKey) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((selected + step + candidates.length) % candidates.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        select(candidates[selected]);
        return;
      }
    }
    if (event.key === "Escape" && query) {
      event.preventDefault();
      setDismissed(true);
      return;
    }
    if (submitOnEnter && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  }

  return h(
    "div",
    { className: "chatroom-mention-composer" },
    open
      ? h(
          "div",
          {
            className: "chatroom-mention-suggestions",
            id: listId,
            role: "listbox",
            "aria-label": "Mention a participant",
          },
          candidates.map((person, index) =>
            h(
              "button",
              {
                key: person.id,
                id: listId + "-" + index,
                type: "button",
                role: "option",
                "aria-selected": selected === index,
                tabIndex: -1,
                onPointerDown: (event: PointerEvent<HTMLButtonElement>) =>
                  event.preventDefault(),
                onClick: () => select(person),
              },
              person.name,
              candidates.filter((other) => other.name === person.name).length >
                1
                ? h("small", null, " · " + person.id.slice(-8))
                : null,
            ),
          ),
        )
      : null,
    h("textarea", {
      ref: input,
      className: inputClassName,
      value,
      onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
        const next = event.target.value;
        const end = event.target.selectionEnd;
        onChange(next, reconcileMentionDraft(value, next, mentions, end));
        setCaret({ start: event.target.selectionStart, end });
        setActive(0);
        setDismissed(false);
      },
      onSelect: (event: SyntheticEvent<HTMLTextAreaElement>) => {
        const { selectionStart, selectionEnd } = event.currentTarget;
        setCaret({ start: selectionStart, end: selectionEnd });
      },
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: () => setComposing(false),
      onKeyDown: keyDown,
      placeholder: "Write a message…",
      rows,
      maxLength: 10000,
      disabled,
      "aria-label": ariaLabel,
      ...(enabled
        ? {
            "aria-autocomplete": "list" as const,
            "aria-controls": open ? listId : undefined,
            "aria-activedescendant": open
              ? listId + "-" + selected
              : undefined,
          }
        : {}),
    }),
  );
}
