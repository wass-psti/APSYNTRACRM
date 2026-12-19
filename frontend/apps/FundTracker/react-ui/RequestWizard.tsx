import { useState, useRef, useLayoutEffect, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { FundTrackerIcon } from "./WizardIcon";
import { WizardProgress as FundTrackerWizardProgress } from "./WizardProgress";
import {
  FRT_DEPARTMENT_OPTIONS, FRT_EXPENSE_CATEGORY_GROUPS, FRT_FUND_SOURCE_GROUPS,
} from "../../../frt-dropdown-config.js";

type Expense = { category: string; amount: string };
type Row = Expense & { number: number; identity: number };
type Option = string | { value: string; label?: string };
type Group = { label: string; options: readonly Option[] };
type Props = {
  companies: { code: string; name: string }[];
  requestDate: string;
  editing: boolean;
  filingStatus: string;
  onController: (controller: WizardController) => void;
};
export type WizardController = {
  getStep: () => number;
  setStep: (step: number) => void;
  setCompleted: (completed: boolean[]) => void;
  appendExpense: () => void;
  removeExpense: (number: number) => void;
  restoreExpenses: (items: Expense[]) => void;
};
const optionValue = (option: Option) => typeof option === "string" ? option : option.value;
function GroupedOptions(props: { groups: readonly Group[]; selected?: string }) {
  return <>
    {props.groups.map(group =>
      <optgroup key={group.label} label={group.label}>{group.options.map(option =>
        <option key={optionValue(option)} value={optionValue(option)}>
          {typeof option === "string" ? option : option.label || option.value}
        </option>
       )}</optgroup>
     )}
    {props.selected && !props.groups.some(group => group.options.some(option => optionValue(option) === props.selected)) ? <>
      <optgroup label="Previously saved value"><option value={props.selected}>{props.selected}</option></optgroup>
    </> : null}
  </>;
}
function Field(props: { label: string; name: string; type?: string; required?: boolean; optional?: boolean; placeholder?: string; hint?: string; icon?: string }) {
  return <div className={"frt-wizard-field" + (props.icon ? " has-icon" : "")}>
    <label htmlFor={"frt-wizard-" + props.name}>{props.label}{props.required ? <> <b aria-hidden="true">*</b></> : null}{props.optional ? <> <small>Optional</small></> : null}</label>
    {props.icon ? <><FundTrackerIcon name={props.icon!} size={17} className="frt-wizard-field-icon" /></> : null}
    <input id={"frt-wizard-" + props.name} name={props.name} type={props.type || "text"}
      required={props.required} maxLength={180} placeholder={props.placeholder || ""} autoComplete="off" />
    {props.hint ? <><small>{props.hint}</small></> : null}
  </div>;
}
function RequiredLabel(props: { for: string; children: ReactNode }) {
  return <label htmlFor={props.for}>{props.children} <b aria-hidden="true">*</b></label>;
}
function ExpenseRow(props: { row: Row }) {
  const n = props.row.number;
  return <div className="frt-wizard-expense" data-expense-index={n}>
    <div className="frt-wizard-expense-heading"><span className="frt-wizard-index">{n}</span><strong>Expense Item</strong>
      {n > 1 ? <><button type="button" className="frt-wizard-remove" data-frt-remove-expense="" aria-label={"Remove expense item " + n}><FundTrackerIcon name="x" size={17} /></button></> : null}
    </div>
    <div className="frt-wizard-grid">
      <div className="frt-wizard-field"><RequiredLabel for={"frt-expense-category-" + n}>Category</RequiredLabel>
        <select id={"frt-expense-category-" + n} name="expenseCategory" defaultValue={props.row.category} required>
          <option value="">Select category</option><GroupedOptions groups={FRT_EXPENSE_CATEGORY_GROUPS} selected={props.row.category} />
        </select>
      </div>
      <div className="frt-wizard-field"><RequiredLabel for={"frt-expense-amount-" + n}>Amount (PHP)</RequiredLabel>
        <input id={"frt-expense-amount-" + n} name="expenseAmount" required inputMode="decimal" placeholder="0.00"
          pattern={"[0-9]+(\\.[0-9]{1,2})?"} autoComplete="off" defaultValue={props.row.amount} />
      </div>
    </div>
  </div>;
}
// The signed recipient service owns lookup, save, upload and preview. These
// stable native controls keep its existing FormData and File contracts intact.
function RecipientFields() {
  return <>
    <Field label="Payee / Supplier" optional icon="search" name="recipientName" placeholder="Search or type payee name" />
    <div className="frt-wizard-field is-medium"><label htmlFor="frt-wizard-saved-recipient">Select Saved Account</label>
      <select id="frt-wizard-saved-recipient" data-frt-saved-recipient="" disabled><option value="">Loading saved accounts…</option></select>
      <small data-frt-recipient-status="" role="status" aria-live="polite">Checking saved-account availability…</small>
    </div>
    <div className="frt-wizard-divider" />
    <div className="frt-wizard-grid">
      <Field label="Account Name" optional name="recipientAccountName" placeholder="Full account name" />
      <Field label="Bank" optional name="recipientBank" placeholder="Bank name" />
    </div>
    <Field label="Account Number" name="recipientAccount" required placeholder="Account or GCash number" />
    <div className="frt-wizard-recipient-actions">
      <button type="button" className="secondary" data-frt-save-recipient="" disabled><FundTrackerIcon name="user" size={16} />Save Recipient Account</button>
    </div>
    <div className="frt-wizard-field">
      <label htmlFor="frt-wizard-qr-file">QR Code <small>Optional</small></label>
      <div className="frt-wizard-qr">
        <div className="frt-wizard-drop"><FundTrackerIcon name="upload" size={22} /><span data-frt-qr-name="">Click to upload QR code image</span>
          <input id="frt-wizard-qr-file" type="file" accept="image/png,image/jpeg,image/webp" data-frt-qr-file="" disabled
            onChange={event => { const name = event.currentTarget.parentElement?.querySelector("[data-frt-qr-name]"); if (name) name.textContent = event.currentTarget.files?.[0]?.name || "Click to upload QR code image"; }} /></div>
        <div className="frt-wizard-qr-actions">
          <button type="button" className="secondary" data-frt-upload-qr="" disabled>Upload QR to saved recipient</button>
          <button type="button" className="secondary" data-frt-preview-qr="" disabled>View private QR</button>
        </div>
      </div>
      <small>Choose or save a recipient account first. PNG, JPEG or WebP, up to 3 MB; kept private to the saved recipient.</small>
    </div>
  </>;
}
function PoExpenseFields() {
  return <div className="frt-wizard-field" data-frt-po-expense="" hidden>
    <label htmlFor="frt-po-expense-number">PO # Expenses</label>
    <input id="frt-po-expense-number" name="poExpenseNumber" maxLength={180} placeholder="Enter or search PO number" autoComplete="off" disabled />
    <input type="hidden" name="poExpenseOrderId" disabled />
    <input type="hidden" name="poExpenseRecordKind" disabled />
    <select id="frt-po-expense-options" data-frt-po-options="" aria-label="Choose Order Intake purchase order" disabled><option value="">Search or select a purchase order</option></select>
    <p data-frt-po-status="" role="status" aria-live="polite" className="frt-wizard-helper" />
  </div>;
}
const stepNames = ["Basic Info", "Recipient", "Details"];
const introNames = ["Set up basic request information", "Configure payment recipient", "Add description and references"];
export function FundTrackerRequestWizard(props: Props) {
  const [step, setStep] = useState(1);
  const [completed, setCompleted] = useState<boolean[]>([]);
  const [rows, setRows] = useState<Row[]>([{ number: 1, identity: 1, category: "", amount: "" }]);
  const entry = useRef(1);
  const identity = useRef(1);
  const currentStep = useRef(1);
  const onController = useRef(props.onController);
  useLayoutEffect(() => {
    onController.current({
      getStep: () => currentStep.current,
      setStep: next => { if (Number.isInteger(next) && next >= 1 && next <= 3) { currentStep.current = next; flushSync(() => setStep(next)); } },
      setCompleted: next => flushSync(() => setCompleted(next)),
      appendExpense: () => {
        const row = { number: ++entry.current, identity: ++identity.current, category: "", amount: "" };
        flushSync(() => setRows(previous => previous.length < 100 ? [...previous, row] : previous));
      },
      removeExpense: number => { if (number > 1) flushSync(() => setRows(previous => previous.filter(row => row.number !== number))); },
      restoreExpenses: items => {
        entry.current = items.length;
        const restored = items.map((item, index) => ({ ...item, number: index + 1, identity: ++identity.current }));
        flushSync(() => setRows(restored));
      },
    });
  }, []);
  return <>
    <div className="frt-wizard-intro" data-frt-wizard-mode={props.editing ? "edit" : "new"}>
      <p>{introNames[step - 1]}</p><span className="frt-wizard-status">Filing status: {props.editing && props.filingStatus === "FILED" ? "Filed" : "Not Filed"}</span>
    </div>
    <div data-frt-wizard-progress=""><FundTrackerWizardProgress step={step} completed={completed} editing={props.editing} /></div>
    <div className="frt-wizard-scroll">
      <section className="frt-wizard-page" data-frt-step="1" aria-label="Basic Info" hidden={step !== 1}>
        <div className="frt-wizard-grid">
          <div className="frt-wizard-field is-short"><RequiredLabel for="frt-wizard-company">Company Account</RequiredLabel>
            <select id="frt-wizard-company" name="companyCode" required><option value="">Select company</option>
              {props.companies.map(company => <option key={company.code} value={company.code} data-company-name={company.name}>{company.code}</option>)}
            </select>
          </div>
          <Field label="Date Needed" name="dateNeeded" type="date" required />
          <div className="frt-wizard-field is-short"><RequiredLabel for="frt-wizard-fund-source">Fund Source Account</RequiredLabel>
            <select id="frt-wizard-fund-source" name="fundSource" required><option value="">Select fund source</option><GroupedOptions groups={FRT_FUND_SOURCE_GROUPS} /></select>
          </div>
          <div className="frt-wizard-field"><RequiredLabel for="frt-wizard-request-date">Request Date</RequiredLabel>
            <input id="frt-wizard-request-date" name="requestDate" type="date" required defaultValue={props.requestDate} />
          </div>
        </div>
        <p className="frt-wizard-source-note" data-frt-fund-source-preview="" data-classification="unselected" role="status" aria-live="polite">Select a fund source to preview its classification.</p>
        <fieldset className="frt-wizard-expenses" data-frt-expense-card=""><legend className="sr-only">Expense Categories</legend>
          <div className="frt-wizard-card-head" aria-hidden="true"><i><FundTrackerIcon name="tag" size={16} /></i><strong>Expense Categories</strong><span>{rows.length}</span></div>
          <div data-frt-expenses="">{rows.map(row => <ExpenseRow key={row.identity} row={row} />)}</div>
          <button type="button" className="frt-wizard-add" data-frt-add-expense=""><FundTrackerIcon name="plus" size={16} /> Add Category</button>
          <p className="frt-wizard-incomplete"><FundTrackerIcon name="info" size={17} />Complete all entries before adding more.</p>
          <div className="frt-wizard-total"><span>Total Amount</span><strong data-frt-wizard-total="">—</strong></div>
        </fieldset>
        <PoExpenseFields />
        <Field label="Check #" optional name="checkNo" placeholder="Enter check number" hint="Leave blank if not using a check" />
      </section>
      <section className="frt-wizard-page" data-frt-step="2" aria-label="Recipient" hidden={step !== 2}><RecipientFields /></section>
      <section className="frt-wizard-page" data-frt-step="3" aria-label="Details" hidden={step !== 3}>
        <div className="frt-wizard-recap" role="group" aria-label="Expense Summary">
          <header><strong>Expense Summary</strong><span data-frt-wizard-items="">1 item</span></header>
          <dl data-frt-wizard-breakdown="" />
          <div><span>Total:</span><strong data-frt-wizard-recap-total="">—</strong></div>
        </div>
        <div className="frt-wizard-field"><label htmlFor="frt-wizard-requestName">Fund Request Name <small>Generated automatically</small></label>
          <input id="frt-wizard-requestName" name="requestName" type="text" readOnly aria-readonly="true" maxLength={250} autoComplete="off" />
        </div>
        <div className="frt-wizard-field is-short"><RequiredLabel for="frt-wizard-department">Department</RequiredLabel>
          <select id="frt-wizard-department" name="department" required><option value="">Select department</option>
            <optgroup label="Departments">{FRT_DEPARTMENT_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}</optgroup>
          </select>
        </div>
        <div className="frt-wizard-field"><RequiredLabel for="frt-wizard-description">Expense Description</RequiredLabel>
          <textarea id="frt-wizard-description" name="description" rows={4} required maxLength={2500} placeholder="Describe the purpose, project details, or requirements..." />
          <small>Provide context and justification for this expense</small>
        </div>
        <div className="frt-wizard-grid">
          <Field label="Order/Project No." optional name="orderIntakeNo" placeholder="e.g., OI-2026-001" hint="Reference for tracking" />
          <div className="frt-wizard-field">
            <label>Check Number <small>Optional</small></label>
            <div className="frt-wizard-optional-note">Set in Basic Info</div>
          </div>
        </div>
        <div className="frt-wizard-field"><label htmlFor="frt-wizard-onBehalfOf">On Behalf Of <small>Optional</small></label><input id="frt-wizard-onBehalfOf" name="onBehalfOf" type="text" minLength={2} maxLength={120} autoComplete="off" placeholder="Name of the person this is for" /><small>You remain the requestor of this request.</small></div>
        {props.editing ? <><p className="frt-wizard-source-note">Saving updates this request and keeps its voucher number.</p></> : null}
      </section>
    </div>
    <p className="frt-wizard-helper" data-frt-draft-status="" role="status" aria-live="polite">Your draft is saved in this browser for 24 hours. Account numbers and QR files are not saved.</p>
    <div className="frt-wizard-counter" role="status" aria-live="polite">Step {step} of 3 · {stepNames[step - 1]}</div>
  </>;
}
