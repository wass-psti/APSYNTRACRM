import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { mountIntracomReactHost } from "../../apps/Intracom/ui/generated/intracom-react-host.js?v=cp-intracom-ui-01b-20261203?v=cp-intracom-ui-01b-20261203";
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

const demoModule = {
  mountIntracom(container, props) {
    const legacy = document.createElement("section");
    legacy.className = "intracom";
    legacy.dataset.testLegacy = "true";
    legacy.textContent = "Legacy INTRACOM renderer mounted";
    container.append(legacy);
    window.__legacyMountProps = props;
    return {
      dispose() {
        window.__legacyDisposed = true;
        legacy.remove();
      },
    };
  },
};

const nativeModule = {
  mountNativeIntracom(container, props) {
    const legacy = document.createElement("section");
    legacy.className = "intracom";
    legacy.dataset.testNativeLegacy = "true";
    legacy.textContent = "Native INTRACOM renderer mounted";
    container.append(legacy);
    window.__nativeMountProps = props;
    return {
      ready: Promise.resolve(true),
      dispose() {
        window.__nativeDisposed = true;
        legacy.remove();
      },
    };
  },
};

window.__intracomMount = mountIntracomReactHost(
  document.querySelector("#intracom-root"),
  { module: demoModule, mode: "demo", props: { accountId: "fixture-user" } },
);
await window.__intracomMount.ready;
window.__intracomReady = true;

window.__nativeMount = mountIntracomReactHost(
  document.querySelector("#native-intracom-root"),
  {
    module: nativeModule,
    mode: "native",
    props: {
      auth: { isSignedIn: true, userId: "fixture-user" },
      api: { rpc() {} },
      workspaceId: "fixture-workspace",
    },
  },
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
