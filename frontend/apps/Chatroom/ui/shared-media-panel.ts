import { createElement as h, useId, useMemo, useState } from "react";
import { ChevronDown, File, Image, Mic, ArrowUpRight } from "lucide-react";
import type { ChatroomMessage } from "./messaging-service.ts";

type MediaFilter = "all" | "media" | "files" | "voice";
type SharedAttachment = ChatroomMessage & {
  media: NonNullable<ChatroomMessage["media"]>;
};

const PAGE_SIZE = 30;
const FILTERS: Array<{ id: MediaFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "media", label: "Photos & videos" },
  { id: "files", label: "Files" },
  { id: "voice", label: "Voice" },
];

const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function sharedAttachmentKind(
  attachment: SharedAttachment,
): Exclude<MediaFilter, "all"> {
  if (attachment.media.kind === "voice") return "voice";
  if (
    attachment.media.kind === "image" ||
    /^(image|video)\//.test(attachment.media.contentType)
  )
    return "media";
  return "files";
}

// Input is the already authorized, ordered message window. A deleted message
// is never offered, even if a stale caller supplies its former attachment.
export function collectSharedAttachments(
  messages: readonly ChatroomMessage[],
): SharedAttachment[] {
  const attachments: SharedAttachment[] = [];
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (!message.deletedAt && message.media) {
      attachments.push({ ...message, media: message.media });
    }
  }
  return attachments;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function SharedMediaPanel({
  messages,
  hasMore,
  loadingOlder,
  error,
  loadOlder,
  onOpen,
  onAlbums,
}: {
  messages: readonly ChatroomMessage[];
  hasMore: boolean;
  loadingOlder: boolean;
  error: string;
  loadOlder: () => void;
  onOpen: (id: string) => void;
  onAlbums?: () => void;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const attachments = useMemo(
    () => (open ? collectSharedAttachments(messages) : []),
    [open, messages],
  );
  const matching = useMemo(
    () =>
      filter === "all"
        ? attachments
        : attachments.filter(
            (message) => sharedAttachmentKind(message) === filter,
          ),
    [attachments, filter],
  );

  return h(
    "section",
    {
      className: "chatroom-shared-media",
      "aria-label": "Shared media and files",
    },
    h(
      "button",
      {
        type: "button",
        className: "chatroom-shared-media-toggle",
        "aria-expanded": open,
        "aria-controls": panelId,
        onClick: () => setOpen((value) => !value),
      },
      h(Image, { size: 18, "aria-hidden": true }),
      h("span", null, "Media & files"),
      h(ChevronDown, { size: 16, "aria-hidden": true }),
    ),
    open
      ? h(
          "div",
          { id: panelId, className: "chatroom-shared-media-body" },
          onAlbums
            ? h(
                "button",
                {
                  type: "button",
                  className: "chatroom-secondary-button",
                  onClick: onAlbums,
                },
                "Shared albums",
              )
            : null,
          h(
            "div",
            {
              className: "chatroom-shared-media-filters",
              role: "group",
              "aria-label": "Attachment types",
            },
            ...FILTERS.map(({ id, label }) =>
              h(
                "button",
                {
                  key: id,
                  type: "button",
                  "aria-pressed": filter === id,
                  onClick: () => {
                    setFilter(id);
                    setLimit(PAGE_SIZE);
                  },
                },
                label,
              ),
            ),
          ),
          h(
            "p",
            { className: "chatroom-shared-media-count", role: "status" },
            matching.length === 1
              ? "1 loaded attachment"
              : matching.length + " loaded attachments",
          ),
          matching.length
            ? h(
                "ul",
                { className: "chatroom-shared-media-list" },
                ...matching.slice(0, limit).map((message) => {
                  const kind = sharedAttachmentKind(message);
                  const Symbol =
                    kind === "media" ? Image : kind === "voice" ? Mic : File;
                  return h(
                    "li",
                    { key: message.id },
                    h(
                      "button",
                      {
                        type: "button",
                        className: "chatroom-shared-media-item",
                        "aria-label": "Go to attachment " + message.media.name,
                        onClick: () => onOpen(message.id),
                      },
                      h(Symbol, { size: 20, "aria-hidden": true }),
                      h(
                        "span",
                        { className: "chatroom-shared-media-item-copy" },
                        h("strong", null, message.media.name),
                        h(
                          "small",
                          null,
                          message.senderName +
                            " · " +
                            date.format(new Date(message.createdAt)),
                        ),
                        h("small", null, formatSize(message.media.sizeBytes)),
                      ),
                      h(ArrowUpRight, { size: 15, "aria-hidden": true }),
                    ),
                  );
                }),
              )
            : h(
                "p",
                { className: "chatroom-shared-media-empty" },
                "No attachments of this type in the loaded messages.",
              ),
          matching.length > limit
            ? h(
                "button",
                {
                  type: "button",
                  className: "chatroom-secondary-button",
                  onClick: () => setLimit((value) => value + PAGE_SIZE),
                },
                "Show more loaded attachments",
              )
            : null,
          hasMore
            ? h(
                "p",
                { className: "chatroom-shared-media-empty" },
                "Older messages may contain more attachments.",
              )
            : null,
          error && hasMore
            ? h(
                "p",
                { role: "alert", className: "chatroom-inline-error" },
                error,
              )
            : null,
          hasMore
            ? h(
                "button",
                {
                  type: "button",
                  className: "chatroom-secondary-button",
                  onClick: loadOlder,
                  disabled: loadingOlder,
                },
                loadingOlder
                  ? "Loading older messages…"
                  : "Load older messages",
              )
            : null,
        )
      : null,
  );
}
