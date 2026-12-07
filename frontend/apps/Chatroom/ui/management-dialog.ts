import {
  createElement as h,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { ChatroomContact } from "./directory-service.ts";
import type {
  ChatroomMessage,
  ChatroomParticipant,
} from "./messaging-service.ts";

export type ManagementAction = { conversationId: string } & (
  | { kind: "edit-message" | "delete-message"; message: ChatroomMessage }
  | { kind: "delete-conversation"; lastSequence: number }
  | { kind: "add-member" }
  | { kind: "remove-member"; participant: ChatroomParticipant }
);

export function ManagementDialog({
  action,
  availableContacts,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  action: ManagementAction;
  availableContacts: ChatroomContact[];
  busy: boolean;
  error: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(
    action.kind === "edit-message" ? action.message.body : "",
  );
  const dialog = useRef<HTMLElement | null>(null);
  const editing = action.kind === "edit-message";
  const adding = action.kind === "add-member";
  const needsValue = editing || adding;
  const titles = {
    "edit-message": "Edit message",
    "delete-message": "Delete message",
    "delete-conversation": "Delete conversation for me",
    "add-member": "Add group participant",
    "remove-member": "Remove group participant",
  };
  const description =
    action.kind === "delete-message"
      ? "The message will be replaced with a deleted-message notice for all participants."
      : action.kind === "delete-conversation"
        ? "This removes the conversation and clears its current history for your account only. Other participants keep their history. New messages may restore the conversation."
        : action.kind === "remove-member"
          ? `Remove ${action.participant.name} from this group? They will no longer receive or retrieve group messages.`
          : adding
            ? "New participants can see messages sent after they join."
            : "The original message position and time will be retained.";
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current
      ?.querySelector<HTMLElement>("textarea, select, button")
      ?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onCancel();
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), textarea:not(:disabled), select:not(:disabled)",
      ) ?? [],
    );
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  const valid =
    !needsValue ||
    (editing
      ? Boolean(value.trim())
      : availableContacts.some((c) => c.id === value));
  return h(
    "div",
    { className: "chatroom-group-dialog-backdrop" },
    h(
      "section",
      {
        ref: dialog,
        className: "chatroom-group-dialog chatroom-management-dialog",
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": "chatroom-management-title",
        onKeyDown: keyDown,
      },
      h(
        "header",
        { className: "chatroom-group-dialog-header" },
        h("h2", { id: "chatroom-management-title" }, titles[action.kind]),
      ),
      h(
        "form",
        {
          onSubmit: (event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            if (!busy && valid) onConfirm(value);
          },
        },
        h("p", { className: "chatroom-management-description" }, description),
        editing
          ? h("textarea", {
              className: "chatroom-group-name-input",
              rows: 4,
              maxLength: 10000,
              value,
              disabled: busy,
              "aria-label": "Edited message text",
              onChange: (event: ChangeEvent<HTMLTextAreaElement>) =>
                setValue(event.target.value),
            })
          : null,
        adding
          ? h(
              "select",
              {
                className: "chatroom-group-name-input",
                value,
                disabled: busy,
                "aria-label": "Participant to add",
                onChange: (event: ChangeEvent<HTMLSelectElement>) =>
                  setValue(event.target.value),
              },
              h("option", { value: "" }, "Select an active CRM account"),
              availableContacts.map((contact) =>
                h(
                  "option",
                  { key: contact.id, value: contact.id },
                  contact.name,
                ),
              ),
            )
          : null,
        error
          ? h("p", { className: "chatroom-inline-error", role: "alert" }, error)
          : null,
        h(
          "footer",
          { className: "chatroom-group-dialog-actions" },
          h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              disabled: busy,
              onClick: onCancel,
            },
            "Cancel",
          ),
          h(
            "button",
            {
              type: "submit",
              className: "chatroom-primary-button",
              disabled: busy || !valid,
            },
            busy
              ? "Saving…"
              : editing
                ? "Save edit"
                : adding
                  ? "Add participant"
                  : action.kind === "remove-member"
                    ? "Remove participant"
                    : "Confirm deletion",
          ),
        ),
      ),
    ),
  );
}
