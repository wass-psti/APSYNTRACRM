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

export type FuelTrackReactScreen = {
  available: boolean;
  section: string;
  actorName: string;
  modeLabel: string;
  backendBusy: boolean;
  backendError: string;
  preflightBusy: boolean;
  preflight: FuelTrackPreflight | null;
  tabs: FuelTrackTab[];
  contentHtml: string;
  fallbackHtml: string;
};
