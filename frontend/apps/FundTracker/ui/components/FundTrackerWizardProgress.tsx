import { For, Show, onMount } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
type Props = { step: number; editing: boolean; completed?: boolean[]; onReady?: () => void };
const steps = [
  { label: "Basic Info" },
  { label: "Recipient" },
  { label: "Details" },
];
export function FundTrackerWizardProgress(props: Props) {
  onMount(() => props.onReady?.());
  return <div class="frt-wizard-steps" data-frt-wizard-solid role="list" aria-label={(props.editing ? "Edit" : "New") + " Fund Request steps"}>
    <For each={steps}>{(item, index) => {
      const number = index() + 1;
      const current = () => number === props.step;
      const complete = () => !current() && props.completed?.[index()] === true;
      return <div role="listitem" data-frt-step-indicator={number} aria-current={current() ? "step" : undefined} class={current() ? "is-active" : complete() ? "is-complete" : ""}>
        <button type="button" data-frt-step-go={number}><span><Show when={complete()} fallback={number}><FundTrackerIcon name="check" size={18} strokeWidth={2.6} /></Show></span><strong>{item.label}</strong></button>
      </div>;
    }}</For>
  </div>;
}
