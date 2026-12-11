import {useEffect} from "react";
import {AppIcon, type AppIconName} from "../../../../react/ui/AppIcon";

const steps: {label: string; icon: AppIconName}[] = [
  {label: "Basic Info", icon: "wallet"},
  {label: "Recipient", icon: "user"},
  {label: "Details", icon: "file-text"},
];

export function FundTrackerWizardProgress({step, editing, onReady}: {
  step: number;
  editing: boolean;
  onReady?: () => void;
}) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return (
    <div className="frt-wizard-steps" data-frt-wizard-react="" role="list"
      aria-label={(editing ? "Edit" : "New") + " Fund Request steps"}>
      {steps.map((item, index) => {
        const number = index + 1;
        const current = number === step;
        const complete = number < step;
        return (
          <div key={item.label} role="listitem" data-frt-step-indicator={number}
            aria-current={current ? "step" : undefined}
            className={current ? "is-active" : complete ? "is-complete" : ""}>
            <span><AppIcon name={complete ? "check" : item.icon} size={18}/></span>
            <strong>{number}. {item.label}</strong>
          </div>
        );
      })}
    </div>
  );
}
