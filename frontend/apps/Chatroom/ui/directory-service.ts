import {
  flag,
  items,
  optionalText,
  record,
  scope,
  text,
  unique,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";

export interface ChatroomContact {
  id: string;
  name: string;
  departmentName: string | null;
  position: string | null;
  company: string | null;
  employeeId: string | null;
  isHead: boolean;
  hasPersonnel: boolean;
}

export function parseChatroomDirectoryResponse(
  response: unknown,
  workspaceId: string,
): ChatroomContact[] {
  const result = scope(response, workspaceId);
  const contacts = unique(
    items(result.contacts).map((value) => {
      const contact = record(value);
      const hasPersonnel = flag(contact.hasPersonnel);
      return {
        id: uuid(contact.id),
        name: text(contact.name),
        hasPersonnel,
        departmentName: hasPersonnel
          ? optionalText(contact.departmentName)
          : null,
        position: hasPersonnel ? optionalText(contact.position) : null,
        company: hasPersonnel ? optionalText(contact.company) : null,
        employeeId: hasPersonnel ? optionalText(contact.employeeId) : null,
        isHead: hasPersonnel && flag(contact.isHead),
      };
    }),
  );
  return contacts.sort((a, b) => a.name.localeCompare(b.name));
}
export async function loadChatroomDirectory(
  api: ChatroomApi,
  workspaceId: string,
) {
  return parseChatroomDirectoryResponse(
    await api.rpc("chatroom_directory_v1", {
      p_workspace_id: uuid(workspaceId),
    }),
    workspaceId,
  );
}
