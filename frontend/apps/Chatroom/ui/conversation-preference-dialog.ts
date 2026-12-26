import { BellOff, Bell, Mail, MailOpen, X } from "lucide-react";
import { createElement as h, useEffect, useRef } from "react";
import {
  isConversationMuted,
  MUTE_DURATIONS,
  type ConversationPreferenceAction,
  type ConversationPreferences,
} from "./conversation-preferences.ts";

export function ConversationPreferenceDialog({
  name,
  preferences,
  busy,
  error,
  onChange,
  onClose,
}: {
  name: string;
  preferences: ConversationPreferences;
  busy: boolean;
  error: string;
  onChange: (action: ConversationPreferenceAction) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, []);
  const muted = isConversationMuted(preferences.muteUntil);
  return h(
    "dialog",
    {
      ref,
      className: "chatroom-preference-dialog",
      "aria-labelledby": "chatroom-pref-title",
      onCancel: (event: import("react").SyntheticEvent<HTMLDialogElement>) => {
        event.preventDefault();
        if (!busy) onClose();
      },
    },
    h(
      "header",
      null,
      h(
        "div",
        null,
        h("h2", { id: "chatroom-pref-title" }, "Conversation options"),
        h("p", null, name),
      ),
      h(
        "button",
        {
          type: "button",
          className: "chatroom-preference-close",
          "aria-label": "Close conversation options",
          disabled: busy,
          onClick: onClose,
        },
        h(X, { size: 20 }),
      ),
    ),
    h(
      "section",
      { "aria-label": "Mute notifications" },
      h("h3", null, h(BellOff, { size: 18 }), " Notifications"),
      h(
        "p",
        null,
        muted
          ? "Alerts are muted. Messages and unread counts remain available."
          : "Mute alerts from this conversation for your account only.",
      ),
      muted &&
        h(
          "button",
          {
            type: "button",
            disabled: busy,
            onClick: () => onChange({ kind: "mute", minutes: 0 }),
          },
          h(Bell, { size: 18 }),
          "Unmute notifications",
        ),
      ...MUTE_DURATIONS.map((option) =>
        h(
          "button",
          {
            key: option.minutes,
            type: "button",
            disabled: busy,
            onClick: () => onChange({ kind: "mute", minutes: option.minutes }),
          },
          h(BellOff, { size: 17 }),
          option.label,
        ),
      ),
    ),
    h(
      "section",
      { "aria-label": "Unread reminder" },
      h("h3", null, h(Mail, { size: 18 }), " Unread reminder"),
      h(
        "p",
        null,
        "Mark this chat for yourself without changing existing read receipts.",
      ),
      h(
        "button",
        {
          type: "button",
          disabled: busy,
          onClick: () =>
            onChange({ kind: "unread", unread: !preferences.manualUnread }),
        },
        h(preferences.manualUnread ? MailOpen : Mail, { size: 18 }),
        preferences.manualUnread ? "Clear unread reminder" : "Mark as unread",
      ),
    ),
    error && h("p", { role: "alert" }, error),
  );
}
