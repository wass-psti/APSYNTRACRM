import { useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";

type Props = { step: number; editing: boolean; completed?: boolean[]; onReady?: () => void };
const steps = ["Basic Info", "Recipient", "Details"];

export function WizardProgress({ step, editing, completed, onReady }: Props) {
  const ready = useRef(onReady);
  useLayoutEffect(() => { ready.current?.(); }, []);
  return <div className="frt-wizard-steps" data-frt-wizard-solid="" role="list" aria-label={(editing ? "Edit" : "New") + " Fund Request steps"}>
    {steps.map((label, index) => {
      const number = index + 1;
      const current = number === step;
      const complete = !current && completed?.[index] === true;
      return <div key={number} role="listitem" data-frt-step-indicator={number} aria-current={current ? "step" : undefined} className={current ? "is-active" : complete ? "is-complete" : ""}>
        <button type="button" data-frt-step-go={number}><span>{complete ? <Check size={18} strokeWidth={2.6} className="frt-app-icon" data-app-icon="check" aria-hidden="true" /> : number}</span><strong>{label}</strong></button>
      </div>;
    })}
  </div>;
}
