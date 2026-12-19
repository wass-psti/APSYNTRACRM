import { For, onMount } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
type Section = "accounting" | "document" | "workflow";
type Props = { navigate: (section: Section) => void; onReady?: () => void };
const sections: { id: Section; label: string; icon: string }[] = [
  { id: "accounting", label: "Accounting editor", icon: "wallet" },
  { id: "document", label: "Voucher document", icon: "receipt" },
  { id: "workflow", label: "Workflow records", icon: "clipboard-list" },
];
export function FundTrackerVoucherNavigation(props: Props) {
  onMount(() => props.onReady?.());
  return <nav class="frt-voucher-navigation" data-frt-voucher-solid aria-label="Voucher sections">
    <For each={sections}>{(section) => <button type="button" data-slot="button" class="frt-ref-action" onClick={() => props.navigate(section.id)}><FundTrackerIcon name={section.icon} size={16} />{section.label}</button>}</For>
  </nav>;
}
