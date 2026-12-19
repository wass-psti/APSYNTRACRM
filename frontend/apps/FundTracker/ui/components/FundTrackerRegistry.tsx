import { createEffect, onCleanup, onMount, Show, createSignal } from "solid-js";
import { FundTrackerRegistryFallback } from "./FundTrackerRegistryFallback";

type RegistryHost = {
  update(next: any): boolean;
  dispose(): void;
};

type RegistryModule = {
  mountFundTrackerReactRegistry(
    container: HTMLElement,
    props: any,
  ): RegistryHost;
};

type Props = {
  result: any;
  model: any;
  detailBusy?: boolean;
  busy?: boolean;
  loadReactDashboard: () => Promise<RegistryModule>;
};

function snapshotRows(rows: any) {
  return Array.isArray(rows) ? rows.map((row) => ({ ...row })) : rows;
}

function snapshotResult(result: any) {
  return {
    ...result,
    companies: snapshotRows(result.companies),
    requests: snapshotRows(result.requests),
    register: result.register
      ? { ...result.register, requests: snapshotRows(result.register.requests) }
      : result.register,
    attachmentCounts: result.attachmentCounts
      ? { ...result.attachmentCounts }
      : result.attachmentCounts,
  };
}

function snapshotModel(model: any) {
  return {
    ...model,
    companies: snapshotRows(model.companies),
    shown: snapshotRows(model.shown),
    filteredRows: snapshotRows(model.filteredRows),
    overdueIds: Array.isArray(model.overdueIds)
      ? [...model.overdueIds]
      : model.overdueIds,
    uniqueStatusOptions: Array.isArray(model.uniqueStatusOptions)
      ? model.uniqueStatusOptions.map((item: any) => [...item])
      : model.uniqueStatusOptions,
    allowedGroups: Array.isArray(model.allowedGroups)
      ? [...model.allowedGroups]
      : model.allowedGroups,
    archive: model.archive
      ? { ...model.archive, requests: snapshotRows(model.archive.requests) }
      : model.archive,
  };
}

/** Loads the React registry on the first registry view and keeps the existing fallback. */
export function FundTrackerRegistry(props: Props) {
  let container!: HTMLDivElement;
  let mounted: RegistryHost | undefined;
  let active = true;
  let latest = {
    result: snapshotResult(props.result),
    model: snapshotModel(props.model),
    detailBusy: props.detailBusy,
    busy: props.busy,
  };
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    latest = {
      result: snapshotResult(props.result),
      model: snapshotModel(props.model),
      detailBusy: props.detailBusy,
      busy: props.busy,
    };
    mounted?.update(latest);
  });

  onMount(() => {
    void props
      .loadReactDashboard()
      .then((module) => {
        if (!active || !container?.isConnected) return;
        mounted = module.mountFundTrackerReactRegistry(container, latest);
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
        <FundTrackerRegistryFallback
          result={props.result}
          model={props.model}
          detailBusy={props.detailBusy}
          busy={props.busy}
        />
      }
    >
      <div ref={container} data-frt-react-registry-host data-frt-solid-table />
    </Show>
  );
}
