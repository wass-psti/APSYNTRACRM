import { createElement as h } from "react";
import { Reply, X } from "lucide-react";
import type { ChatroomMessage } from "./messaging-service.ts";
import type { ChatroomReply } from "./reply-contract.ts";

function clipBody(value: string) {
  const points = Array.from(value);
  return points.slice(0, 240).join("") + (points.length > 240 ? "…" : "");
}

export function ReplyQuote({
  reply,
  onJump,
}: {
  reply: ChatroomReply;
  onJump: (reply: Exclude<ChatroomReply, { status: "unavailable" }>) => void;
}) {
  if (reply.status === "unavailable") {
    return h(
      "div",
      { className: "chatroom-reply-quote" },
      "Original message unavailable",
    );
  }
  const available = reply.status === "available";
  return h(
    "button",
    {
      type: "button",
      className: "chatroom-reply-quote",
      "aria-label": "Go to original message",
      onClick: () => onJump(reply),
    },
    h(
      "strong",
      null,
      available ? reply.senderName : "Original message deleted",
    ),
    available
      ? h("span", null, reply.body + (reply.truncated ? "…" : ""))
      : null,
  );
}

export function ReplyDraft({
  source,
  disabled,
  onCancel,
}: {
  source: ChatroomMessage | null;
  disabled: boolean;
  onCancel: () => void;
}) {
  const visible = source && !source.deletedAt;
  return h(
    "div",
    {
      className: "chatroom-reply-draft",
      "aria-label": "Reply draft",
      role: "group",
    },
    h(Reply, { size: 20, "aria-hidden": true }),
    h(
      "div",
      { className: "chatroom-reply-draft-copy" },
      h(
        "strong",
        null,
        visible
          ? "Replying to " + source.senderName
          : "Original message unavailable",
      ),
      visible ? h("span", null, clipBody(source.body)) : null,
    ),
    h(
      "button",
      {
        type: "button",
        className: "chatroom-icon-button",
        "aria-label": "Cancel reply",
        title: "Cancel reply",
        disabled,
        onClick: onCancel,
      },
      h(X, { size: 18, "aria-hidden": true }),
    ),
  );
}
