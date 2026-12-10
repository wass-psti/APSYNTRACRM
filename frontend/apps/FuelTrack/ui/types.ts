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
  requestor_name: string;
  created_at: string;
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
  summary: FuelTrackSignedSummary;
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
  boardAnalyticsModel: FuelTrackBoardAnalyticsModel | null;
  signedAnalyticsModel: FuelTrackSignedAnalyticsModel | null;
  analyticsView: string;
  analyticsRange: string;
  analyticsMetric: string;
  backendError: string;
  boardRequestsModel?: FuelTrackBoardRequestsModel | null;
  signedRequestsModel?: FuelTrackSignedRequestsModel | null;
  requestFilters?: FuelTrackRequestFilters;
  newRequestModel?: FuelTrackNewRequestModel | null;
  onRequestFilterChange?: (patch: FuelTrackRequestFilterPatch) => void;
};


export type FuelTrackRequestFilters = {
  search: string;
  status: string;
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
    sort: string;
    limit: number;
    expandedId: string | null;
  };
  rows: FuelTrackSignedRequest[];
  count: number;
  hasMore: boolean;
};

export type FuelTrackNewRequestModel = {
  enabled: boolean;
  busy: boolean;
  message: string;
  receiptHref: string | null;
};

export type FuelTrackRequestFilterPatch = Partial<FuelTrackRequestFilters>;
