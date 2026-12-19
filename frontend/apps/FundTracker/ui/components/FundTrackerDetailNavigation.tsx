import { For, onMount } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
type DetailSection = "information" | "transfer" | "activity" | "discussion";
type Props = { navigate: (section: DetailSection) => void; onReady?: () => void };
const sections: { id: DetailSection; label: string; icon: string }[] = [
  { id: "information", label: "Request information", icon: "file-text" },
  { id: "transfer", label: "Transfer", icon: "wallet" },
  { id: "activity", label: "Activity", icon: "activity" },
  { id: "discussion", label: "Discussion", icon: "message-plus" },
];
export function FundTrackerDetailNavigation(props: Props) {
  onMount(() => props.onReady?.());
  return <nav class="frt-detail-navigation" data-frt-detail-solid aria-label="Request detail sections">
    <For each={sections}>{(section) => <button type="button" data-slot="button" class="frt-ref-action" onClick={() => props.navigate(section.id)}><FundTrackerIcon name={section.icon} size={16} />{section.label}</button>}</For>
  </nav>;
}
