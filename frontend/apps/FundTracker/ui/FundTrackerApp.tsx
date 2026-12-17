import { onMount } from "solid-js";
import { FundTrackerOverview } from "./components/FundTrackerOverview";
import { FundTrackerRegistry } from "./components/FundTrackerRegistry";

type Props = { result: any; model: any; busy?: boolean; detailBusy?: boolean; searchQuery?: string; onReady?: () => void };

export function FundTrackerApp(props: Props) {
  onMount(() => props.onReady?.());
  return (
    <>
      <FundTrackerOverview result={props.result} model={props.model} busy={props.busy} />
      <FundTrackerRegistry result={props.result} model={props.model} detailBusy={props.detailBusy} searchQuery={props.searchQuery} />
    </>
  );
}
