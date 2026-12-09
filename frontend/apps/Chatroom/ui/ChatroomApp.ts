import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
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
  changeChatroomGroupMember,
  addChatroomGroupMembers,
  markChatroomDelivered,
  markChatroomRead,
  openChatroomDirect,
  sendChatroomMessage,
  type ChatroomConversation,
  type ChatroomMessage,
  type ChatroomRealtimePort,
} from "./messaging-service.ts";
import { MediaComposer, MediaContent } from "./media-ui.ts";
import { sendChatroomMedia, discardChatroomMedia } from "./media-service.ts";
import type { MediaDraft } from "./media-contract.ts";
import { CallService, isActiveCall } from "./calls/call-service.ts";
import { CallController, type CallView } from "./calls/call-controller.ts";
import { CallPanel } from "./calls/CallPanel.ts";
import {
  ManagementDialog,
  type ManagementAction,
} from "./management-dialog.ts";

// @ts-ignore The shared JavaScript Lucide registry has no declaration file.
import { lucideNodes } from "../../../lucide-icons.js";

type ChatSection = "chats" | "contacts" | "calls" | "stories";
type MobilePanel = "list" | "conversation";
type LoadStatus = "idle" | "loading" | "ready" | "error";
type ConversationFilter = "all" | "unread" | "groups";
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
  { id: "calls", label: "Calls", icon: "phone" },
  { id: "stories", label: "Stories", icon: "circle-dot" },
];

const FILTER_ITEMS: Array<{ id: ConversationFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "groups", label: "Groups" },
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
    messages.set(message.id, message);
  }

  return Array.from(messages.values()).sort(
    (left, right) => left.sequence - right.sequence,
  );
}

function formatTime(value: string | null): string {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatMessageTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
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

function Avatar({ name, large = false }: { name: string; large?: boolean }) {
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
      className: "chatroom-avatar" + (large ? " chatroom-avatar--large" : ""),
      "aria-hidden": true,
    },
    initials || "?",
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
  onSelect,
}: {
  conversation: ChatroomConversation;
  currentUserId: string;
  active: boolean;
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
    h(Avatar, { name: title }),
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
  onEdit,
  onDelete,
  media,
}: {
  message: ChatroomMessage;
  outgoing: boolean;
  group: boolean;
  media?: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  return h(
    "article",
    {
      className:
        "chatroom-message-row" + (outgoing ? " is-outgoing" : " is-incoming"),
    },
    h(
      "div",
      { className: "chatroom-message-bubble" },
      group && !outgoing
        ? h(
            "span",
            { className: "chatroom-message-sender" },
            message.senderName,
          )
        : null,
      h(
        "p",
        {
          className:
            "chatroom-message-text" + (message.deletedAt ? " is-deleted" : ""),
        },
        message.body,
      ),
      media,
      h(
        "span",
        { className: "chatroom-message-time" },
        formatMessageTime(message.createdAt),
        message.editedAt && !message.deletedAt ? " · Edited" : "",
      ),
      onEdit && onDelete && !message.deletedAt
        ? h(
            "div",
            { className: "chatroom-message-management" },
            h(
              "button",
              { type: "button", onClick: onEdit, "aria-label": "Edit message" },
              "Edit",
            ),
            h(
              "button",
              {
                type: "button",
                onClick: onDelete,
                "aria-label": "Delete message",
              },
              "Delete",
            ),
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
  const [contacts, setContacts] = useState<ChatroomContact[]>([]);
  const [directoryStatus, setDirectoryStatus] = useState<LoadStatus>("idle");
  const [directoryError, setDirectoryError] = useState("");
  const [conversations, setConversations] = useState<ChatroomConversation[]>(
    [],
  );
  const [conversationStatus, setConversationStatus] =
    useState<LoadStatus>("idle");
  const [conversationError, setConversationError] = useState("");
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<ChatroomMessage[]>([]);
  const [messagesStatus, setMessagesStatus] = useState<LoadStatus>("idle");
  const [messagesError, setMessagesError] = useState("");
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [messageReload, setMessageReload] = useState(0);
  const [composer, setComposer] = useState("");
  const [mediaDraft, setMediaDraft] = useState<MediaDraft | null>(null);
  const [recording, setRecording] = useState(false);
  const recordingRef = useRef(false);
  const callController = useRef<CallController | null>(null);
  const [callView, setCallView] = useState<CallView>({
    available: false,
    call: null,
    busy: false,
    muted: false,
    remote: null,
    error: "",
  });
  const callActive = Boolean(callView.call && isActiveCall(callView.call));
  const callBusy = callView.busy || callActive;
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [openContactId, setOpenContactId] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupParticipantIds, setGroupParticipantIds] = useState<string[]>([]);
  const [groupError, setGroupError] = useState("");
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
  } | null>(null);
  const threadGeneration = useRef(0);
  const sendInFlight = useRef(false);
  const conversationRead = useRef(0);
  const directoryRead = useRef(0);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollToBottomRef = useRef(true);

  const changeThread = useCallback(
    (id: string | null) => {
      if (selectedConversationRef.current !== id) {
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
        setMediaDraft(null);
        recordingRef.current = false;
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
    async (showLoading = false) => {
      if (!api || !workspaceId) {
        return;
      }

      if (showLoading && !conversationsLoadedRef.current) {
        setConversationStatus("loading");
      }

      const request = ++conversationRead.current;
      try {
        const result = await loadChatroomConversations(api, workspaceId);
        if (request !== conversationRead.current) return;
        setConversations(result);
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
    [api, workspaceId, changeThread],
  );

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(
    () => () => {
      threadGeneration.current += 1;
      conversationRead.current += 1;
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
      !api ||
      !auth ||
      !realtime ||
      !userId ||
      !workspaceId ||
      !globalThis.crypto?.randomUUID ||
      typeof RTCPeerConnection !== "function" ||
      !globalThis.isSecureContext
    )
      return;
    const controller = new CallController({
      service: new CallService(api, workspaceId, userId, crypto.randomUUID()),
      onChange: setCallView,
      microphoneBusy: () => recordingRef.current,
      isCurrent: () => auth.isSignedIn && auth.userId === userId,
    });
    callController.current = controller;
    void controller.initialize();
    const refresh = () => controller.hint();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      controller.dispose();
      callController.current = null;
      setCallView({
        available: false,
        call: null,
        busy: false,
        muted: false,
        remote: null,
        error: "",
      });
    };
  }, [api, auth, realtime, userId, workspaceId]);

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

        if (payload.kind === "call-state" || payload.kind === "call-signal") {
          callController.current?.hint();
          return;
        }
        const conversationId = payload.conversation_id;
        if (
          typeof conversationId !== "string" ||
          !UUID_PATTERN.test(conversationId)
        ) {
          return;
        }

        void refreshConversations();
        if (selectedConversationRef.current === conversationId) {
          setMessageReload((current) => current + 1);
        }
      },
      { userId, workspaceId },
    );
  }, [realtime, userId, workspaceId, refreshConversations]);

  useEffect(() => {
    if (!api || !workspaceId || typeof window === "undefined") {
      return;
    }

    const refreshVisibleChatroom = () => {
      if (!isDocumentVisible()) {
        return;
      }

      void refreshConversations();
      if (selectedConversationRef.current) {
        setMessageReload((current) => current + 1);
      }
    };

    const interval = window.setInterval(refreshVisibleChatroom, 30000);
    window.addEventListener("focus", refreshVisibleChatroom);
    document.addEventListener("visibilitychange", refreshVisibleChatroom);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisibleChatroom);
      document.removeEventListener("visibilitychange", refreshVisibleChatroom);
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
      shouldScrollToBottomRef.current = true;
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
        setMessages(page.messages);
        setHasMoreMessages(page.hasMore);
        setLoadingOlder(false);
        setMessagesStatus("ready");
        setMessagesError("");

        const latestMessage = page.messages[page.messages.length - 1];
        if (latestMessage) {
          await markChatroomDelivered(
            api,
            workspaceId,
            selectedConversationId,
            latestMessage.sequence,
          ).catch(() => undefined);

          if (isCurrent() && isDocumentVisible()) {
            await markChatroomRead(
              api,
              workspaceId,
              selectedConversationId,
              latestMessage.sequence,
            ).catch(() => undefined);
          }

          if (isCurrent()) void refreshConversations();
        }
      })
      .catch((error) => {
        if (!isCurrent()) return;
        setMessagesError(
          errorMessage(error, "Unable to load conversation messages."),
        );
        setMessagesStatus(firstLoad ? "error" : "ready");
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
    refreshConversations,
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

  const filteredConversations = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    return conversations.filter((conversation) => {
      if (filter === "unread" && conversation.unreadCount === 0) {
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
  }, [conversations, filter, query]);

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

  async function sendMessage() {
    if (
      !api ||
      !workspaceId ||
      !selectedConversationId ||
      sendInFlight.current ||
      recording
    ) {
      return;
    }

    const body = composer.trim();
    if (
      (!body && !mediaDraft) ||
      (mediaDraft && (!auth || !selectedConversation?.mediaSupported))
    ) {
      return;
    }

    let pending = pendingMessageRef.current;
    if (!pending || pending.body !== body || pending.media !== mediaDraft) {
      try {
        pending = { body, id: createClientMessageId(), media: mediaDraft };
      } catch (error) {
        setSendError(errorMessage(error, "Unable to prepare this message."));
        return;
      }
      pendingMessageRef.current = pending;
    }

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
            )
          : await sendChatroomMessage(
              api,
              workspaceId,
              selectedConversationId,
              pending.id,
              body,
            );

      if (generation !== threadGeneration.current) {
        void refreshConversations();
        return;
      }
      pendingMessageRef.current = null;
      setComposer("");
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

  function loadOlderMessages() {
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
  }

  function openManagement(action: ManagementAction) {
    if (
      managementInFlight.current ||
      selectedConversationRef.current !== action.conversationId
    )
      return;
    setManagementError("");
    setManagementAction(action);
  }

  async function executeManagement(
    action: ManagementAction,
    value: string,
    participantIds: string[],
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
        const updated =
          action.kind === "edit-message"
            ? await editChatroomMessage(
                api,
                workspaceId,
                conversationId,
                action.message.id,
                revision,
                value,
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
      await refreshConversations();
      if (generation === threadGeneration.current) setManagementAction(null);
    } catch (error) {
      if (generation === threadGeneration.current) {
        setManagementError(
          errorMessage(error, "Change was not confirmed. Refresh and retry."),
        );
        setMessageReload((current) => current + 1);
        void refreshConversations();
      }
    } finally {
      if (generation === threadGeneration.current) {
        managementInFlight.current = false;
        setManagementBusy(false);
      }
    }
  }

  function handleComposerChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    if (pendingMessageRef.current?.body !== value.trim()) {
      pendingMessageRef.current = null;
    }
    setComposer(value);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function selectConversation(conversationId: string) {
    setSection("chats");
    changeThread(conversationId);
    setMobilePanel("conversation");
    setShowDetails(false);
    shouldScrollToBottomRef.current = true;
  }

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

  const listHeader =
    section === "contacts"
      ? "Contacts"
      : section === "calls"
        ? "Calls"
        : section === "stories"
          ? "Stories"
          : "Messages";

  let listContent: ReactNode =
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
            ? filteredConversations.map((conversation) =>
                h(ConversationRow, {
                  key: conversation.id,
                  conversation,
                  currentUserId: userId,
                  active: conversation.id === selectedConversationId,
                  onSelect: () => selectConversation(conversation.id),
                }),
              )
            : h(EmptyState, {
                icon: "messages-square",
                title:
                  query || filter !== "all"
                    ? "No matching chats"
                    : "No conversations yet",
                description:
                  query || filter !== "all"
                    ? "Try another search or conversation filter."
                    : "Start a private chat from Contacts or create a group conversation.",
                action: h(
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
            icon: section === "calls" ? "phone" : "circle-dot",
            title:
              section === "calls"
                ? "Calls are not part of this release"
                : "Stories are not part of this release",
            description:
              "CP-CHATROOM-01B delivers persistent private and group text messaging. Calls and stories remain outside this implementation.",
          });

  if (section === "calls" && callView.available) {
    listContent = conversations.filter((c) => c.kind === "direct").length
      ? conversations
          .filter((c) => c.kind === "direct")
          .map((c) =>
            h(
              "button",
              {
                key: c.id,
                type: "button",
                className: "chatroom-conversation-row",
                disabled: callBusy || recording,
                onClick: () => void callController.current?.start(c.id),
                "aria-label": "Call " + conversationTitle(c),
              },
              h(Icon, { name: "phone", size: 18 }),
              conversationTitle(c),
            ),
          )
      : h(EmptyState, {
          icon: "phone",
          title: "Start a private conversation",
          description: "Find a contact to start a voice call.",
          action: h(
            "button",
            {
              type: "button",
              className: "chatroom-secondary-button",
              onClick: () => navigateSection("contacts"),
            },
            "Find people",
          ),
        });
  }

  const threadContent = !isMessagingSection
    ? h(EmptyState, {
        icon: section === "calls" ? "phone" : "circle-dot",
        title:
          section === "calls"
            ? callView.available
              ? "Voice calls"
              : "Calling is not enabled"
            : "Stories are not enabled",
        description:
          section === "calls" && callView.available
            ? "Choose an existing private conversation to call. You can continue chatting during a call."
            : "This release focuses on persistent messaging, receipts and real-time conversation updates.",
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
                h(Avatar, { name: selectedTitle, large: true }),
                h(
                  "div",
                  { className: "chatroom-thread-person-copy" },
                  h("h2", null, selectedTitle),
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
                callView.available && selectedConversation.kind === "direct"
                  ? h(IconButton, {
                      label: "Start voice call",
                      icon: "phone",
                      disabled: callBusy || recording,
                      onClick: () =>
                        void callController.current?.start(
                          selectedConversation.id,
                        ),
                    })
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
              messages.map((message) =>
                h(MessageBubble, {
                  key: message.id,
                  message,
                  outgoing: message.senderId === userId,
                  group: selectedConversation.kind === "group",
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
              ),
            ),
            selectedConversation.mediaSupported && auth
              ? h(MediaComposer, {
                  key: selectedConversation.id,
                  draft: mediaDraft,
                  disabled: sending,
                  voiceDisabled: callBusy,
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
                  onRecordingChange: (value) => {
                    recordingRef.current = value;
                    setRecording(value);
                  },
                })
              : null,
            h(
              "form",
              {
                className: "chatroom-composer",
                onSubmit: (event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  void sendMessage();
                },
              },
              h("textarea", {
                className: "chatroom-composer-input",
                value: composer,
                onChange: handleComposerChange,
                onKeyDown: handleComposerKeyDown,
                placeholder: "Write a message…",
                rows: 1,
                maxLength: 10000,
                disabled:
                  sending ||
                  recording ||
                  Boolean(mediaDraft && pendingMessageRef.current?.media),
                "aria-label": "Message text",
              }),
              h(
                "button",
                {
                  type: "submit",
                  className: "chatroom-send-button",
                  disabled:
                    sending || recording || (!composer.trim() && !mediaDraft),
                  "aria-label": sending ? "Sending message" : "Send message",
                },
                h(Icon, { name: sending ? "loader-circle" : "send", size: 18 }),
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
    h(
      "aside",
      { className: "chatroom-rail", "aria-label": "Chatroom navigation" },
      h(
        "div",
        { className: "chatroom-brand" },
        h(Icon, { name: "message-circle", size: 22 }),
      ),
      h(
        "nav",
        { className: "chatroom-nav" },
        NAV_ITEMS.map((item) =>
          h(
            "button",
            {
              key: item.id,
              type: "button",
              className:
                "chatroom-nav-item" + (section === item.id ? " is-active" : ""),
              onClick: () => {
                navigateSection(item.id);
              },
              "aria-label": item.label,
              "aria-current": section === item.id ? "page" : undefined,
              title: item.label,
            },
            h(Icon, { name: item.icon, size: 19 }),
          ),
        ),
      ),
      h(
        "div",
        { className: "chatroom-rail-footer" },
        h("span", { className: "chatroom-rail-avatar" }, "CRM"),
      ),
    ),
    h(
      "section",
      { className: "chatroom-conversation-list" },
      h(
        "header",
        { className: "chatroom-list-header" },
        h(
          "div",
          null,
          h("p", { className: "chatroom-eyebrow" }, "APSYNTRA CRM"),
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
      isMessagingSection
        ? h(
            "label",
            { className: "chatroom-search" },
            h(Icon, { name: "search", size: 16 }),
            h("input", {
              type: "search",
              value: query,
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
              "aria-label": "Conversation filters",
            },
            FILTER_ITEMS.map((item) =>
              h(
                "button",
                {
                  key: item.id,
                  type: "button",
                  role: "tab",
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
    h("section", { className: "chatroom-thread" }, threadContent),
    h(CallPanel, {
      view: callView,
      controller: callController.current,
      userId,
      recording,
      name: callView.call
        ? (contacts.find(
            (c) =>
              c.id ===
              (callView.call?.callerId === userId
                ? callView.call?.calleeId
                : callView.call?.callerId),
          )?.name ?? "CRM account")
        : "Voice call",
    }),
    showDetails && selectedConversation
      ? h(
          "aside",
          { className: "chatroom-details" },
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
            h(Avatar, { name: selectedTitle, large: true }),
            h("h3", null, selectedTitle),
            h(
              "p",
              null,
              selectedConversation.kind === "group"
                ? "Group conversation"
                : "Private conversation",
            ),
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
    h(
      "nav",
      { className: "chatroom-mobile-nav", "aria-label": "Chatroom sections" },
      NAV_ITEMS.map((item) =>
        h(
          "button",
          {
            key: item.id,
            type: "button",
            className:
              "chatroom-nav-item chatroom-nav-item--mobile" +
              (section === item.id ? " is-active" : ""),
            "aria-label": item.label,
            "aria-current": section === item.id ? "page" : undefined,
            onClick: () => navigateSection(item.id),
          },
          h(Icon, { name: item.icon }),
          h("span", { className: "chatroom-nav-label" }, item.label),
        ),
      ),
    ),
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
          busy: managementBusy,
          error: managementError,
          onCancel: () => {
            if (!managementInFlight.current) setManagementAction(null);
          },
          onConfirm: (value, participantIds) =>
            void executeManagement(managementAction, value, participantIds),
        })
      : null,
    groupDialogOpen
      ? h(
          "div",
          {
            className: "chatroom-group-dialog-backdrop",
            role: "presentation",
            onMouseDown: (event: {
              target: EventTarget | null;
              currentTarget: EventTarget | null;
            }) => {
              if (event.target === event.currentTarget) {
                setGroupDialogOpen(false);
              }
            },
          },
          h(
            "section",
            {
              className: "chatroom-group-dialog",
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
              h(
                "div",
                { className: "chatroom-group-contact-list" },
                contacts.length === 0
                  ? h(
                      "p",
                      { className: "chatroom-list-state" },
                      "Loading active CRM accounts…",
                    )
                  : contacts
                      .filter((contact) => contact.id !== userId)
                      .map((contact) =>
                        h(
                          "label",
                          {
                            className: "chatroom-group-contact-option",
                            key: contact.id,
                          },
                          h("input", {
                            type: "checkbox",
                            checked: groupParticipantIds.includes(contact.id),
                            onChange: (event: ChangeEvent<HTMLInputElement>) =>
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
