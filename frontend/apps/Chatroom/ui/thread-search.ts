import {
  createElement as h,
  useMemo,
  useState,
  useEffect,
  useRef,
  type KeyboardEvent,
} from "react";
import { ChevronUp, ChevronDown, X } from "lucide-react";
import type { ChatroomMessage } from "./messaging-service.ts";

export function ThreadSearch({
  messages,
  close,
}: {
  messages: ChatroomMessage[];
  close: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState(0);
  const term = query.trim().toLocaleLowerCase();
  const matches = useMemo(
    () =>
      term
        ? messages
            .filter(
              (message) =>
                !message.deletedAt &&
                message.body.toLocaleLowerCase().includes(term),
            )
            .reverse()
        : [],
    [messages, term],
  );
  const index = Math.min(position, Math.max(0, matches.length - 1));
  const id = matches[index]?.id;
  useEffect(() => {
    input.current?.focus();
  }, []);
  useEffect(() => {
    if (!id) return;
    const row = document.getElementById("chatroom-message-" + id);
    if (!row) return;
    row.dataset.searchMatch = "true";
    row.scrollIntoView({ block: "nearest" });
    return () => {
      delete row.dataset.searchMatch;
    };
  }, [id]);
  function move(step: number) {
    if (matches.length)
      setPosition((index + step + matches.length) % matches.length);
  }
  return h(
    "div",
    {
      className: "chatroom-find tw:flex tw:items-center tw:gap-1",
      role: "search",
      onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      },
    },
    h("input", {
      type: "search",
      ref: input,
      "aria-label": "Search loaded messages",
      placeholder: "Find in loaded messages",
      value: query,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setQuery(event.target.value);
        setPosition(0);
      },
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
          event.preventDefault();
          move(event.shiftKey ? -1 : 1);
        }
      },
    }),
    h(
      "span",
      { role: "status" },
      term
        ? matches.length
          ? index + 1 + " / " + matches.length
          : "No matches"
        : "",
    ),
    ...(
      [
        ["Older match", ChevronUp, 1],
        ["Newer match", ChevronDown, -1],
        ["Close message search", X, 0],
      ] as const
    ).map(([label, Icon, step]) =>
      h(
        "button",
        {
          type: "button",
          key: label,
          "aria-label": label,
          title: label,
          className: "chatroom-icon-button",
          disabled: !!step && !matches.length,
          onClick: () => (step ? move(step) : close()),
        },
        h(Icon, { size: 16, "aria-hidden": true }),
      ),
    ),
  );
}
