import { createElement as h, type ReactNode } from "react";
import type { MentionOccurrence } from "./mention-contract.ts";

export function mentionMessageText(
  body: string,
  mentions: MentionOccurrence[] = [],
): ReactNode {
  if (!mentions.length) return body;
  const chars = Array.from(body);
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const mention of mentions) {
    parts.push(chars.slice(offset, mention.start).join(""));
    offset = mention.start + mention.length;
    parts.push(
      h(
        "span",
        { className: "chatroom-mentioned-name", key: mention.start },
        chars.slice(mention.start, offset).join(""),
      ),
    );
  }
  parts.push(chars.slice(offset).join(""));
  return parts;
}
