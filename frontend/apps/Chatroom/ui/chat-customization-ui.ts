import {
  createElement as h,
  useEffect,
  useState,
  type ChangeEvent,
  useRef,
} from "react";
import { Palette, SmilePlus, UserRoundPen } from "lucide-react";
import { REACTIONS, type ReactionKind } from "./reaction-contract.ts";
import {
  THEMES,
  swapShortcut,
  type Customization,
  type Action,
} from "./chat-customization.ts";
import type { ChatroomParticipant } from "./messaging-service.ts";
export function CustomizationPanel({
  value,
  participants,
  busy,
  error,
  save,
}: {
  value: Customization;
  participants: ChatroomParticipant[];
  busy: boolean;
  error: string;
  save: (action: Action) => Promise<void>;
}) {
  const [target, setTarget] = useState(participants[0]?.id || "");
  const current = value.nicknames[target] || "";
  const [draft, setDraft] = useState(current);
  useEffect(() => {
    if (!participants.some((p) => p.id === target))
      setTarget(participants[0]?.id || "");
  }, [participants, target]);
  const previous = useRef({ target, current });
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [peerChanged, setPeerChanged] = useState(false);
  useEffect(() => {
    const old = previous.current;
    previous.current = { target, current };
    if (
      old.target !== target ||
      draftRef.current === old.current ||
      draftRef.current === current
    ) {
      setDraft(current);
      setPeerChanged(false);
    } else if (old.current !== current) setPeerChanged(true);
  }, [target, current]);
  return h(
    "section",
    {
      className: "chatroom-customization",
      "aria-label": "Customize conversation",
    },
    h(
      "h4",
      null,
      h(Palette, { size: 16, "aria-hidden": true }),
      "Customize conversation",
    ),
    h(
      "p",
      { className: "chatroom-custom-note" },
      "Theme, quick emoji and nicknames are shared in this chat.",
    ),
    h(
      "div",
      { className: "chatroom-custom-section" },
      h("span", { className: "chatroom-custom-label" }, "Theme"),
      h(
        "div",
        {
          className: "chatroom-theme-grid",
          role: "group",
          "aria-label": "Conversation theme",
        },
        ...THEMES.map((theme) =>
          h(
            "button",
            {
              key: theme.key,
              type: "button",
              "aria-label": "Theme " + theme.label,
              "data-customization-theme": theme.key,
              "aria-disabled": busy || value.theme === theme.key,
              "aria-pressed": value.theme === theme.key,
              onClick: () => {
                if (!busy && value.theme !== theme.key)
                  void save({ action: "theme", value: theme.key });
              },
            },
            h("span", {
              className: "chatroom-theme-swatch",
              "data-theme-swatch": theme.key,
              "aria-hidden": true,
            }),
            theme.label,
          ),
        ),
      ),
    ),
    h(
      "div",
      { className: "chatroom-custom-section" },
      h(
        "span",
        { className: "chatroom-custom-label" },
        h(SmilePlus, { size: 15, "aria-hidden": true }),
        "Quick emoji",
      ),
      h(
        "div",
        {
          className: "chatroom-custom-emojis",
          role: "group",
          "aria-label": "Conversation quick emoji",
        },
        ...REACTIONS.map((r) =>
          h(
            "button",
            {
              key: r.kind,
              type: "button",
              title: r.label,
              "aria-label": "Quick emoji " + r.label,
              "aria-pressed": value.quickEmoji === r.kind,
              "aria-disabled": busy || value.quickEmoji === r.kind,
              onClick: () => {
                if (!busy && value.quickEmoji !== r.kind)
                  void save({ action: "emoji", value: r.kind });
              },
            },
            r.emoji,
          ),
        ),
      ),
    ),
    h(
      "div",
      { className: "chatroom-custom-section" },
      h(
        "span",
        { className: "chatroom-custom-label" },
        h(UserRoundPen, { size: 15, "aria-hidden": true }),
        "Nicknames",
      ),
      h(
        "label",
        null,
        "Participant",
        h(
          "select",
          {
            value: target,
            disabled: busy,
            "aria-label": "Nickname participant",
            onChange: (e: ChangeEvent<HTMLSelectElement>) =>
              setTarget(e.currentTarget.value),
          },
          ...participants.map((p) =>
            h(
              "option",
              { key: p.id, value: p.id },
              p.name + " · " + p.id.slice(-8),
            ),
          ),
        ),
      ),
      h(
        "label",
        null,
        "Nickname",
        h("input", {
          value: draft,
          maxLength: 80,
          disabled: busy || !target,
          "aria-label": "Conversation nickname",
          placeholder: "Use canonical name",
          onChange: (e: ChangeEvent<HTMLInputElement>) =>
            setDraft(e.currentTarget.value),
        }),
      ),
      h(
        "div",
        { className: "chatroom-custom-actions" },
        h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            disabled: busy || !target || draft.trim() === current,
            onClick: () =>
              void save({
                action: "nickname",
                value: { id: target, nickname: draft.trim() },
              }),
          },
          "Save nickname",
        ),
        h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            disabled: busy || !target || !current,
            onClick: () =>
              void save({
                action: "nickname",
                value: { id: target, nickname: "" },
              }),
          },
          "Remove nickname",
        ),
      ),
      peerChanged
        ? h(
            "p",
            { role: "status", className: "chatroom-custom-note" },
            "Nickname changed in this chat. Current: " +
              (current || "canonical name") +
              ". Your draft is retained.",
          )
        : null,
      h(
        "p",
        { className: "chatroom-custom-note" },
        "Names, accounts and mentions still use verified CRM identities.",
      ),
    ),
    h(
      "div",
      { className: "chatroom-custom-section" },
      h(
        "span",
        { className: "chatroom-custom-label" },
        "My reaction shortcuts",
      ),
      h(
        "p",
        { className: "chatroom-custom-note" },
        "Only you see your six preferred reactions.",
      ),
      h(
        "div",
        { className: "chatroom-shortcut-grid" },
        ...value.shortcuts.map((kind, index) =>
          h(
            "label",
            { key: index },
            "Slot " + (index + 1),
            h(
              "select",
              {
                "aria-label": "Reaction slot " + (index + 1),
                value: kind,
                disabled: busy,
                onChange: (e: ChangeEvent<HTMLSelectElement>) =>
                  void save({
                    action: "shortcuts",
                    value: swapShortcut(
                      value.shortcuts,
                      index,
                      e.currentTarget.value as ReactionKind,
                    ),
                  }),
              },
              ...REACTIONS.map((r) =>
                h(
                  "option",
                  { key: r.kind, value: r.kind },
                  r.emoji + " " + r.label,
                ),
              ),
            ),
          ),
        ),
      ),
    ),
    error
      ? h("p", { role: "alert", className: "chatroom-inline-error" }, error)
      : null,
  );
}
