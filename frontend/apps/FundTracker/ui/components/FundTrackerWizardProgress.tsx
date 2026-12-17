import { For, onMount } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
type Props = { step: number; editing: boolean; onReady?: () => void };
const steps = [
  { label: "Basic Info", icon: "wallet" },
  { label: "Recipient", icon: "user" },
  { label: "Details", icon: "file-text" },
];
export function FundTrackerWizardProgress(props: Props) {
  onMount(() => props.onReady?.());
  return <div class="frt-wizard-steps" data-frt-wizard-solid role="list" aria-label={(props.editing ? "Edit" : "New") + " Fund Request steps"}>
    <For each={steps}>{(item, index) => {
      const number = index() + 1;
      const current = () => number === props.step;
      const complete = () => number < props.step;
      return <div role="listitem" data-frt-step-indicator={number} aria-current={current() ? "step" : undefined} class={current() ? "is-active" : complete() ? "is-complete" : ""}>
        <span><FundTrackerIcon name={complete() ? "check" : item.icon} size={18} /></span><strong>{number}. {item.label}</strong>
      </div>;
    }}</For>
  </div>;
}
