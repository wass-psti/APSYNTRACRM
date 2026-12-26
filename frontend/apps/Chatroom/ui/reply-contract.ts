import { count, flag, record, text, uuid } from "./protocol.ts";

export type ChatroomReply =
  | { status: "unavailable" }
  | { status: "deleted"; messageId: string; sequence: number }
  | {
      status: "available";
      messageId: string;
      sequence: number;
      senderName: string;
      body: string;
      truncated: boolean;
    };

export function parseChatroomReply(
  value: unknown,
  messageId: string,
  messageSequence: number,
): ChatroomReply | null {
  if (value === null) return null;
  const row = record(value);
  if (row.status === "unavailable") return { status: "unavailable" };
  if (row.status !== "available" && row.status !== "deleted")
    throw new Error("Invalid Chatroom reply status.");
  const sourceId = uuid(row.messageId);
  const sequence = count(row.sequence);
  if (sourceId === messageId || !sequence || sequence >= messageSequence)
    throw new Error("Invalid Chatroom reply source.");
  if (row.status === "deleted")
    return { status: "deleted", messageId: sourceId, sequence };
  const body = row.body;
  if (typeof body !== "string" || !body.length || Array.from(body).length > 240)
    throw new Error("Invalid Chatroom quote length.");
  return {
    status: "available",
    messageId: sourceId,
    sequence,
    senderName: text(row.senderName),
    body,
    truncated: flag(row.truncated),
  };
}
