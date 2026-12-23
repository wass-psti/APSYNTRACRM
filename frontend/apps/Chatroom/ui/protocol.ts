export interface ChatroomApi {
  rpc(name: string, args: Record<string, unknown>): Promise<unknown>;
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid Chatroom response.");
  return value as Record<string, unknown>;
}
export function items(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("Invalid Chatroom list.");
  return value;
}
export function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim())
    throw new Error("Invalid Chatroom text.");
  return value;
}
export function optionalText(value: unknown): string | null {
  return value == null || value === "" ? null : text(value);
}
export function uuid(value: unknown): string {
  const id = text(value);
  if (!UUID_PATTERN.test(id)) throw new Error("Invalid Chatroom identity.");
  return id;
}
export function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new Error("Invalid Chatroom sequence or count.");
  return value;
}
export function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("Invalid Chatroom flag.");
  return value;
}
export function timestamp(value: unknown): string {
  const date = text(value);
  if (!Number.isFinite(Date.parse(date)))
    throw new Error("Invalid Chatroom date.");
  return date;
}
export function unique<T extends { id: string }>(rows: T[]): T[] {
  if (new Set(rows.map((row) => row.id)).size !== rows.length)
    throw new Error("Duplicate Chatroom identity.");
  return rows;
}
export function scope(response: unknown, workspaceId: string) {
  const value = record(response);
  if (value.workspaceId !== workspaceId)
    throw new Error("Chatroom response belongs to a different workspace.");
  return value;
}
