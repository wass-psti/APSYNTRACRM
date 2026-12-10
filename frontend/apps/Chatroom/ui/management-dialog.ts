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
import { MentionComposer } from "./mention-composer.ts";
import type { MentionOccurrence } from "./mention-contract.ts";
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
  batchAddSupported,
  participants,
  userId,
  mentionsEnabled,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  action: ManagementAction;
  availableContacts: ChatroomContact[];
  batchAddSupported: boolean;
  participants: ChatroomParticipant[];
  userId: string;
  mentionsEnabled: boolean;
  busy: boolean;
  error: string;
  onConfirm: (
    value: string,
    participantIds: string[],
    mentions?: MentionOccurrence[],
  ) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(
    action.kind === "edit-message" ? action.message.body : "",
  );
  const [mentions, setMentions] = useState<MentionOccurrence[]>(
    action.kind === "edit-message" ? (action.message.mentions ?? []) : [],
  );
  const mentionEditing =
    action.kind === "edit-message" &&
    (mentionsEnabled || action.message.mentions !== undefined);
  const dialog = useRef<HTMLElement | null>(null);
  const editing = action.kind === "edit-message";
  const adding = action.kind === "add-member";
  const needsValue = editing || adding;
  const batch = adding && batchAddSupported;
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selected = selectedIds.filter((id) =>
    availableContacts.some((contact) => contact.id === id),
  );
  const normalized = query.trim().toLocaleLowerCase();
  const visible = availableContacts.filter((contact) =>
    [
      contact.name,
      contact.departmentName,
      contact.position,
      contact.company,
      contact.employeeId,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase()
      .includes(normalized),
  );
  function toggle(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }
  const titles = {
    "edit-message": "Edit message",
    "delete-message": "Delete message",
    "delete-conversation": "Delete conversation for me",
    "add-member": batch ? "Add group participants" : "Add group participant",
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
      ?.querySelector<HTMLElement>("textarea, input, select, button")
      ?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onCancel();
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled):not([tabindex="-1"]), textarea:not(:disabled), input:not(:disabled), select:not(:disabled)",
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
  const valid = batch
    ? selected.length > 0
    : !needsValue ||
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
            if (!busy && valid)
              onConfirm(value, selected, mentionEditing ? mentions : undefined);
          },
        },
        h("p", { className: "chatroom-management-description" }, description),
        editing
          ? h(MentionComposer, {
              value,
              mentions,
              participants,
              userId,
              enabled: mentionEditing,
              disabled: busy,
              rows: 4,
              ariaLabel: "Edited message text",
              inputClassName: "chatroom-group-name-input",
              submitOnEnter: false,
              onChange: (body, ranges) => {
                setValue(body);
                setMentions(ranges);
              },
              onSend: () => {
                if (!busy && valid)
                  onConfirm(value, selected, mentionEditing ? mentions : undefined);
              },
            })
          : null,
        batch
          ? h(
              "div",
              { className: "chatroom-batch-picker" },
              h("input", {
                type: "search",
                className: "chatroom-group-name-input",
                value: query,
                disabled: busy,
                "aria-label": "Search participants",
                placeholder: "Search by name or department",
                onChange: (event: ChangeEvent<HTMLInputElement>) =>
                  setQuery(event.target.value),
              }),
              h(
                "div",
                { className: "chatroom-group-selection-heading" },
                h("span", { role: "status" }, selected.length + " selected"),
                h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    disabled:
                      busy ||
                      !visible.length ||
                      visible.every((contact) => selected.includes(contact.id)),
                    onClick: () =>
                      setSelectedIds((current) => [
                        ...new Set([
                          ...current,
                          ...visible.map((contact) => contact.id),
                        ]),
                      ]),
                  },
                  "Select visible",
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    disabled: busy || !selected.length,
                    onClick: () => setSelectedIds([]),
                  },
                  "Clear selection",
                ),
              ),
              h(
                "div",
                {
                  className: "chatroom-group-contact-list",
                  role: "group",
                  "aria-label": "Available participants",
                },
                visible.length
                  ? visible.map((contact) =>
                      h(
                        "label",
                        {
                          key: contact.id,
                          className: "chatroom-group-contact-option",
                        },
                        h("input", {
                          type: "checkbox",
                          checked: selected.includes(contact.id),
                          disabled: busy,
                          onChange: () => toggle(contact.id),
                        }),
                        h(
                          "span",
                          null,
                          h("strong", null, contact.name),
                          h(
                            "small",
                            null,
                            [
                              contact.departmentName,
                              contact.position,
                              contact.company,
                              contact.employeeId,
                            ]
                              .filter(Boolean)
                              .join(" · "),
                          ),
                        ),
                      ),
                    )
                  : h(
                      "p",
                      { className: "chatroom-management-description" },
                      "No eligible participants match your search.",
                    ),
              ),
            )
          : adding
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
                  ? batch
                    ? "Add " +
                      selected.length +
                      (selected.length === 1 ? " participant" : " participants")
                    : "Add participant"
                  : action.kind === "remove-member"
                    ? "Remove participant"
                    : "Confirm deletion",
          ),
        ),
      ),
    ),
  );
}
