import { Fragment, type KeyboardEvent } from "react";
import {
  Image as ImageIcon,
  Pencil,
  Trash2,
  Search,
  SquarePen,
  Reply,
  Forward,
  Archive,
  ArchiveRestore,
  BellOff,
  Ellipsis,
  Pin,
  BarChart3,
  Album,
} from "lucide-react";
import { ConversationPreferenceDialog } from "./conversation-preference-dialog.ts";
import {
  isConversationMuted,
  setConversationPreference,
  type ConversationPreferenceAction,
} from "./conversation-preferences.ts";
import { DiscoveryPanel } from "./discovery-panel.ts";
import { CustomizationPanel } from "./chat-customization-ui.ts";
import { useChatCustomization } from "./use-chat-customization.ts";
import { setPin } from "./message-discovery.ts";
import { PollCard, PollComposer } from "./poll-ui.ts";
import { POLL_BODY_PREFIX } from "./poll-contract.ts";
import { createChatroomPoll, preserveNewerPoll } from "./poll-service.ts";
import { usePollSync } from "./use-poll-sync.ts";
import { ThreadSearch } from "./thread-search.ts";
import { GroupIdentityPanel } from "./group-identity-panel.ts";
import { useGroupAvatar } from "./use-group-avatar.ts";
import type { GroupIdentityResult } from "./group-identity-contract.ts";
import { SharedMediaPanel } from "./shared-media-panel.ts";
import { AlbumDialog } from "./album-dialog.ts";
import { isAlbumMedia } from "./album-service.ts";
import { ForwardDialog } from "./forward-dialog.ts";
import { ReactionControls } from "./reaction-ui.ts";
import { preserveNewerReactions } from "./reaction-service.ts";
import { useReactionSync } from "./use-reaction-sync.ts";
import { REACTIONS, type ReactionKind } from "./reaction-contract.ts";
import { ReplyDraft, ReplyQuote } from "./reply-ui.ts";
import type { ChatroomReply } from "./reply-contract.ts";
import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  type SVGProps,
} from "react";
import { useOptionalCrmRuntime } from "../../../react/platform/crm-runtime.ts";
import {
  loadChatroomDirectory,
  type ChatroomContact,
} from "./directory-service.ts";
import {
  createChatroomGroup,
  loadChatroomConversations,
  loadChatroomMessageWindow,
  editChatroomMessage,
  deleteChatroomMessage,
  deleteChatroomConversation,
  setChatroomArchived,
  changeChatroomGroupMember,
  addChatroomGroupMembers,
  openChatroomDirect,
  sendChatroomMessage,
  type ChatroomConversation,
  type ChatroomMessage,
  type ChatroomRealtimePort,
} from "./messaging-service.ts";
import { MediaComposer, MediaContent } from "./media-ui.ts";
import {
  createChatroomForegroundGate,
  createChatroomReceiptCoordinator,
} from "./foreground-refresh.ts";
import { sendChatroomMedia, discardChatroomMedia } from "./media-service.ts";
import type { MediaDraft } from "./media-contract.ts";
import type { MentionOccurrence, UnreadMention } from "./mention-contract.ts";
import { acknowledgeMention } from "./mention-inbox-service.ts";
import { useMentionInbox } from "./use-mention-inbox.ts";
import { MentionComposer } from "./mention-composer.ts";
import { prepareMentionDraft } from "./mention-draft.ts";
import { mentionMessageText } from "./mention-message-text.ts";
import {
  ManagementDialog,
  type ManagementAction,
} from "./management-dialog.ts";

// @ts-ignore The shared JavaScript Lucide registry has no declaration file.
import { lucideNodes } from "../../../lucide-icons.js";

type ChatSection = "chats" | "contacts" | "stories";
type MobilePanel = "list" | "conversation";
type LoadStatus = "idle" | "loading" | "ready" | "error";
type ConversationFilter = "all" | "unread" | "mentions" | "groups" | "archived";
type LucideNodeTag =
  "circle" | "line" | "path" | "polygon" | "polyline" | "rect";
type LucideNode = readonly [
  tag: LucideNodeTag,
  attributes: SVGProps<SVGElement>,
];

const readLucideNodes = lucideNodes as unknown as (
  name: string,
) => LucideNode[];
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ICON_ALIASES: Record<string, string> = {
  "loader-circle": "refresh-cw",
  "user-round-search": "search",
  send: "arrow-right",
};

export interface ChatroomAppProps {
  onReady?: () => void;
  realtime?: ChatroomRealtimePort;
}

const NAV_ITEMS: Array<{ id: ChatSection; label: string; icon: string }> = [
  { id: "chats", label: "Chats", icon: "message-circle" },
  { id: "contacts", label: "Contacts", icon: "users" },
  { id: "stories", label: "Stories", icon: "circle-dot" },
];

const FILTER_ITEMS: Array<{ id: ConversationFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "mentions", label: "@ Mentions" },
  { id: "groups", label: "Groups" },
  { id: "archived", label: "Archived" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function isDocumentVisible(): boolean {
  return typeof document === "undefined" || !document.hidden;
}

function createClientMessageId(): string {
  if (
    typeof crypto === "undefined" ||
    typeof crypto.randomUUID !== "function"
  ) {
    throw new Error("This browser cannot create a secure message identifier.");
  }

  return crypto.randomUUID();
}

function mergeMessages(
  current: ChatroomMessage[],
  incoming: ChatroomMessage[],
): ChatroomMessage[] {
  const messages = new Map<string, ChatroomMessage>();

  for (const message of current) {
    messages.set(message.id, message);
  }

  for (const message of incoming) {
    messages.set(
      message.id,
      preserveNewerPoll(
        messages.get(message.id),
        preserveNewerReactions(messages.get(message.id), message),
      ),
    );
  }

  return Array.from(messages.values()).sort(
    (left, right) => left.sequence - right.sequence,
  );
}

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const calendar = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});
function formatTime(value: string | null, formatter = clock) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? formatter.format(date) : "";
}

function conversationTitle(conversation: ChatroomConversation): string {
  if (conversation.kind === "group") {
    return conversation.title || conversation.displayName;
  }

  return conversation.displayName;
}

function messageReceipt(message: ChatroomMessage): string {
  if (message.recipientCount === 0) {
    return "Sent";
  }

  if (message.readCount === message.recipientCount) {
    return "Read";
  }

  if (message.readCount > 0) {
    return `Read ${message.readCount}/${message.recipientCount}`;
  }

  if (message.deliveredCount === message.recipientCount) {
    return "Delivered";
  }

  if (message.deliveredCount > 0) {
    return `Delivered ${message.deliveredCount}/${message.recipientCount}`;
  }

  return "Sent";
}

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  if (name === "image") return h(ImageIcon, { size, "aria-hidden": true });
  if (name === "plus") return h(SquarePen, { size, "aria-hidden": true });
  const nodes = readLucideNodes(ICON_ALIASES[name] ?? name).map(
    ([tag, attributes], index) => h(tag, { ...attributes, key: index }),
  );

  return h(
    "svg",
    {
      className: "chatroom-icon",
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
      focusable: false,
    },
    ...nodes,
  );
}

function Avatar({
  name,
  large = false,
  imageUrl = "",
}: {
  name: string;
  large?: boolean;
  imageUrl?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return h(
    "span",
    {
      "data-tone": (name.charCodeAt(0) || 0) % 4,
      className: "chatroom-avatar" + (large ? " chatroom-avatar--large" : ""),
      "aria-hidden": true,
    },
    initials || "?",
    imageUrl
      ? h("img", {
          key: imageUrl,
          className: "chatroom-group-avatar-image",
          src: imageUrl,
          alt: "",
          onError: (event) => {
            event.currentTarget.hidden = true;
          },
        })
      : null,
  );
}

function IconButton({
  label,
  icon,
  onClick,
  disabled = false,
  className = "",
}: {
  label: string;
  icon: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return h(
    "button",
    {
      type: "button",
      className: `chatroom-icon-button ${className}`.trim(),
      "aria-label": label,
      title: label,
      onClick,
      disabled,
    },
    h(Icon, { name: icon }),
  );
}

function ContactRow({
  contact,
  isSelf,
  busy,
  onOpen,
}: {
  contact: ChatroomContact;
  isSelf: boolean;
  busy: boolean;
  onOpen: () => void;
}) {
  const subtitle = contact.hasPersonnel
    ? [contact.position, contact.departmentName].filter(Boolean).join(" · ")
    : "Active CRM account";

  return h(
    "button",
    {
      type: "button",
      className: "chatroom-conversation-row chatroom-contact-row",
      onClick: onOpen,
      disabled: isSelf || busy,
      title: isSelf
        ? "This is your account"
        : `Start a private chat with ${contact.name}`,
    },
    h(Avatar, { name: contact.name }),
    h(
      "span",
      { className: "chatroom-conversation-copy" },
      h("span", { className: "chatroom-conversation-name" }, contact.name),
      h(
        "span",
        { className: "chatroom-conversation-preview" },
        subtitle ||
          (contact.hasPersonnel ? "DDA linked" : "Active CRM account"),
      ),
    ),
    h(
      "span",
      { className: "chatroom-contact-badge" },
      isSelf ? "You" : contact.hasPersonnel ? "DDA linked" : "CRM account",
    ),
    busy ? h(Icon, { name: "loader-circle", size: 16 }) : null,
  );
}

function ConversationRow({
  conversation,
  currentUserId,
  active,
  mentionCount,
  now,
  avatarUrl,
  onSelect,
}: {
  conversation: ChatroomConversation;
  currentUserId: string;
  active: boolean;
  mentionCount: number;
  now: number;
  avatarUrl?: string;
  onSelect: () => void;
}) {
  const preview = conversation.lastMessage?.body || "No messages yet";
  const sender = conversation.lastMessage
    ? conversation.lastMessage.senderId === currentUserId
      ? "You: "
      : ""
    : "";
  const title = conversationTitle(conversation);

  return h(
    "button",
    {
      type: "button",
      className: "chatroom-conversation-row" + (active ? " is-active" : ""),
      onClick: onSelect,
      "aria-pressed": active,
    },
    h(Avatar, { name: title, imageUrl: avatarUrl }),
    h(
      "span",
      { className: "chatroom-conversation-copy" },
      h(
        "span",
        { className: "chatroom-conversation-name" },
        title,
        conversation.kind === "group"
          ? h("span", { className: "chatroom-kind-label" }, "Group")
          : null,
      ),
      h(
        "span",
        { className: "chatroom-conversation-preview" },
        sender + preview,
      ),
    ),
    h(
      "span",
      { className: "chatroom-conversation-meta" },
      h("time", null, formatTime(conversation.lastMessageAt)),
      isConversationMuted(conversation.preferences?.muteUntil, now)
        ? h(BellOff, {
            size: 15,
            "aria-label": "Notifications muted",
            className: "chatroom-muted-icon",
          })
        : null,
      conversation.preferences?.manualUnread
        ? h("span", {
            className: "chatroom-manual-unread",
            "aria-label": "Marked unread",
          })
        : null,
      mentionCount > 0
        ? h(
            "span",
            {
              className: "chatroom-mention-count",
              "aria-label": `${mentionCount} unread mentions`,
            },
            "@" + mentionCount,
          )
        : null,
      conversation.unreadCount > 0
        ? h(
            "span",
            { className: "chatroom-unread-count" },
            conversation.unreadCount > 99 ? "99+" : conversation.unreadCount,
          )
        : null,
    ),
  );
}

function MessageBubble({
  message,
  outgoing,
  group,
  mentionTarget,
  onEdit,
  onDelete,
  onReply,
  onForward,
  onPin,
  onAlbum,
  onJumpReply,
  replyDisabled,
  userId,
  onReaction,
  onVote,
  nickname,
  reactionShortcuts,
  media,
}: {
  message: ChatroomMessage;
  nickname?: string;
  reactionShortcuts?: ReactionKind[];
  outgoing: boolean;
  group: boolean;
  mentionTarget: boolean;
  media?: ReactNode;
  onVote: (desired: number, expected: number | null) => Promise<void>;
  onEdit?: () => void;
  onDelete?: () => void;
  onReply?: () => void;
  onForward?: () => void;
  onPin?: () => void;
  onAlbum?: () => void;
  onJumpReply: (
    reply: Exclude<ChatroomReply, { status: "unavailable" }>,
  ) => void;
  replyDisabled: boolean;
  userId: string;
  onReaction: (
    desired: ReactionKind | null,
    expected: ReactionKind | null,
  ) => Promise<void>;
}) {
  return h(
    "article",
    {
      className:
        "chatroom-message-row" +
        (outgoing ? " is-outgoing" : " is-incoming") +
        (mentionTarget ? " is-mention-target" : ""),
      id: "chatroom-message-" + message.id,
      tabIndex: -1,
    },
    h(
      "div",
      { className: "chatroom-message-bubble" },
      group && !outgoing
        ? h(
            "span",
            { className: "chatroom-message-sender" },
            nickname
              ? nickname + " · " + message.senderName
              : message.senderName,
          )
        : null,
      message.forwarded && !message.deletedAt
        ? h(
            "span",
            { className: "chatroom-forwarded-label" },
            h(Forward, { size: 13, "aria-hidden": true }),
            "Forwarded",
          )
        : null,
      message.reply && !message.deletedAt
        ? h(ReplyQuote, { reply: message.reply, onJump: onJumpReply })
        : null,
      h(
        "p",
        {
          className:
            "chatroom-message-text" + (message.deletedAt ? " is-deleted" : ""),
        },
        message.poll && message.body.startsWith(POLL_BODY_PREFIX)
          ? message.body.slice(POLL_BODY_PREFIX.length)
          : mentionMessageText(message.body, message.mentions),
      ),
      media,
      message.poll && !message.deletedAt
        ? h(PollCard, {
            messageId: message.id,
            state: message.poll,
            userId,
            onVote,
          })
        : null,
      message.reactionState && !message.deletedAt
        ? h(ReactionControls, {
            state: message.reactionState,
            userId,
            onChange: onReaction,
            shortcuts: reactionShortcuts,
          })
        : null,
      h(
        "span",
        { className: "chatroom-message-time" },
        formatTime(message.createdAt),
        message.editedAt && !message.deletedAt ? " · Edited" : "",
      ),
      (onAlbum || onPin || onForward || onReply || (onEdit && onDelete)) &&
        !message.deletedAt
        ? h(
            "div",
            { className: "chatroom-message-management" },
            onReply
              ? h(
                  "button",
                  {
                    type: "button",
                    onClick: onReply,
                    disabled: replyDisabled,
                    "aria-label": "Reply to message",
                    title: "Reply",
                  },
                  h(Reply, { size: 14, "aria-hidden": true }),
                  "Reply",
                )
              : null,
            onAlbum
              ? h(
                  "button",
                  {
                    type: "button",
                    onClick: onAlbum,
                    "aria-label": "Create album from attachment",
                    title: "Create album",
                  },
                  h(Album, { size: 14, "aria-hidden": true }),
                  "Album",
                )
              : null,
            onPin
              ? h(
                  "button",
                  {
                    type: "button",
                    onClick: onPin,
                    "aria-label": "Pin message",
                    title: "Pin message",
                  },
                  h(Pin, { size: 14, "aria-hidden": true }),
                  "Pin",
                )
              : null,
            onForward
              ? h(
                  "button",
                  {
                    type: "button",
                    onClick: onForward,
                    "aria-label": "Forward message",
                    title: "Forward",
                  },
                  h(Forward, { size: 14, "aria-hidden": true }),
                  "Forward",
                )
              : null,
            onEdit
              ? h(
                  "button",
                  {
                    type: "button",
                    onClick: onEdit,
                    "aria-label": "Edit message",
                  },
                  h(Pencil, { size: 14, "aria-hidden": true }),
                  "Edit",
                )
              : null,
            onDelete
              ? h(
                  "button",
                  {
                    type: "button",
                    onClick: onDelete,
                    "aria-label": "Delete message",
                  },
                  h(Trash2, { size: 14, "aria-hidden": true }),
                  "Delete",
                )
              : null,
          )
        : null,
    ),
    outgoing
      ? h(
          "span",
          { className: "chatroom-read-receipt" },
          messageReceipt(message),
        )
      : null,
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return h(
    "div",
    { className: "chatroom-empty-state" },
    h(
      "span",
      { className: "chatroom-empty-state-icon" },
      h(Icon, { name: icon, size: 28 }),
    ),
    h("h2", null, title),
    h("p", null, description),
    action,
  );
}

export function ChatroomApp({ onReady, realtime }: ChatroomAppProps = {}) {
  const runtime = useOptionalCrmRuntime();
  const api = runtime?.api ?? null;
  const auth = runtime?.auth ?? null;
  const workspaceId = runtime?.workspace.workspaceId ?? "";
  const userId = runtime?.workspace.userId ?? "";
  const hasRuntime = Boolean(api && workspaceId && userId);

  const [section, setSection] = useState<ChatSection>("chats");
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("list");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [archiveBusy, setArchiveBusy] = useState<string | null>(null);
  const archiveInFlight = useRef(false);
  const [archiveNotice, setArchiveNotice] = useState("");
  const [archiveError, setArchiveError] = useState("");
  const [preferenceId, setPreferenceId] = useState<string | null>(null);
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");
  const preferencesInFlight = useRef(false);
  const [preferenceClock, setPreferenceClock] = useState(() => Date.now());
  const [contacts, setContacts] = useState<ChatroomContact[]>([]);
  const [directoryStatus, setDirectoryStatus] = useState<LoadStatus>("idle");
  const [directoryError, setDirectoryError] = useState("");
  const [conversations, setConversations] = useState<ChatroomConversation[]>(
    [],
  );
  const preferenceConversation = conversations.find(
    (row) => row.id === preferenceId,
  );
  useEffect(() => {
    const now = Date.now();
    const times = conversations
      .map((row) => Date.parse(row.preferences?.muteUntil ?? ""))
      .filter((time) => time > preferenceClock);
    if (!times.length) return;
    const timer = window.setTimeout(
      () => setPreferenceClock(Date.now()),
      Math.max(0, Math.min(...times) - now + 25),
    );
    return () => window.clearTimeout(timer);
  }, [conversations, preferenceClock]);
  const [conversationStatus, setConversationStatus] =
    useState<LoadStatus>("idle");
  const [conversationError, setConversationError] = useState("");
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const customization = useChatCustomization(
    api,
    workspaceId,
    userId,
    conversations.some(
      (row) => row.id === selectedConversationId && row.discoverySupported,
    )
      ? selectedConversationId
      : null,
  );
  const customizationRef = useRef(customization);
  customizationRef.current = customization;
  const [messages, setMessages] = useState<ChatroomMessage[]>([]);
  const [messagesStatus, setMessagesStatus] = useState<LoadStatus>("idle");
  const [messagesError, setMessagesError] = useState("");
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [messageReload, setMessageReload] = useState(0);
  const [composer, setComposer] = useState("");
  const [pollComposerOpen, setPollComposerOpen] = useState(false);
  const composerRef = useRef<HTMLFormElement>(null);
  const [forwardSource, setForwardSource] = useState<{
    conversationId: string;
    message: ChatroomMessage;
  } | null>(null);
  const [replyTarget, setReplyTarget] = useState<string | null>(null);
  const [replyJump, setReplyJump] = useState<{
    conversationId: string;
    messageId: string;
    sequence: number;
  } | null>(null);
  const [replyNotice, setReplyNotice] = useState("");

  const [draftMentions, setDraftMentions] = useState<MentionOccurrence[]>([]);
  const mentionInbox = useMentionInbox(api, workspaceId, userId);
  const refreshMentions = mentionInbox.refresh;
  const [mentionTarget, setMentionTarget] = useState<{
    conversationId: string;
    mention: UnreadMention;
    minReload: number;
  } | null>(null);
  const [loadedMessageReload, setLoadedMessageReload] = useState(-1);
  const [highlightedMention, setHighlightedMention] = useState<string | null>(
    null,
  );
  const [mentionError, setMentionError] = useState("");
  const [mediaDraft, setMediaDraft] = useState<MediaDraft | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [openContactId, setOpenContactId] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [pinRevision, setPinRevision] = useState(0);
  const discoveryMessageChange = useRef<((sequence: number) => void) | null>(
    null,
  );
  const subscribeDiscoveryChanges = useCallback(
    (listener: (sequence: number) => void) => {
      discoveryMessageChange.current = listener;
      return () => {
        if (discoveryMessageChange.current === listener)
          discoveryMessageChange.current = null;
      };
    },
    [],
  );
  const pinPending = useRef(false);
  const findButton = useRef<HTMLButtonElement>(null);
  const detailPanel = useRef<HTMLElement>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [albumRequest, setAlbumRequest] = useState<{
    conversationId: string;
    sourceId?: string;
    create?: boolean;
  } | null>(null);
  const [albumRevision, setAlbumRevision] = useState(0);
  const albumSources = useRef(new Set<number>());
  const updateAlbumSources = useCallback((sequences: number[]) => {
    albumSources.current = new Set(sequences);
  }, []);
  useEffect(() => {
    setAlbumRequest(null);
    albumSources.current.clear();
  }, [selectedConversationId]);
  useEffect(() => {
    setPinsOpen(false);
  }, [selectedConversationId]);
  const [mediaJump, setMediaJump] = useState<{
    conversationId: string;
    messageId: string;
  } | null>(null);
  useEffect(() => {
    if (!showDetails) return;
    const trigger = document.activeElement;
    const panel = detailPanel.current;
    panel?.querySelector("button")?.focus();
    return () => {
      if (
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        document.activeElement === document.body
      )
        trigger.focus();
    };
  }, [showDetails]);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupParticipantIds, setGroupParticipantIds] = useState<string[]>([]);
  const [groupError, setGroupError] = useState("");
  const [groupQuery, setGroupQuery] = useState("");
  const groupPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!groupDialogOpen) {
      setGroupQuery("");
      return;
    }
    const trigger = document.activeElement;
    groupPanel.current?.querySelector("input")?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, [groupDialogOpen]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [managementAction, setManagementAction] =
    useState<ManagementAction | null>(null);
  const [managementError, setManagementError] = useState("");
  const [managementBusy, setManagementBusy] = useState(false);
  const managementInFlight = useRef(false);
  const messageWindowSize = useRef(50);
  const oldestLoadedSequence = useRef<number | null>(null);

  const conversationsLoadedRef = useRef(false);
  const directoryLoadedRef = useRef(false);
  const selectedConversationRef = useRef<string | null>(null);
  const lastLoadedConversationRef = useRef<string | null>(null);
  const pendingMessageRef = useRef<{
    body: string;
    id: string;
    media: MediaDraft | null;
    mentions: string;
    replyToMessageId: string | null;
  } | null>(null);
  const threadGeneration = useRef(0);
  const receiptCoordinator = useMemo(createChatroomReceiptCoordinator, []);
  const reactionSync = useReactionSync(
    api,
    workspaceId,
    userId,
    selectedConversationRef,
    threadGeneration,
    messages,
    messagesStatus === "loading" || loadingOlder,
    setMessages,
  );
  const pollSync = usePollSync(
    api,
    workspaceId,
    userId,
    selectedConversationRef,
    threadGeneration,
    messages,
    messagesStatus === "loading" || loadingOlder,
    setMessages,
  );
  const sendInFlight = useRef(false);
  const conversationRead = useRef(0);
  const mentionInvalidations = useRef(new Set<string>());
  const directoryRead = useRef(0);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollToBottomRef = useRef(true);
  const initialConversationId = useMemo(() => {
    if (typeof window === "undefined") {
      return null;
    }
    const query = window.location.hash.split("?")[1] || "";
    const value = new URLSearchParams(query).get("conversationId");
    return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
  }, []);
  const [requestedConversationId, setRequestedConversationId] = useState<
    string | null
  >(initialConversationId);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleNotificationOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ conversationId?: string }>).detail;
      const conversationId = detail?.conversationId;
      if (
        typeof conversationId === "string" &&
        /^[0-9a-f-]{36}$/i.test(conversationId)
      ) {
        setRequestedConversationId(conversationId);
      }
    };

    window.addEventListener("apsyntra:chatroom:open", handleNotificationOpen);
    return () => {
      window.removeEventListener(
        "apsyntra:chatroom:open",
        handleNotificationOpen,
      );
    };
  }, []);

  const changeThread = useCallback(
    (id: string | null) => {
      if (selectedConversationRef.current !== id) {
        setFinding(false);
        const previous = selectedConversationRef.current;
        const pending = pendingMessageRef.current;
        if (auth && previous && pending?.media && !sendInFlight.current)
          void discardChatroomMedia(
            auth,
            workspaceId,
            previous,
            pending.id,
          ).catch(() => {});
        threadGeneration.current += 1;
        selectedConversationRef.current = id;
        lastLoadedConversationRef.current = null;
        pendingMessageRef.current = null;
        sendInFlight.current = false;
        setMessages([]);
        setMessagesStatus(id ? "loading" : "idle");
        setMessagesError("");
        setHasMoreMessages(false);
        setLoadingOlder(false);
        setComposer("");
        setPollComposerOpen(false);
        setForwardSource(null);
        setReplyTarget(null);
        setReplyJump(null);
        setReplyNotice("");

        setDraftMentions([]);
        setMentionTarget(null);
        setLoadedMessageReload(-1);
        setHighlightedMention(null);
        setMediaJump(null);
        setMentionError("");
        setMediaDraft(null);
        setRecording(false);
        setSendError("");
        setSending(false);
        setShowDetails(false);
        setManagementAction(null);
        setManagementError("");
        setManagementBusy(false);
        managementInFlight.current = false;
        messageWindowSize.current = 50;
        oldestLoadedSequence.current = null;
      }
      setSelectedConversationId(id);
    },
    [auth, workspaceId],
  );

  function navigateSection(nextSection: ChatSection) {
    changeThread(null);
    setShowDetails(false);
    setSection(nextSection);
    setMobilePanel("list");
    setQuery("");
  }

  const refreshDirectory = useCallback(
    async (showLoading = false) => {
      if (!api || !workspaceId) {
        return;
      }

      if (showLoading && !directoryLoadedRef.current) {
        setDirectoryStatus("loading");
      }

      const request = ++directoryRead.current;
      try {
        const result = await loadChatroomDirectory(api, workspaceId);
        if (request !== directoryRead.current) return;
        setContacts(result);
        setDirectoryStatus("ready");
        setDirectoryError("");
        directoryLoadedRef.current = true;
      } catch (error) {
        if (request !== directoryRead.current) return;
        setDirectoryError(errorMessage(error, "Unable to load CRM contacts."));
        if (!directoryLoadedRef.current) {
          setDirectoryStatus("error");
        }
      }
    },
    [api, workspaceId],
  );

  const refreshConversations = useCallback(
    async (showLoading = false, mentionRefresh?: string) => {
      if (!api || !workspaceId) {
        return;
      }

      if (showLoading && !conversationsLoadedRef.current) {
        setConversationStatus("loading");
      }

      if (mentionRefresh || showLoading)
        mentionInvalidations.current.add(mentionRefresh ?? "all");
      const request = ++conversationRead.current;
      try {
        const result = await loadChatroomConversations(api, workspaceId);
        if (request !== conversationRead.current) return;
        setConversations((previous) => {
          const byId = new Map(previous.map((item) => [item.id, item]));
          return result.map((row) => {
            const prior = byId.get(row.id);
            if (
              prior?.groupIdentity &&
              row.groupIdentity &&
              prior.groupIdentity.version > row.groupIdentity.version
            )
              return {
                ...row,
                title: prior.title,
                displayName: prior.displayName,
                groupIdentity: prior.groupIdentity,
              };
            return row;
          });
        });
        const targets = [...mentionInvalidations.current];
        mentionInvalidations.current.clear();
        void refreshMentions(
          result.map((row) => row.id),
          targets,
        );
        if (
          selectedConversationRef.current &&
          !result.some((row) => row.id === selectedConversationRef.current)
        ) {
          changeThread(null);
          setMobilePanel("list");
        }
        setConversationStatus("ready");
        setConversationError("");
        conversationsLoadedRef.current = true;
      } catch (error) {
        if (request !== conversationRead.current) return;
        setConversationError(
          errorMessage(error, "Unable to load Chatroom conversations."),
        );
        if (!conversationsLoadedRef.current) {
          setConversationStatus("error");
        }
      }
    },
    [api, workspaceId, changeThread, refreshMentions],
  );

  const changePreference = useCallback(
    async (
      conversation: ChatroomConversation,
      action: ConversationPreferenceAction,
      closeDialog = true,
    ) => {
      if (!api || !conversation.preferences || preferencesInFlight.current)
        return;
      preferencesInFlight.current = true;
      setPreferenceBusy(true);
      setPreferenceError("");
      try {
        await setConversationPreference(api, workspaceId, conversation, action);
        if (closeDialog) setPreferenceId(null);
        if (action.kind === "mute")
          window.dispatchEvent(
            new CustomEvent("apsyntra:notifications:refresh-data"),
          );
        await refreshConversations();
      } catch (error) {
        setPreferenceError(
          errorMessage(error, "Preference change could not be confirmed."),
        );
        await refreshConversations();
      } finally {
        preferencesInFlight.current = false;
        setPreferenceBusy(false);
      }
    },
    [api, workspaceId, refreshConversations],
  );
  const clearUnreadReminder = useCallback(
    (conversationId: string) => {
      const row = conversations.find((row) => row.id === conversationId);
      if (row?.preferences?.manualUnread)
        void changePreference(row, { kind: "unread", unread: false }, false);
    },
    [conversations, changePreference],
  );
  const openPreferences = useCallback((id: string) => {
    setPreferenceError("");
    setPreferenceId(id);
  }, []);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(
    () => () => {
      threadGeneration.current += 1;
      conversationRead.current += 1;
      mentionInvalidations.current.clear();
      directoryRead.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (!hasRuntime) {
      return;
    }

    void refreshDirectory(true);
    void refreshConversations(true);
  }, [hasRuntime, refreshDirectory, refreshConversations]);

  useEffect(() => {
    if (
      !requestedConversationId ||
      !conversations.some((row) => row.id === requestedConversationId)
    ) {
      return;
    }

    setRequestedConversationId(null);
    setSection("chats");
    setFilter(
      conversations.find((row) => row.id === requestedConversationId)?.archived
        ? "archived"
        : "all",
    );
    changeThread(requestedConversationId);
    clearUnreadReminder(requestedConversationId);
    setMobilePanel("conversation");
    setShowDetails(false);
    shouldScrollToBottomRef.current = true;
  }, [
    requestedConversationId,
    conversations,
    changeThread,
    clearUnreadReminder,
  ]);

  useEffect(() => {
    if (!realtime || !userId || !workspaceId) {
      return;
    }

    return realtime.subscribePrivateTopic(
      `chatroom:user:${userId}`,
      (payload) => {
        if (!isRecord(payload)) {
          return;
        }

        const conversationId = payload.conversation_id;
        if (
          typeof conversationId !== "string" ||
          !UUID_PATTERN.test(conversationId)
        ) {
          return;
        }

        if (
          payload.kind === "archive" ||
          payload.kind === "mute" ||
          payload.kind === "unread"
        ) {
          // Personal state only: never reload history, receipts or mentions.
          void refreshConversations();
          if (payload.kind === "mute" && !preferencesInFlight.current)
            window.dispatchEvent(
              new CustomEvent("apsyntra:notifications:refresh-data"),
            );
          return;
        }
        if (payload.kind === "customization") {
          customizationRef.current.invalidate(conversationId);
          return;
        }
        if (payload.kind === "identity") {
          // Group metadata only: no history, receipt or mention refresh.
          void refreshConversations();
          return;
        }
        if (payload.kind === "album") {
          if (selectedConversationRef.current === conversationId)
            setAlbumRevision((n) => n + 1);
          return;
        }
        if (payload.kind === "pin") {
          if (selectedConversationRef.current === conversationId)
            setPinRevision((n) => n + 1);
          return;
        }
        if (payload.kind === "poll") {
          if (typeof payload.sequence === "number")
            pollSync.enqueue(conversationId, payload.sequence);
          return;
        }
        if (payload.kind === "reaction") {
          if (typeof payload.sequence === "number")
            reactionSync.enqueue(conversationId, payload.sequence);
          return;
        }
        void refreshConversations(false, conversationId);
        if (selectedConversationRef.current === conversationId) {
          if (
            payload.kind === "message" &&
            typeof payload.sequence === "number"
          ) {
            discoveryMessageChange.current?.(payload.sequence);
            if (albumSources.current.has(payload.sequence))
              setAlbumRevision((n) => n + 1);
          }
          setMessageReload((current) => current + 1);
        }
      },
      {
        userId,
        workspaceId,
        onReconnect: () => {
          void refreshConversations(false, "all");
          void customizationRef.current.refresh();
          if (selectedConversationRef.current) {
            setPinRevision((n) => n + 1);
            setAlbumRevision((n) => n + 1);
          }
          if (selectedConversationRef.current)
            setMessageReload((current) => current + 1);
        },
      },
    );
  }, [
    realtime,
    userId,
    workspaceId,
    refreshConversations,
    reactionSync.enqueue,
    pollSync.enqueue,
  ]);

  useEffect(() => {
    if (!api || !workspaceId || typeof window === "undefined") {
      return;
    }

    const gate = createChatroomForegroundGate({
      visible: isDocumentVisible,
      online: () => window.navigator.onLine !== false,
      refresh: () => {
        void refreshConversations(false, "all");
        if (selectedConversationRef.current) {
          setMessageReload((current) => current + 1);
        }
      },
    });
    const refreshVisibleChatroom = () => gate.wake();
    const visibilityChanged = () => {
      if (isDocumentVisible()) gate.wake();
      else gate.pause();
    };
    const offline = () => gate.pause();
    const interval = window.setInterval(refreshVisibleChatroom, 30000);
    window.addEventListener("focus", refreshVisibleChatroom);
    window.addEventListener("online", refreshVisibleChatroom);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visibilityChanged);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisibleChatroom);
      window.removeEventListener("online", refreshVisibleChatroom);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [api, workspaceId, refreshConversations]);

  useEffect(() => {
    if (!api || !workspaceId || !selectedConversationId) {
      setMessages([]);
      setMessagesStatus("idle");
      setMessagesError("");
      setHasMoreMessages(false);
      lastLoadedConversationRef.current = null;
      return;
    }

    let active = true;
    const generation = threadGeneration.current;
    const isCurrent = () => active && generation === threadGeneration.current;
    const firstLoad =
      lastLoadedConversationRef.current !== selectedConversationId;
    lastLoadedConversationRef.current = selectedConversationId;

    if (firstLoad) {
      setMessages([]);
      setMessagesStatus("loading");
      setMessagesError("");
      setHasMoreMessages(false);
      shouldScrollToBottomRef.current = oldestLoadedSequence.current === null;
    }

    loadChatroomMessageWindow(
      api,
      workspaceId,
      selectedConversationId,
      messageWindowSize.current,
      oldestLoadedSequence.current,
    )
      .then(async (page) => {
        if (!isCurrent()) return;
        oldestLoadedSequence.current = page.messages[0]?.sequence ?? null;
        messageWindowSize.current = Math.max(50, page.messages.length);
        setMessages((current) => {
          const previous = new Map(
            current.map((message) => [message.id, message]),
          );
          return pollSync.reconcile(
            reactionSync.reconcile(
              page.messages.map((message) =>
                preserveNewerPoll(
                  previous.get(message.id),
                  preserveNewerReactions(previous.get(message.id), message),
                ),
              ),
            ),
          );
        });
        setLoadedMessageReload(messageReload);
        setHasMoreMessages(page.hasMore);
        setLoadingOlder(false);
        setMessagesStatus("ready");
        setMessagesError("");

        const latestMessage = page.messages[page.messages.length - 1];
        if (latestMessage) {
          const acknowledged = await receiptCoordinator.acknowledge({
            api,
            workspaceId,
            userId,
            conversationId: selectedConversationId,
            generation,
            sequence: latestMessage.sequence,
            visible: isDocumentVisible,
            isCurrent,
          });
          if (isCurrent() && acknowledged) void refreshConversations();
        }
      })
      .catch((error) => {
        if (!isCurrent()) return;
        setMessagesError(
          errorMessage(error, "Unable to load conversation messages."),
        );
        setMessagesStatus(firstLoad ? "error" : "ready");
        setMentionTarget(null);
        setLoadingOlder(false);
      });

    return () => {
      active = false;
    };
  }, [
    api,
    workspaceId,
    selectedConversationId,
    messageReload,
    userId,
    receiptCoordinator,
    refreshConversations,
    reactionSync.reconcile,
    pollSync.reconcile,
  ]);

  // Reuse the original authorized timeline and its existing attachment viewer.
  // Focus only after the Details overlay closes, including narrow/mobile layouts.
  useEffect(() => {
    if (showDetails || !mediaJump) return;
    setMediaJump(null);
    if (
      selectedConversationId !== mediaJump.conversationId ||
      !messages.some(
        (message) =>
          message.id === mediaJump.messageId &&
          message.media &&
          !message.deletedAt,
      )
    )
      return;
    const row = document.getElementById(
      "chatroom-message-" + mediaJump.messageId,
    );
    if (!row) return;
    shouldScrollToBottomRef.current = false;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  }, [showDetails, mediaJump, selectedConversationId, messages]);

  useEffect(() => {
    if (
      !replyJump ||
      replyJump.conversationId !== selectedConversationId ||
      loadingOlder
    )
      return;
    const row = document.getElementById(
      "chatroom-message-" + replyJump.messageId,
    );
    if (row && messages.some((message) => message.id === replyJump.messageId)) {
      shouldScrollToBottomRef.current = false;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center" });
      setReplyJump(null);
      setReplyNotice("");
    } else if (hasMoreMessages && messages[0]?.sequence > replyJump.sequence) {
      setReplyNotice("Select the quote again to load another older page.");
    } else {
      setReplyJump(null);
      setReplyNotice("Original message unavailable.");
    }
  }, [
    replyJump,
    selectedConversationId,
    messages,
    loadingOlder,
    hasMoreMessages,
  ]);

  useEffect(() => {
    const list = messageListRef.current;
    if (list && shouldScrollToBottomRef.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages.length, selectedConversationId]);

  const selectedConversation = useMemo(
    () =>
      conversations.find(
        (conversation) => conversation.id === selectedConversationId,
      ) ?? null,
    [conversations, selectedConversationId],
  );

  const groupAvatar = useGroupAvatar(
    auth,
    workspaceId,
    selectedConversationId ?? "",
    selectedConversation?.groupIdentity?.avatar ?? null,
  );
  const applyGroupIdentity = useCallback((result: GroupIdentityResult) => {
    setConversations((rows) =>
      rows.map((row) =>
        row.id === result.conversationId &&
        row.groupIdentity &&
        row.groupIdentity.version <= result.identity.version
          ? {
              ...row,
              groupIdentity: result.identity,
              title: result.title,
              displayName: result.title,
            }
          : row,
      ),
    );
  }, []);

  const replySource = useMemo(
    () =>
      replyTarget
        ? (messages.find((message) => message.id === replyTarget) ?? null)
        : null,
    [replyTarget, messages],
  );

  const mentionsEnabled =
    mentionInbox.supported &&
    Boolean(
      selectedConversationId && mentionInbox.rows[selectedConversationId],
    );
  const selectedMentions = selectedConversationId
    ? (mentionInbox.rows[selectedConversationId] ?? [])
    : [];

  // A mention is acknowledged only after its exact message has been opened.
  // Ordinary conversation read receipts remain independent of mention state.
  useEffect(() => {
    if (
      !mentionTarget ||
      !api ||
      mentionTarget.conversationId !== selectedConversationId ||
      messagesStatus !== "ready" ||
      loadedMessageReload < mentionTarget.minReload ||
      section !== "chats" ||
      mobilePanel !== "conversation" ||
      !isDocumentVisible()
    )
      return;
    const target = mentionTarget.mention;
    const message = messages.find((row) => row.id === target.messageId);
    if (!message && hasMoreMessages && messages[0]?.sequence > target.sequence)
      return;
    const element = document.getElementById(
      "chatroom-message-" + target.messageId,
    );
    if (
      !message ||
      message.deletedAt ||
      !element ||
      !message.mentions?.some((row) => row.userId === userId) ||
      (message.revision ?? 0) < target.introducedRevision
    ) {
      setMentionTarget(null);
      setMentionError("This mention is no longer available.");
      void refreshConversations(false, mentionTarget.conversationId);
      return;
    }
    shouldScrollToBottomRef.current = false;
    element.scrollIntoView({ block: "center" });
    setHighlightedMention(message.id);
    setMentionTarget(null);
    const generation = threadGeneration.current;
    void acknowledgeMention(
      api,
      workspaceId,
      mentionTarget.conversationId,
      target,
    )
      .then(() => {
        if (generation === threadGeneration.current)
          void refreshConversations(false, mentionTarget.conversationId);
      })
      .catch(() => {
        if (generation === threadGeneration.current)
          setMentionError(
            "Mention read was not confirmed. Open the mention again to retry.",
          );
      });
  }, [
    api,
    workspaceId,
    userId,
    selectedConversationId,
    mentionTarget,
    messages,
    messagesStatus,
    loadedMessageReload,
    hasMoreMessages,
    section,
    mobilePanel,
    refreshConversations,
  ]);

  useEffect(() => {
    if (!mentionInbox.supported && filter === "mentions") setFilter("all");
  }, [mentionInbox.supported, filter]);

  const archiveSupported = conversations.some(
    (row) => row.archived !== undefined,
  );
  useEffect(() => {
    if (
      !archiveSupported &&
      filter === "archived" &&
      conversationStatus === "ready"
    )
      setFilter("all");
  }, [archiveSupported, filter, conversationStatus]);

  const changeArchive = useCallback(
    async (conversation: ChatroomConversation) => {
      if (
        !api ||
        conversation.archived === undefined ||
        archiveInFlight.current
      )
        return;
      archiveInFlight.current = true;
      setArchiveBusy(conversation.id);
      setArchiveNotice("");
      setArchiveError("");
      try {
        const result = await setChatroomArchived(
          api,
          workspaceId,
          conversation,
          !conversation.archived,
        );
        // Reconcile using the authoritative list, not stale optimistic state.
        await refreshConversations();
        setArchiveNotice(
          result.archived ? "Conversation archived." : "Conversation restored.",
        );
      } catch (error) {
        setArchiveError(
          errorMessage(
            error,
            "Archive change was not confirmed. Refreshing conversations.",
          ),
        );
        await refreshConversations();
      } finally {
        archiveInFlight.current = false;
        setArchiveBusy(null);
      }
    },
    [api, workspaceId, refreshConversations],
  );

  const filteredConversations = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    return conversations.filter((conversation) => {
      if (Boolean(conversation.archived) !== (filter === "archived"))
        return false;
      if (
        filter === "unread" &&
        conversation.unreadCount === 0 &&
        !conversation.preferences?.manualUnread
      ) {
        return false;
      }
      if (
        filter === "mentions" &&
        !mentionInbox.rows[conversation.id]?.length
      ) {
        return false;
      }
      if (filter === "groups" && conversation.kind !== "group") {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const searchable = [
        conversationTitle(conversation),
        conversation.lastMessage?.body ?? "",
        ...conversation.participants.map((participant) => participant.name),
      ]
        .join(" ")
        .toLocaleLowerCase();

      return searchable.includes(normalizedQuery);
    });
  }, [conversations, filter, query, mentionInbox.rows]);

  const filteredContacts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) {
      return contacts;
    }

    return contacts.filter((contact) =>
      [
        contact.name,
        contact.departmentName ?? "",
        contact.position ?? "",
        contact.company ?? "",
        contact.employeeId ?? "",
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    );
  }, [contacts, query]);

  async function openDirectConversation(contact: ChatroomContact) {
    if (!api || !workspaceId || contact.id === userId || openContactId) {
      return;
    }

    setOpenContactId(contact.id);
    setDirectoryError("");

    try {
      const result = await openChatroomDirect(api, workspaceId, contact.id);
      setSection("chats");
      setFilter("all");
      changeThread(result.id);
      setMobilePanel("conversation");
      setShowDetails(false);
      shouldScrollToBottomRef.current = true;
      await refreshConversations();
    } catch (error) {
      setDirectoryError(
        errorMessage(error, `Unable to open a chat with ${contact.name}.`),
      );
    } finally {
      setOpenContactId(null);
    }
  }

  async function createGroupConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!api || !workspaceId || creatingGroup) {
      return;
    }

    const title = groupTitle.trim();
    const participantIds = Array.from(new Set(groupParticipantIds)).filter(
      (participantId) => participantId !== userId,
    );

    if (!title) {
      setGroupError("Enter a group name.");
      return;
    }

    if (participantIds.length < 2) {
      setGroupError("Choose at least two other active CRM accounts.");
      return;
    }

    setCreatingGroup(true);
    setGroupError("");

    try {
      const result = await createChatroomGroup(
        api,
        workspaceId,
        title,
        participantIds,
      );
      setGroupDialogOpen(false);
      setGroupTitle("");
      setGroupParticipantIds([]);
      setSection("chats");
      setFilter("all");
      changeThread(result.id);
      setMobilePanel("conversation");
      setShowDetails(true);
      shouldScrollToBottomRef.current = true;
      await refreshConversations();
    } catch (error) {
      setGroupError(
        errorMessage(error, "Unable to create the group conversation."),
      );
    } finally {
      setCreatingGroup(false);
    }
  }

  async function sendPoll(
    clientId: string,
    question: string,
    options: string[],
  ) {
    if (
      !api ||
      !workspaceId ||
      !selectedConversationId ||
      !selectedConversation?.pollSupported ||
      selectedConversation.kind !== "group" ||
      sendInFlight.current ||
      recording
    )
      throw new Error("Poll composer is no longer available.");
    const generation = threadGeneration.current;
    sendInFlight.current = true;
    setSending(true);
    try {
      const result = await createChatroomPoll(
        api,
        workspaceId,
        selectedConversationId,
        clientId,
        question,
        options,
      );
      if (generation !== threadGeneration.current) {
        void refreshConversations();
        return;
      }
      setPollComposerOpen(false);
      shouldScrollToBottomRef.current = true;
      setMessages((current) => mergeMessages(current, [result.message]));
      setMessageReload((current) => current + 1);
      void refreshConversations();
    } finally {
      if (generation === threadGeneration.current) {
        sendInFlight.current = false;
        setSending(false);
      }
    }
  }

  async function sendMessage(quickEmoji?: string) {
    if (
      !api ||
      !workspaceId ||
      !selectedConversationId ||
      sendInFlight.current ||
      recording
    ) {
      return;
    }

    let prepared: ReturnType<typeof prepareMentionDraft>;
    try {
      prepared = prepareMentionDraft(
        quickEmoji ?? composer,
        quickEmoji ? [] : draftMentions,
      );
    } catch (error) {
      setSendError(errorMessage(error, "Invalid mention draft."));
      return;
    }
    const { body, mentions } = prepared;
    if (mentions.length && !mentionsEnabled) {
      setSendError(
        "Mentions are unavailable. Reopen this conversation and retry.",
      );
      return;
    }
    const mentionKey = JSON.stringify(mentions);
    if (
      (!body && !mediaDraft) ||
      (mediaDraft && (!auth || !selectedConversation?.mediaSupported))
    ) {
      return;
    }

    let pending = pendingMessageRef.current;
    const samePending =
      pending &&
      pending.body === body &&
      pending.media === mediaDraft &&
      pending.mentions === mentionKey &&
      pending.replyToMessageId === replyTarget;
    if (
      !samePending &&
      replyTarget &&
      (!replySource || replySource.deletedAt)
    ) {
      setSendError(
        "Original message is no longer available. Cancel the reply to send your draft.",
      );
      return;
    }
    if (!samePending) {
      try {
        pending = {
          body,
          id: createClientMessageId(),
          media: mediaDraft,
          mentions: mentionKey,
          replyToMessageId: replyTarget,
        };
      } catch (error) {
        setSendError(errorMessage(error, "Unable to prepare this message."));
        return;
      }
      pendingMessageRef.current = pending;
    }
    if (!pending) return;

    const generation = threadGeneration.current;
    sendInFlight.current = true;
    setSending(true);
    setSendError("");

    try {
      const result =
        mediaDraft && auth
          ? await sendChatroomMedia(
              api,
              auth,
              workspaceId,
              selectedConversationId,
              pending.id,
              mediaDraft,
              body,
              mentions,
              pending.replyToMessageId,
            )
          : await sendChatroomMessage(
              api,
              workspaceId,
              selectedConversationId,
              pending.id,
              body,
              mentions,
              pending.replyToMessageId,
            );

      if (generation !== threadGeneration.current) {
        void refreshConversations();
        return;
      }
      pendingMessageRef.current = null;
      setComposer("");
      setReplyTarget(null);
      setDraftMentions([]);
      setMediaDraft(null);
      shouldScrollToBottomRef.current = true;
      setMessages((current) => mergeMessages(current, [result.message]));
      setMessageReload((current) => current + 1);
      void refreshConversations();
    } catch (error) {
      if (generation !== threadGeneration.current && pending.media && auth)
        void discardChatroomMedia(
          auth,
          workspaceId,
          selectedConversationId,
          pending.id,
        ).catch(() => {});
      if (generation === threadGeneration.current)
        setSendError(
          errorMessage(
            error,
            "Message was not confirmed. Retry to safely resubmit.",
          ),
        );
    } finally {
      if (generation === threadGeneration.current) {
        sendInFlight.current = false;
        setSending(false);
      }
    }
  }

  async function discardMediaDraft() {
    if (sendInFlight.current) return;
    const pending = pendingMessageRef.current;
    const generation = threadGeneration.current;
    if (pending?.media && auth && selectedConversationId) {
      sendInFlight.current = true;
      setSending(true);
      try {
        await discardChatroomMedia(
          auth,
          workspaceId,
          selectedConversationId,
          pending.id,
        );
      } catch {
        if (generation === threadGeneration.current)
          setSendError(
            "Draft cleared locally; upload cleanup was not confirmed. Refreshing messages.",
          );
      } finally {
        if (generation === threadGeneration.current) {
          sendInFlight.current = false;
          setSending(false);
        }
      }
    }
    if (generation !== threadGeneration.current) return;
    pendingMessageRef.current = null;
    setMediaDraft(null);
    setMessageReload((current) => current + 1);
    void refreshConversations();
  }

  const loadOlderMessages = useCallback(() => {
    if (
      !api ||
      !workspaceId ||
      !selectedConversationId ||
      !hasMoreMessages ||
      loadingOlder ||
      messages.length === 0
    )
      return;
    setLoadingOlder(true);
    shouldScrollToBottomRef.current = false;
    messageWindowSize.current =
      Math.max(messageWindowSize.current, messages.length) + 50;
    setMessageReload((current) => current + 1);
  }, [
    api,
    workspaceId,
    selectedConversationId,
    hasMoreMessages,
    loadingOlder,
    messages.length,
  ]);

  const openManagement = useCallback((action: ManagementAction) => {
    if (
      managementInFlight.current ||
      selectedConversationRef.current !== action.conversationId
    )
      return;
    setManagementError("");
    setManagementAction(action);
  }, []);

  async function executeManagement(
    action: ManagementAction,
    value: string,
    participantIds: string[],
    mentions?: MentionOccurrence[],
  ) {
    if (
      !api ||
      !workspaceId ||
      managementInFlight.current ||
      selectedConversationRef.current !== action.conversationId
    )
      return;
    const generation = threadGeneration.current;
    const conversationId = action.conversationId;
    managementInFlight.current = true;
    setManagementBusy(true);
    setManagementError("");
    try {
      if (action.kind === "edit-message" || action.kind === "delete-message") {
        const revision = action.message.revision;
        if (revision === null)
          throw new Error("Message management is unavailable.");
        const draft =
          action.kind === "edit-message" && mentions !== undefined
            ? prepareMentionDraft(value, mentions)
            : { body: value, mentions: undefined };
        const updated =
          action.kind === "edit-message"
            ? await editChatroomMessage(
                api,
                workspaceId,
                conversationId,
                action.message.id,
                revision,
                draft.body,
                draft.mentions,
              )
            : await deleteChatroomMessage(
                api,
                workspaceId,
                conversationId,
                action.message.id,
                revision,
              );
        if (generation === threadGeneration.current) {
          setMessages((current) => mergeMessages(current, [updated]));
          discoveryMessageChange.current?.(updated.sequence);
          setMessageReload((current) => current + 1);
        }
      } else if (action.kind === "delete-conversation") {
        await deleteChatroomConversation(
          api,
          workspaceId,
          conversationId,
          action.lastSequence,
        );
        if (generation === threadGeneration.current) {
          changeThread(null);
          setMobilePanel("list");
        }
      } else if (
        action.kind === "add-member" ||
        action.kind === "remove-member"
      ) {
        if (action.kind === "add-member" && participantIds.length) {
          await addChatroomGroupMembers(
            api,
            workspaceId,
            conversationId,
            participantIds,
          );
        } else {
          const participantId =
            action.kind === "add-member" ? value : action.participant.id;
          await changeChatroomGroupMember(
            api,
            workspaceId,
            conversationId,
            participantId,
            action.kind === "add-member",
          );
        }
        if (generation === threadGeneration.current)
          setMessageReload((current) => current + 1);
      }
      await refreshConversations(false, conversationId);
      if (generation === threadGeneration.current) setManagementAction(null);
    } catch (error) {
      if (generation === threadGeneration.current) {
        setManagementError(
          errorMessage(error, "Change was not confirmed. Refresh and retry."),
        );
        setMessageReload((current) => current + 1);
        void refreshConversations(false, conversationId);
      }
    } finally {
      if (generation === threadGeneration.current) {
        managementInFlight.current = false;
        setManagementBusy(false);
      }
    }
  }

  function handleComposerChange(value: string, mentions: MentionOccurrence[]) {
    if (
      pendingMessageRef.current?.body !== value.trim() ||
      pendingMessageRef.current?.mentions !==
        JSON.stringify(prepareMentionDraft(value, mentions).mentions)
    )
      pendingMessageRef.current = null;
    setComposer(value);
    setDraftMentions(mentions);
  }

  const openMention = useCallback(
    (conversationId: string, mention: UnreadMention) => {
      setSection("chats");
      changeThread(conversationId);
      setMobilePanel("conversation");
      setShowDetails(false);
      setMentionError("");
      setHighlightedMention(null);
      setMentionTarget({
        conversationId,
        mention,
        minReload: messageReload + 1,
      });
      shouldScrollToBottomRef.current = false;
      oldestLoadedSequence.current = Math.min(
        oldestLoadedSequence.current ?? mention.sequence,
        mention.sequence,
      );
      setMessageReload((current) => current + 1);
    },
    [changeThread, messageReload],
  );
  const selectConversation = useCallback(
    (conversationId: string) => {
      clearUnreadReminder(conversationId);
      const unread = mentionInbox.rows[conversationId];
      if (filter === "mentions" && unread?.length) {
        openMention(conversationId, unread[unread.length - 1]);
        return;
      }
      setSection("chats");
      changeThread(conversationId);
      setMobilePanel("conversation");
      setShowDetails(false);
      shouldScrollToBottomRef.current = true;
    },
    [changeThread, filter, mentionInbox.rows, openMention, clearUnreadReminder],
  );

  function toggleGroupParticipant(participantId: string, checked: boolean) {
    setGroupParticipantIds((current) => {
      if (checked) {
        return current.includes(participantId)
          ? current
          : [...current, participantId];
      }

      return current.filter((id) => id !== participantId);
    });
  }

  const selectedTitle = selectedConversation
    ? conversationTitle(selectedConversation)
    : "Chatroom";
  const isMessagingSection = section === "chats" || section === "contacts";

  function sectionNavigation(mobile: boolean) {
    return h(
      "nav",
      {
        className: mobile ? "chatroom-mobile-nav" : "chatroom-nav",
        "aria-label": "Chatroom sections",
      },
      NAV_ITEMS.map((item) =>
        h(
          "button",
          {
            key: item.id,
            type: "button",
            className:
              "chatroom-nav-item" +
              (mobile ? " chatroom-nav-item--mobile" : "") +
              (section === item.id ? " is-active" : ""),
            "aria-label": item.label,
            "aria-current": section === item.id ? "page" : undefined,
            onClick: () => navigateSection(item.id),
          },
          h(Icon, { name: item.icon }),
          h("span", { className: "chatroom-nav-label" }, item.label),
        ),
      ),
    );
  }
  const listHeader =
    section === "contacts"
      ? "Contacts"
      : section === "stories"
        ? "Stories"
        : filter === "archived"
          ? "Archived Chats"
          : "Messages";

  const groupChoices = useMemo(
    () =>
      groupDialogOpen
        ? contacts.filter(
            (c) =>
              c.id !== userId &&
              [c.name, c.departmentName, c.position]
                .join(" ")
                .toLocaleLowerCase()
                .includes(groupQuery.trim().toLocaleLowerCase()),
          )
        : [],
    [contacts, userId, groupDialogOpen, groupQuery],
  );
  const conversationRows = useMemo(
    () =>
      filteredConversations.map((conversation) => {
        const row = h(ConversationRow, {
          key: conversation.id,
          conversation,
          currentUserId: userId,
          active: conversation.id === selectedConversationId,
          avatarUrl:
            conversation.id === selectedConversationId ? groupAvatar.url : "",
          mentionCount: mentionInbox.rows[conversation.id]?.length ?? 0,
          now: preferenceClock,
          onSelect: () => selectConversation(conversation.id),
        });
        if (conversation.archived === undefined) return row;
        const label = conversation.archived
          ? "Restore conversation"
          : "Archive conversation";
        return h(
          "div",
          {
            key: conversation.id,
            className:
              "chatroom-archive-row" +
              (conversation.preferences ? " has-preferences" : ""),
            "data-conversation-id": conversation.id,
          },
          row,
          h(
            "button",
            {
              type: "button",
              className: "chatroom-archive-action",
              "aria-label": label + ": " + conversationTitle(conversation),
              title: label,
              disabled: archiveBusy !== null,
              onClick: () => void changeArchive(conversation),
            },
            h(conversation.archived ? ArchiveRestore : Archive, {
              size: 18,
              "aria-hidden": true,
            }),
          ),
          conversation.preferences
            ? h(
                "button",
                {
                  type: "button",
                  className: "chatroom-archive-action",
                  "aria-label":
                    "Conversation options: " + conversationTitle(conversation),
                  title: "Conversation options",
                  onClick: () => openPreferences(conversation.id),
                  disabled: preferenceBusy,
                },
                h(Ellipsis, { size: 20, "aria-hidden": true }),
              )
            : null,
        );
      }),
    [
      filteredConversations,
      userId,
      selectedConversationId,
      groupAvatar.url,
      mentionInbox.rows,
      selectConversation,
      archiveBusy,
      changeArchive,
      preferenceClock,
      preferenceBusy,
      openPreferences,
    ],
  );
  const listContent: ReactNode =
    section === "chats"
      ? conversationStatus === "loading" && conversations.length === 0
        ? h(
            "div",
            { className: "chatroom-list-state" },
            "Loading conversations…",
          )
        : conversationStatus === "error" && conversations.length === 0
          ? h(EmptyState, {
              icon: "message-circle",
              title: "Messages unavailable",
              description: conversationError || "Unable to load conversations.",
              action: h(
                "button",
                {
                  type: "button",
                  className: "chatroom-secondary-button",
                  onClick: () => void refreshConversations(true),
                },
                "Retry",
              ),
            })
          : filteredConversations.length > 0
            ? conversationRows
            : h(EmptyState, {
                icon: "messages-square",
                title:
                  filter === "archived" && !query
                    ? "No archived chats"
                    : query || filter !== "all"
                      ? "No matching chats"
                      : "No conversations yet",
                description:
                  filter === "archived" && !query
                    ? "Archived conversations remain available here, including their messages and files."
                    : query || filter !== "all"
                      ? "Try another search or conversation filter."
                      : "Start a private chat from Contacts or create a group conversation.",
                action:
                  query || filter !== "all"
                    ? h(
                        "button",
                        {
                          type: "button",
                          className: "chatroom-secondary-button",
                          onClick: () => {
                            setQuery("");
                            setFilter("all");
                          },
                        },
                        "Clear filters",
                      )
                    : h(
                        "button",
                        {
                          type: "button",
                          className: "chatroom-secondary-button",
                          onClick: () => navigateSection("contacts"),
                        },
                        "Find people",
                      ),
              })
      : section === "contacts"
        ? directoryStatus === "loading" && contacts.length === 0
          ? h(
              "div",
              { className: "chatroom-list-state" },
              "Loading active CRM accounts…",
            )
          : directoryStatus === "error" && contacts.length === 0
            ? h(EmptyState, {
                icon: "users",
                title: "Contacts unavailable",
                description:
                  directoryError || "Unable to load active CRM accounts.",
                action: h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    onClick: () => void refreshDirectory(true),
                  },
                  "Retry",
                ),
              })
            : filteredContacts.length > 0
              ? filteredContacts.map((contact) =>
                  h(ContactRow, {
                    key: contact.id,
                    contact,
                    isSelf: contact.id === userId,
                    busy: openContactId === contact.id,
                    onOpen: () => void openDirectConversation(contact),
                  }),
                )
              : h(EmptyState, {
                  icon: "user-round-search",
                  title: "No matching contacts",
                  description:
                    "Try another name, department, position or company.",
                })
        : h(EmptyState, {
            icon: "circle-dot",
            title: "Stories are not part of this release",
            description:
              "Chatroom supports persistent private and group messaging, including voice messages.",
          });

  const changeReplyTarget = useCallback((messageId: string | null) => {
    if (sendInFlight.current || pendingMessageRef.current?.media) return;
    pendingMessageRef.current = null;
    setReplyTarget(messageId);
    setSendError("");
    composerRef.current?.querySelector("textarea")?.focus();
  }, []);

  const jumpToReplySource = useCallback(
    (reply: Exclude<ChatroomReply, { status: "unavailable" }>) => {
      if (!selectedConversationId || loadingOlder) return;
      setReplyNotice("");
      setFinding(false);
      setReplyJump({
        conversationId: selectedConversationId,
        messageId: reply.messageId,
        sequence: reply.sequence,
      });
      if (
        !messages.some((message) => message.id === reply.messageId) &&
        hasMoreMessages &&
        messages[0]?.sequence > reply.sequence
      ) {
        // At most one explicitly requested older page per activation.
        loadOlderMessages();
      }
    },
    [
      selectedConversationId,
      messages,
      hasMoreMessages,
      loadingOlder,
      loadOlderMessages,
    ],
  );

  const replyControlsDisabled =
    sending || Boolean(mediaDraft && pendingMessageRef.current?.media);
  const timelineRows = useMemo(() => {
    if (!selectedConversation) return null;
    let previous = "";
    return messages.map((message) => {
      const day = formatTime(message.createdAt, calendar);
      const divider = day !== previous;
      previous = day;
      return h(
        Fragment,
        { key: message.id },
        divider ? h("div", { className: "chatroom-date-divider" }, day) : null,
        h(MessageBubble, {
          key: message.id,
          message,
          outgoing: message.senderId === userId,
          group: selectedConversation.kind === "group",
          mentionTarget: highlightedMention === message.id,
          onReply:
            message.reply !== undefined && !message.deletedAt
              ? () => changeReplyTarget(message.id)
              : undefined,
          onAlbum:
            selectedConversation.kind === "group" &&
            selectedConversation.discoverySupported &&
            isAlbumMedia(message.media) &&
            !message.deletedAt &&
            !message.poll
              ? () =>
                  setAlbumRequest({
                    conversationId: selectedConversation.id,
                    sourceId: message.id,
                    create: true,
                  })
              : undefined,
          onPin:
            selectedConversation.discoverySupported &&
            !message.deletedAt &&
            !message.poll
              ? () => {
                  if (!api || pinPending.current) return;
                  pinPending.current = true;
                  const generation = threadGeneration.current;
                  void setPin(
                    api,
                    workspaceId,
                    selectedConversation.id,
                    message.id,
                    true,
                  )
                    .then(() => {
                      if (threadGeneration.current === generation) {
                        setPinRevision((n) => n + 1);
                        setPinsOpen(true);
                        setFinding(false);
                      }
                    })
                    .catch((error) => {
                      if (threadGeneration.current === generation)
                        setReplyNotice(
                          errorMessage(error, "Unable to pin message."),
                        );
                    })
                    .finally(() => {
                      pinPending.current = false;
                    });
                }
              : undefined,
          onForward:
            message.forwarded !== undefined &&
            !message.deletedAt &&
            !message.poll &&
            message.revision !== null
              ? () =>
                  setForwardSource({
                    conversationId: selectedConversation.id,
                    message,
                  })
              : undefined,
          onJumpReply: jumpToReplySource,
          nickname: customization.value?.nicknames[message.senderId],
          reactionShortcuts: customization.value?.shortcuts,
          replyDisabled: replyControlsDisabled,
          userId,
          onReaction: (desired, expected) =>
            reactionSync.change(
              selectedConversation.id,
              message,
              desired,
              expected,
            ),
          onVote: (desired, expected) =>
            pollSync.change(
              selectedConversation.id,
              message,
              desired,
              expected,
            ),
          media:
            message.media && !message.deletedAt && auth
              ? h(MediaContent, {
                  key: message.media.objectPath,
                  media: message.media,
                  auth,
                  workspaceId,
                  conversationId: selectedConversation.id,
                  senderId: message.senderId,
                })
              : undefined,
          onEdit:
            selectedConversation.managementVersion &&
            message.senderId === userId &&
            message.revision !== null &&
            !message.poll &&
            !message.deletedAt
              ? () =>
                  openManagement({
                    kind: "edit-message",
                    conversationId: selectedConversation.id,
                    message,
                  })
              : undefined,
          onDelete:
            selectedConversation.managementVersion &&
            message.senderId === userId &&
            message.revision !== null &&
            !message.deletedAt
              ? () =>
                  openManagement({
                    kind: "delete-message",
                    conversationId: selectedConversation.id,
                    message,
                  })
              : undefined,
        }),
      );
    });
  }, [
    selectedConversation,
    api,
    messages,
    userId,
    highlightedMention,
    auth,
    workspaceId,
    openManagement,
    changeReplyTarget,
    jumpToReplySource,
    replyControlsDisabled,
    reactionSync.change,
    pollSync.change,
    customization.value,
  ]);
  const threadContent = !isMessagingSection
    ? h(EmptyState, {
        icon: "circle-dot",
        title: "Stories are not enabled",
        description:
          "This release focuses on persistent messaging, receipts and real-time conversation updates.",
      })
    : !selectedConversationId
      ? h(EmptyState, {
          icon: "message-circle",
          title:
            section === "contacts"
              ? "Choose an active CRM account"
              : "Select a conversation",
          description:
            section === "contacts"
              ? "Select a contact to open or resume a private conversation."
              : "Choose a conversation or start a new private or group chat.",
          action:
            section === "chats"
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-primary-button",
                    onClick: () => navigateSection("contacts"),
                  },
                  h(Icon, { name: "plus", size: 16 }),
                  "New conversation",
                )
              : null,
        })
      : !selectedConversation
        ? h(
            "div",
            { className: "chatroom-list-state" },
            "Loading conversation…",
          )
        : h(
            "div",
            { className: "chatroom-thread-inner" },
            h(
              "header",
              { className: "chatroom-thread-header" },
              h(
                "div",
                { className: "chatroom-thread-person" },
                h(Avatar, {
                  name: selectedTitle,
                  large: true,
                  imageUrl: groupAvatar.url,
                }),
                h(
                  "div",
                  { className: "chatroom-thread-person-copy" },
                  h("h2", null, selectedTitle),
                  selectedConversation.kind === "direct" &&
                    customization.value?.nicknames[
                      selectedConversation.participants.find(
                        (p) => p.id !== userId,
                      )?.id || ""
                    ]
                    ? h(
                        "p",
                        { className: "chatroom-thread-nickname" },
                        customization.value.nicknames[
                          selectedConversation.participants.find(
                            (p) => p.id !== userId,
                          )?.id || ""
                        ],
                      )
                    : null,
                  h(
                    "p",
                    null,
                    selectedConversation.kind === "group"
                      ? `${selectedConversation.participants.length} participants`
                      : "Private conversation",
                  ),
                ),
              ),
              h(
                "div",
                { className: "chatroom-thread-actions" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-icon-button",
                    ref: findButton,
                    title: selectedConversation.discoverySupported
                      ? "Search conversation"
                      : "Search loaded messages",
                    "aria-label": selectedConversation.discoverySupported
                      ? "Search conversation"
                      : "Search loaded messages",
                    "aria-expanded": finding,
                    onClick: () => {
                      setPinsOpen(false);
                      setFinding((value) => !value);
                    },
                  },
                  h(Search, { size: 18, "aria-hidden": true }),
                ),
                selectedConversation.discoverySupported
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "chatroom-icon-button",
                        title: "Pinned messages",
                        "aria-label": "Pinned messages",
                        onClick: () => {
                          setFinding(false);
                          setPinsOpen((value) => !value);
                        },
                      },
                      h(Pin, { size: 18, "aria-hidden": true }),
                    )
                  : null,
                h(IconButton, {
                  label: "Conversation details",
                  icon: "info",
                  onClick: () => setShowDetails((current) => !current),
                }),
                h(IconButton, {
                  label: "Back to conversations",
                  icon: "arrow-left",
                  className: "chatroom-mobile-back",
                  onClick: () => navigateSection("chats"),
                }),
              ),
            ),
            api &&
              selectedConversation.discoverySupported &&
              (finding || pinsOpen)
              ? h(DiscoveryPanel, {
                  key:
                    workspaceId +
                    userId +
                    selectedConversation.id +
                    (pinsOpen ? "pins" : "search"),
                  api,
                  auth,
                  subscribeMessageChanges: subscribeDiscoveryChanges,
                  workspace: workspaceId,
                  conversation: selectedConversation.id,
                  mode: pinsOpen ? "pins" : "search",
                  revision: pinRevision,
                  close: () => {
                    setFinding(false);
                    setPinsOpen(false);
                  },
                })
              : finding
                ? h(ThreadSearch, {
                    key: "find-" + selectedConversation.id,
                    messages,
                    close: () => {
                      setFinding(false);
                      findButton.current?.focus();
                    },
                  })
                : null,
            selectedMentions.length > 0
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-mention-jump",
                    disabled: Boolean(mentionTarget),
                    onClick: () =>
                      openMention(
                        selectedConversation.id,
                        selectedMentions[selectedMentions.length - 1],
                      ),
                  },
                  `View mention (${selectedMentions.length})`,
                )
              : null,
            mentionError
              ? h(
                  "p",
                  { className: "chatroom-inline-error", role: "alert" },
                  mentionError,
                )
              : null,
            replyNotice
              ? h(
                  "p",
                  { className: "chatroom-reply-notice", role: "status" },
                  replyNotice,
                )
              : null,
            h(
              "div",
              {
                className: "chatroom-message-timeline",
                ref: messageListRef,
                onScroll: (event: { currentTarget: HTMLDivElement }) => {
                  const list = event.currentTarget;
                  shouldScrollToBottomRef.current =
                    list.scrollHeight - list.scrollTop - list.clientHeight <
                    120;
                },
                "aria-live": "polite",
                "aria-relevant": "additions text",
              },
              hasMoreMessages
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "chatroom-load-older",
                      disabled: loadingOlder,
                      onClick: () => void loadOlderMessages(),
                    },
                    loadingOlder
                      ? "Loading older messages…"
                      : "Load older messages",
                  )
                : null,
              messagesStatus === "loading" && messages.length === 0
                ? h(
                    "div",
                    { className: "chatroom-list-state" },
                    "Loading messages…",
                  )
                : null,
              messagesError
                ? h(
                    "div",
                    { className: "chatroom-inline-error", role: "alert" },
                    messagesError,
                    h(
                      "button",
                      {
                        type: "button",
                        className: "chatroom-secondary-button",
                        onClick: () =>
                          setMessageReload((current) => current + 1),
                      },
                      "Retry",
                    ),
                  )
                : null,
              messages.length === 0 && messagesStatus === "ready"
                ? h(EmptyState, {
                    icon: "message-circle",
                    title: "Start the conversation",
                    description:
                      "Messages you send here will be saved to this conversation.",
                  })
                : null,
              timelineRows,
            ),
            selectedConversation.mediaSupported && auth
              ? h(MediaComposer, {
                  key: selectedConversation.id,
                  draft: mediaDraft,
                  disabled: sending,
                  icons: {
                    file: h(Icon, { name: "paperclip", size: 16 }),
                    image: h(Icon, { name: "image", size: 16 }),
                    voice: h(Icon, { name: "mic", size: 16 }),
                  },
                  onDraft: (draft) => {
                    pendingMessageRef.current = null;
                    setMediaDraft(draft);
                    setSendError("");
                  },
                  onDiscard: () => void discardMediaDraft(),
                  onError: setSendError,
                  onRecordingChange: setRecording,
                })
              : null,
            selectedConversation.kind === "group" &&
              selectedConversation.discoverySupported &&
              auth
              ? h(
                  "button",
                  {
                    type: "button",
                    className:
                      "chatroom-secondary-button chatroom-album-composer-button",
                    disabled: sending,
                    onClick: () =>
                      setAlbumRequest({
                        conversationId: selectedConversation.id,
                        create: true,
                      }),
                  },
                  h(Album, { size: 17, "aria-hidden": true }),
                  "Create photo or video album",
                )
              : null,
            replyTarget
              ? h(ReplyDraft, {
                  source: replySource,
                  disabled: replyControlsDisabled,
                  onCancel: () => changeReplyTarget(null),
                })
              : null,
            h(
              "form",
              {
                ref: composerRef,
                className: "chatroom-composer",
                onSubmit: (event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  void sendMessage();
                },
              },
              selectedConversation.kind === "group" &&
                selectedConversation.pollSupported
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "chatroom-icon-button chatroom-poll-trigger",
                      "aria-label": "Create a poll",
                      title: "Create a poll",
                      disabled: sending || recording,
                      onClick: () => setPollComposerOpen(true),
                    },
                    h(BarChart3, { size: 20, "aria-hidden": true }),
                  )
                : null,
              h(MentionComposer, {
                key: selectedConversation.id,
                value: composer,
                mentions: draftMentions,
                participants: selectedConversation.participants,
                userId,
                enabled: mentionsEnabled,
                onChange: handleComposerChange,
                onSend: () => void sendMessage(),
                disabled:
                  sending ||
                  recording ||
                  Boolean(mediaDraft && pendingMessageRef.current?.media),
              }),
              customization.value &&
                !composer.trim() &&
                !mediaDraft &&
                !replyTarget &&
                !sending &&
                !recording
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "chatroom-send-button chatroom-quick-emoji",
                      "aria-label": "Send quick emoji",
                      title: "Send quick emoji",
                      onClick: () => {
                        const emoji = REACTIONS.find(
                          (r) => r.kind === customization.value?.quickEmoji,
                        )?.emoji;
                        if (!emoji || sendInFlight.current) return;
                        setComposer(emoji);
                        void sendMessage(emoji);
                      },
                    },
                    REACTIONS.find(
                      (r) => r.kind === customization.value?.quickEmoji,
                    )?.emoji,
                  )
                : h(
                    "button",
                    {
                      type: "submit",
                      className: "chatroom-send-button",
                      disabled:
                        sending ||
                        recording ||
                        (!composer.trim() && !mediaDraft),
                      "aria-label": sending
                        ? "Sending message"
                        : "Send message",
                    },
                    h(Icon, {
                      name: sending ? "loader-circle" : "send",
                      size: 18,
                    }),
                  ),
            ),
            sendError
              ? h(
                  "p",
                  { className: "chatroom-inline-error", role: "alert" },
                  sendError,
                )
              : null,
          );

  return h(
    "main",
    {
      className:
        "chatroom-root" +
        (showDetails && selectedConversation ? " has-details" : "") +
        (mobilePanel === "conversation" ? " is-conversation-active" : ""),
      "data-chatroom-root": "true",
      "data-chatroom-section": section,
      "data-directory-state": directoryStatus,
      "data-conversation-state": conversationStatus,
    },
    pollComposerOpen &&
      selectedConversation?.kind === "group" &&
      selectedConversation.pollSupported
      ? h(PollComposer, {
          key: "poll:" + selectedConversation.id,
          onCreate: sendPoll,
          onClose: () => setPollComposerOpen(false),
        })
      : null,
    h(
      "section",
      { className: "chatroom-conversation-list" },
      h(
        "header",
        { className: "chatroom-list-header" },
        h(
          "div",
          null,
          h("p", { className: "chatroom-eyebrow" }, "Chatroom"),
          h("h1", null, listHeader),
        ),
        h(
          "div",
          { className: "chatroom-list-actions" },
          section === "chats"
            ? h(IconButton, {
                label: "Create group conversation",
                icon: "users",
                onClick: () => {
                  setGroupError("");
                  setGroupDialogOpen(true);
                },
              })
            : null,
          section === "chats"
            ? h(IconButton, {
                label: "New private conversation",
                icon: "plus",
                onClick: () => {
                  navigateSection("contacts");
                },
              })
            : section === "contacts"
              ? h(IconButton, {
                  label: "Create group conversation",
                  icon: "users",
                  onClick: () => {
                    setGroupError("");
                    setGroupDialogOpen(true);
                  },
                })
              : null,
        ),
      ),
      sectionNavigation(false),
      isMessagingSection
        ? h(
            "label",
            { className: "chatroom-search" },
            h(Icon, { name: "search", size: 16 }),
            h("input", {
              type: "search",
              value: query,
              "data-aps-search-native": "true",
              onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
                if (event.key === "Escape") setQuery("");
              },
              onChange: (event: ChangeEvent<HTMLInputElement>) =>
                setQuery(event.target.value),
              placeholder:
                section === "contacts"
                  ? "Search active CRM accounts"
                  : "Search conversations",
              "aria-label":
                section === "contacts"
                  ? "Search contacts"
                  : "Search conversations",
            }),
          )
        : null,
      section === "chats"
        ? h(
            "div",
            {
              className: "chatroom-filters",
              role: "tablist",
              onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
                const tabs = Array.from(
                  event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    '[role="tab"]',
                  ),
                );
                const active = tabs.indexOf(
                  document.activeElement as HTMLButtonElement,
                );
                const next = (
                  {
                    Home: 0,
                    End: tabs.length - 1,
                    ArrowRight: (active + 1) % tabs.length,
                    ArrowLeft: (active + tabs.length - 1) % tabs.length,
                  } as Record<string, number>
                )[event.key];
                if (typeof next === "number") {
                  event.preventDefault();
                  tabs[next].focus();
                  tabs[next].click();
                }
              },
              "aria-label": "Conversation filters",
            },
            FILTER_ITEMS.filter(
              (item) =>
                (item.id !== "mentions" || mentionInbox.supported) &&
                (item.id !== "archived" || archiveSupported),
            ).map((item) =>
              h(
                "button",
                {
                  key: item.id,
                  type: "button",
                  role: "tab",
                  tabIndex: filter === item.id ? 0 : -1,
                  "aria-selected": filter === item.id,
                  className:
                    "chatroom-filter" +
                    (filter === item.id ? " is-active" : ""),
                  onClick: () => setFilter(item.id),
                },
                item.label,
              ),
            ),
          )
        : null,
      archiveNotice && section === "chats"
        ? h(
            "p",
            { role: "status", className: "chatroom-archive-notice" },
            archiveNotice,
          )
        : null,
      (archiveError || (preferenceError && !preferenceId)) &&
        section === "chats"
        ? h(
            "p",
            { role: "alert", className: "chatroom-inline-error" },
            archiveError || preferenceError,
          )
        : null,
      mentionInbox.error && section === "chats"
        ? h(
            "p",
            { className: "chatroom-inline-error", role: "status" },
            mentionInbox.error,
          )
        : null,
      directoryError && section === "contacts"
        ? h(
            "p",
            { className: "chatroom-inline-error", role: "alert" },
            directoryError,
          )
        : null,
      conversationError && section === "chats" && conversations.length > 0
        ? h(
            "p",
            { className: "chatroom-inline-error", role: "alert" },
            conversationError,
          )
        : null,
      h(
        "div",
        { className: "chatroom-list-content" },
        h(
          "div",
          { className: "chatroom-conversation-items" },
          hasRuntime
            ? listContent
            : h(EmptyState, {
                icon: "users",
                title: "CRM workspace unavailable",
                description:
                  "Open Chatroom from the active Work Management workspace.",
              }),
        ),
      ),
      section === "contacts"
        ? h(
            "footer",
            { className: "chatroom-list-footer" },
            `${contacts.length} active CRM accounts`,
          )
        : null,
    ),
    h(
      "section",
      {
        className: "chatroom-thread",
        "data-chatroom-theme": customization.value?.theme ?? "default",
      },
      threadContent,
    ),
    showDetails && selectedConversation
      ? h(
          "aside",
          {
            className: "chatroom-details",
            ref: detailPanel,
            "aria-label": "Conversation details",
            onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                setShowDetails(false);
              }
            },
          },
          h(
            "header",
            { className: "chatroom-details-header" },
            h("h2", null, "Conversation details"),
            h(IconButton, {
              label: "Close details",
              icon: "x",
              onClick: () => setShowDetails(false),
            }),
          ),
          h(
            "div",
            { className: "chatroom-details-content" },
            h(Avatar, {
              name: selectedTitle,
              large: true,
              imageUrl: groupAvatar.url,
            }),
            h("h3", null, selectedTitle),
            h(
              "p",
              null,
              selectedConversation.kind === "group"
                ? "Group conversation"
                : "Private conversation",
            ),
            selectedConversation.kind === "group" &&
              selectedConversation.groupIdentity &&
              api &&
              auth
              ? h(GroupIdentityPanel, {
                  key: selectedConversation.id,
                  api,
                  auth,
                  workspace: workspaceId,
                  conversation: selectedConversation.id,
                  title: selectedTitle,
                  identity: selectedConversation.groupIdentity,
                  previewError: groupAvatar.error,
                  previewBlob: groupAvatar.blob,
                  onRetryPreview: groupAvatar.retry,
                  onSaved: applyGroupIdentity,
                  onConflict: () => void refreshConversations(),
                })
              : null,
            h(
              "h4",
              null,
              `Participants (${selectedConversation.participants.length})`,
            ),
            h(
              "ul",
              { className: "chatroom-participant-list" },
              selectedConversation.participants.map((participant) =>
                h(
                  "li",
                  { key: participant.id },
                  h(Avatar, { name: participant.name }),
                  h(
                    "span",
                    null,
                    participant.name,
                    customization.value?.nicknames[participant.id]
                      ? h(
                          "small",
                          null,
                          customization.value.nicknames[participant.id],
                        )
                      : null,
                    participant.id === userId ? h("small", null, "You") : null,
                  ),
                  selectedConversation.canManageMembers &&
                    participant.id !== userId
                    ? h(
                        "button",
                        {
                          type: "button",
                          className:
                            "chatroom-secondary-button chatroom-remove-participant",
                          disabled:
                            selectedConversation.participants.length <= 2,
                          "aria-label": `Remove ${participant.name}`,
                          onClick: () =>
                            openManagement({
                              kind: "remove-member",
                              conversationId: selectedConversation.id,
                              participant,
                            }),
                        },
                        "Remove",
                      )
                    : null,
                ),
              ),
            ),
            selectedConversation.canManageMembers
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    onClick: () =>
                      openManagement({
                        kind: "add-member",
                        conversationId: selectedConversation.id,
                      }),
                  },
                  "Add participants",
                )
              : null,
            selectedConversation.discoverySupported
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    onClick: () => {
                      setShowDetails(false);
                      setFinding(false);
                      setPinsOpen(true);
                    },
                  },
                  h(Pin, { size: 18, "aria-hidden": true }),
                  "Pinned messages",
                )
              : null,
            customization.value
              ? h(CustomizationPanel, {
                  key: "customization:" + selectedConversation.id,
                  value: customization.value,
                  participants: selectedConversation.participants,
                  busy: customization.busy,
                  error: customization.error,
                  save: customization.save,
                })
              : null,
            h(SharedMediaPanel, {
              key: selectedConversation.id,
              messages,
              hasMore: hasMoreMessages,
              loadingOlder,
              error: messagesError,
              loadOlder: loadOlderMessages,
              onAlbums:
                selectedConversation.kind === "group" &&
                selectedConversation.discoverySupported
                  ? () =>
                      setAlbumRequest({
                        conversationId: selectedConversation.id,
                      })
                  : undefined,
              onOpen: (id) => {
                setFinding(false);
                setMediaJump({
                  conversationId: selectedConversation.id,
                  messageId: id,
                });
                setShowDetails(false);
              },
            }),
            selectedConversation.preferences
              ? h(
                  "button",
                  {
                    type: "button",
                    className:
                      "chatroom-secondary-button chatroom-archive-detail",
                    disabled: preferenceBusy,
                    onClick: () => openPreferences(selectedConversation.id),
                  },
                  h(Ellipsis, { size: 18, "aria-hidden": true }),
                  "Conversation options",
                )
              : null,
            selectedConversation.archived !== undefined
              ? h(
                  "button",
                  {
                    type: "button",
                    className:
                      "chatroom-secondary-button chatroom-archive-detail",
                    disabled: archiveBusy !== null,
                    onClick: () => void changeArchive(selectedConversation),
                  },
                  h(selectedConversation.archived ? ArchiveRestore : Archive, {
                    size: 16,
                    "aria-hidden": true,
                  }),
                  selectedConversation.archived
                    ? "Restore conversation"
                    : "Archive conversation",
                )
              : null,
            selectedConversation.managementVersion
              ? h(
                  "button",
                  {
                    type: "button",
                    className:
                      "chatroom-secondary-button chatroom-delete-conversation",
                    onClick: () =>
                      openManagement({
                        kind: "delete-conversation",
                        conversationId: selectedConversation.id,
                        lastSequence: selectedConversation.lastSequence,
                      }),
                  },
                  "Delete conversation for me",
                )
              : null,
          ),
        )
      : null,
    sectionNavigation(true),
    preferenceConversation?.preferences
      ? h(ConversationPreferenceDialog, {
          key: preferenceConversation.id,
          name: conversationTitle(preferenceConversation),
          preferences: preferenceConversation.preferences,
          busy: preferenceBusy,
          error: preferenceError,
          onChange: (action) =>
            void changePreference(preferenceConversation, action),
          onClose: () => {
            if (!preferencesInFlight.current) setPreferenceId(null);
          },
        })
      : null,
    albumRequest &&
      api &&
      auth &&
      selectedConversation?.kind === "group" &&
      albumRequest.conversationId === selectedConversation.id
      ? h(AlbumDialog, {
          key: selectedConversation.id,
          api,
          auth,
          workspaceId,
          conversationId: selectedConversation.id,
          messages,
          hasMoreMessages,
          loadingOlder,
          loadOlder: loadOlderMessages,
          revision: albumRevision,
          initialSource: albumRequest.sourceId,
          initialCreate: albumRequest.create,
          onClose: () => setAlbumRequest(null),
          onSources: updateAlbumSources,
          onUploads: () => {
            setMessageReload((n) => n + 1);
            void refreshConversations();
          },
        })
      : null,
    forwardSource && api && auth
      ? h(ForwardDialog, {
          key: forwardSource.message.id,
          source: forwardSource.message,
          sourceConversationId: forwardSource.conversationId,
          api,
          auth,
          workspaceId,
          userId,
          conversations,
          contacts,
          onSent: (destinationId, message) => {
            if (selectedConversationRef.current === destinationId)
              setMessages((current) => mergeMessages(current, [message]));
          },
          onComplete: () => void refreshConversations(),
          onClose: () => setForwardSource(null),
        })
      : null,
    managementAction && selectedConversation
      ? h(ManagementDialog, {
          action: managementAction,
          availableContacts: contacts.filter(
            (contact) =>
              !selectedConversation.participants.some(
                (member) => member.id === contact.id,
              ),
          ),
          batchAddSupported: selectedConversation.batchAddSupported,
          participants: selectedConversation.participants,
          userId,
          mentionsEnabled,
          busy: managementBusy,
          error: managementError,
          onCancel: () => {
            if (!managementInFlight.current) setManagementAction(null);
          },
          onConfirm: (value, participantIds, mentions) =>
            void executeManagement(
              managementAction,
              value,
              participantIds,
              mentions,
            ),
        })
      : null,
    groupDialogOpen
      ? h(
          "div",
          {
            className: "chatroom-group-dialog-backdrop",
            role: "presentation",
            onPointerDown: (event: {
              target: EventTarget | null;
              currentTarget: EventTarget | null;
              preventDefault: () => void;
            }) => {
              if (event.target === event.currentTarget) event.preventDefault();
            },
          },
          h(
            "section",
            {
              className: "chatroom-group-dialog",
              ref: groupPanel,
              tabIndex: -1,
              onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  if (!creatingGroup) setGroupDialogOpen(false);
                  return;
                }
                if (event.key !== "Tab") return;
                const items = event.currentTarget.querySelectorAll<HTMLElement>(
                  "button:enabled,input:enabled",
                );
                const first = items[0],
                  last = items[items.length - 1];
                if (!first) {
                  event.preventDefault();
                  event.currentTarget.focus();
                  return;
                }
                if (
                  event.shiftKey
                    ? event.target === first
                    : event.target === last
                ) {
                  event.preventDefault();
                  (event.shiftKey ? last : first).focus();
                }
              },
              role: "dialog",
              "aria-modal": true,
              "aria-labelledby": "chatroom-group-title",
            },
            h(
              "header",
              { className: "chatroom-group-dialog-header" },
              h("h2", { id: "chatroom-group-title" }, "New group conversation"),
              h(IconButton, {
                label: "Close group dialog",
                disabled: creatingGroup,
                icon: "x",
                onClick: () => setGroupDialogOpen(false),
              }),
            ),
            h(
              "form",
              { onSubmit: createGroupConversation },
              h(
                "label",
                {
                  className: "chatroom-field-label",
                  htmlFor: "chatroom-group-name",
                },
                "Group name",
              ),
              h("input", {
                id: "chatroom-group-name",
                className: "chatroom-group-name-input",
                value: groupTitle,
                onChange: (event: ChangeEvent<HTMLInputElement>) =>
                  setGroupTitle(event.target.value),
                maxLength: 80,
                placeholder: "Enter a group name",
                required: true,
              }),
              h(
                "div",
                { className: "chatroom-group-selection-heading" },
                h("strong", null, "Add participants"),
                h("span", null, `${groupParticipantIds.length} selected`),
              ),
              h("input", {
                className: "chatroom-group-name-input",
                type: "search",
                "aria-label": "Filter participants",
                placeholder: "Find by name, department or role",
                value: groupQuery,
                onChange: (event: ChangeEvent<HTMLInputElement>) =>
                  setGroupQuery(event.target.value),
                onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
                  if (event.key === "Enter") event.preventDefault();
                  if (event.key === "Escape" && groupQuery) {
                    event.stopPropagation();
                    event.preventDefault();
                    setGroupQuery("");
                  }
                },
              }),
              h(
                "div",
                { className: "chatroom-group-contact-list" },
                directoryError
                  ? h("p", { role: "alert" }, directoryError)
                  : contacts.length === 0 && directoryStatus === "loading"
                    ? h(
                        "p",
                        { className: "chatroom-list-state" },
                        "Loading active CRM accounts…",
                      )
                    : !groupChoices.length
                      ? h("p", { role: "status" }, "No matching participants")
                      : groupChoices.map((contact) =>
                          h(
                            "label",
                            {
                              className: "chatroom-group-contact-option",
                              key: contact.id,
                            },
                            h("input", {
                              type: "checkbox",
                              checked: groupParticipantIds.includes(contact.id),
                              onChange: (
                                event: ChangeEvent<HTMLInputElement>,
                              ) =>
                                toggleGroupParticipant(
                                  contact.id,
                                  event.target.checked,
                                ),
                            }),
                            h(Avatar, { name: contact.name }),
                            h(
                              "span",
                              null,
                              h("strong", null, contact.name),
                              h(
                                "small",
                                null,
                                contact.hasPersonnel
                                  ? [contact.position, contact.departmentName]
                                      .filter(Boolean)
                                      .join(" · ") || "DDA linked"
                                  : "Active CRM account",
                              ),
                            ),
                          ),
                        ),
              ),
              groupError
                ? h(
                    "p",
                    { className: "chatroom-inline-error", role: "alert" },
                    groupError,
                  )
                : null,
              h(
                "footer",
                { className: "chatroom-group-dialog-actions" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "chatroom-secondary-button",
                    onClick: () => setGroupDialogOpen(false),
                    disabled: creatingGroup,
                  },
                  "Cancel",
                ),
                h(
                  "button",
                  {
                    type: "submit",
                    className: "chatroom-primary-button",
                    disabled:
                      creatingGroup ||
                      !groupTitle.trim() ||
                      groupParticipantIds.filter((id) => id !== userId).length <
                        2,
                  },
                  creatingGroup ? "Creating…" : "Create group",
                ),
              ),
            ),
          ),
        )
      : null,
  );
}
