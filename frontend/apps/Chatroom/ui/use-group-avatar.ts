import { useEffect, useState } from "react";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import { downloadChatroomAvatar } from "./media-service.ts";
import type { GroupAvatar } from "./group-identity-contract.ts";

/** One authenticated object read for the open group; no conversation-list fan-out. */
export function useGroupAvatar(
  auth: AuthClientPort | null,
  workspace: string,
  conversation: string,
  avatar: GroupAvatar | null,
) {
  const path = avatar?.objectPath ?? "";
  const size = avatar?.sizeBytes;
  const mime = avatar?.contentType;
  const actor = auth?.userId;
  const [retry, setRetry] = useState(0);
  const [preview, setPreview] = useState<{
    path: string;
    actor: string;
    url: string;
    blob: Blob | null;
    error: boolean;
  } | null>(null);
  useEffect(() => {
    setPreview(null);
    if (
      !auth ||
      !actor ||
      !workspace ||
      !conversation ||
      !path ||
      !size ||
      !mime ||
      !avatar
    )
      return;
    let alive = true;
    let url = "";
    void downloadChatroomAvatar(auth, avatar, workspace, conversation)
      .then((blob) => {
        if (!alive || auth.userId !== actor || !auth.isSignedIn) return;
        url = URL.createObjectURL(blob);
        setPreview({ path, actor, url, blob, error: false });
      })
      .catch(() => {
        if (alive)
          setPreview({ path, actor, url: "", blob: null, error: true });
      });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [auth, actor, workspace, conversation, path, size, mime, retry]);
  const current =
    preview?.path === path && preview.actor === actor ? preview : null;
  return {
    url: current?.url ?? "",
    blob: current?.blob ?? null,
    error: current?.error ?? false,
    retry: () => setRetry((value) => value + 1),
  };
}
