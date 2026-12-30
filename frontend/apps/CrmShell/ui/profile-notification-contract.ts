export type MentionBoard = { id: string; name: string };
export type MentionPreferences = {
  revision: number;
  mentionsEnabled: boolean;
  boardId: string | null;
  boardMuted: boolean | null;
  mutedBoards: MentionBoard[];
  hasMore: boolean;
};
export type MentionPreferencesApi = {
  actorId: string;
  workspaceId: string;
  read: (boardId: string | null, after: string | null) => Promise<unknown>;
  save: (
    revision: number,
    enabled: boolean,
    boardId: string | null,
  ) => Promise<unknown>;
  afterSave: () => void;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function decodeMentionPreferences(
  raw: unknown,
  api: Pick<MentionPreferencesApi, "actorId" | "workspaceId">,
  boardId: string | null,
): MentionPreferences {
  if (!raw || typeof raw !== "object")
    throw new Error("Notification preference response unavailable.");
  const r = raw as Record<string, unknown>;
  if (
    r.contract !== "apsyntra-own-board-mention-preferences-v1" ||
    r.actorId !== api.actorId ||
    r.workspaceId !== api.workspaceId ||
    r.boardId !== boardId ||
    typeof r.revision !== "number" ||
    !Number.isSafeInteger(r.revision) ||
    r.revision < 0 ||
    typeof r.mentionsEnabled !== "boolean" ||
    (boardId === null
      ? r.boardMuted !== null
      : typeof r.boardMuted !== "boolean") ||
    typeof r.hasMore !== "boolean" ||
    !Array.isArray(r.mutedBoards) ||
    r.mutedBoards.length > 50 ||
    (boardId !== null && (r.mutedBoards.length !== 0 || r.hasMore)) ||
    (r.hasMore && r.mutedBoards.length !== 50)
  )
    throw new Error(
      "The signed notification preference scope could not be verified.",
    );
  const mutedBoards = r.mutedBoards.map((value: unknown) => {
    if (!value || typeof value !== "object")
      throw new Error("Invalid muted Board.");
    const b = value as Record<string, unknown>;
    if (
      typeof b.id !== "string" ||
      !uuid.test(b.id) ||
      typeof b.name !== "string"
    )
      throw new Error("Invalid muted Board.");
    return { id: b.id, name: b.name };
  });
  if (new Set(mutedBoards.map((b) => b.id)).size !== mutedBoards.length)
    throw new Error("Duplicate muted Boards.");
  return {
    revision: r.revision,
    mentionsEnabled: r.mentionsEnabled,
    boardId,
    boardMuted: r.boardMuted as boolean | null,
    mutedBoards,
    hasMore: r.hasMore,
  };
}
export function mentionPreferenceConflict(error: unknown) {
  return Boolean(
    error &&
    typeof error === "object" &&
    ((error as { status?: number }).status === 409 ||
      (error as { code?: string }).code === "PT409"),
  );
}
