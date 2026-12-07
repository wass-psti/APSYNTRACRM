import {
  createElement as h,
  useEffect,
  useState,
  type ChangeEvent,
  type ReactNode,
  type SVGProps,
} from "react";
import { useOptionalCrmRuntime } from "../../../react/platform/crm-runtime.ts";
import {
  loadChatroomDirectory,
  type ChatroomContact,
} from "./directory-service.ts";

// @ts-ignore The shared JavaScript Lucide registry has no declaration file.
import { lucideNodes } from "../../../lucide-icons.js";

type ChatSection = "chats" | "contacts" | "calls" | "stories";
type MobilePanel = "list" | "conversation";
type DirectoryStatus = "idle" | "loading" | "ready" | "error";
type LucideNodeTag =
  | "circle"
  | "line"
  | "path"
  | "polygon"
  | "polyline"
  | "rect";
type LucideNode = readonly [
  tag: LucideNodeTag,
  attributes: SVGProps<SVGElement>,
];
const readLucideNodes = lucideNodes as unknown as (
  name: string,
) => LucideNode[];

export interface ChatroomAppProps {
  onReady?: () => void;
}

const NAV_ITEMS: Array<{ id: ChatSection; label: string; icon: string }> = [
  { id: "chats", label: "Chats", icon: "message-circle" },
  { id: "contacts", label: "Contacts", icon: "users" },
  { id: "calls", label: "Calls", icon: "phone" },
  { id: "stories", label: "Stories", icon: "circle-dot" },
];

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const nodes = readLucideNodes(name).map(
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
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return h(
    "button",
    {
      type: "button",
      className: "chatroom-icon-button " + className,
      "aria-label": label,
      title: label,
      onClick,
      disabled,
    },
    h(Icon, { name: icon, size: 18 }),
  );
}

function EmptyState({
  title,
  description,
  icon = "message-circle",
}: {
  title: string;
  description: string;
  icon?: string;
}) {
  return h(
    "div",
    { className: "chatroom-empty-state" },
    h(
      "span",
      { className: "chatroom-empty-state-icon", "aria-hidden": true },
      h(Icon, { name: icon, size: 26 }),
    ),
    h("h2", null, title),
    h("p", null, description),
  );
}

function ContactRow({
  contact,
  active,
  onClick,
}: {
  contact: ChatroomContact;
  active: boolean;
  onClick: () => void;
}) {
  const subtitle =
    [contact.departmentName, contact.position].filter(Boolean).join(" · ") ||
    (contact.source === "personnel" ? "Personnel record" : "Workspace member");
  const sourceLabel =
    contact.source === "personnel" ? "Personnel" : "Workspace";

  return h(
    "button",
    {
      type: "button",
      className:
        "chatroom-conversation-row chatroom-contact-row" +
        (active ? " is-active" : ""),
      onClick,
      "aria-current": active ? "page" : undefined,
    },
    h(Avatar, { name: contact.name }),
    h(
      "span",
      { className: "chatroom-conversation-copy" },
      h("strong", null, contact.name),
      h("span", null, subtitle),
    ),
    h(
      "span",
      { className: "chatroom-conversation-meta" },
      h("span", null, sourceLabel),
    ),
  );
}

function ContactDetail({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  if (!value) return null;

  return h(
    "div",
    { className: "chatroom-contact-detail-row" },
    h("span", { className: "chatroom-contact-detail-label" }, label),
    h("span", { className: "chatroom-contact-detail-value" }, value),
  );
}

export function ChatroomApp({ onReady }: ChatroomAppProps) {
  const runtime = useOptionalCrmRuntime();
  const api = runtime?.api ?? null;
  const workspaceId = runtime?.workspace.workspaceId ?? "";

  const [section, setSection] = useState<ChatSection>("chats");
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<ChatroomContact[]>([]);
  const [directoryStatus, setDirectoryStatus] =
    useState<DirectoryStatus>("idle");
  const [directoryError, setDirectoryError] = useState("");
  const [directoryReload, setDirectoryReload] = useState(0);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    null,
  );
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("list");
  const [showDetails, setShowDetails] = useState(true);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    if (section !== "contacts" || !api || !workspaceId) return;

    let current = true;
    setDirectoryStatus("loading");
    setDirectoryError("");

    void loadChatroomDirectory(api, workspaceId)
      .then((nextContacts) => {
        if (!current) return;
        setContacts(nextContacts);
        setDirectoryStatus("ready");
      })
      .catch((error: unknown) => {
        if (!current) return;
        console.error(
          "[Chatroom] Existing personnel directory read failed",
          error,
        );
        setDirectoryError(
          "The existing CRM personnel directory is temporarily unavailable.",
        );
        setDirectoryStatus("error");
      });

    return () => {
      current = false;
    };
  }, [section, api, workspaceId, directoryReload]);

  const sectionLabel =
    NAV_ITEMS.find((item) => item.id === section)?.label || "Chats";

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredContacts = contacts.filter((contact) => {
    if (!normalizedQuery) return true;
    const searchable = [
      contact.name,
      contact.departmentName,
      contact.position,
      contact.company,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();
    return searchable.includes(normalizedQuery);
  });

  const selectedContact =
    section === "contacts"
      ? contacts.find((contact) => contact.id === selectedContactId) || null
      : null;

  function changeSection(nextSection: ChatSection) {
    setSection(nextSection);
    setMobilePanel("list");
  }

  function retryDirectory() {
    setDirectoryReload((value) => value + 1);
  }

  const searchBar =
    section === "chats" || section === "contacts"
      ? h(
          "label",
          { className: "chatroom-search" },
          h(Icon, { name: "search", size: 17 }),
          h("input", {
            type: "search",
            value: query,
            placeholder:
              section === "contacts"
                ? "Search personnel or department"
                : "Search conversations",
            "aria-label":
              section === "contacts"
                ? "Search personnel or department"
                : "Search conversations",
            disabled: section === "contacts" && directoryStatus !== "ready",
            onChange: (event: ChangeEvent<HTMLInputElement>) =>
              setQuery(event.currentTarget.value),
          }),
        )
      : null;

  const filters =
    section === "chats"
      ? h(
          "div",
          {
            className: "chatroom-filters",
            "aria-label": "Conversation filters",
          },
          ["All", "Unread", "Groups"].map((item) =>
            h(
              "button",
              {
                key: item,
                type: "button",
                className: "chatroom-filter",
                disabled: true,
                "aria-pressed": item === "All",
              },
              item,
            ),
          ),
        )
      : null;

  let listContent: ReactNode;

  if (section === "contacts") {
    if (!api || !workspaceId) {
      listContent = h(EmptyState, {
        title: "CRM workspace unavailable",
        description:
          "Open Chatroom from the active Work Management workspace to load personnel.",
        icon: "users",
      });
    } else if (directoryStatus === "idle" || directoryStatus === "loading") {
      listContent = h(EmptyState, {
        title: "Loading contacts",
        description: "Reading existing personnel and workspace records.",
        icon: "users",
      });
    } else if (directoryStatus === "error") {
      listContent = h(
        "div",
        { className: "chatroom-directory-error", role: "alert" },
        h("p", null, directoryError),
        h(
          "button",
          { type: "button", onClick: retryDirectory },
          "Retry directory",
        ),
      );
    } else if (filteredContacts.length === 0) {
      listContent = h(EmptyState, {
        title: query ? "No matching personnel" : "No personnel records",
        description: query
          ? "Try another name, department or position."
          : "No personnel records are available in this workspace.",
        icon: "users",
      });
    } else {
      listContent = h(
        "div",
        { className: "chatroom-conversation-items" },
        filteredContacts.map((contact) =>
          h(ContactRow, {
            key: contact.id,
            contact,
            active: contact.id === selectedContactId,
            onClick: () => {
              setSelectedContactId(contact.id);
              setMobilePanel("conversation");
            },
          }),
        ),
      );
    }
  } else if (section === "calls") {
    listContent = h(EmptyState, {
      title: "No calls yet",
      description: "Voice and video call history will appear here.",
      icon: "phone",
    });
  } else if (section === "stories") {
    listContent = h(EmptyState, {
      title: "No stories yet",
      description: "Shared status updates will appear here.",
      icon: "circle-dot",
    });
  } else {
    listContent = h(EmptyState, {
      title: "No conversations yet",
      description:
        "Your conversations will appear here when persistent messaging is connected.",
    });
  }

  let threadContent: ReactNode;

  if (selectedContact) {
    threadContent = h(
      "div",
      { className: "chatroom-thread-inner" },
      h(
        "header",
        { className: "chatroom-thread-header" },
        h(
          "div",
          { className: "chatroom-thread-person" },
          h(IconButton, {
            label: "Back to contacts",
            icon: "chevron-left",
            className: "chatroom-mobile-back",
            onClick: () => setMobilePanel("list"),
          }),
          h(Avatar, { name: selectedContact.name }),
          h(
            "div",
            { className: "chatroom-thread-person-copy" },
            h("strong", null, selectedContact.name),
            h(
              "span",
              { className: "chatroom-online-status" },
              selectedContact.source === "personnel"
                ? "Personnel record"
                : "Workspace member",
            ),
          ),
        ),
        h(
          "div",
          { className: "chatroom-thread-actions" },
          h(IconButton, {
            label: "Start voice call",
            icon: "phone",
            disabled: true,
          }),
          h(IconButton, {
            label: "Start video call",
            icon: "video",
            disabled: true,
          }),
          h(IconButton, {
            label: "Contact information",
            icon: "info",
            onClick: () => setShowDetails((value) => !value),
          }),
        ),
      ),
      h(EmptyState, {
        title: "Messaging is not active yet",
        description:
          "This contact is referenced from the existing CRM directory. Private conversations and message delivery will be enabled in the next implementation phase.",
      }),
    );
  } else if (section === "contacts") {
    threadContent = h(EmptyState, {
      title: "Select a contact",
      description:
        "Choose a personnel record to review its existing CRM details.",
      icon: "users",
    });
  } else if (section === "calls") {
    threadContent = h(EmptyState, {
      title: "No call selected",
      description: "Select a call to review its details.",
      icon: "phone",
    });
  } else if (section === "stories") {
    threadContent = h(EmptyState, {
      title: "No story selected",
      description: "Select a story to view its details.",
      icon: "circle-dot",
    });
  } else {
    threadContent = h(EmptyState, {
      title: "Select a conversation",
      description:
        "Your message timeline will appear here when persistent messaging is connected.",
    });
  }

  const details =
    selectedContact && showDetails
      ? h(
          "aside",
          {
            className: "chatroom-details",
            "aria-label": "Contact information",
          },
          h(
            "div",
            { className: "chatroom-details-profile" },
            h(Avatar, { name: selectedContact.name, large: true }),
            h("h2", null, selectedContact.name),
            h(
              "p",
              null,
              selectedContact.source === "personnel"
                ? "Personnel record"
                : "Workspace member",
            ),
          ),
          h(
            "div",
            { className: "chatroom-contact-detail-list" },
            h(ContactDetail, {
              label: "Department",
              value: selectedContact.departmentName,
            }),
            h(ContactDetail, {
              label: "Position",
              value: selectedContact.position,
            }),
            h(ContactDetail, {
              label: "Company",
              value: selectedContact.company,
            }),
          ),
        )
      : null;

  const showMobileConversation =
    selectedContact !== null && mobilePanel === "conversation";

  return h(
    "div",
    {
      className:
        "chatroom-root" +
        (details ? " has-details" : "") +
        (showMobileConversation ? " is-conversation-active" : ""),
      "data-chatroom-root": "true",
      "data-chatroom-section": section,
      "data-directory-state": directoryStatus,
      "data-workspace-id": runtime?.workspace.workspaceId || "",
    },
    h(
      "nav",
      { className: "chatroom-rail", "aria-label": "Chatroom navigation" },
      NAV_ITEMS.map((item) =>
        h(
          "button",
          {
            key: item.id,
            type: "button",
            className:
              "chatroom-nav-item" + (section === item.id ? " is-active" : ""),
            "aria-label": item.label,
            "aria-current": section === item.id ? "page" : undefined,
            title: item.label,
            onClick: () => changeSection(item.id),
          },
          h(Icon, { name: item.icon, size: 20 }),
          h("span", { className: "chatroom-nav-label" }, item.label),
        ),
      ),
    ),
    h(
      "section",
      { className: "chatroom-conversation-list", "aria-label": sectionLabel },
      h(
        "header",
        { className: "chatroom-list-header" },
        h("h1", null, sectionLabel),
        section === "contacts" && directoryStatus === "ready"
          ? h(
              "span",
              { className: "chatroom-contact-count", "aria-live": "polite" },
              String(contacts.length) + " records",
            )
          : section === "chats"
            ? h(IconButton, {
                label: "New conversation",
                icon: "plus",
                onClick: () => changeSection("contacts"),
              })
            : null,
      ),
      searchBar,
      filters,
      h("div", { className: "chatroom-list-content" }, listContent),
    ),
    h(
      "main",
      {
        className: "chatroom-thread",
        "aria-label": "Conversation",
      },
      threadContent,
    ),
    details,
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
            onClick: () => changeSection(item.id),
          },
          h(Icon, { name: item.icon, size: 20 }),
          h("span", { className: "chatroom-nav-label" }, item.label),
        ),
      ),
    ),
  );
}
