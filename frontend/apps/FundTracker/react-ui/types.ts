export interface FrtCompanyOption {
  code: string;
  name?: string;
}

export interface FrtReferenceActionItem {
  label: string;
  icon: string;
  action?: string;
  section?: string;
  tone?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
}

export interface FrtRequestRow {
  requestId: string;
  title: string;
  voucher: string;
  status?: string;
  filingStatus?: string;
  liquidationStatus?: string;
  dateNeeded?: string;
  requestor?: string;
  requestorId?: string;
  onBehalfOf?: string;
  companyCode?: string;
  companyName?: string;
  amount?: string | number;
  archivedAt?: string;
  archivedBy?: string;
  deleteBlock?: string | null;
}

export interface FrtArchiveState {
  requests?: FrtRequestRow[];
  error?: string;
  busy?: boolean;
  loaded?: boolean;
}

export interface FrtSummary {
  total_requests?: number;
  completed?: number;
  in_progress?: number;
  blocked?: number;
  pending_liquidation_count?: number;
  [key: string]: unknown;
}

export interface FrtTotals {
  requested?: string;
  completed?: string;
  inProgress?: string;
  blocked?: string;
  blockedCount?: number;
  pendingLiquidation?: string;
}

export interface FrtAging {
  overdue?: number;
  due_soon?: number;
}

export interface FrtMonthlyTrendPoint {
  month: string;
  requestedAmount: string;
  spentAmount: string;
}

export interface FrtCategoryPoint {
  category: string;
  requestedAmount: string;
}

export interface FrtDepartmentPoint {
  department: string;
  count: number;
  requestedAmount: string;
  spentAmount: string;
}

export interface FrtAnalytics {
  requestedTotal?: string;
  spentTotal?: string;
  monthlyTrend?: FrtMonthlyTrendPoint[];
  topCategories?: FrtCategoryPoint[];
}

export interface FrtOpexData {
  departments?: FrtDepartmentPoint[];
  from?: string;
  to?: string;
}

export interface FrtMatrixAmount {
  rowCompanyCode: string;
  columnCompanyCode: string;
  amount: string;
}

export interface FrtIcEntityRow {
  companyCode: string;
  receivables?: string;
  payables?: string;
  netPosition?: string;
}

export interface FrtIcLoanRow {
  id?: string;
  reference?: string;
  lenderCode: string;
  borrowerCode: string;
  originalAmount?: string;
  outstandingBalance?: string;
  issueDate?: string;
  daysOutstanding?: number;
  maturityDate?: string;
  riskStatus?: string;
}

export interface FrtIcObligationRow {
  id: string;
  reference: string;
  kind: string;
  creditorCode: string;
  debtorCode: string;
  principalAmount?: string;
  settledAmount?: string;
  outstandingAmount?: string;
  dueOn?: string;
  riskStatus?: string;
  settled?: boolean;
}

export interface FrtIcSummary {
  totalReceivables?: string;
  totalPayables?: string;
  netIntercompanyPosition?: string;
  activeLoanCount?: number;
  activeLoanBalance?: string;
  overdueCount?: number;
  highExposurePairCount?: number;
  exposureThreshold?: string;
}

export interface FrtIcSnapshot {
  asOfDate?: string;
  disclosure?: string;
  summary?: FrtIcSummary;
  entities?: FrtIcEntityRow[];
  companies?: FrtCompanyOption[];
  loans?: FrtIcLoanRow[];
  obligations?: FrtIcObligationRow[];
  receivablesMatrix?: FrtMatrixAmount[];
  payablesMatrix?: FrtMatrixAmount[];
}

export interface FrtFollowupRow {
  requestId: string;
  voucher: string;
  title: string;
  requestor?: string;
  onBehalfOf?: string;
  deadlineState?: "OVERDUE" | "DUE_SOON" | "ON_TRACK" | string;
  deadlineAt?: string;
  daysOverdue?: number;
  liquidationStatus?: string;
  releasedAmount?: string;
  spentAmount?: string;
  balanceToReturn?: string;
  reimbursementDue?: string;
  toReturnAmount?: string;
  reimbursementDueAmount?: string;
  lastReminderAt?: string | null;
}

export interface FrtRegisterState {
  requests: FrtRequestRow[];
  matching?: number;
  canLoadMore?: boolean;
  limitedCompanies?: string[];
}

export interface FrtResult {
  role: string;
  companyCode: string;
  companies?: FrtCompanyOption[];
  requests?: FrtRequestRow[];
  register?: FrtRegisterState;
  summary?: FrtSummary;
  totals?: FrtTotals;
  agingStatus?: string;
  aging?: FrtAging | null;
  analytics?: FrtAnalytics;
  opex?: FrtOpexData;
  icSnapshot?: FrtIcSnapshot | null;
  icStatus?: string;
  followupStatus?: string;
  followup?: { rows?: FrtFollowupRow[] };
  attachmentCounts?: Record<string, number>;
  [key: string]: unknown;
}

export interface FrtRegistryModel {
  shown?: FrtRequestRow[];
  filteredRows: FrtRequestRow[];
  currentPage: number;
  pageSize: number;
  pageCount: number;
  archived?: boolean;
  archive?: FrtArchiveState;
  archiveCount?: number;
  unified?: boolean;
  registerAvailable?: boolean;
  registerComplete?: boolean;
  updated?: string;
  overdueIds?: string[];
  requestorAvatars?: Record<string, string>;
  companyFilter?: string;
  companies?: FrtCompanyOption[];
  filter?: string;
  filingFilter?: string;
  from?: string;
  to?: string;
  filtersActive?: boolean;
  allowedGroups?: string[];
  uniqueStatusOptions?: Array<[string, string]>;
  summary?: FrtSummary;
  blocked?: number;
  blockedPartial?: boolean;
}

export interface FrtWorkflowAction {
  code: string;
  label: string;
  candidate?: boolean;
}

export interface FrtWorkflowStage {
  code?: string;
  title: string;
  detail?: string;
  state: string;
}

export interface FrtLiquidationBalance {
  requestedAmount: string;
  cumulativeSpentAmount: string;
  remainingAmount: string;
  submissionCount: number;
}

export interface FrtAuditEvent {
  id?: string;
  requestId: string;
  action: string;
  userId?: string;
  createdAt: string;
  details?: Record<string, unknown>;
}

export interface FrtAuditDetailEntry {
  label: string;
  value: string;
}

export interface FrtComment {
  id?: string;
  userId?: string;
  createdAt: string;
  body: string;
}

export interface FrtDetailData {
  title: string;
  voucher?: string;
  status?: string;
  dateNeeded?: string;
  liquidationStatus?: string;
  liquidationSettled?: boolean;
  liquidationBalance?: FrtLiquidationBalance;
  gmApprovalRequired?: boolean;
  financeApproved?: boolean;
  closed?: boolean;
  workflow?: FrtWorkflowAction[];
}

export interface FrtBankRelease {
  recorded?: boolean;
  eligible?: boolean;
  executedAt?: string;
  deadlineAt?: string;
  confirmationDetails?: string | null;
  bankName?: string;
}

export interface FrtDetailPresentation {
  requestor?: string;
  onBehalfOf?: string;
  fundSource?: string;
  categories?: string[];
}

export interface FrtDetailCollaboration {
  actor?: Record<string, unknown>;
  audit?: {
    events?: FrtAuditEvent[];
    requests?: FrtRequestRow[];
    hasMore?: boolean;
  };
  comments?: FrtComment[];
}

export interface FrtDetailResult {
  status?: string;
  reason?: string;
  error?: string;
  companyCode?: string;
  detail: FrtDetailData;
  bankRelease?: FrtBankRelease;
  bankReleaseError?: string;
  presentation?: FrtDetailPresentation;
  collaboration?: FrtDetailCollaboration;
}
