import { createEffect, onCleanup, Show, createSignal } from "solid-js";
import { FundTrackerOverviewFallback } from "./FundTrackerOverviewFallback";

type OverviewHost = {
  update(next: any): boolean;
  dispose(): void;
};

type OverviewModule = {
  mountFundTrackerReactOverview(
    container: HTMLElement,
    props: any,
  ): OverviewHost;
};

type Props = {
  result: any;
  model: any;
  busy?: boolean;
  searchQuery?: string;
  loadReactDashboard: () => Promise<OverviewModule>;
};

function copyRows(rows: any) {
  return Array.isArray(rows) ? rows.map((row) => ({ ...row })) : rows;
}

function snapshotResult(result: any) {
  return {
    ...result,
    summary: result.summary ? { ...result.summary } : result.summary,
    companies: copyRows(result.companies),
    requests: copyRows(result.requests),
    totals: result.totals ? { ...result.totals } : result.totals,
    analytics: result.analytics
      ? {
          ...result.analytics,
          topCategories: copyRows(result.analytics.topCategories),
          monthlyTrend: copyRows(result.analytics.monthlyTrend),
        }
      : result.analytics,
    aging: result.aging ? { ...result.aging } : result.aging,
  };
}

function snapshotModel(model: any) {
  return {
    ...model,
    summary: model.summary ? { ...model.summary } : model.summary,
    filteredRows: copyRows(model.filteredRows),
    companies: copyRows(model.companies),
    uniqueStatusOptions: Array.isArray(model.uniqueStatusOptions)
      ? model.uniqueStatusOptions.map((item: any) => [...item])
      : model.uniqueStatusOptions,
    allowedGroups: Array.isArray(model.allowedGroups)
      ? [...model.allowedGroups]
      : model.allowedGroups,
  };
}

/** Loads the React overview only when the register view is opened. */
export function FundTrackerOverview(props: Props) {
  let container!: HTMLDivElement;
  let mounted: OverviewHost | undefined;
  let active = true;
  let loading = false;
  let latest: any = {};
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    latest = {
      result: snapshotResult(props.result),
      model: snapshotModel(props.model),
      busy: props.busy,
      searchQuery: props.searchQuery,
    };
    if (mounted) {
      mounted.update(latest);
      return;
    }
    if (loading) return;
    loading = true;
    void props
      .loadReactDashboard()
      .then((module) => {
        if (!active || !container?.isConnected) return;
        mounted = module.mountFundTrackerReactOverview(container, latest);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
  });

  onCleanup(() => {
    active = false;
    mounted?.dispose();
    mounted = undefined;
  });

  return (
    <Show
      when={!loadFailed()}
      fallback={
        <FundTrackerOverviewFallback
          result={props.result}
          model={props.model}
          busy={props.busy}
          searchQuery={props.searchQuery}
        />
      }
    >
      <div ref={container} data-frt-react-overview-host />
    </Show>
  );
}
