import {
  createElement as h,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { BarChart3, Plus, Trash2, X } from "lucide-react";
import { ownVote, pollDraft, type PollState } from "./poll-contract.ts";

export function PollComposer({
  onCreate,
  onClose,
}: {
  onCreate: (
    clientId: string,
    question: string,
    options: string[],
  ) => Promise<void>;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<{ key: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const lastFocus = useRef<Element | null>(null);
  useEffect(() => {
    lastFocus.current = document.activeElement;
    panel.current?.querySelector("input")?.focus();
    return () => {
      if (
        lastFocus.current instanceof HTMLElement &&
        lastFocus.current.isConnected
      )
        lastFocus.current.focus();
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    setError("");
    try {
      const draft = pollDraft(question, options);
      const key = JSON.stringify(draft);
      if (pending.current?.key !== key)
        pending.current = { key, id: crypto.randomUUID() };
      inFlight.current = true;
      setBusy(true);
      await onCreate(pending.current.id, draft.question, draft.options);
      pending.current = null;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Poll not confirmed. Retry to submit safely.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !inFlight.current) {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>(
      "button:enabled,input:enabled",
    );
    const first = controls[0],
      last = controls[controls.length - 1];
    if (
      !first ||
      (event.shiftKey ? event.target === first : event.target === last)
    ) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
  function updateOption(index: number, value: string) {
    setOptions((current) =>
      current.map((option, i) => (i === index ? value : option)),
    );
  }
  return h(
    "div",
    { className: "chatroom-group-dialog-backdrop" },
    h(
      "section",
      {
        className: "chatroom-group-dialog chatroom-poll-dialog",
        ref: panel,
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": "chatroom-poll-title",
        tabIndex: -1,
        onKeyDown: handleKeys,
      },
      h(
        "header",
        { className: "chatroom-group-dialog-header" },
        h("h2", { id: "chatroom-poll-title" }, "Create a poll"),
        h(
          "button",
          {
            type: "button",
            className: "chatroom-icon-button",
            "aria-label": "Close poll composer",
            disabled: busy,
            onClick: onClose,
          },
          h(X, { size: 18, "aria-hidden": true }),
        ),
      ),
      h(
        "form",
        { onSubmit: submit },
        h(
          "label",
          {
            className: "chatroom-field-label",
            htmlFor: "chatroom-poll-question",
          },
          "Question",
        ),
        h("input", {
          id: "chatroom-poll-question",
          className: "chatroom-group-name-input",
          maxLength: 1000,
          required: true,
          value: question,
          placeholder: "Ask a question",
          disabled: busy,
          onChange: (event: ChangeEvent<HTMLInputElement>) =>
            setQuestion(event.currentTarget.value),
        }),
        h(
          "p",
          { className: "chatroom-poll-help" },
          "Add at least two different options. Each member can choose one answer.",
        ),
        options.map((option, index) =>
          h(
            "div",
            { key: index, className: "chatroom-poll-option-input" },
            h(
              "label",
              {
                className: "chatroom-field-label",
                htmlFor: "chatroom-poll-option-" + index,
              },
              "Option " + (index + 1),
            ),
            h(
              "div",
              { className: "chatroom-poll-input-row" },
              h("input", {
                id: "chatroom-poll-option-" + index,
                className: "chatroom-group-name-input",
                required: true,
                maxLength: 240,
                value: option,
                placeholder: "Add an option",
                disabled: busy,
                onChange: (event: ChangeEvent<HTMLInputElement>) =>
                  updateOption(index, event.currentTarget.value),
              }),
              options.length > 2
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "chatroom-icon-button",
                      "aria-label": "Remove option " + (index + 1),
                      disabled: busy,
                      onClick: () =>
                        setOptions((current) =>
                          current.filter((_, i) => i !== index),
                        ),
                    },
                    h(Trash2, { size: 16, "aria-hidden": true }),
                  )
                : null,
            ),
          ),
        ),
        h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            disabled: busy || options.length >= 10,
            onClick: () => setOptions((current) => [...current, ""]),
          },
          h(Plus, { size: 16, "aria-hidden": true }),
          "Add option",
        ),
        error
          ? h("p", { className: "chatroom-inline-error", role: "alert" }, error)
          : null,
        h(
          "div",
          { className: "chatroom-group-dialog-actions" },
          h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              disabled: busy,
              onClick: onClose,
            },
            "Cancel",
          ),
          h(
            "button",
            {
              type: "submit",
              className: "chatroom-primary-button",
              disabled: busy,
            },
            busy ? "Creating poll…" : "Create poll",
          ),
        ),
      ),
    ),
  );
}

export function PollCard({
  messageId,
  state,
  userId,
  onVote,
}: {
  messageId: string;
  state: PollState;
  userId: string;
  onVote: (desired: number, expected: number | null) => Promise<void>;
}) {
  const own = ownVote(state, userId);
  const [draft, setDraft] = useState<number | null>(own);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  useEffect(() => {
    setDraft(own);
  }, [own]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft === null || draft === own || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await onVote(draft, own);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Vote not confirmed. Please retry.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return h(
    "section",
    { className: "chatroom-poll-card", "aria-label": "Group poll" },
    h(
      "div",
      { className: "chatroom-poll-heading" },
      h(BarChart3, { size: 16, "aria-hidden": true }),
      "Poll",
    ),
    h(
      "form",
      { onSubmit: submit },
      h(
        "fieldset",
        { disabled: busy },
        h("legend", { className: "chatroom-field-label" }, "Select an answer"),
        state.options.map((option, index) => {
          const choice = index + 1;
          const votes = state.votes.filter((vote) => vote.choice === choice);
          return h(
            "label",
            { className: "chatroom-poll-choice", key: choice },
            h("input", {
              type: "radio",
              name: "chatroom-poll-" + messageId,
              checked: draft === choice,
              onChange: () => {
                setDraft(choice);
                setError("");
              },
              value: choice,
            }),
            h(
              "span",
              { className: "chatroom-poll-choice-copy" },
              h(
                "span",
                { className: "chatroom-poll-choice-title" },
                h("span", null, option),
                h("strong", null, votes.length),
              ),
              h("progress", {
                value: votes.length,
                max: Math.max(1, state.votes.length),
                "aria-label":
                  votes.length + " of " + state.votes.length + " votes",
              }),
            ),
          );
        }),
      ),
      h(
        "button",
        {
          className: "chatroom-primary-button",
          type: "submit",
          disabled: busy || draft === null || draft === own,
        },
        busy ? "Submitting…" : own === null ? "Vote" : "Change vote",
      ),
      error
        ? h("p", { className: "chatroom-inline-error", role: "alert" }, error)
        : null,
    ),
    h(
      "details",
      { className: "chatroom-poll-voters" },
      h("summary", null, "View votes (" + state.votes.length + ")"),
      state.votes.length
        ? h(
            "ul",
            null,
            state.options.map((option, index) => {
              const votes = state.votes.filter(
                (vote) => vote.choice === index + 1,
              );
              return h(
                "li",
                { key: index },
                h("strong", null, option),
                h(
                  "span",
                  null,
                  votes.length
                    ? votes.map((vote) => vote.name).join(", ")
                    : "No votes",
                ),
              );
            }),
          )
        : h("p", null, "No votes yet."),
    ),
  );
}
