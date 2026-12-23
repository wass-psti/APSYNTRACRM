export type FuelTrackTab = {
  key: string;
  label: string;
  icon: string;
  href: string;
  active: boolean;
};

export type FuelTrackPreflight = {
  status?: string;
  role?: string;
  checks?: string[];
  message?: string;
};

export type FuelTrackDashboardStatus = {
  done: number;
  approved: number;
  pending: number;
  rejected: number;
  other: number;
};

export type FuelTrackDashboardRecent = {
  id: string;
  title: string;
  status: string;
  category: string;
  date: string;
  timestamp: number;
};

export type FuelTrackDashboardModel = {
  count: number;
  status: FuelTrackDashboardStatus;
  volume: number | null;
  volumeMeasured: number;
  dateAvailable: boolean;
  recent: FuelTrackDashboardRecent[];
  source: string;
};

export type FuelTrackSignedSummary = {
  total: number;
  submitted: number;
  approved: number;
  rejected: number;
  refuelingDone: number;
  completed: number;
  totalAmount?: number | string | null;
  totalLiters?: number | string | null;
};

export type FuelTrackSignedRequest = {
  id: string;
  kind: string;
  state: string;
  revision: number;
  requestor_name: string;
  created_at: string;
  updated_at?: string;
  completed_at?: string | null;
  requestor_id?: string | null;
  requested_by?: string | null;
  refueler_id?: string | null;
  refueler_name?: string | null;
  refueled_at?: string | null;
  decided_at?: string | null;
  actual_amount?: number | string | null;
  fuel_liters?: number | string | null;
  receipt_number?: string | null;
  reference?: string | null;
  is_mine?: boolean;
  summary_only?: boolean;
  details: {
    plate?: string | null;
    containerCount?: number | string | null;
    purpose?: string | null;
    [key: string]: unknown;
  };
};

export type FuelTrackSignedSnapshot = {
  status?: string;
  boardId: string;
  workspaceId: string;
  role: string;
  rows: FuelTrackSignedRequest[];
  myRows?: FuelTrackSignedRequest[];
  summary: FuelTrackSignedSummary;
  mySummary?: FuelTrackSignedSummary;
  personalSummary?: FuelTrackSignedSummary;
  hasMore?: boolean;
  hasMoreMine?: boolean;
  sharedSummaryStatus?: string;
};

export type FuelTrackBoardAnalyticsModel = {
  range: string;
  requestCount: number;
  completed: number;
  undatedExcluded: number;
  totalVolume: number | null;
  volumeAvailable: boolean;
  dateAvailable: boolean;
  trend: Array<{ month: string; volume: number; count: number }>;
  unavailable: {
    cost: string;
    vehicles: string;
    requestors: string;
    odometer: string;
    efficiency: string;
  };
};

export type FuelTrackSignedAnalyticsDaily = {
  day: string;
  transactions: number;
  liters: number;
  amount: number;
};

export type FuelTrackSignedAnalyticsModel = {
  chosen: string;
  selected: string;
  trendMetric: string;
  days: number;
  dateFloor: string;
  dateCeiling: string;
  daily: FuelTrackSignedAnalyticsDaily[];
  totals: {
    count: number;
    liters: number;
    amount: number;
  };
};

export type FuelTrackReactScreen = {
  available: boolean;
  section: string;
  actorName: string;
  modeLabel: string;
  backendBusy: boolean;
  preflightBusy: boolean;
  preflight: FuelTrackPreflight | null;
  tabs: FuelTrackTab[];
  contentHtml: string;
  fallbackHtml: string;
  dashboardModel: FuelTrackDashboardModel | null;
  signedSnapshot: FuelTrackSignedSnapshot | null;
  /** CP-FT-REQUESTOR-AVATAR-01: requestor id → signed avatar object path. */
  requestorAvatars?: Record<string, string>;
  boardAnalyticsModel: FuelTrackBoardAnalyticsModel | null;
  signedAnalyticsModel: FuelTrackSignedAnalyticsModel | null;
  analyticsView: string;
  analyticsRange: string;
  analyticsMetric: string;
  backendError: string;
  approvalsModel?: FuelTrackApprovalModel | null;
  approvalActionsEnabled?: boolean;
  lightFuelsModel?: FuelTrackLightFuelsModel | null;
  lightFuelsActionsEnabled?: boolean;
  lightFuelsDeleteEnabled?: boolean;
  receiptLink?: FuelTrackReceiptLink | null;
  refuelingDialog?: FuelTrackRefuelingDialog | null;
  deleteSelectedIds?: string[];
  onDeleteSelectionChange?: (requestId: string, checked: boolean) => void;
  deleteConfirm?: { ids: string[] } | null;
  deleteCleanupPaths?: string[];
  activityModel?: FuelTrackActivityModel | null;
  activityBusy?: boolean;
  activityError?: string;
  boardRequestsModel?: FuelTrackBoardRequestsModel | null;
  signedRequestsModel?: FuelTrackSignedRequestsModel | null;
  requestFilters?: FuelTrackRequestFilters;
  newRequestModel?: FuelTrackNewRequestModel | null;
  onRequestFilterChange?: (patch: FuelTrackRequestFilterPatch) => void;
};

export type FuelTrackRequestFilters = {
  search: string;
  status: string;
  scope: "all" | "mine";
  from: string;
  to: string;
  sort: string;
  limit: number;
  expandedId: string | null;
};

export type FuelTrackBoardRequestRow = {
  id: string;
  title: string;
  status: string;
  category: string;
  created: string | null;
  createdDay: string | null;
  date: string | null;
  reference: string | null;
  quantity: string | null;
  pump: string | null;
  reconcile: string | null;
  notes: string | null;
};

export type FuelTrackBoardRequestsModel = {
  filters: FuelTrackRequestFilters;
  columns: Record<string, string | null>;
  rows: FuelTrackBoardRequestRow[];
  counts: {
    all: number;
    done: number;
    pending: number;
    approved: number;
    rejected: number;
    other: number;
  };
  today: number;
  week: number;
  processed: number;
  completion: number;
  processedPercent: number;
  filteredCount: number;
  visible: FuelTrackBoardRequestRow[];
  canLoadMore: boolean;
  invalidRange: boolean;
  expanded: FuelTrackBoardRequestRow | null;
};

export type FuelTrackSignedRequestsModel = {
  filters: {
    search: string;
    status: string;
    scope: "all" | "mine";
    sort: string;
    limit: number;
    from?: string;
    to?: string;
    expandedId: string | null;
  };
  rows: FuelTrackSignedRequest[];
  count: number;
  hasMore: boolean;
  serverHasMore: boolean;
  summary: FuelTrackSignedSummary;
};

export type FuelTrackNewRequestModel = {
  enabled: boolean;
  busy: boolean;
  message: string;
  receiptHref: string | null;
};

export type FuelTrackRequestFilterPatch = Partial<FuelTrackRequestFilters>;

export type FuelTrackApprovalRequest = {
  id:string; title:string; createdAt:string; revision?:number;
  requestorName?:string|null; requestorId?:string|null; requestType?:string|null; reference?:string|null;
  purpose?:string|null; vehicleOwner?:string|null; origin?:string|null;
  destination?:string|null; odometer?:number|null; distance?:number|null;
  containerCount?:number|null; responsiblePerson?:string|null;
};
export type FuelTrackApprovalModel = {
  approvedToday:number; rejectedToday:number; decisionsToday:number;
  pendingCount:number; pending:FuelTrackApprovalRequest[];
};
export type FuelTrackLightFuelsModel = {
  role:'Admin'|'User';
  activeCount:number; processedCount:number; completedToday:number|null; overdueCount:number|null;
  queue:Array<{id:string;requestor:string;requestorId?:string;type:"vehicle"|"container";status:"Awaiting Refueling"|"Refueling Done";revision?:number;reference:string;createdAt:string;purpose?:string;actionable?:boolean;origin?:string;destination?:string;distance?:number;odometer?:number}>;
  recent:Array<{id:string;requestor:string;requestorId?:string;reference:string;completedAt:string;actionable?:boolean}>;
};
export type FuelTrackReceiptLink = {requestId:string;href:string;expiresAt:number};
export type FuelTrackRefuelingDialog = {id:string;stage:"confirm"|"details"|"loading";receiptRequired?:boolean;receiptRegistered?:boolean;draft?:{amount:number;liters:number;receiptNumber:string;receiptFile?:File|null}};
export type FuelTrackActivityEvent = {id:string;type:string;eventType:string;actor:string;actorId?:string|null;title:string;message:string;requestId:string;at:string};
export type FuelTrackActivityModel = {
  events:FuelTrackActivityEvent[];visible:FuelTrackActivityEvent[];
  groups:Record<"today"|"week"|"earlier",FuelTrackActivityEvent[]>;
  searchGroups:Record<"today"|"week"|"earlier",FuelTrackActivityEvent[]>;
  counts:{all:number;submitted:number;approved:number;rejected:number;completed:number};
  daily:{submitted:number;approved:number;rejected:number;completed:number};
  hours:number[];expandedId:string|null;query:string;type:string;limit:number;
};
