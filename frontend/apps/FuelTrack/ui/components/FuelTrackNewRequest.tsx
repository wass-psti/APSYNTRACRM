import { Input, Textarea, NativeSelect } from "../../../../react/ui/Input";
import { useState } from "react";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import type { ReactNode } from "react";
import type { FuelTrackNewRequestModel } from "../types";
import {
  FUELTRACK_CONTAINER_OPTIONS,
  FUELTRACK_PERSON_OPTIONS,
  FUELTRACK_PLATE_OPTIONS,
} from "../../../../fueltrack-v3-reference-options.js";

function RequestMode({
  id,
  title,
  subtitle,
  icon,
  checked,
  onChange,
}: {
  id: "vehicle" | "container";
  title: string;
  subtitle: string;
  icon: FuelTrackIconName;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="ft3-new-option" htmlFor={"ft3-mode-" + id}>
      <Input
        type="radio"
        name="ft3-fuel-mode"
        id={"ft3-mode-" + id}
        value={id}
        checked={checked}
        onChange={onChange}
      />
      <span className="ft3-new-option-body">
        <span className="ft3-new-option-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span>
        <span>
          <strong>{title}</strong>
          <small>{subtitle}</small>
        </span>
      </span>
    </label>
  );
}

function FieldSection({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="ft3-new-panel">
      <h3>
        <span className="ft3-new-index">{number}</span>
        {title}
      </h3>
      <div className="ft3-new-fields">{children}</div>
    </section>
  );
}

function TextInput({
  id,
  label,
  type = "text",
  placeholder = "",
  min,
  step,
  maxLength,
  required = false,
}: {
  id: string;
  label: string;
  type?: string;
  placeholder?: string;
  min?: number;
  step?: string;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <label className="ft3-new-field" htmlFor={id}>
      <span>{label}{required ? <> <b aria-label="required">*</b></> : null}</span>
      <Input
        id={id}
        name={id}
        type={type}
        placeholder={placeholder}
        min={min}
        step={step}
        maxLength={maxLength}
        autoComplete="off"
      />
    </label>
  );
}

function OptionSelect({
  id,
  label,
  placeholder,
  options,
  customCount = false,
}: {
  id: string;
  label: string;
  placeholder: string;
  options: readonly (string | number)[];
  customCount?: boolean;
}) {
  return (
    <label className="ft3-new-field" htmlFor={id}>
      <span>{label} <b aria-label="required">*</b></span>
      <NativeSelect id={id} name={id} defaultValue="" aria-required="true">
        <option value="" disabled>{placeholder}</option>
        {options.map((option) => (
          <option value={String(option)} key={String(option)}>{option}</option>
        ))}
        {customCount ? <option value="custom">Custom number of containers</option> : null}
      </NativeSelect>
    </label>
  );
}

function PurposeField({ container = false }: { container?: boolean }) {
  const id = container ? "ft3-container-purpose" : "ft3-purpose";
  const label = container ? "Purpose" : "Purpose";

  return (
    <label className="ft3-new-field ft3-new-wide" htmlFor={id}>
      <span>{label} <b aria-label="required">*</b></span>
      <Textarea
        id={id}
        name={container ? "containerPurpose" : "purpose"}
        rows={4}
        maxLength={500}
        placeholder="Describe the purpose of this fuel request"
      />
    </label>
  );
}

function ReceiptInformation({ receiptHref }: { receiptHref: string | null }) {
  return (
    <div className="ft3-new-field ft3-new-wide ft3-new-receipt-info">
      <span>Receipt Photo (Optional — after refueling)</span>
      <p>
        Submit this fuel request first. Once approved, you can mark your own request Refueling Done, record the actual amount and fuel quantity, and attach the private receipt in LightFuels. Admins can still assist with workspace requests.
      </p>
      {receiptHref ? (
        <a className="ft3-receipt-action" href={receiptHref}>
          Capture Receipt / Photo in LightFuels
        </a>
      ) : null}
    </div>
  );
}

function NextSteps() {
  return (
    <aside className="ft3-new-next-steps" aria-label="What happens after submission">
      <span className="ft3-new-aside-kicker">AFTER YOU SUBMIT</span>
      <h3>What happens next</h3>
      <ol>
        <li>
          <span>01</span>
          <div>
            <strong>Request review</strong>
            <p>Your signed request is saved for the approval workflow.</p>
          </div>
        </li>
        <li>
          <span>02</span>
          <div>
            <strong>Approval decision</strong>
            <p>An authorized reviewer records the request decision.</p>
          </div>
        </li>
        <li>
          <span>03</span>
          <div>
            <strong>Refuel and receipt</strong>
            <p>After refueling, the request owner can record the transaction and attach the receipt to their own request in LightFuels. Admins retain workspace-wide processing.</p>
          </div>
        </li>
      </ol>
      <p className="ft3-new-aside-note">
        A receipt is added after refueling, not with this initial request.
      </p>
    </aside>
  );
}

/**
 * The form keeps the existing IDs and native submit event. The CRM's delegated
 * submit handler still owns payload validation, idempotency and signed RPC work.
 */
export function FuelTrackNewRequest({
  model,
}: {
  model: FuelTrackNewRequestModel | null;
}) {
  const [kind, setKind] = useState<"vehicle" | "container">("vehicle");

  if (!model) {
    return (
      <section className="ft3-unavailable" role="alert">
        New Fuel Request is unavailable for this board or session.
      </section>
    );
  }

  const FormTag = model.enabled ? "form" : "div";

  return (
    <section className="ft3-new-request" aria-labelledby="ft3-new-title">
      <header className="ft3-new-title">
        <span className="ft3-new-eyebrow">FUEL OPERATIONS / REQUEST COMPOSER</span>
        <h2 id="ft3-new-title">New Fuel Request</h2>
        <p>
          Build a clear request for review. Choose the asset type, add the
          required details, and submit it through the existing signed workflow.
        </p>
      </header>

      <ol className="ft3-new-progress" aria-label="Request steps">
        <li>Request type</li>
        <li>Asset and trip details</li>
        <li>Justification</li>
      </ol>

      <FormTag
        id={model.enabled ? "ft3-new-request-form" : undefined}
        className="ft3-new-composer"
      >
        <div className="ft3-new-panel ft3-new-type" role="group" aria-label="Select Refuel Type">
          <h3>Select Refuel Type</h3>
          <div className="ft3-new-options">
            <RequestMode
              id="vehicle"
              title="Vehicle Fuel"
              subtitle="Cars, trucks, motorcycles"
              icon="fuel"
              checked={kind === "vehicle"}
              onChange={() => setKind("vehicle")}
            />
            <RequestMode
              id="container"
              title="Container Refill"
              subtitle="Drums, canisters, tanks"
              icon="package-search"
              checked={kind === "container"}
              onChange={() => setKind("container")}
            />
          </div>
        </div>

        <p className="ft3-new-boundary" id="ft3-new-catalog-note" role="status">
          {model.enabled
            ? "Signed submission available. Vehicle and person choices are reference labels, not verified catalog identities."
            : "Signed FuelTrack access could not be verified. Requests cannot be saved until the connection succeeds."}
        </p>
        {model.message ? (
          <p className="ft3-new-boundary" role="status">{model.message}</p>
        ) : null}

        <div className="ft3-new-vehicle">
            <FieldSection number={1} title="Vehicle Details">
              <OptionSelect
                id="ft3-plate"
                label="Plate Number"
                placeholder="Select plate number"
                options={FUELTRACK_PLATE_OPTIONS}
              />
              <OptionSelect
                id="ft3-owner"
                label="Vehicle Owner"
                placeholder="Select owner"
                options={FUELTRACK_PERSON_OPTIONS}
              />
              <TextInput
                id="ft3-odometer"
                label="Odometer Reading"
                type="number"
                placeholder="Current mileage"
                min={0}
                step="any"
              />
            </FieldSection>

            <FieldSection number={2} title="Trip Information">
              <TextInput
                id="ft3-origin"
                label="Origin"
                placeholder="Starting location"
                maxLength={240}
                required
              />
              <TextInput
                id="ft3-destination"
                label="Destination"
                placeholder="Ending location"
                maxLength={240}
                required
              />
              <TextInput
                id="ft3-distance"
                label="Distance (km)"
                type="number"
                min={0}
                step="any"
                placeholder="0"
              />
            </FieldSection>

            <FieldSection number={3} title="Justification">
              <PurposeField />
              <ReceiptInformation receiptHref={model.receiptHref} />
            </FieldSection>
          </div>

        <div className="ft3-new-container">
            <FieldSection number={1} title="Container Details">
              <OptionSelect
                id="ft3-quantity"
                label="Number of Containers"
                placeholder="Select quantity"
                options={FUELTRACK_CONTAINER_OPTIONS}
                customCount
              />
              <label className="ft3-new-field ft3-new-custom-count" htmlFor="ft3-custom-count">
                <span>Custom number of containers</span>
                <Input
                  id="ft3-custom-count"
                  name="customCount"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  inputMode="numeric"
                  placeholder="Enter quantity"
                />
              </label>
              <OptionSelect
                id="ft3-responsible"
                label="Responsible Person"
                placeholder="Select person"
                options={FUELTRACK_PERSON_OPTIONS}
              />
            </FieldSection>

            <FieldSection number={3} title="Justification">
              <PurposeField container />
              <ReceiptInformation receiptHref={model.receiptHref} />
            </FieldSection>
          </div>

        <NextSteps />

        <Button variant="default"
          type="submit"
          className="ft3-new-submit"
          disabled={!model.enabled || model.busy}
          aria-describedby="ft3-new-catalog-note"
        >
          <FuelTrackIcon name="clipboard-check" />
          {model.busy
            ? "Submitting…"
            : model.enabled
              ? "Submit for Approval"
              : "Submit for Approval — connect signed service first"}
        </Button>

        {!model.enabled ? (
          <Button variant="outline" size="sm"
            type="button"
            className="ft3-new-retry"
            data-action="ft3-retry-backend"
            disabled={model.busy}
          >
            Retry signed FuelTrack connection
          </Button>
        ) : null}
      </FormTag>
    </section>
  );
}
