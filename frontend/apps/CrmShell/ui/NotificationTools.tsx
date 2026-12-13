import { useLayoutEffect } from "react";
import { RefreshCw } from "lucide-react";
import { NativeSelect } from "../../../react/ui/Input";
import { Button } from "../../../react/ui/Button";

type Props = {
  sources: Record<string, string>;
  onReady: () => void;
};

export function NotificationTools({ sources, onReady }: Props) {
  useLayoutEffect(() => {
    onReady();
  }, [onReady]);
  return (
    <>
      <NativeSelect
        className="tw:min-w-0 tw:flex-1"
        name="aps-inbox-source"
        data-aps-select-native=""
        data-notify-source-filter=""
        aria-label="Filter by application"
        defaultValue="all"
      >
        <option value="all">All applications</option>
        {Object.entries(sources).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </NativeSelect>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        data-notify-refresh=""
        aria-label="Refresh notifications"
        title="Refresh notifications"
      >
        <RefreshCw size={17} aria-hidden="true" />
      </Button>
    </>
  );
}
