import { For, Show, createSignal, type JSX } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
import { FundTrackerWizardProgress } from "./FundTrackerWizardProgress";
import {
  FRT_DEPARTMENT_OPTIONS, FRT_EXPENSE_CATEGORY_GROUPS, FRT_FUND_SOURCE_GROUPS,
} from "../../../../frt-dropdown-config.js";

type Expense = { category: string; amount: string };
type Row = Expense & { number: number };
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
    <For each={props.groups}>{group =>
      <optgroup label={group.label}><For each={group.options}>{option =>
        <option value={optionValue(option)} selected={optionValue(option) === props.selected}>
          {typeof option === "string" ? option : option.label || option.value}
        </option>
      }</For></optgroup>
    }</For>
    <Show when={props.selected && !props.groups.some(group => group.options.some(option => optionValue(option) === props.selected))}>
      <optgroup label="Previously saved value"><option value={props.selected} selected>{props.selected}</option></optgroup>
    </Show>
  </>;
}
function Field(props: { label: string; name: string; type?: string; required?: boolean; optional?: boolean; placeholder?: string; hint?: string; icon?: string }) {
  return <div class={"frt-wizard-field" + (props.icon ? " has-icon" : "")}>
    <label for={"frt-wizard-" + props.name}>{props.label}<Show when={props.required}> <b aria-hidden="true">*</b></Show><Show when={props.optional}> <small>Optional</small></Show></label>
    <Show when={props.icon}><FundTrackerIcon name={props.icon!} size={17} className="frt-wizard-field-icon" /></Show>
    <input id={"frt-wizard-" + props.name} name={props.name} type={props.type || "text"}
      required={props.required} maxlength={180} placeholder={props.placeholder || ""} autocomplete="off" />
    <Show when={props.hint}><small>{props.hint}</small></Show>
  </div>;
}
function RequiredLabel(props: { for: string; children: JSX.Element }) {
  return <label for={props.for}>{props.children} <b aria-hidden="true">*</b></label>;
}
function ExpenseRow(props: { row: Row }) {
  const n = props.row.number;
  return <div class="frt-wizard-expense" data-expense-index={n}>
    <div class="frt-wizard-expense-heading"><span class="frt-wizard-index">{n}</span><strong>Expense Item</strong>
      <Show when={n > 1}><button type="button" class="frt-wizard-remove" data-frt-remove-expense="" aria-label={"Remove expense item " + n}><FundTrackerIcon name="x" size={17} /></button></Show>
    </div>
    <div class="frt-wizard-grid">
      <div class="frt-wizard-field"><RequiredLabel for={"frt-expense-category-" + n}>Category</RequiredLabel>
        <select id={"frt-expense-category-" + n} name="expenseCategory" required>
          <option value="">Select category</option><GroupedOptions groups={FRT_EXPENSE_CATEGORY_GROUPS} selected={props.row.category} />
        </select>
      </div>
      <div class="frt-wizard-field"><RequiredLabel for={"frt-expense-amount-" + n}>Amount (PHP)</RequiredLabel>
        <input id={"frt-expense-amount-" + n} name="expenseAmount" required inputmode="decimal" placeholder="0.00"
          pattern={"[0-9]+(\\.[0-9]{1,2})?"} autocomplete="off" value={props.row.amount} />
      </div>
    </div>
  </div>;
}
// The signed recipient service owns lookup, save, upload and preview. These
// stable native controls keep its existing FormData and File contracts intact.
function RecipientFields() {
  return <>
    <Field label="Payee / Supplier" optional icon="search" name="recipientName" placeholder="Search or type payee name" />
    <div class="frt-wizard-field is-medium"><label for="frt-wizard-saved-recipient">Select Saved Account</label>
      <select id="frt-wizard-saved-recipient" data-frt-saved-recipient="" disabled><option value="">Loading saved accounts…</option></select>
      <small data-frt-recipient-status="" role="status" aria-live="polite">Checking saved-account availability…</small>
    </div>
    <div class="frt-wizard-divider" />
    <div class="frt-wizard-grid">
      <Field label="Account Name" optional name="recipientAccountName" placeholder="Full account name" />
      <Field label="Bank" optional name="recipientBank" placeholder="Bank name" />
    </div>
    <Field label="Account Number" name="recipientAccount" required placeholder="Account or GCash number" />
    <div class="frt-wizard-recipient-actions">
      <button type="button" class="secondary" data-frt-save-recipient="" disabled><FundTrackerIcon name="user" size={16} />Save Recipient Account</button>
    </div>
    <div class="frt-wizard-field">
      <label for="frt-wizard-qr-file">QR Code <small>Optional</small></label>
      <div class="frt-wizard-qr">
        <div class="frt-wizard-drop"><FundTrackerIcon name="upload" size={22} /><span data-frt-qr-name="">Click to upload QR code image</span>
          <input id="frt-wizard-qr-file" type="file" accept="image/png,image/jpeg,image/webp" data-frt-qr-file="" disabled
            onChange={event => { const name = event.currentTarget.parentElement?.querySelector("[data-frt-qr-name]"); if (name) name.textContent = event.currentTarget.files?.[0]?.name || "Click to upload QR code image"; }} /></div>
        <div class="frt-wizard-qr-actions">
          <button type="button" class="secondary" data-frt-upload-qr="" disabled>Upload QR to saved recipient</button>
          <button type="button" class="secondary" data-frt-preview-qr="" disabled>View private QR</button>
        </div>
      </div>
      <small>Choose or save a recipient account first. PNG, JPEG or WebP, up to 3 MB; kept private to the saved recipient.</small>
    </div>
  </>;
}
function PoExpenseFields() {
  return <div class="frt-wizard-field" data-frt-po-expense="" hidden>
    <label for="frt-po-expense-number">PO # Expenses</label>
    <input id="frt-po-expense-number" name="poExpenseNumber" maxlength={180} placeholder="Enter or search PO number" autocomplete="off" disabled />
    <input type="hidden" name="poExpenseOrderId" disabled />
    <input type="hidden" name="poExpenseRecordKind" disabled />
    <select id="frt-po-expense-options" data-frt-po-options="" aria-label="Choose Order Intake purchase order" disabled><option value="">Search or select a purchase order</option></select>
    <p data-frt-po-status="" role="status" aria-live="polite" class="frt-wizard-helper" />
  </div>;
}
const stepNames = ["Basic Info", "Recipient", "Details"];
const introNames = ["Set up basic request information", "Configure payment recipient", "Add description and references"];
export function FundTrackerRequestWizard(props: Props) {
  const [step, setStep] = createSignal(1);
  const [completed, setCompleted] = createSignal<boolean[]>([]);
  const [rows, setRows] = createSignal<Row[]>([{ number: 1, category: "", amount: "" }]);
  let entry = 1;
  props.onController({
    getStep: step,
    setStep: (next) => { if (Number.isInteger(next) && next >= 1 && next <= 3) setStep(next); },
    setCompleted,
    appendExpense: () => { if (rows().length < 100) setRows(previous => [...previous, { number: ++entry, category: "", amount: "" }]); },
    removeExpense: (number) => { if (number > 1) setRows(previous => previous.filter(row => row.number !== number)); },
    restoreExpenses: (items) => {
      entry = items.length;
      setRows(items.map((item, index) => ({ ...item, number: index + 1 })));
    },
  });
  return <>
    <div class="frt-wizard-intro" data-frt-wizard-mode={props.editing ? "edit" : "new"}>
      <p>{introNames[step() - 1]}</p><span class="frt-wizard-status">Filing status: {props.editing && props.filingStatus === "FILED" ? "Filed" : "Not Filed"}</span>
    </div>
    <div data-frt-wizard-progress=""><FundTrackerWizardProgress step={step()} completed={completed()} editing={props.editing} /></div>
    <div class="frt-wizard-scroll">
      <section class="frt-wizard-page" data-frt-step="1" aria-label="Basic Info" hidden={step() !== 1}>
        <div class="frt-wizard-grid">
          <div class="frt-wizard-field is-short"><RequiredLabel for="frt-wizard-company">Company Account</RequiredLabel>
            <select id="frt-wizard-company" name="companyCode" required><option value="">Select company</option>
              <For each={props.companies}>{company => <option value={company.code} data-company-name={company.name}>{company.code}</option>}</For>
            </select>
          </div>
          <Field label="Date Needed" name="dateNeeded" type="date" required />
          <div class="frt-wizard-field is-short"><RequiredLabel for="frt-wizard-fund-source">Fund Source Account</RequiredLabel>
            <select id="frt-wizard-fund-source" name="fundSource" required><option value="">Select fund source</option><GroupedOptions groups={FRT_FUND_SOURCE_GROUPS} /></select>
          </div>
          <div class="frt-wizard-field"><RequiredLabel for="frt-wizard-request-date">Request Date</RequiredLabel>
            <input id="frt-wizard-request-date" name="requestDate" type="date" required value={props.requestDate} />
          </div>
        </div>
        <p class="frt-wizard-source-note" data-frt-fund-source-preview="" data-classification="unselected" role="status" aria-live="polite">Select a fund source to preview its classification.</p>
        <fieldset class="frt-wizard-expenses" data-frt-expense-card=""><legend class="sr-only">Expense Categories</legend>
          <div class="frt-wizard-card-head" aria-hidden="true"><i><FundTrackerIcon name="tag" size={16} /></i><strong>Expense Categories</strong><span>{rows().length}</span></div>
          <div data-frt-expenses=""><For each={rows()}>{row => <ExpenseRow row={row} />}</For></div>
          <button type="button" class="frt-wizard-add" data-frt-add-expense=""><FundTrackerIcon name="plus" size={16} /> Add Category</button>
          <p class="frt-wizard-incomplete"><FundTrackerIcon name="info" size={17} />Complete all entries before adding more.</p>
          <div class="frt-wizard-total"><span>Total Amount</span><strong data-frt-wizard-total="">—</strong></div>
        </fieldset>
        <PoExpenseFields />
        <Field label="Check #" optional name="checkNo" placeholder="Enter check number" hint="Leave blank if not using a check" />
      </section>
      <section class="frt-wizard-page" data-frt-step="2" aria-label="Recipient" hidden={step() !== 2}><RecipientFields /></section>
      <section class="frt-wizard-page" data-frt-step="3" aria-label="Details" hidden={step() !== 3}>
        <div class="frt-wizard-recap" role="group" aria-label="Expense Summary">
          <header><strong>Expense Summary</strong><span data-frt-wizard-items="">1 item</span></header>
          <dl data-frt-wizard-breakdown="" />
          <div><span>Total:</span><strong data-frt-wizard-recap-total="">—</strong></div>
        </div>
        <div class="frt-wizard-field"><label for="frt-wizard-requestName">Fund Request Name <small>Generated automatically</small></label>
          <input id="frt-wizard-requestName" name="requestName" type="text" readonly aria-readonly="true" maxlength={250} autocomplete="off" />
        </div>
        <div class="frt-wizard-field is-short"><RequiredLabel for="frt-wizard-department">Department</RequiredLabel>
          <select id="frt-wizard-department" name="department" required><option value="">Select department</option>
            <optgroup label="Departments"><For each={FRT_DEPARTMENT_OPTIONS}>{option => <option value={option}>{option}</option>}</For></optgroup>
          </select>
        </div>
        <div class="frt-wizard-field"><RequiredLabel for="frt-wizard-description">Expense Description</RequiredLabel>
          <textarea id="frt-wizard-description" name="description" rows={4} required maxlength={2500} placeholder="Describe the purpose, project details, or requirements..." />
          <small>Provide context and justification for this expense</small>
        </div>
        <Field label="Order/Project No." optional name="orderIntakeNo" placeholder="e.g., OI-2026-001" hint="Reference for tracking" />
        <div class="frt-wizard-field"><label for="frt-wizard-onBehalfOf">On Behalf Of <small>Optional</small></label><input id="frt-wizard-onBehalfOf" name="onBehalfOf" type="text" minlength={2} maxlength={120} autocomplete="off" placeholder="Name of the person this is for" /><small>You remain the requestor of this request.</small></div>
        <Show when={props.editing}><p class="frt-wizard-source-note">Saving updates this request and keeps its voucher number.</p></Show>
      </section>
    </div>
    <p class="frt-wizard-helper" data-frt-draft-status="" role="status" aria-live="polite">Your draft is saved in this browser for 24 hours. Account numbers and QR files are not saved.</p>
    <div class="frt-wizard-counter" role="status" aria-live="polite">Step {step()} of 3 · {stepNames[step() - 1]}</div>
  </>;
}
