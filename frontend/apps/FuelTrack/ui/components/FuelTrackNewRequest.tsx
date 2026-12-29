import { Input, Textarea, NativeSelect } from "../../../../react/ui/Input";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import { PageHead } from "./FuelTrackKit";
import type { FuelTrackNewRequestModel } from "../types";
import {
  FUELTRACK_CONTAINER_OPTIONS,
  FUELTRACK_PERSON_OPTIONS,
  FUELTRACK_PLATE_OPTIONS,
} from "../../../../fueltrack-v3-reference-options.js";

/**
 * CP-FT-MONDAY-PARITY-02 — New Fuel Request, 1:1 with the reference: a
 * progress card, the refuel type, then numbered sections with icon labels.
 *
 * The form keeps the existing IDs, names and native submit event: the CRM's
 * delegated submit handler still owns validation, idempotency and the signed
 * RPC. Inactive fields stay mounted but disabled to preserve drafts without
 * participating in native validation or submission.
 */
const PURPOSE_MIN = 10;
const PURPOSE_MAX = 500;

type Kind = "vehicle" | "container";
type Progress = { details: boolean; trip: boolean; justification: boolean; purposeLength: number; custom: boolean };
const EMPTY_PROGRESS: Progress = { details: false, trip: false, justification: false, purposeLength: 0, custom: false };

function readProgress(form: HTMLFormElement | HTMLElement, kind: Kind): Progress {
  const value = (id: string) => String((form.querySelector("#" + id) as HTMLInputElement | null)?.value ?? "").trim();
  const purpose = value(kind === "vehicle" ? "ft3-purpose" : "ft3-container-purpose");
  const quantity = value("ft3-quantity");
  return {
    details: kind === "vehicle"
      ? Boolean(value("ft3-plate") && value("ft3-owner"))
      : Boolean(value("ft3-responsible") && (quantity === "custom" ? value("ft3-custom-count") : quantity)),
    trip: kind === "vehicle" ? Boolean(value("ft3-origin") && value("ft3-destination")) : true,
    justification: purpose.length >= PURPOSE_MIN && purpose.length <= PURPOSE_MAX,
    purposeLength: purpose.length,
    custom: quantity === "custom",
  };
}

function RequestMode({
  id, title, subtitle, icon, checked, onChange,
}: {
  id: Kind; title: string; subtitle: string; icon: FuelTrackIconName; checked: boolean; onChange: () => void;
}) {
  return (
    <label className={cn("ftx-mode", checked && "is-active")} htmlFor={"ft3-mode-" + id}>
      <Input type="radio" name="ft3-fuel-mode" id={"ft3-mode-" + id} value={id} checked={checked} onChange={onChange} className="ftx-visually-hidden" />
      <span className="ftx-mode-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span>
      <strong>{title}</strong>
      <small>{subtitle}</small>
    </label>
  );
}

function Section({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="ftx-form-section" aria-label={title}>
      <h3><span className="ftx-step-index" aria-hidden="true">{number}</span>{title}</h3>
      <div className="ftx-form-grid">{children}</div>
    </section>
  );
}

function FieldLabel({ htmlFor, icon, label, required }: { htmlFor: string; icon?: FuelTrackIconName; label: string; required?: boolean }) {
  return (
    <label className="ftx-field-label" htmlFor={htmlFor}>
      {icon ? <FuelTrackIcon name={icon} /> : null}
      {label}
      {required ? <b aria-label="required">*</b> : null}
    </label>
  );
}

function TextField({
  id, label, icon, type = "text", placeholder = "", min, step, maxLength, required = false, hint, wide = false,
}: {
  id: string; label: string; icon?: FuelTrackIconName; type?: string; placeholder?: string; min?: number;
  step?: string; maxLength?: number; required?: boolean; hint?: string; wide?: boolean;
}) {
  return (
    <div className={cn("ftx-field", wide && "is-wide")}>
      <FieldLabel htmlFor={id} icon={icon} label={label} required={required} />
      <Input id={id} name={id} type={type} placeholder={placeholder} min={min} step={step} maxLength={maxLength}
        autoComplete="off" aria-required={required || undefined} aria-describedby={hint ? id + "-hint" : undefined} />
      {hint ? <small id={id + "-hint"} className="ftx-hint">{hint}</small> : null}
    </div>
  );
}

function SelectField({
  id, label, icon, placeholder, options, customCount = false,
}: {
  id: string; label: string; icon?: FuelTrackIconName; placeholder: string; options: readonly (string | number)[]; customCount?: boolean;
}) {
  return (
    <div className="ftx-field">
      <FieldLabel htmlFor={id} icon={icon} label={label} required />
      <NativeSelect id={id} name={id} defaultValue="" aria-required="true">
        <option value="" disabled>{placeholder}</option>
        {options.map((option) => <option value={String(option)} key={String(option)}>{option}</option>)}
        {customCount ? <option value="custom">Custom number of containers</option> : null}
      </NativeSelect>
    </div>
  );
}

/** The purpose box with the reference's character ring and live hint. */
function PurposeField({ id, name, length }: { id: string; name: string; length: number }) {
  const remaining = Math.max(0, PURPOSE_MIN - length);
  const ratio = Math.min(1, length / PURPOSE_MAX);
  const circumference = 2 * Math.PI * 15;
  return (
    <div className="ftx-field is-wide">
      <FieldLabel htmlFor={id} label="Purpose" required />
      <div className="ftx-purpose-row">
        <Textarea id={id} name={name} rows={4} maxLength={PURPOSE_MAX} aria-required="true"
          aria-describedby={id + "-count"} placeholder="Describe the purpose of this fuel request in detail…" />
        <svg className={cn("ftx-ring", remaining === 0 && "is-met")} viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="15" />
          <circle cx="18" cy="18" r="15" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)} />
          <text x="18" y="18">{length}</text>
        </svg>
      </div>
      <div className="ftx-purpose-meta" id={id + "-count"} aria-live="polite">
        <span className={cn(remaining > 0 ? "is-warn" : "is-ok")}>
          {remaining > 0 ? remaining + " more characters required" : "Looks good"}
        </span>
        <span>{length}/{PURPOSE_MAX}</span>
      </div>
    </div>
  );
}

/**
 * Receipts are attached after refueling, to the approved request, in
 * LightFuels — the signed backend has no receipt on a new request. The row is
 * kept where the reference has it so the step is never a surprise.
 */
function ReceiptRow() {
  return (
    <div className="ftx-field is-wide">
      <span className="ftx-field-label">Receipt Photo (Optional)</span>
      <div className="ftx-receipt-row" role="note">
        <FuelTrackIcon name="camera" />
        <span>Capture the receipt after refueling — open the approved request in <a className="ftx-receipt-link" href="#/fueltrack/lightfuels">LightFuels</a>.</span>
      </div>
    </div>
  );
}

export function FuelTrackNewRequest({ model }: { model: FuelTrackNewRequestModel | null }) {
  const [kind, setKind] = useState<Kind>("vehicle");
  const [draftProgress, setDraftProgress] = useState<Record<Kind, Progress>>({ vehicle: EMPTY_PROGRESS, container: EMPTY_PROGRESS });
  const progress = draftProgress[kind];
  const clearProgress = () => setDraftProgress({ vehicle: EMPTY_PROGRESS, container: EMPTY_PROGRESS });
  const [formKey, setFormKey] = useState(0);

  const refresh = useCallback((event: FormEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).matches('[name="ft3-fuel-mode"]')) return;
    const next = readProgress(event.currentTarget, kind);
    setDraftProgress((previous) => ({ ...previous, [kind]: next }));
  }, [kind]);

  if (!model) {
    return (
      <section className="ft3-unavailable" role="alert">
        New Fuel Request is unavailable for this board or session.
      </section>
    );
  }

  const switchKind = (next: Kind) => setKind(next);
  const reset = () => { setKind("vehicle"); clearProgress(); setFormKey((key) => key + 1); };
  const steps = kind === "vehicle"
    ? [{ key: "details", label: "Vehicle Details", done: progress.details },
       { key: "trip", label: "Trip Information", done: progress.trip },
       { key: "justification", label: "Justification", done: progress.justification }]
    : [{ key: "details", label: "Container Details", done: progress.details },
       { key: "justification", label: "Justification", done: progress.justification }];
  const completed = steps.filter((step) => step.done).length;
  const FormTag = model.enabled ? "form" : "div";

  return (
    <div className="ftx-page is-narrow ftx-page-new-request">
      <PageHead
        icon="file-plus"
        title="New Fuel Request"
        meta={["Submit a fuel requisition for approval · All fields marked with * are required"]}
        actions={<Button variant="ghost" size="sm" type="button" onClick={reset}><FuelTrackIcon name="refresh-cw" /> Reset Form</Button>}
      />

      <div className="ftx-progress" aria-label="Request progress">
        <div className="ftx-progress-head">
          <span className="ftx-label">Progress</span>
          <span>{completed}/{steps.length}</span>
        </div>
        <span className="ftx-progress-bar" aria-hidden="true"><span style={{ width: (completed / steps.length * 100) + "%" }} /></span>
        <ol>
          {steps.map((step) => (
            <li key={step.key} className={cn(step.done && "is-done")}>
              <i aria-hidden="true">{step.done ? <FuelTrackIcon name="check" /> : null}</i>
              {step.label}<span className="ftx-visually-hidden">{step.done ? " complete" : " incomplete"}</span>
            </li>
          ))}
        </ol>
      </div>

      {!model.enabled ? (
        <p className="ftx-banner is-red" role="status">
          Signed FuelTrack access could not be verified. Requests cannot be saved until the connection succeeds.
        </p>
      ) : null}
      {model.message ? <p className="ftx-banner" role="status">{model.message}</p> : null}

      <FormTag
        key={formKey}
        id={model.enabled ? "ft3-new-request-form" : undefined}
        className="ftx-form"
        onInput={refresh}
        onChange={refresh}
        onReset={() => { setKind("vehicle"); clearProgress(); }}
      >
        <section className="ftx-form-section" role="group" aria-label="Select Refuel Type">
          <h3>Select Refuel Type</h3>
          <div className="ftx-modes">
            <RequestMode id="vehicle" title="Vehicle Fuel" subtitle="Cars, trucks, motorcycles" icon="fuel"
              checked={kind === "vehicle"} onChange={() => switchKind("vehicle")} />
            <RequestMode id="container" title="Container Refill" subtitle="Drums, canisters, tanks" icon="box"
              checked={kind === "container"} onChange={() => switchKind("container")} />
          </div>
        </section>

        <fieldset disabled={kind !== "vehicle"} hidden={kind !== "vehicle"} style={{ display: kind === "vehicle" ? "contents" : "none" }}>
            <Section number={1} title="Vehicle Details">
              <SelectField id="ft3-plate" label="Plate Number" icon="gauge" placeholder="Select plate number" options={FUELTRACK_PLATE_OPTIONS} />
              <SelectField id="ft3-owner" label="Vehicle Owner" icon="user" placeholder="Select owner" options={FUELTRACK_PERSON_OPTIONS} />
              <TextField id="ft3-odometer" label="Odometer Reading" icon="gauge" type="number" placeholder="0" min={0} step="any" hint="Current mileage" wide />
            </Section>
            <Section number={2} title="Trip Information">
              <TextField id="ft3-origin" label="Origin" icon="map-pin" placeholder="Starting location" maxLength={240} required wide />
              <TextField id="ft3-destination" label="Destination" icon="navigation" placeholder="Ending location" maxLength={240} required wide />
              <TextField id="ft3-distance" label="Distance (km)" icon="ruler" type="number" min={0} step="any" placeholder="0" wide />
            </Section>
            <Section number={3} title="Justification">
              <PurposeField id="ft3-purpose" name="purpose" length={draftProgress.vehicle.purposeLength} />
              <ReceiptRow />
            </Section>
        </fieldset>
        <fieldset disabled={kind !== "container"} hidden={kind !== "container"} style={{ display: kind === "container" ? "contents" : "none" }}>
            <Section number={1} title="Container Details">
              <SelectField id="ft3-quantity" label="Number of Containers" icon="box" placeholder="Select quantity" options={FUELTRACK_CONTAINER_OPTIONS} customCount />
              <SelectField id="ft3-responsible" label="Responsible Person" icon="users" placeholder="Select person" options={FUELTRACK_PERSON_OPTIONS} />
                <div className="ftx-field is-wide" hidden={!draftProgress.container.custom} style={{ display: draftProgress.container.custom ? undefined : "none" }}>
                  <FieldLabel htmlFor="ft3-custom-count" label="Custom number of containers" required />
                  <Input id="ft3-custom-count" name="customCount" disabled={!draftProgress.container.custom} type="number" min={1} max={10000} step={1} inputMode="numeric" placeholder="Enter quantity" aria-required="true" />
                </div>
            </Section>
            <Section number={2} title="Justification">
              <PurposeField id="ft3-container-purpose" name="containerPurpose" length={draftProgress.container.purposeLength} />
              <ReceiptRow />
            </Section>
        </fieldset>

        {model.enabled ? <p id="ft3-new-catalog-note" className="ftx-submission-status ftx-banner is-red" role="status" aria-live="polite" /> : null}
        <Button variant="default" type="submit" className="ftx-submit"
          aria-describedby={model.enabled ? "ft3-new-catalog-note" : undefined}
          aria-busy={model.busy}
          disabled={!model.enabled || model.busy}>
          <FuelTrackIcon name="send" />
          <span data-ft3-submit-label>{model.busy ? "Submitting…" : "Submit for Approval"}</span>
        </Button>

        {!model.enabled ? (
          <Button variant="outline" size="sm" type="button" className="ftx-retry" data-action="ft3-retry-backend" disabled={model.busy}>
            Retry signed FuelTrack connection
          </Button>
        ) : null}
      </FormTag>
    </div>
  );
}
