import { count, flag, record, text, uuid } from "./protocol.ts";

export const GROUP_AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];

export interface GroupAvatar {
  objectPath: string;
  ownerId: string;
  contentType: string;
  sizeBytes: number;
}

export interface GroupIdentity {
  version: number;
  avatar: GroupAvatar | null;
}

export interface GroupIdentityResult {
  conversationId: string;
  title: string;
  identity: GroupIdentity;
  changed: boolean;
}

export function groupAvatarPath(
  workspace: string,
  conversation: string,
  owner: string,
  client: string,
) {
  return [
    uuid(workspace),
    uuid(conversation),
    uuid(owner),
    "avatar",
    uuid(client),
  ]
    .join("/")
    .toLowerCase();
}

function avatarMime(value: unknown) {
  const mime = text(value);
  if (!IMAGE_TYPES.includes(mime))
    throw new Error("Choose JPEG, PNG, WebP, GIF or AVIF.");
  return mime;
}

function avatarSize(value: unknown) {
  const size = count(value);
  if (size < 1 || size > GROUP_AVATAR_MAX_BYTES)
    throw new Error("Choose a nonempty image of at most 5 MiB.");
  return size;
}

export function validateGroupAvatar(file: File) {
  return {
    contentType: avatarMime(file.type),
    sizeBytes: avatarSize(file.size),
  };
}

export function validGroupTitle(value: string) {
  const title = value.trim();
  if (
    [...title].length < 1 ||
    [...title].length > 80 ||
    /[\u0000-\u001f\u007f]/.test(title)
  )
    throw new Error("Enter a group name of 1 to 80 characters.");
  return title;
}

export function parseGroupAvatar(value: unknown): GroupAvatar | null {
  if (value == null) return null;
  const row = record(value);
  const objectPath = text(row.objectPath);
  const ownerId = uuid(row.ownerId);
  const parts = objectPath.split("/");
  if (
    parts.length !== 5 ||
    groupAvatarPath(parts[0], parts[1], ownerId, parts[4]) !== objectPath
  )
    throw new Error("Invalid group avatar path.");
  return {
    objectPath,
    ownerId,
    contentType: avatarMime(row.contentType),
    sizeBytes: avatarSize(row.sizeBytes),
  };
}

export function parseGroupIdentity(
  row: Record<string, unknown>,
): GroupIdentity | undefined {
  if (row.groupIdentityVersion == null) {
    if (row.groupAvatar != null) throw new Error("Unexpected group avatar.");
    return undefined;
  }
  return {
    version: count(row.groupIdentityVersion),
    avatar: parseGroupAvatar(row.groupAvatar),
  };
}

export function assertGroupAvatarScope(
  avatar: GroupAvatar,
  workspace: string,
  conversation: string,
) {
  if (
    avatar.objectPath.split("/").slice(0, 2).join("/") !==
    [uuid(workspace), uuid(conversation)].join("/").toLowerCase()
  )
    throw new Error("Group avatar belongs to another conversation.");
}

export function parseGroupIdentityResult(
  value: unknown,
  workspace: string,
  conversation: string,
): GroupIdentityResult {
  const row = record(value);
  if (
    uuid(row.workspaceId) !== workspace ||
    uuid(row.conversationId) !== conversation
  )
    throw new Error("Group identity scope changed.");
  const identity = parseGroupIdentity(row);
  if (!identity) throw new Error("Group identity is unavailable.");
  if (identity.avatar)
    assertGroupAvatarScope(identity.avatar, workspace, conversation);
  return {
    conversationId: conversation,
    title: validGroupTitle(text(row.title)),
    identity,
    changed: flag(row.changed),
  };
}
