import { createEffect, onCleanup, onMount, Show, createSignal } from "solid-js";
import { FundTrackerExecutiveDashboardFallback } from "./FundTrackerExecutiveDashboardFallback";

type DashboardHost = {
  update(next: { result: any }): boolean;
  dispose(): void;
};

type DashboardModule = {
  mountFundTrackerReactExecutiveDashboard(
    container: HTMLElement,
    props: { result: any },
  ): DashboardHost;
};

type Props = {
  result: any;
  loadReactDashboard: () => Promise<DashboardModule>;
};

function snapshotResult(result: any) {
  return {
    ...result,
    summary: result.summary ? { ...result.summary } : result.summary,
    analytics: result.analytics
      ? {
          ...result.analytics,
          topCategories: Array.isArray(result.analytics.topCategories)
            ? result.analytics.topCategories.map((item: any) => ({ ...item }))
            : result.analytics.topCategories,
          monthlyTrend: Array.isArray(result.analytics.monthlyTrend)
            ? result.analytics.monthlyTrend.map((item: any) => ({ ...item }))
            : result.analytics.monthlyTrend,
        }
      : result.analytics,
    aging: result.aging ? { ...result.aging } : result.aging,
  };
}

/** Loads the React dashboard only when its view is opened. */
export function FundTrackerExecutiveDashboard(props: Props) {
  let container!: HTMLDivElement;
  let mounted: DashboardHost | undefined;
  let active = true;
  let latestResult = snapshotResult(props.result);
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    // Solid reconciles nested store objects in place. Snapshot the dashboard's
    // bounded data projection so React receives new references on each update.
    latestResult = snapshotResult(props.result);
    mounted?.update({ result: latestResult });
  });

  onMount(() => {
    void props
      .loadReactDashboard()
      .then((module) => {
        if (!active || !container?.isConnected) return;
        mounted = module.mountFundTrackerReactExecutiveDashboard(container, {
          result: latestResult,
        });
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
      fallback={<FundTrackerExecutiveDashboardFallback result={props.result} />}
    >
      <div ref={container} data-frt-react-executive-host />
    </Show>
  );
}
