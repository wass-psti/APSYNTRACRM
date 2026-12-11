import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { mountIntracomReactHost } from "../../apps/Intracom/ui/generated/intracom-react-host.js?v=cp-intracom-native-01a1-20261208";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../../workspace-identity.js";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageHeader,
  SectionNav,
  StatusBadge,
  SurfaceCard,
} from "../../apps/Intracom/ui/components.js";

const fixtureUserId = "00000000-0000-4000-8000-000000000021";
const nativeProps = {
  auth: {
    isSignedIn: true,
    userId: fixtureUserId,
    async token() {
      return "fixture-access-token";
    },
  },
  api: {
    async rpc(name, args = {}) {
      if (name === "intracom_directory_v1") {
        return {
          contract: "intracom-directory-v1",
          workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
          actor: {
            id: fixtureUserId,
            name: "Fixture Employee",
            departmentId: "ENG",
            company: "WASS",
          },
          departments: [
            {
              id: "ENG",
              name: "Engineering",
              parentId: null,
              canPost: true,
              canModerate: true,
            },
          ],
          people: [
            {
              id: fixtureUserId,
              name: "Fixture Employee",
              departmentId: "ENG",
              company: "WASS",
              office: null,
              eligibleDepartments: ["ENG"],
              hrReadable: false,
            },
          ],
          canReport: true,
          officeAvailable: false,
        };
      }
      if (name === "intracom_toolbox_briefing_v1") {
        const live = args?.p_live === true;
        return {
          contract: "intracom-toolbox-briefing-v1",
          workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
          audience: args?.p_audience || "group",
          mode: live ? "live" : "snapshot",
          briefingDate: "2026-12-11",
          asOf: "2026-12-11T00:00:00.000Z",
          previousBriefingAt: "2026-12-10T23:00:00.000Z",
          liveAsOf: "2026-12-11T00:05:00.000Z",
          counts: {
            Open: 1,
            "In Progress": 0,
            "Waiting for Input": 0,
            Closed: 0,
          },
          highPriority: 1,
          dueOrOverdue: 1,
          unassigned: 1,
          waitingForInput: 0,
          rows: [
            {
              id: "00000000-0000-4000-8000-000000000101",
              reference: "IC-0101",
              departmentId: "ENG",
              departmentName: "Engineering",
              type: "Issue",
              title: "Fixture morning briefing",
              status: "Open",
              priority: "High",
              ownerId: null,
              ownerName: null,
              createdAt: "2026-12-11T00:00:00.000Z",
              lastActivity: "2026-12-11T00:05:00.000Z",
              targetDate: "2026-12-11",
              nextAction: "Confirm today's priorities",
              waitingOn: null,
              waitingFor: null,
              waitingSince: null,
              waitingDays: null,
              outcome: null,
              resolutionSummary: null,
              closedAt: null,
              recentlyClosed: false,
            },
          ],
          schedule: {
            contract: "intracom-toolbox-settings-v1",
            workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
            timezone: "Asia/Manila",
            scheduleTime: "07:00",
            workdays: [1, 2, 3, 4, 5],
            enabled: true,
            canConfigure: false,
            canReadHr: false,
          },
          lastError: null,
          lastAttemptAt: null,
        };
      }
      if (name === "intracom_list_v1") {
        if (args?.p_filter?.notificationInbox === true) {
          return {
            contract: "intracom-list-v1",
            workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
            items: [],
            nextCursor: null,
            notifications: [],
            unreadCount: 0,
            totalCount: 0,
            hasMore: false,
          };
        }
        return {
          contract: "intracom-list-v1",
          workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
          items: [],
          nextCursor: null,
        };
      }
      throw new Error("Unexpected native fixture RPC: " + name);
    },
  },
  workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
};
window.__nativeMountProps = nativeProps;

window.__intracomMount = mountIntracomReactHost(
  document.querySelector("#intracom-root"),
  { module: null, mode: "demo", props: { accountId: "fixture-user" } },
);
await window.__intracomMount.ready;
window.__intracomReady = true;

window.__nativeMount = mountIntracomReactHost(
  document.querySelector("#native-intracom-root"),
  { module: null, mode: "native", props: nativeProps },
);
await window.__nativeMount.ready;
window.__nativeReady = true;

const gallery = createRoot(document.querySelector("#component-gallery"));
window.__galleryRoot = gallery;
gallery.render(
  h(
    "div",
    { className: "ic-react-root ic-ui-preview" },
    h(PageHeader, {
      eyebrow: "COLLABORATION",
      title: "INTRACOM Portal",
      description: "A shared component foundation for enterprise discussions.",
    }),
    h(SectionNav, {
      items: [
        { id: "feed", label: "Discussion Feed" },
        { id: "departments", label: "Department Workspaces" },
      ],
      activeId: "feed",
      onSelect: (value) => {
        window.__selectedSection = value;
      },
    }),
    h(
      SurfaceCard,
      { title: "Discussion status", description: "Shared status component" },
      h(StatusBadge, { status: "In Progress" }),
      h(Badge, { tone: "success" }, "Connected"),
    ),
    h(EmptyState, {
      title: "No discussions yet",
      description: "New discussions will appear here.",
    }),
    h(
      FormField,
      {
        id: "ic-test-search",
        label: "Search discussions",
        hint: "Search by title or reference.",
      },
      h("input", { id: "ic-test-search", type: "search", name: "query" }),
    ),
    h(
      Button,
      {
        variant: "primary",
        onClick: () => {
          window.__buttonClicked = true;
        },
      },
      "Create discussion",
    ),
    h(LoadingState, { label: "Loading component preview" }),
    h(ErrorState, {
      title: "Preview error",
      description: "This is an accessibility fixture.",
    }),
  ),
);
window.__galleryReady = true;
