import { useLayoutEffect } from "react";
import type { FuelTrackTab, FuelTrackReactScreen } from "./types";
import { FuelTrackDashboard } from "./components/FuelTrackDashboard";
import { FuelTrackAnalytics } from "./components/FuelTrackAnalytics";
import { FuelTrackRequests } from "./components/FuelTrackRequests";
import { FuelTrackNewRequest } from "./components/FuelTrackNewRequest";
import { FuelTrackApprovals } from "./components/FuelTrackApprovals";
import { FuelTrackLightFuels } from "./components/FuelTrackLightFuels";
import { FuelTrackActivity } from "./components/FuelTrackActivity";
import { FuelTrackIcon, type FuelTrackIconName } from "./components/FuelTrackIcon";
import { FuelTrackAvatarProvider } from "./components/FuelTrackAvatar";
import { Button } from "../../../react/ui/Button";
import { cn } from "../../../react/ui/utils";
import "./styles.css";

type Props = {
  screen: FuelTrackReactScreen;
  onReady?: () => void;
};

function PreflightStatus({ screen }: { screen: FuelTrackReactScreen }) {
  if (screen.preflightBusy) {
    return <span role="status">Checking signed RPC access…</span>;
  }

  if (screen.preflight?.status === "READ_ONLY_PREFLIGHT_PASS") {
    const checks = Array.isArray(screen.preflight.checks)
      ? screen.preflight.checks.join(", ")
      : "";
    return (
      <span role="status">
        Signed read checks passed · {screen.preflight.role || "Verified role"}
        {checks ? " · " + checks : ""}
      </span>
    );
  }

  if (screen.preflight?.status === "PREFLIGHT_BLOCKED") {
    return (
      <span role="alert">
        Signed read checks blocked: {screen.preflight.message || "The signed read could not be completed."}
      </span>
    );
  }

  return null;
}

/** The access check result, shown only once it has been run. */
function PreflightNotice({ screen }: { screen: FuelTrackReactScreen }) {
  const active = screen.preflightBusy ||
    screen.preflight?.status === "READ_ONLY_PREFLIGHT_PASS" ||
    screen.preflight?.status === "PREFLIGHT_BLOCKED";
  if (!active) return null;
  return <div className="ft3-preflight"><PreflightStatus screen={screen} /></div>;
}

const tabIcons: Record<string, FuelTrackIconName> = {
  dashboard: "layout-dashboard", analytics: "chart-no-axes-column",
  requests: "clipboard-list", "new-request": "plus", approvals: "clipboard-check",
  lightfuels: "fuel", activity: "activity",
};

function FuelTrackNavigation({ tabs }: { tabs: FuelTrackTab[] }) {
  return (
    <nav className="ft3-app-tabs" aria-label="FuelTrack application sections">
      {tabs.map((tab) => (
        <a
          key={tab.key}
          className={cn("ft3-app-tab", tab.active && "is-active")}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
        >
          <FuelTrackIcon name={tabIcons[tab.key] ?? "list"} />
          {tab.label}
        </a>
      ))}
    </nav>
  );
}

function FuelTrackSectionContent({ screen }: { screen: FuelTrackReactScreen }) {
  if (screen.section === "dashboard") {
    return (
      <FuelTrackDashboard
        model={screen.dashboardModel}
        snapshot={screen.signedSnapshot}
        actorName={screen.actorName}
      />
    );
  }

  if (screen.section === "analytics") {
    return (
      <FuelTrackAnalytics
        boardModel={screen.boardAnalyticsModel}
        signedModel={screen.signedAnalyticsModel}
        snapshot={screen.signedSnapshot}
        view={screen.analyticsView}
        metric={screen.analyticsMetric}
      />
    );
  }

  if (screen.section === "requests") {
    return (
      <FuelTrackRequests
        boardModel={screen.boardRequestsModel ?? null}
        signedModel={screen.signedRequestsModel ?? null}
        snapshot={screen.signedSnapshot}
        onFilterChange={screen.onRequestFilterChange}
      />
    );
  }

  if (screen.section === "new-request") {
    return <FuelTrackNewRequest model={screen.newRequestModel ?? null} />;
  }
  if (screen.section === "approvals") {
    return <FuelTrackApprovals model={screen.approvalsModel ?? null}
      actionEnabled={screen.approvalActionsEnabled === true} busy={screen.backendBusy} />;
  }
  if (screen.section === "lightfuels") {
    return <FuelTrackLightFuels model={screen.lightFuelsModel ?? null}
      actionEnabled={screen.lightFuelsActionsEnabled === true}
      deleteEnabled={screen.lightFuelsDeleteEnabled === true}
      receiptLink={screen.receiptLink ?? null} dialog={screen.refuelingDialog ?? null}
      busy={screen.backendBusy} approvals={screen.approvalsModel ?? null}
      approvalActionEnabled={screen.approvalActionsEnabled === true}
      selectedIds={screen.deleteSelectedIds ?? []} deleteConfirm={screen.deleteConfirm ?? null}
      cleanupPendingCount={screen.deleteCleanupPaths?.length ?? 0}
      onSelectionChange={screen.onDeleteSelectionChange} />
  }
  if (screen.section === "activity") {
    return <FuelTrackActivity model={screen.activityModel ?? null}
      busy={screen.activityBusy === true} error={screen.activityError ?? ""} />;
  }
  return <p className="ft3-new-boundary" role="status">Select a FuelTrack+ section to continue.</p>;
}

/**
 * React owns all seven FuelTrack+ workspaces. Legacy markup remains only as
 * the host's mount-failure compatibility fallback.
 */
export function FuelTrackApp({ screen, onReady }: Props) {
  useLayoutEffect(() => {
    onReady?.();
  }, [onReady]);

  if (!screen.available) {
    return (
      <div className="ft3-react-host" data-fueltrack-react-root="">
        <div dangerouslySetInnerHTML={{ __html: screen.contentHtml }} />
      </div>
    );
  }

  const nativeSection = ["dashboard", "analytics", "requests", "new-request", "approvals", "lightfuels", "activity"].includes(screen.section);
  const showBackendError = screen.backendError && screen.section !== "new-request";

  return (
    <div className="ft3-react-host" data-fueltrack-react-root="">
      <section className="ft3-app ft3-react-app" aria-label="FuelTrack+ v3 application">
        {/* CP-FT-MONDAY-PARITY-02 — the reference keeps one quiet bar: the app
            name on the left, who is signed in and their role on the right. The
            read-only access check stays available as a small action there. */}
        <header className="ft3-app-header ft3-app-bar">
          <div className="ft3-app-brand">
            <span className="ft3-app-logo" aria-hidden="true"><FuelTrackIcon name="fuel" /></span>
            <strong>FuelTrack+</strong>
          </div>
          <div className="ft3-app-identity">
            <Button variant="ghost" size="sm"
              type="button"
              className="ft3-app-verify"
              data-action="ft3-signed-preflight"
              disabled={screen.preflightBusy || screen.backendBusy}
              title="Verify signed FuelTrack access (read-only)"
            >
              <FuelTrackIcon name="shield-check" /> <span>Verify access</span>
            </Button>
            <span className="ft3-app-user">{screen.actorName}</span>
            <span className="ft3-app-mode" role="status" title={screen.modeLabel}>
              {screen.preflight?.role || (/Admin/.test(screen.modeLabel) ? "Admin" : /User/.test(screen.modeLabel) ? "User" : "Member")}
            </span>
          </div>
        </header>

        <PreflightNotice screen={screen} />

        <FuelTrackNavigation tabs={screen.tabs} />

        {showBackendError ? (
          <p className="ft3-new-boundary" role="alert">{screen.backendError}</p>
        ) : null}

        <div
          className="ft3-app-body"
          data-fueltrack-renderer={nativeSection ? "react" : "legacy-bridge"}
        >
          <FuelTrackAvatarProvider paths={screen.requestorAvatars}>
            <FuelTrackSectionContent screen={screen} />
          </FuelTrackAvatarProvider>
        </div>
      </section>
    </div>
  );
}
