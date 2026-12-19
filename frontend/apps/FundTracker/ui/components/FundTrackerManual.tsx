import { createEffect, onCleanup, Show, createSignal } from "solid-js";
import { FundTrackerManualFallback } from "./FundTrackerManualFallback";

type ManualHost = {
  update(next: { companyCode: string }): boolean;
  dispose(): void;
};

type ManualModule = {
  mountFundTrackerReactManual(
    container: HTMLElement,
    props: { companyCode: string },
  ): ManualHost;
};

type Props = {
  companyCode: string;
  loadReactDashboard: () => Promise<ManualModule>;
};

/** Loads the React manual only when the manual view is opened. */
export function FundTrackerManual(props: Props) {
  let container!: HTMLDivElement;
  let mounted: ManualHost | undefined;
  let active = true;
  let loading = false;
  const [loadFailed, setLoadFailed] = createSignal(false);

  createEffect(() => {
    const next = { companyCode: props.companyCode };
    if (mounted) {
      mounted.update(next);
      return;
    }
    if (loading) return;
    loading = true;
    void props
      .loadReactDashboard()
      .then((module) => {
        if (!active || !container?.isConnected) return;
        mounted = module.mountFundTrackerReactManual(container, next);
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
      fallback={<FundTrackerManualFallback companyCode={props.companyCode} />}
    >
      <div ref={container} data-frt-react-manual-host data-frt-solid-manual />
    </Show>
  );
}
