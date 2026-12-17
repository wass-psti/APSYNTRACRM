import { LUCIDE_ICON_NAMES, lucideMarkup } from "../../../../lucide-icons.js";

type Props = { name: string; size?: number; strokeWidth?: number; className?: string; ariaHidden?: boolean };
const aliases: Record<string, string> = {
  "check-circle": "circle-check",
  alert: "triangle-alert",
  "message-plus": "messages-square",
  refresh: "refresh-cw",
};
function resolveIcon(name: string) {
  const candidate = aliases[name] || name;
  return LUCIDE_ICON_NAMES.includes(candidate) ? candidate : "circle-dot";
}
export function FundTrackerIcon(props: Props) {
  const iconName = () => resolveIcon(props.name);
  return (
    <svg class={props.className || "frt-app-icon"} viewBox="0 0 24 24"
      width={props.size || 18} height={props.size || 18} fill="none"
      stroke="currentColor" stroke-width={props.strokeWidth || 1.8}
      stroke-linecap="round" stroke-linejoin="round"
      aria-hidden={props.ariaHidden ?? true} focusable="false"
      data-app-icon={props.name} innerHTML={lucideMarkup(iconName())}
    />
  );
}
