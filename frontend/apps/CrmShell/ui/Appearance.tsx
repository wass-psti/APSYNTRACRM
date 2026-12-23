import { useLayoutEffect, useSyncExternalStore } from "react";
import { Check, Sun, Moon } from "lucide-react";
import { Button } from "../../../react/ui/Button";

// The account menu owns the preference. Follow changes from either surface.
function subscribe(refresh: () => void) {
  const observer = new MutationObserver(refresh);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-aps-monday-theme"],
  });
  return () => observer.disconnect();
}
function currentTheme() {
  return document.documentElement.dataset.apsMondayTheme || "light";
}
type Props = { onReady: () => void; onChoose: (value: string) => void };
export function Appearance({ onReady, onChoose }: Props) {
  const theme = useSyncExternalStore(subscribe, currentTheme);
  useLayoutEffect(() => {
    onReady();
  }, [onReady]);
  return (
    <div
      data-theme-picker=""
      role="group"
      aria-label="Color theme"
      className="tw:grid tw:grid-cols-2 tw:gap-3"
    >
      {(["light", "dark"] as const).map((value) => {
        const selected = theme === value;
        const Icon = value === "light" ? Sun : Moon;
        return (
          <Button
            key={value}
            type="button"
            variant="outline"
            data-settings-theme={value}
            aria-pressed={selected}
            onClick={() => onChoose(value)}
          >
            <span aria-hidden="true" className="theme-preview">
              <span />
              <span />
              <span />
            </span>
            <span className="tw:flex tw:items-center tw:gap-2">
              <Icon aria-hidden="true" size={16} />
              {value === "light" ? "Light" : "Dark"}
              {selected && <Check size={16} aria-hidden="true" />}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
