import {
  createElement as h,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Camera, Pencil, RotateCcw } from "lucide-react";
import { sameBytes } from "./media-service.ts";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import type { ChatroomApi } from "./protocol.ts";
import type {
  GroupIdentity,
  GroupIdentityResult,
} from "./group-identity-contract.ts";
import {
  validateGroupAvatar,
  validGroupTitle,
} from "./group-identity-contract.ts";
import {
  discardPendingGroupAvatar,
  saveGroupIdentity,
  type GroupIdentityAction,
} from "./group-identity-service.ts";

export function GroupIdentityPanel({
  api,
  auth,
  workspace,
  conversation,
  title,
  identity,
  previewError,
  previewUrl,
  onRetryPreview,
  onSaved,
  onConflict,
}: {
  api: ChatroomApi;
  auth: AuthClientPort;
  workspace: string;
  conversation: string;
  title: string;
  identity: GroupIdentity;
  previewError: boolean;
  previewUrl: string;
  onRetryPreview: () => void;
  onSaved: (result: GroupIdentityResult) => void;
  onConflict: () => void;
}) {
  const actor = auth.userId;
  const [draftTitle, setDraftTitle] = useState(title);
  const [expectedVersion, setExpectedVersion] = useState(identity.version);
  const [baseTitle, setBaseTitle] = useState(title);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef(true);
  const busyRef = useRef(false);
  const pending = useRef<{ clientId: string; attempted: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dirty = draftTitle !== baseTitle || file !== null;
  const stale = dirty && expectedVersion !== identity.version;
  function discardPending() {
    const item = pending.current;
    pending.current = null;
    if (item?.attempted && auth.userId === actor && auth.isSignedIn)
      void discardPendingGroupAvatar(
        auth,
        workspace,
        conversation,
        item.clientId,
      ).catch(() => {});
  }
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (!busyRef.current) discardPending();
    };
  }, [auth, actor, workspace, conversation]);
  useEffect(() => {
    if (!dirty && !busyRef.current) {
      setBaseTitle(title);
      setDraftTitle(title);
      setExpectedVersion(identity.version);
    }
  }, [title, identity.version, dirty]);
  function reset() {
    discardPending();
    setDraftTitle(title);
    setBaseTitle(title);
    setExpectedVersion(identity.version);
    setFile(null);
    if (input.current) input.current.value = "";
    setError("");
    setNotice("");
  }
  async function apply(action: GroupIdentityAction) {
    if (busyRef.current || stale || auth.userId !== actor) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (
        action.kind === "avatar" &&
        previewUrl &&
        identity.avatar?.contentType === action.file.type &&
        identity.avatar.sizeBytes === action.file.size
      ) {
        const current = await fetch(previewUrl)
          .then((response) => response.blob())
          .catch(() => null);
        if (current && (await sameBytes(current, action.file))) {
          discardPending();
          if (active.current) {
            setFile(null);
            if (input.current) input.current.value = "";
            setNotice("Photo is already current.");
          }
          return;
        }
      }
      if (action.kind === "avatar" && pending.current)
        pending.current.attempted = true;
      const result = await saveGroupIdentity(
        api,
        auth,
        workspace,
        conversation,
        expectedVersion,
        action,
      );
      if (action.kind === "avatar") pending.current = null;
      onSaved(result);
      if (active.current) {
        setExpectedVersion(result.identity.version);
        setBaseTitle(result.title);
        setDraftTitle(result.title);
        setFile(null);
        if (input.current) input.current.value = "";
        setNotice(
          result.changed ? "Group identity updated." : "No changes needed.",
        );
      }
    } catch (cause) {
      if (active.current) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not update group identity.",
        );
        onConflict();
      } else discardPending();
    } finally {
      busyRef.current = false;
      if (active.current) setBusy(false);
    }
  }
  function rename(event: FormEvent) {
    event.preventDefault();
    try {
      const next = validGroupTitle(draftTitle);
      if (next !== title) void apply({ kind: "rename", title: next });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invalid name.");
    }
  }
  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    discardPending();
    setFile(null);
    setError("");
    setNotice("");
    const next = event.currentTarget.files?.[0];
    if (!next) return;
    try {
      validateGroupAvatar(next);
      pending.current = { clientId: crypto.randomUUID(), attempted: false };
      setFile(next);
    } catch (cause) {
      event.currentTarget.value = "";
      setError(cause instanceof Error ? cause.message : "Invalid image.");
    }
  }
  return h(
    "section",
    { className: "chatroom-group-identity", "aria-label": "Group identity" },
    h("h4", null, "Group identity"),
    h(
      "form",
      { onSubmit: rename },
      h(
        "label",
        null,
        "Group name",
        h("input", {
          value: draftTitle,
          maxLength: 160,
          disabled: busy || !!file,
          onChange: (event: ChangeEvent<HTMLInputElement>) =>
            setDraftTitle(event.target.value),
        }),
      ),
      h(
        "button",
        {
          type: "submit",
          className: "chatroom-secondary-button",
          disabled: busy || stale || !!file || draftTitle.trim() === title,
        },
        h(Pencil, { size: 16, "aria-hidden": true }),
        "Save name",
      ),
    ),
    h(
      "div",
      { className: "chatroom-group-photo-controls" },
      h(
        "label",
        null,
        "Group profile photo",
        h("input", {
          ref: input,
          type: "file",
          accept: "image/jpeg,image/png,image/webp,image/gif,image/avif",
          disabled: busy || draftTitle !== baseTitle,
          onChange: chooseFile,
        }),
      ),
      h("small", null, "Choose an image up to 5 MiB."),
      file
        ? h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              disabled: busy || stale,
              onClick: () => {
                if (pending.current)
                  void apply({
                    kind: "avatar",
                    file,
                    clientId: pending.current.clientId,
                  });
              },
            },
            h(Camera, { size: 16, "aria-hidden": true }),
            "Save photo",
          )
        : null,
      identity.avatar && !dirty
        ? h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              disabled: busy,
              onClick: () => void apply({ kind: "remove-avatar" }),
            },
            h(RotateCcw, { size: 16, "aria-hidden": true }),
            "Remove photo",
          )
        : null,
      previewError
        ? h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              onClick: onRetryPreview,
            },
            "Retry photo preview",
          )
        : null,
    ),
    stale
      ? h(
          "div",
          { role: "alert" },
          "Group identity changed in another session. Latest name: ",
          title,
          h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              disabled: busy,
              onClick: () => {
                setExpectedVersion(identity.version);
                setBaseTitle(title);
                setError("");
              },
            },
            "Review and use latest version",
          ),
        )
      : null,
    dirty
      ? h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            disabled: busy,
            onClick: reset,
          },
          "Discard identity draft",
        )
      : null,
    error ? h("p", { role: "alert" }, error) : null,
    notice ? h("p", { role: "status" }, notice) : null,
  );
}
