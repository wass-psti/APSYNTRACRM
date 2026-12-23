import { createEffect, onCleanup, onMount, Show, createSignal } from "solid-js";
import { RegistryFiltersFallback } from "./FundTrackerFiltersFallback";

type FiltersHost = {
  update(next: any): boolean;
  dispose(): void;
};

type FiltersModule = {
  mountFundTrackerReactFilters(container: HTMLElement, props: any): FiltersHost;
};

type Props = {
  model: any;
  searchQuery?: string;
  loadReactDashboard: () => Promise<FiltersModule>;
};

function snapshotModel(model: any) {
  return {
    ...model,
    companies: Array.isArray(model.companies)
      ? model.companies.map((company: any) => ({ ...company }))
      : model.companies,
    uniqueStatusOptions: Array.isArray(model.uniqueStatusOptions)
      ? model.uniqueStatusOptions.map((item: any) => [...item])
      : model.uniqueStatusOptions,
    allowedGroups: Array.isArray(model.allowedGroups)
      ? [...model.allowedGroups]
      : model.allowedGroups,
  };
}

/** Uses React for filter controls while preserving the native form names and submit event. */
export function RegistryFilters(props: Props) {
  let container!: HTMLDivElement;
  let mounted: FiltersHost | undefined;
  let active = true;
  let latest = {
    model: snapshotModel(props.model),
    searchQuery: props.searchQuery,
  };
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    latest = {
      model: snapshotModel(props.model),
      searchQuery: props.searchQuery,
    };
    mounted?.update(latest);
  });

  onMount(() => {
    void props
      .loadReactDashboard()
      .then((module) => {
        if (!active || !container?.isConnected) return;
        mounted = module.mountFundTrackerReactFilters(container, latest);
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
        <RegistryFiltersFallback
          model={props.model}
          searchQuery={props.searchQuery}
        />
      }
    >
      <div ref={container} data-frt-react-filters-host />
    </Show>
  );
}
