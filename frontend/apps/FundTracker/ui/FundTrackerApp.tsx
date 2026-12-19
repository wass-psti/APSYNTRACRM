import { onMount, Show } from "solid-js";
import { FundTrackerOverview } from "./components/FundTrackerOverview";
import { FundTrackerManual } from "./components/FundTrackerManual";
import { FundTrackerExecutiveDashboard } from "./components/FundTrackerExecutiveDashboard";
import { FundTrackerOpexAnalytics } from "./components/FundTrackerOpexAnalytics";
import { FundTrackerRegistry } from "./components/FundTrackerRegistry";
import { FundTrackerDetail } from "./components/FundTrackerDetail";

type Props = {
  result: any;
  model: any;
  busy?: boolean;
  detailBusy?: boolean;
  searchQuery?: string;
  detailResult?: any;
  selectedRequestId?: string;
  view?: string;
  onReady?: () => void;
  loadReactDashboard: () => Promise<any>;
};

export function FundTrackerApp(props: Props) {
  onMount(() => props.onReady?.());
  return (
    <Show
      when={props.view === "manual"}
      fallback={
        <Show
          when={props.view === "executive"}
          fallback={
            <Show
              when={props.view === "opex"}
              fallback={
                <>
                  <FundTrackerOverview
                    result={props.result}
                    model={props.model}
                    busy={props.busy}
                    searchQuery={props.searchQuery}
                    loadReactDashboard={props.loadReactDashboard}
                  />
                  <FundTrackerRegistry
                    result={props.result}
                    model={props.model}
                    busy={props.busy}
                    detailBusy={props.detailBusy}
                    loadReactDashboard={props.loadReactDashboard}
                  />
                  <FundTrackerDetail
                    result={props.result}
                    detailResult={props.detailResult}
                    detailBusy={props.detailBusy}
                    selectedRequestId={props.selectedRequestId}
                    loadReactDashboard={props.loadReactDashboard}
                  />
                </>
              }
            >
              <FundTrackerOpexAnalytics
                result={props.result}
                loadReactDashboard={props.loadReactDashboard}
              />
            </Show>
          }
        >
          <FundTrackerExecutiveDashboard
            result={props.result}
            loadReactDashboard={props.loadReactDashboard}
          />
        </Show>
      }
    >
      <FundTrackerManual
        companyCode={props.result?.companyCode || ""}
        loadReactDashboard={props.loadReactDashboard}
      />
    </Show>
  );
}
