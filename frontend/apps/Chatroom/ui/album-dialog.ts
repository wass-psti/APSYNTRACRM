import {
  createElement as h,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import {
  Album,
  ArrowLeft,
  Download,
  Image,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import type { ChatroomApi } from "./protocol.ts";
import type { ChatroomMessage } from "./messaging-service.ts";
import { downloadChatroomMedia, sendChatroomMedia } from "./media-service.ts";
import type { MediaDraft } from "./media-contract.ts";
import {
  albumFileDraft,
  changeAlbum,
  eligibleAlbumMessages,
  getAlbum,
  listAlbums,
  type AlbumDetail,
  type AlbumItem,
  type AlbumSummary,
} from "./album-service.ts";

type EditMode = "create" | "add" | "rename";
type PendingUpload = {
  draft: MediaDraft;
  clientId: string;
  messageId?: string;
};
const MAX_BATCH = 30;
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Unable to update the album.";
}

function AlbumPreview({
  item,
  auth,
  workspaceId,
  conversationId,
  close,
}: {
  item: AlbumItem;
  auth: AuthClientPort;
  workspaceId: string;
  conversationId: string;
  close: () => void;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true,
      objectUrl = "";
    setUrl("");
    setError("");
    void downloadChatroomMedia(
      auth,
      item.media,
      workspaceId,
      conversationId,
      item.senderId,
    )
      .then((blob) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((error) => {
        if (alive) setError(errorText(error));
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item, auth, workspaceId, conversationId]);
  return h(
    "section",
    {
      className: "chatroom-album-preview",
      "aria-label": "Album attachment preview",
    },
    h(
      "div",
      { className: "chatroom-album-toolbar" },
      h("strong", null, item.media.name),
      h(
        "button",
        {
          type: "button",
          className: "chatroom-secondary-button",
          onClick: close,
        },
        "Close preview",
      ),
    ),
    error
      ? h("p", { role: "alert" }, error)
      : !url
        ? h("p", { role: "status" }, "Loading original attachment…")
        : h(
            "div",
            null,
            item.media.contentType.startsWith("video/")
              ? h("video", {
                  src: url,
                  controls: true,
                  preload: "metadata",
                  "aria-label": item.media.name,
                  onError: () =>
                    setError(
                      "This video format cannot be played here. Download the original.",
                    ),
                })
              : h("img", {
                  src: url,
                  alt: item.media.name,
                  onError: () =>
                    setError(
                      "This photo cannot be previewed here. Download the original.",
                    ),
                }),
          ),
    url
      ? h(
          "a",
          {
            href: url,
            download: item.media.name,
            className: "chatroom-secondary-button",
          },
          h(Download, { size: 16, "aria-hidden": true }),
          "Download original",
        )
      : null,
  );
}

export function AlbumDialog({
  api,
  auth,
  workspaceId,
  conversationId,
  messages,
  hasMoreMessages,
  loadingOlder,
  loadOlder,
  revision,
  initialSource,
  initialCreate,
  onClose,
  onSources,
  onUploads,
}: {
  api: ChatroomApi;
  auth: AuthClientPort;
  workspaceId: string;
  conversationId: string;
  messages: readonly ChatroomMessage[];
  hasMoreMessages: boolean;
  loadingOlder: boolean;
  loadOlder: () => void;
  revision: number;
  initialSource?: string;
  initialCreate?: boolean;
  onClose: () => void;
  onSources: (sequences: number[]) => void;
  onUploads: () => void;
}) {
  const titleId = useId(),
    nameId = useId();
  const host = useRef<HTMLElement>(null),
    alive = useRef(true),
    busyRef = useRef(false);
  const readGeneration = useRef(0),
    uploadBatch = useRef<PendingUpload[]>([]);
  const createId = useRef<string | null>(null);
  const expectedVersion = useRef<number | null>(null);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [moreAlbums, setMoreAlbums] = useState(false);
  const [detail, setDetail] = useState<AlbumDetail | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditMode | null>(
    initialCreate || initialSource ? "create" : null,
  );
  const [name, setName] = useState("");
  const [checked, setChecked] = useState<string[]>(
    initialSource ? [initialSource] : [],
  );
  const [files, setFiles] = useState<MediaDraft[]>([]);
  const [preview, setPreview] = useState<AlbumItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pickLimit, setPickLimit] = useState(30);

  useEffect(() => {
    alive.current = true;
    const trigger = document.activeElement;
    host.current?.focus();
    return () => {
      alive.current = false;
      readGeneration.current++;
      onSources([]);
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, [onSources]);
  useEffect(() => {
    onSources(detail?.items.map((x) => x.sequence) ?? []);
  }, [detail, onSources]);
  const reload = useCallback(
    async (albumId: string | null, withList = true, acceptVersion = false) => {
      const read = ++readGeneration.current;
      setLoading(true);
      try {
        const [list, next] = await Promise.all([
          withList
            ? listAlbums(api, workspaceId, conversationId)
            : Promise.resolve(null),
          albumId
            ? getAlbum(api, workspaceId, conversationId, albumId)
            : Promise.resolve(null),
        ]);
        if (!alive.current || readGeneration.current !== read) return;
        if (list) {
          setAlbums(list.albums);
          setMoreAlbums(list.hasMore);
        }
        setDetail(next);
        if (acceptVersion && next) expectedVersion.current = next.album.version;
        setPreview(null);
      } catch (error) {
        if (alive.current && readGeneration.current === read) {
          setError(errorText(error));
          setAlbums([]);
          setMoreAlbums(false);
          setDetail(null);
          setPreview(null);
        }
      } finally {
        if (alive.current && readGeneration.current === read) setLoading(false);
      }
    },
    [api, workspaceId, conversationId],
  );
  useEffect(() => {
    void reload(selected);
  }, [selected, revision, reload]);

  function openEditor(mode: EditMode) {
    if (loading || (mode !== "create" && detail?.album.id !== selected)) return;
    expectedVersion.current = detail?.album.version ?? null;
    setEditing(mode);
    setName(mode === "rename" ? (detail?.album.name ?? "") : "");
    setChecked([]);
    setFiles([]);
    setPending(false);
    setError("");
    setPreview(null);
    uploadBatch.current = [];
    createId.current = null;
    setPickLimit(30);
  }
  function cancelEditor() {
    if (busyRef.current) return;
    setEditing(null);
    setChecked([]);
    setFiles([]);
    setPending(false);
    setError("");
    uploadBatch.current = [];
    createId.current = null;
  }
  function toggle(id: string) {
    setChecked((rows) =>
      rows.includes(id)
        ? rows.filter((x) => x !== id)
        : rows.length + files.length < MAX_BATCH
          ? [...rows, id]
          : rows,
    );
  }
  function pickFiles(event: ChangeEvent<HTMLInputElement>) {
    try {
      const next = Array.from(event.target.files ?? []).map(albumFileDraft);
      if (next.length + checked.length > MAX_BATCH)
        throw new Error("Select at most 30 items per batch.");
      setFiles(next);
      setError("");
    } catch (error) {
      setError(errorText(error));
    }
  }
  async function submit() {
    if (busyRef.current || loading || !editing) return;
    if ((editing === "create" || editing === "rename") && !name.trim()) return;
    if (editing !== "rename" && !checked.length && !files.length) return;
    if (
      editing !== "create" &&
      (!selected ||
        !detail ||
        detail.album.id !== selected ||
        expectedVersion.current === null)
    )
      return;
    const mode = editing,
      actor = auth.userId;
    if (!actor || !auth.isSignedIn) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      // Keep each client UUID across response loss. New chosen files are sent
      // through the original immutable message attachment workflow, never copied.
      if (!pending) {
        createId.current = mode === "create" ? crypto.randomUUID() : null;
        uploadBatch.current = files.map((draft) => ({
          draft,
          clientId: crypto.randomUUID(),
        }));
        setPending(true);
      }
      for (const upload of uploadBatch.current) {
        if (!alive.current || auth.userId !== actor || !auth.isSignedIn)
          throw new Error("Chatroom session changed.");
        if (upload.messageId) continue;
        const result = await sendChatroomMedia(
          api,
          auth,
          workspaceId,
          conversationId,
          upload.clientId,
          upload.draft,
          "",
        );
        if (result.message.deletedAt)
          throw new Error("A shared attachment was deleted.");
        upload.messageId = result.message.id;
      }
      if (!alive.current || auth.userId !== actor || !auth.isSignedIn)
        throw new Error("Chatroom session changed.");
      const ids = [
        ...checked,
        ...uploadBatch.current.map((row) => row.messageId!),
      ];
      const albumId = mode === "create" ? createId.current! : selected!;
      await changeAlbum(
        api,
        workspaceId,
        conversationId,
        albumId,
        mode === "create"
          ? { kind: "create", name, ids }
          : mode === "rename"
            ? { kind: "rename", name, expected: expectedVersion.current! }
            : { kind: "add", ids, expected: expectedVersion.current! },
      );
      if (!alive.current) return;
      if (uploadBatch.current.length) onUploads();
      cancelEditorAfterSave();
      setSelected(albumId);
      if (selected === albumId) void reload(albumId);
    } catch (error) {
      if (alive.current) setError(errorText(error));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function cancelEditorAfterSave() {
    setEditing(null);
    setChecked([]);
    setFiles([]);
    setPending(false);
    setError("");
    uploadBatch.current = [];
    createId.current = null;
  }
  async function remove(item: AlbumItem) {
    if (
      !detail ||
      !selected ||
      detail.album.id !== selected ||
      busyRef.current ||
      loading
    )
      return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      await changeAlbum(api, workspaceId, conversationId, selected, {
        kind: "remove",
        ids: [item.id],
        expected: detail.album.version,
      });
      if (alive.current) {
        setPreview(null);
        void reload(selected);
      }
    } catch (error) {
      if (alive.current) setError(errorText(error));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function loadAlbumPage() {
    if (loading || !albums.length) return;
    const read = ++readGeneration.current;
    setLoading(true);
    try {
      const result = await listAlbums(
        api,
        workspaceId,
        conversationId,
        albums[albums.length - 1].id,
      );
      if (alive.current && readGeneration.current === read) {
        setAlbums((old) => [
          ...old,
          ...result.albums.filter((a) => !old.some((x) => x.id === a.id)),
        ]);
        setMoreAlbums(result.hasMore);
      }
    } catch (error) {
      if (alive.current && readGeneration.current === read)
        setError(errorText(error));
    } finally {
      if (alive.current && readGeneration.current === read) setLoading(false);
    }
  }
  async function loadItemPage() {
    if (
      !selected ||
      !detail ||
      detail.album.id !== selected ||
      !detail.items.length ||
      loading
    )
      return;
    const read = ++readGeneration.current;
    setLoading(true);
    try {
      const result = await getAlbum(
        api,
        workspaceId,
        conversationId,
        selected,
        detail.items[detail.items.length - 1].sequence,
      );
      if (alive.current && readGeneration.current === read) {
        if (result.album.version !== detail.album.version) {
          void reload(selected);
          return;
        }
        setDetail({ ...result, items: [...detail.items, ...result.items] });
      }
    } catch (error) {
      if (alive.current && readGeneration.current === read)
        setError(errorText(error));
    } finally {
      if (alive.current && readGeneration.current === read) setLoading(false);
    }
  }
  const options = useMemo(() => eligibleAlbumMessages(messages), [messages]);
  const editor = editing
    ? h(
        "section",
        {
          className: "chatroom-album-editor",
          "aria-label":
            editing === "rename" ? "Rename album" : "Choose album media",
        },
        editing !== "add"
          ? h(
              "label",
              { htmlFor: nameId, className: "chatroom-field-label" },
              "Album name",
              h("input", {
                id: nameId,
                className: "chatroom-group-name-input",
                value: name,
                maxLength: 80,
                disabled: busy || pending,
                onChange: (e: ChangeEvent<HTMLInputElement>) =>
                  setName(e.target.value),
              }),
            )
          : null,
        editing !== "rename"
          ? h(
              "div",
              null,
              h(
                "p",
                null,
                "Select existing photos and videos, or share new files in this conversation.",
              ),
              h(
                "div",
                { className: "chatroom-album-picker" },
                ...options.slice(0, pickLimit).map((message) =>
                  h(
                    "label",
                    { key: message.id, className: "chatroom-album-pick" },
                    h("input", {
                      type: "checkbox",
                      checked: checked.includes(message.id),
                      disabled:
                        busy ||
                        pending ||
                        (!checked.includes(message.id) &&
                          checked.length + files.length >= MAX_BATCH),
                      onChange: () => toggle(message.id),
                    }),
                    h(Image, { size: 16, "aria-hidden": true }),
                    message.media?.name,
                  ),
                ),
              ),
              options.length > pickLimit
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "chatroom-secondary-button",
                      disabled: busy || pending,
                      onClick: () => setPickLimit((x) => x + 30),
                    },
                    "More loaded media",
                  )
                : null,
              hasMoreMessages
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "chatroom-secondary-button",
                      disabled: loadingOlder || busy || pending,
                      onClick: loadOlder,
                    },
                    "Load older messages",
                  )
                : null,
              h(
                "label",
                { className: "chatroom-field-label" },
                "Upload new photos or videos",
                h("input", {
                  type: "file",
                  multiple: true,
                  accept:
                    "image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,video/ogg,video/mpeg",
                  disabled: busy || pending,
                  onChange: pickFiles,
                }),
              ),
              h(
                "p",
                { role: "status" },
                String(checked.length + files.length) + " selected",
              ),
              files.length
                ? h(
                    "p",
                    null,
                    "New files are shared as ordinary chat attachments before they are added. A partial upload can be retried without duplicates; cancelling leaves already shared files intact.",
                  )
                : null,
            )
          : null,
        h(
          "div",
          { className: "chatroom-album-toolbar" },
          h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              disabled: busy,
              onClick: cancelEditor,
            },
            "Cancel",
          ),
          h(
            "button",
            {
              type: "button",
              className: "chatroom-primary-button",
              disabled:
                busy ||
                loading ||
                (editing !== "add" && !name.trim()) ||
                (editing !== "rename" && !checked.length && !files.length),
              onClick: () => void submit(),
            },
            busy
              ? "Saving…"
              : pending
                ? "Retry"
                : editing === "create"
                  ? "Create album"
                  : editing === "rename"
                    ? "Save name"
                    : "Add to album",
          ),
        ),
      )
    : null;
  return h(
    "div",
    { className: "chatroom-group-dialog-backdrop", role: "presentation" },
    h(
      "section",
      {
        className: "chatroom-group-dialog chatroom-album-dialog",
        ref: host,
        tabIndex: -1,
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": titleId,
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            if (!busyRef.current) onClose();
            return;
          }
          if (event.key !== "Tab") return;
          const focusable = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              "button:enabled,input:enabled,a[href]",
            ),
          ).filter((el) => el.getClientRects().length > 0);
          if (!focusable.length) {
            event.preventDefault();
            event.currentTarget.focus();
            return;
          }
          if (
            event.shiftKey
              ? event.target === focusable[0] ||
                event.target === event.currentTarget
              : event.target === focusable[focusable.length - 1]
          ) {
            event.preventDefault();
            (event.shiftKey
              ? focusable[focusable.length - 1]
              : focusable[0]
            ).focus();
          }
        },
      },
      h(
        "header",
        { className: "chatroom-group-dialog-header" },
        h("h2", { id: titleId }, "Shared albums"),
        h(
          "button",
          {
            type: "button",
            className: "chatroom-secondary-button",
            "aria-label": "Close albums",
            disabled: busy,
            onClick: onClose,
          },
          h(X, { size: 18, "aria-hidden": true }),
        ),
      ),
      error
        ? h(
            "div",
            { role: "alert", className: "chatroom-inline-error" },
            error,
            h(
              "button",
              {
                type: "button",
                className: "chatroom-secondary-button",
                disabled: busy,
                onClick: () => {
                  setError("");
                  void reload(selected, true, true);
                },
              },
              "Refresh albums",
            ),
          )
        : null,
      loading ? h("p", { role: "status" }, "Loading albums…") : null,
      editor,
      !editing && !selected
        ? h(
            "section",
            null,
            h(
              "button",
              {
                type: "button",
                className: "chatroom-primary-button",
                disabled: busy || loading,
                onClick: () => openEditor("create"),
              },
              h(Plus, { size: 16, "aria-hidden": true }),
              "Create album",
            ),
            albums.length
              ? h(
                  "ul",
                  { className: "chatroom-album-list" },
                  ...albums.map((album) =>
                    h(
                      "li",
                      { key: album.id },
                      h(
                        "button",
                        {
                          type: "button",
                          className: "chatroom-shared-media-item",
                          onClick: () => {
                            setDetail(null);
                            setSelected(album.id);
                          },
                        },
                        h(Album, { size: 20, "aria-hidden": true }),
                        h(
                          "span",
                          null,
                          h("strong", null, album.name),
                          h(
                            "small",
                            null,
                            String(album.count) + " media items",
                          ),
                        ),
                      ),
                    ),
                  ),
                )
              : !loading
                ? h("p", null, "No shared albums yet.")
                : null,
            moreAlbums
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    disabled: loading,
                    onClick: () => void loadAlbumPage(),
                  },
                  "More albums",
                )
              : null,
          )
        : null,
      !editing && selected
        ? h(
            "section",
            null,
            h(
              "button",
              {
                type: "button",
                className: "chatroom-secondary-button",
                disabled: busy,
                onClick: () => {
                  setSelected(null);
                  setDetail(null);
                  setPreview(null);
                },
              },
              h(ArrowLeft, { size: 16, "aria-hidden": true }),
              "All albums",
            ),
            detail && detail.album.id === selected
              ? h(
                  "div",
                  null,
                  h("h3", null, detail.album.name),
                  h(
                    "div",
                    { className: "chatroom-album-toolbar" },
                    h(
                      "button",
                      {
                        type: "button",
                        className: "chatroom-secondary-button",
                        disabled: busy || loading,
                        onClick: () => openEditor("rename"),
                      },
                      h(Pencil, { size: 16, "aria-hidden": true }),
                      "Rename album",
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "chatroom-primary-button",
                        disabled: busy,
                        onClick: () => openEditor("add"),
                      },
                      h(Plus, { size: 16, "aria-hidden": true }),
                      "Add media",
                    ),
                  ),
                  preview
                    ? h(AlbumPreview, {
                        key: preview.id,
                        item: preview,
                        auth,
                        workspaceId,
                        conversationId,
                        close: () => setPreview(null),
                      })
                    : null,
                  h(
                    "ul",
                    { className: "chatroom-album-list" },
                    ...detail.items.map((item) =>
                      h(
                        "li",
                        { key: item.id, className: "chatroom-album-entry" },
                        h(
                          "button",
                          {
                            type: "button",
                            className: "chatroom-shared-media-item",
                            disabled: loading,
                            onClick: () => setPreview(item),
                          },
                          h(Image, { size: 20, "aria-hidden": true }),
                          h(
                            "span",
                            null,
                            h("strong", null, item.media.name),
                            h("small", null, item.media.contentType),
                          ),
                        ),
                        h(
                          "button",
                          {
                            type: "button",
                            className: "chatroom-secondary-button",
                            disabled: busy || loading,
                            "aria-label":
                              "Remove " + item.media.name + " from album",
                            onClick: () => void remove(item),
                          },
                          h(Trash2, { size: 16, "aria-hidden": true }),
                          "Remove",
                        ),
                      ),
                    ),
                  ),
                  detail.items.length === 0
                    ? h("p", null, "No visible media in this album.")
                    : null,
                  detail.hasMore
                    ? h(
                        "button",
                        {
                          type: "button",
                          className: "chatroom-secondary-button",
                          disabled: loading,
                          onClick: () => void loadItemPage(),
                        },
                        "More album items",
                      )
                    : null,
                )
              : null,
          )
        : null,
    ),
  );
}
