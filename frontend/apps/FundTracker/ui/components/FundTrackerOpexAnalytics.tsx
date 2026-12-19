import { createEffect, onCleanup, Show, createSignal } from "solid-js";
import { FundTrackerOpexAnalyticsFallback } from "./FundTrackerOpexAnalyticsFallback";

type OpexHost = {
  update(next: { result: any }): boolean;
  dispose(): void;
};

type OpexModule = {
  mountFundTrackerReactOpex(
    container: HTMLElement,
    props: { result: any },
  ): OpexHost;
};

type Props = {
  result: any;
  loadReactDashboard: () => Promise<OpexModule>;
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
    opex: result.opex
      ? {
          ...result.opex,
          departments: Array.isArray(result.opex.departments)
            ? result.opex.departments.map((item: any) => ({ ...item }))
            : result.opex.departments,
        }
      : result.opex,
    aging: result.aging ? { ...result.aging } : result.aging,
    icSnapshot: result.icSnapshot
      ? {
          ...result.icSnapshot,
          summary: result.icSnapshot.summary
            ? { ...result.icSnapshot.summary }
            : result.icSnapshot.summary,
          entities: Array.isArray(result.icSnapshot.entities)
            ? result.icSnapshot.entities.map((item: any) => ({ ...item }))
            : result.icSnapshot.entities,
          companies: Array.isArray(result.icSnapshot.companies)
            ? result.icSnapshot.companies.map((item: any) => ({ ...item }))
            : result.icSnapshot.companies,
          loans: Array.isArray(result.icSnapshot.loans)
            ? result.icSnapshot.loans.map((item: any) => ({ ...item }))
            : result.icSnapshot.loans,
          obligations: Array.isArray(result.icSnapshot.obligations)
            ? result.icSnapshot.obligations.map((item: any) => ({ ...item }))
            : result.icSnapshot.obligations,
          receivablesMatrix: Array.isArray(result.icSnapshot.receivablesMatrix)
            ? result.icSnapshot.receivablesMatrix.map((item: any) => ({
                ...item,
              }))
            : result.icSnapshot.receivablesMatrix,
          payablesMatrix: Array.isArray(result.icSnapshot.payablesMatrix)
            ? result.icSnapshot.payablesMatrix.map((item: any) => ({ ...item }))
            : result.icSnapshot.payablesMatrix,
        }
      : result.icSnapshot,
  };
}

/** Loads the React OPEX view only when the OPEX route is opened. */
export function FundTrackerOpexAnalytics(props: Props) {
  let container!: HTMLDivElement;
  let mounted: OpexHost | undefined;
  let active = true;
  let loading = false;
  let latest = { result: snapshotResult(props.result) };
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    latest = { result: snapshotResult(props.result) };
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
        mounted = module.mountFundTrackerReactOpex(container, latest);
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
      fallback={<FundTrackerOpexAnalyticsFallback result={props.result} />}
    >
      <div ref={container} data-frt-react-opex-host data-frt-solid-opex />
    </Show>
  );
}
