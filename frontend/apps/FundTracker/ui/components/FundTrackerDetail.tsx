import { createEffect, onCleanup, Show, createSignal } from "solid-js";
import { FundTrackerDetailFallback } from "./FundTrackerDetailFallback";

type DetailHost = {
  update(next: any): boolean;
  dispose(): void;
};

type DetailModule = {
  mountFundTrackerReactDetail(container: HTMLElement, props: any): DetailHost;
};

type Props = {
  result: any;
  detailResult: any;
  detailBusy?: boolean;
  selectedRequestId?: string;
  loadReactDashboard: () => Promise<DetailModule>;
};

function copyRows(rows: any) {
  return Array.isArray(rows) ? rows.map((row) => ({ ...row })) : rows;
}

function snapshotResult(result: any) {
  return {
    ...result,
    requests: copyRows(result.requests),
    attachmentCounts: result.attachmentCounts
      ? { ...result.attachmentCounts }
      : result.attachmentCounts,
  };
}

function snapshotDetailResult(value: any) {
  if (!value) return value;
  const detail = value.detail;
  const collaboration = value.collaboration;
  return {
    ...value,
    detail: detail
      ? {
          ...detail,
          workflow: copyRows(detail.workflow),
          liquidationBalance: detail.liquidationBalance
            ? { ...detail.liquidationBalance }
            : detail.liquidationBalance,
        }
      : detail,
    bankRelease: value.bankRelease
      ? { ...value.bankRelease }
      : value.bankRelease,
    presentation: value.presentation
      ? {
          ...value.presentation,
          categories: Array.isArray(value.presentation.categories)
            ? [...value.presentation.categories]
            : value.presentation.categories,
        }
      : value.presentation,
    collaboration: collaboration
      ? {
          ...collaboration,
          actor: collaboration.actor
            ? { ...collaboration.actor }
            : collaboration.actor,
          audit: collaboration.audit
            ? {
                ...collaboration.audit,
                events: copyRows(collaboration.audit.events),
                requests: copyRows(collaboration.audit.requests),
              }
            : collaboration.audit,
          comments: copyRows(collaboration.comments),
        }
      : collaboration,
  };
}

/** Loads React detail presentation only after a request is selected. */
export function FundTrackerDetail(props: Props) {
  let container!: HTMLDivElement;
  let mounted: DetailHost | undefined;
  let active = true;
  let loading = false;
  let latest: any = {};
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    latest = {
      result: snapshotResult(props.result),
      detailResult: snapshotDetailResult(props.detailResult),
      detailBusy: props.detailBusy,
      selectedRequestId: props.selectedRequestId,
    };
    if (!props.detailBusy && !props.detailResult) return;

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
        mounted = module.mountFundTrackerReactDetail(container, latest);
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
    <Show when={props.detailBusy || props.detailResult} fallback={null}>
      <Show
        when={!loadFailed()}
        fallback={
          <FundTrackerDetailFallback
            result={props.result}
            detailResult={props.detailResult}
            detailBusy={props.detailBusy}
            selectedRequestId={props.selectedRequestId}
          />
        }
      >
        <div ref={container} data-frt-react-detail-host />
      </Show>
    </Show>
  );
}
