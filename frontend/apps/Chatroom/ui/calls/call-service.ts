import { count, flag, items, record, scope, text, timestamp, uuid, type ChatroomApi } from "../protocol.ts";

const statuses = ["ringing", "accepted", "connected", "declined", "cancelled", "missed", "failed", "ended"] as const;
export type CallStatus = typeof statuses[number];
export type CallAction = "accept" | "decline" | "cancel" | "connect" | "end" | "fail" | "expire" | "keepalive";
export type VoiceDescription = {kind: "offer" | "answer"; sdp: string};

export interface CallRecord {
  id: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  callerEndpoint: string;
  calleeEndpoint: string | null;
  status: CallStatus;
  createdAt: string;
  acceptedAt: string | null;
  connectedAt: string | null;
  endedAt: string | null;
  expiresAt: string;
  endReason: string | null;
  durationSeconds: number;
}

export function isActiveCall(call: CallRecord) {
  return ["ringing", "accepted", "connected"].includes(call.status);
}

export function parseVoiceDescription(value: unknown): VoiceDescription {
  const row = record(value);
  const kind = row.kind;
  const sdp = text(row.sdp);
  if ((kind !== "offer" && kind !== "answer") || new TextEncoder().encode(sdp).length > 65536 ||
      !sdp.startsWith("v=0") || !sdp.includes("\nm=audio ") || /\nm=(video|application) /.test(sdp) ||
      !sdp.includes("a=candidate:")) throw new Error("Invalid voice negotiation description.");
  return {kind, sdp};
}

export function parseCall(value: unknown, userId: string): CallRecord {
  const row = record(value);
  const status = row.status as CallStatus;
  if (!statuses.includes(status)) throw new Error("Invalid call state.");
  const nullableDate = (v: unknown) => v == null ? null : timestamp(v);
  const call = {
    id: uuid(row.id), conversationId: uuid(row.conversationId),
    callerId: uuid(row.callerId), calleeId: uuid(row.calleeId),
    callerEndpoint: uuid(row.callerEndpoint), calleeEndpoint: row.calleeEndpoint == null ? null : uuid(row.calleeEndpoint),
    status, createdAt: timestamp(row.createdAt), acceptedAt: nullableDate(row.acceptedAt),
    connectedAt: nullableDate(row.connectedAt), endedAt: nullableDate(row.endedAt),
    expiresAt: timestamp(row.expiresAt), endReason: row.endReason == null ? null : text(row.endReason),
    durationSeconds: count(row.durationSeconds),
  };
  if (call.callerId === call.calleeId || ![call.callerId, call.calleeId].includes(userId) ||
      isActiveCall(call) === Boolean(call.endedAt) ||
      (["accepted", "connected"].includes(status) && (!call.acceptedAt || !call.calleeEndpoint)) ||
      (status === "connected" && !call.connectedAt))
    throw new Error("Inconsistent or foreign call record.");
  return call;
}

export class CallService {
  private api: ChatroomApi;
  readonly workspaceId: string;
  readonly userId: string;
  readonly endpointId: string;

  constructor(api: ChatroomApi, workspaceId: string, userId: string, endpointId: string) {
    this.api = api;
    this.workspaceId = uuid(workspaceId);
    this.userId = uuid(userId);
    this.endpointId = uuid(endpointId);
  }

  private async request(name: string, args: Record<string, unknown> = {}) {
    return scope(await this.api.rpc(name, {...args, p_workspace_id: this.workspaceId}), this.workspaceId);
  }

  async active() {
    const result = await this.request("chatroom_call_active_v1");
    return result.call === null ? null : parseCall(result.call, this.userId);
  }

  async start(conversationId: string, requestId: string) {
    const result = await this.request("chatroom_call_start_v1", {
      p_conversation_id: uuid(conversationId), p_request_id: uuid(requestId), p_endpoint_id: this.endpointId,
    });
    const call = parseCall(result.call, this.userId);
    if (call.conversationId !== conversationId || call.callerId !== this.userId || call.callerEndpoint !== this.endpointId)
      throw new Error("Call initiation did not match its request.");
    return call;
  }

  async get(callId: string) {
    const result = await this.request("chatroom_call_get_v1", {p_call_id: uuid(callId)});
    return this.match(result.call, callId);
  }

  async action(callId: string, action: CallAction) {
    const result = await this.request("chatroom_call_action_v1", {
      p_call_id: uuid(callId), p_endpoint_id: this.endpointId, p_action: action,
    });
    return this.match(result.call, callId);
  }

  async list(cursor: {createdAt: string; id: string} | null = null, limit = 50) {
    const result = await this.request("chatroom_call_list_v1", {
      p_before: cursor ? timestamp(cursor.createdAt) : null, p_before_id: cursor ? uuid(cursor.id) : null,
      p_limit: Math.max(1, Math.min(100, count(limit))),
    });
    const calls = items(result.calls).map(value => parseCall(value, this.userId));
    if (new Set(calls.map(call => call.id)).size !== calls.length) throw new Error("Duplicate call history.");
    return {calls, hasMore: flag(result.hasMore)};
  }

  async signal(callId: string, description: VoiceDescription) {
    const {kind, sdp} = parseVoiceDescription(description);
    const result = await this.request("chatroom_call_signal_v1", {
      p_call_id: uuid(callId), p_endpoint_id: this.endpointId, p_kind: kind, p_sdp: sdp,
    });
    if (result.callId !== callId || result.stored !== true) throw new Error("Call signal not confirmed.");
  }

  async signals(callId: string) {
    const result = await this.request("chatroom_call_signals_v1", {p_call_id: uuid(callId), p_endpoint_id: this.endpointId});
    if (result.callId !== callId) throw new Error("Foreign call signal.");
    const signals = items(result.signals).map(parseVoiceDescription);
    if (signals.length > 1) throw new Error("Unexpected call signal count.");
    return signals;
  }

  private match(value: unknown, callId: string) {
    const call = parseCall(value, this.userId);
    if (call.id !== callId) throw new Error("Call response did not match its request.");
    return call;
  }
}
