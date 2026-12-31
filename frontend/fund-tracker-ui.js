/** Semantic CRM-native Fund Tracker renderer; all mutable state stays in the host controller. */
import { renderFRTFinanceReadOnly } from "./frt-finance-ui.js?v=cp-frt-wizard-navigation-03a-20261217";
import { lucideMarkup } from "./lucide-icons.js";
import { frtRoleDisplayLabel } from "./frt-role-choices.js";

const escape = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character],
  );

function statusLabel(result, busy) {
  if (busy) return "Refreshing signed financial data";
  if (result?.status === "PASS") return "Signed financial data connected";
  if (result?.status === "BLOCKED") return "Financial data unavailable";
  return "Waiting for signed financial data";
}

export function renderFundTrackerNative({
  result = null,
  busy = false,
  detailResult = null,
  detailBusy = false,
  selectedRequestId = null,
  statusFilter = "all",
  view = "tracker",
  searchQuery = "",
  filingStatus = "all",
  dateFrom = "",
  dateTo = "",
  page = 0,
  archived = false,
  registerCompany = "",
  requestorId = "",
  perspective = "global",
  archive = null,
  overdueIds = [],
  updatedAt = 0,
  archiveCount = null,
  bannerHidden = false,
  opexRefreshPaused = null,
  onRegistryModel = null,
} = {}) {
  const role =
    typeof result?.role === "string" && result.role !== "UNVERIFIED"
      ? frtRoleDisplayLabel(result.role)
      : "Signed access pending";
  const companyName =
    result?.companies?.find((company) => company.code === result.companyCode)
      ?.name || "Select an authorized company";

  return (
    '<section class="frt-native" data-fund-tracker-root aria-label="Fund Tracker application">' +
    '<div class="frt-application-shell">' +
    '<header class="frt-app-header">' +
    '<div class="frt-app-brand">' +
    '<span class="frt-app-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + lucideMarkup("wallet") + '</svg></span>' +
    '<div><span class="frt-app-eyebrow">APSYNTRA CRM · FINANCIAL OPERATIONS</span>' +
    '<h1>Fund Tracker <span>Fund Release Management</span></h1>' +
    '<p>Fund requests, approvals, disbursement vouchers and liquidation.</p></div>' +
    "</div>" +
    '<div class="frt-app-session" aria-label="Application session status">' +
    '<span class="frt-app-role">' +
    escape(role) +
    "</span>" +
    '<span class="frt-app-sync" role="status">' +
    escape(statusLabel(result, busy)) +
    "</span>" +
    "</div></header>" +
    '<div class="frt-app-context"><span>Requesting for</span><strong>' +
    escape(companyName) +
    "</strong></div>" +
    '<main class="frt-app-content">' +
    renderFRTFinanceReadOnly({
      result,
      busy,
      detailResult,
      detailBusy,
      selectedRequestId,
      statusFilter,
      view,
      searchQuery,
      filingStatus,
      dateFrom,
      dateTo,
      page,
      archived,
      registerCompany,
      requestorId,
      perspective,
      archive,
      overdueIds,
      updatedAt,
      archiveCount,
      bannerHidden,
      opexRefreshPaused,
      onRegistryModel,
    }) +
    "</main>" +
    '<footer class="frt-app-footer"><span>APSYNTRA CRM · Fund Tracker</span>' +
    "<span>Existing FRT financial records remain authoritative; the CRM Board is a separate operational mirror.</span></footer>" +
    "</div></section>"
  );
}
