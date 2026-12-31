/** CRM-native Fund Tracker routes and existing-board discovery. */
import { FRT_BOARD_ID, isFRTBoardReference } from "../../frt-board-reference.js";

export const FUND_TRACKER_APPLICATION_ROUTE = "#/fund-tracker";
export const FUND_TRACKER_MODULE_ID = "frt";

const companyCodePattern = /^[A-Za-z0-9_-]{1,32}$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const FUND_TRACKER_NAV = Object.freeze([
  ["tracker", "Fund Tracker", "file-text"],
  ["executive", "Executive Dashboard", "layout-dashboard"],
  ["opex", "OPEX Analytics", "chart-no-axes-column"],
  ["manual", "User Manual", "book-open"],
].map(Object.freeze));
const views = new Set(FUND_TRACKER_NAV.map(([id]) => id));
const actions = new Set(["new", "archive", "activity", "notifications", "refresh"]);
const sections = new Set(["intercompany"]);
const filingStatuses = new Set(["all", "FILED", "NOT_FILED"]);
// Approval stages are register filters too; dropping them here reset the filter to "all".
const statusGroups = new Set([
  "all", "pending", "in_progress", "completed",
  "pending_finance_approval", "pending_gm_approval", "approved_for_release",
  "released", "closed", "blocked", "rejected", "unknown",
]);

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function routeStatus(value) {
  if (typeof value !== "string") return "all";
  if (statusGroups.has(value)) return value;
  return /^[A-Z][A-Z0-9_]{0,69}$/.test(value) ? value : "all";
}

/** Resolve the existing FRT board. This function never provisions or mutates a board. */
export function findFundTrackerBoard(boards) {
  if (!Array.isArray(boards)) return null;
  return (
    boards.find(
      (board) => board?.id === FRT_BOARD_ID && isFRTBoardReference(board),
    ) || null
  );
}

/**
 * Select the company for a Fund Tracker board read.
 * Standalone route state wins over any previously displayed company snapshot.
 * Ordinary board navigation continues to reuse its current signed company.
 */
export function fundTrackerReadCompanyCode({
  standalone = false,
  routeCompanyCode = null,
  currentCompanyCode = null,
} = {}) {
  const requested = standalone ? routeCompanyCode : currentCompanyCode;
  return typeof requested === "string" && companyCodePattern.test(requested)
    ? requested
    : null;
}

/** Parse a request deep link without trusting malformed route segments. */
export function parseFundTrackerRecordRoute(parts) {
  if (
    !Array.isArray(parts) ||
    parts[0] !== "fund-tracker" ||
    parts[1] !== "record" ||
    typeof parts[2] !== "string" ||
    typeof parts[3] !== "string"
  )
    return null;

  let companyCode = "";
  let requestId = "";
  try {
    companyCode = decodeURIComponent(parts[2]);
    requestId = decodeURIComponent(parts[3]);
  } catch {
    return null;
  }
  if (!companyCodePattern.test(companyCode) || !uuidPattern.test(requestId))
    return null;
  return Object.freeze({ companyCode, requestId });
}

/** Parse persistent view, company and register filters from the native hash route. */
export function parseFundTrackerApplicationRoute(hash = FUND_TRACKER_APPLICATION_ROUTE) {
  const [path, query = ""] = String(hash || FUND_TRACKER_APPLICATION_ROUTE).split("?");
  const parts = path.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] !== "fund-tracker") return null;

  const params = new URLSearchParams(query);
  const record = parseFundTrackerRecordRoute(parts);
  const requestedView = params.get("view");
  const requestedCompany = params.get("company") || "";
  const requestedFiling = params.get("filing") || "all";
  const requestedPage = Number(params.get("page") || 0);
  const requestedAction = params.get("action") || "";
  const requestedSection = params.get("section") || "";
  // CP-FRT-REGISTER-43: register-only filters, separate from the requesting company.
  const requestedList = params.get("list") || "";
  const requestedIn = params.get("in") || "";
  const dateFrom = params.get("from") || "";
  const dateTo = params.get("to") || "";

  return Object.freeze({
    view: views.has(requestedView) ? requestedView : "tracker",
    companyCode: record?.companyCode ||
      (companyCodePattern.test(requestedCompany) ? requestedCompany : null),
    statusFilter: routeStatus(params.get("status") || "all"),
    filingStatus: filingStatuses.has(requestedFiling) ? requestedFiling : "all",
    searchQuery: String(params.get("search") || "").trim().slice(0, 120),
    dateFrom: validDate(dateFrom) ? dateFrom : "",
    dateTo: validDate(dateTo) ? dateTo : "",
    page: Number.isSafeInteger(requestedPage) && requestedPage >= 0
      ? Math.min(requestedPage, 1000)
      : 0,
    ...(uuidPattern.test(params.get("requestor")||"")?{requestorId:params.get("requestor").toLowerCase()}:{}),
    ...(["lending","borrowing"].includes(params.get("perspective"))?{perspective:params.get("perspective")}:{}),
    archived: requestedList === "archived",
    registerCompany: companyCodePattern.test(requestedIn) ? requestedIn : "",
    action: actions.has(requestedAction) ? requestedAction : "",
    section: sections.has(requestedSection) ? requestedSection : "",
    query: String(params.get("q") || "").trim().slice(0, 120),
    record,
    ...(record && companyCodePattern.test(requestedCompany) && requestedCompany !== record.companyCode
      ? { returnCompanyCode: requestedCompany } : {}),
  });
}

/** Canonical native request link used by global search and notification navigation. */
export function fundTrackerRecordHref(companyCode, requestId) {
  if (
    typeof companyCode !== "string" ||
    !companyCodePattern.test(companyCode) ||
    typeof requestId !== "string" ||
    !uuidPattern.test(requestId)
  )
    return FUND_TRACKER_APPLICATION_ROUTE;
  return (
    FUND_TRACKER_APPLICATION_ROUTE +
    "/record/" +
    encodeURIComponent(companyCode) +
    "/" +
    encodeURIComponent(requestId)
  );
}

/** Build a bookmarkable route while preserving the selected company and list context. */
export function fundTrackerApplicationHref({
  view = "tracker",
  companyCode = null,
  statusFilter = "all",
  filingStatus = "all",
  searchQuery = "",
  dateFrom = "",
  dateTo = "",
  page = 0,
  recordId = null,
  recordCompanyCode = null,
  query = "",
  action = "",
  section = "",
  archived = false,
  registerCompany = "",
  requestorId = "",
  perspective = "global",
} = {}) {
  const route = recordId && companyCode
    ? fundTrackerRecordHref(recordCompanyCode || companyCode, recordId)
    : FUND_TRACKER_APPLICATION_ROUTE;
  const params = new URLSearchParams();

  if (views.has(view) && view !== "tracker") params.set("view", view);
  if (typeof companyCode === "string" && companyCodePattern.test(companyCode))
    params.set("company", companyCode);
  const status = routeStatus(statusFilter);
  if (status !== "all") params.set("status", status);
  if (filingStatuses.has(filingStatus) && filingStatus !== "all")
    params.set("filing", filingStatus);
  const search = String(searchQuery || "").trim().slice(0, 120);
  if (search) params.set("search", search);
  if (validDate(dateFrom)) params.set("from", dateFrom);
  if (validDate(dateTo)) params.set("to", dateTo);
  if (typeof registerCompany === "string" && companyCodePattern.test(registerCompany))
    params.set("in", registerCompany);
  if (archived === true) params.set("list", "archived");
  else {
    if (uuidPattern.test(requestorId)) params.set("requestor", requestorId.toLowerCase());
    if (["lending","borrowing"].includes(perspective)) params.set("perspective",perspective);
  }
  if (Number.isSafeInteger(page) && page > 0)
    params.set("page", String(Math.min(page, 1000)));
  const legacyQuery = String(query || "").trim().slice(0, 120);
  if (legacyQuery) params.set("q", legacyQuery);
  if (actions.has(action)) params.set("action", action);
  if (sections.has(section)) params.set("section", section);

  const serialized = params.toString();
  return serialized ? route + "?" + serialized : route;
}
