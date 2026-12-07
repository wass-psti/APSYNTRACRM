export interface ChatroomContact {
  id: string;
  name: string;
  departmentName: string | null;
  position: string | null;
  company: string | null;
  isHead: boolean;
  source: "personnel" | "workspace-member";
}

export interface ChatroomDirectoryApi {
  rpc(name: string, args?: Record<string, unknown>): Promise<unknown>;
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as JsonRecord;
}

function readText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function departmentNames(value: unknown): Map<string, string> {
  const names = new Map<string, string>();
  if (!Array.isArray(value)) return names;

  for (const entry of value) {
    const department = asRecord(entry);
    if (!department) continue;

    const id = readText(department.id);
    const name = readText(department.name);
    if (id && name) names.set(id, name);
  }

  return names;
}

function personnelContact(
  value: unknown,
  departments: Map<string, string>,
): ChatroomContact | null {
  const person = asRecord(value);
  if (!person) return null;

  const id = readText(person.id);
  const name = readText(person.name);
  if (!id || !name) return null;

  const departmentId = readText(person.departmentId);

  return {
    id,
    name,
    departmentName: departmentId
      ? (departments.get(departmentId) ?? null)
      : null,
    position: readText(person.position),
    company: readText(person.company),
    isHead: person.isHead === true,
    source: "personnel",
  };
}

function workspaceMemberContact(value: unknown): ChatroomContact | null {
  const member = asRecord(value);
  if (!member) return null;

  const id = readText(member.id);
  const name = readText(member.name);
  if (!id || !name) return null;

  return {
    id,
    name,
    departmentName: null,
    position: null,
    company: null,
    isHead: false,
    source: "workspace-member",
  };
}

/**
 * The existing DDA signed snapshot is the CRM's personnel reference.
 * It returns personnel records plus workspace members not assigned to DDA.
 * This adapter reads only those directory fields and creates no records.
 */
export function parseChatroomDirectorySnapshot(
  snapshot: unknown,
  workspaceId: string,
): ChatroomContact[] {
  const root = asRecord(snapshot);
  if (!root || root.workspaceId !== workspaceId) {
    throw new Error(
      "The personnel directory belongs to a different workspace.",
    );
  }

  const directory = asRecord(root.directory);
  if (
    !directory ||
    !Array.isArray(directory.departments) ||
    !Array.isArray(directory.people) ||
    !Array.isArray(directory.unassigned)
  ) {
    throw new Error("The CRM personnel directory response is incomplete.");
  }

  const departments = departmentNames(directory.departments);
  const contacts = new Map<string, ChatroomContact>();

  for (const entry of directory.people) {
    const contact = personnelContact(entry, departments);
    if (contact && !contacts.has(contact.id)) {
      contacts.set(contact.id, contact);
    }
  }

  for (const entry of directory.unassigned) {
    const contact = workspaceMemberContact(entry);
    if (contact && !contacts.has(contact.id)) {
      contacts.set(contact.id, contact);
    }
  }

  return [...contacts.values()].sort((left, right) => {
    const byName = left.name.localeCompare(right.name, undefined, {
      sensitivity: "base",
    });
    return byName || left.id.localeCompare(right.id);
  });
}

export async function loadChatroomDirectory(
  api: ChatroomDirectoryApi,
  workspaceId: string,
): Promise<ChatroomContact[]> {
  if (!workspaceId.trim()) {
    throw new Error("The active CRM workspace is unavailable.");
  }

  const snapshot = await api.rpc("dda_snapshot_v1", {
    p_workspace_id: workspaceId,
  });

  return parseChatroomDirectorySnapshot(snapshot, workspaceId);
}
