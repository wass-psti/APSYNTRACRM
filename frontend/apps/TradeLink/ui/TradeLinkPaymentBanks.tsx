import { useEffect, useId, useRef, useState } from "react";
import { Landmark, Plus, X } from "lucide-react";
import { Button } from "../../../react/ui/Button";

const fields = [
  { key: "bank", label: "Bank", required: true, maxLength: 120 },
  { key: "accountName", label: "Account Name", required: true, maxLength: 160 },
  { key: "accountNumber", label: "Account Number", required: true, maxLength: 64 },
  { key: "accountType", label: "Account Type", required: true, maxLength: 64 },
  { key: "branchCode", label: "Branch Code", required: false, maxLength: 40 },
  { key: "swiftCode", label: "SWIFT Code", required: false, maxLength: 11 },
] as const;

export type TradeLinkBankFields = Record<(typeof fields)[number]["key"], string>;
export type TradeLinkBankScope = { issuerId: string; currency: string };
export type TradeLinkBankOption = {
  id: string;
  bank: string;
  accountName: string;
  accountType: string;
  lastFour: string;
};
export type TradeLinkBankDirectory = {
  list(scope: TradeLinkBankScope): Promise<TradeLinkBankOption[]>;
  create?(scope: TradeLinkBankScope, fields: TradeLinkBankFields): Promise<TradeLinkBankOption>;
  retire?(scope: TradeLinkBankScope, id: string): Promise<void>;
};

const blankFields: TradeLinkBankFields = {
  bank: "", accountName: "", accountNumber: "", accountType: "", branchCode: "", swiftCode: "",
};

export function normalizeTradeLinkBankFields(value: TradeLinkBankFields): TradeLinkBankFields {
  const normalized = { ...blankFields };
  for (const { key, label, required, maxLength } of fields) {
    const text = value[key].trim();
    if ((required && !text) || text.length > maxLength || /[\r\n]/.test(text)) {
      throw new Error(`Enter valid text for ${label}.`);
    }
    normalized[key] = text;
  }
  normalized.swiftCode = normalized.swiftCode.toUpperCase();
  if (normalized.swiftCode && !/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(normalized.swiftCode)) {
    throw new Error("Enter an 8- or 11-character SWIFT code.");
  }
  return normalized;
}

type Props = {
  scope: TradeLinkBankScope;
  selectedId: string;
  persistedId: string;
  directory: TradeLinkBankDirectory;
  onChange(id: string): void;
};

export function TradeLinkPaymentBanks(props: Props) {
  const { scope } = props;
  // Discard any unsaved settings input and pending UI response on scope change.
  return <PaymentBankScope key={JSON.stringify([scope.issuerId, scope.currency])} {...props} />;
}

function PaymentBankScope({ scope, selectedId, persistedId, directory, onChange }: Props) {
  const { issuerId, currency } = scope;
  const id = useId();
  const mounted = useRef(false);
  const [options, setOptions] = useState<TradeLinkBankOption[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [values, setValues] = useState(blankFields);
  const [retry, setRetry] = useState(0);
  const [confirmRetire, setConfirmRetire] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setOptions(null);
    setMessage("");
    directory.list({ issuerId, currency }).then(rows => {
      if (current) setOptions(rows);
    }).catch(() => {
      if (current) setMessage("Bank accounts could not be loaded.");
    });
    return () => { current = false; };
  }, [directory, issuerId, currency, retry]);

  async function save() {
    if (!directory.create || saving) return;
    let input: TradeLinkBankFields;
    try {
      input = normalizeTradeLinkBankFields(values);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Check the bank account details.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const account = await directory.create({ issuerId, currency }, input);
      if (!mounted.current) return;
      setOptions(previous => [...(previous ?? []).filter(option => option.id !== account.id), account]);
      setValues(blankFields);
      setEditing(false);
      setMessage("Bank account saved. Select it above to use it on this invoice.");
    } catch {
      if (mounted.current) setMessage("The account was not confirmed as saved. Refresh the list before retrying.");
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  async function retire() {
    if (!directory.retire || saving || !selectedId) return;
    setSaving(true);
    try {
      await directory.retire({ issuerId, currency }, selectedId);
      if (!mounted.current) return;
      setOptions(previous => previous?.filter(option => option.id !== selectedId) ?? []);
      const keepSavedSelection = selectedId === persistedId;
      if (!keepSavedSelection) onChange("");
      setConfirmRetire(false);
      setMessage(keepSavedSelection
        ? "Account retired for new invoices. This invoice keeps its saved payment details unless you change them."
        : "Account retired for new invoices. Saved invoices are unchanged.");
    } catch {
      if (mounted.current) setMessage("Could not confirm retirement. Refresh the list before retrying.");
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  const idWasRetired = Boolean(selectedId) && !options?.some(option => option.id === selectedId);
  return (
    <section className="tl-draft-field tl-payment-banks" aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>Payment Bank Details</h3>
      <label htmlFor={id}>Select Bank Account</label>
      <select id={id} value={selectedId} onChange={event => { setConfirmRetire(false); onChange(event.target.value); }} disabled={!options || saving}>
        <option value="">{options ? "Select bank account…" : "Loading bank accounts…"}</option>
        {idWasRetired && <option value={selectedId}>Previously selected account</option>}
        {options?.map(option => <option key={option.id} value={option.id}>
          {option.bank} · {option.accountName} ({option.accountType}, ••••{option.lastFour})
        </option>)}
      </select>
      {options?.length === 0 && <small>No accounts are configured for this issuer and currency.</small>}
      {!options && message && <Button type="button" variant="outline" onClick={() => setRetry(n => n + 1)}>Retry</Button>}
      {directory.create && options && !editing && (
        <Button type="button" variant="outline" onClick={() => { setEditing(true); setConfirmRetire(false); setMessage(""); }}>
          <Plus size={16} aria-hidden="true" /> Add Bank Account
        </Button>
      )}
      {directory.retire && selectedId && !idWasRetired && !editing && !confirmRetire && (
        <Button type="button" variant="outline" onClick={() => setConfirmRetire(true)}>Retire Selected Account</Button>
      )}
      {confirmRetire && (
        <div>
          <p>Remove this option from new invoices? Saved invoices keep their payment details.</p>
          <Button type="button" disabled={saving} onClick={() => void retire()}>Confirm Retirement</Button>
          <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirmRetire(false)}>Cancel</Button>
        </div>
      )}
      {directory.create && editing && (
        <fieldset className="tl-payment-bank-fields" disabled={saving}>
          <legend><Landmark size={16} aria-hidden="true" /> Add {currency} bank account</legend>
          {fields.map(({ key, label, required, maxLength }) => (
            <label key={key} className="tl-draft-field">
              {label}{required ? "" : " (optional)"}
              <input value={values[key]} maxLength={maxLength} autoComplete="off"
                aria-required={required} spellCheck={false}
                onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))}
                onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
            </label>
          ))}
          <Button type="button" onClick={() => void save()}>{saving ? "Saving…" : "Save Bank Account"}</Button>
          <Button type="button" variant="outline" onClick={() => {
            setValues(blankFields); setEditing(false); setMessage("");
          }}><X size={16} aria-hidden="true" /> Cancel</Button>
        </fieldset>
      )}
      {message && <span role="status">{message}</span>}
    </section>
  );
}

/** Bridge to the existing signed draft form. Only the selected ID is form data. */
export function TradeLinkPaymentBankField({
  initialId, persistedId, issuerId, currency, directory,
}: TradeLinkBankScope & { initialId: string; persistedId: string; directory: TradeLinkBankDirectory | null }) {
  const hidden = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState(initialId);
  const [scope, setScope] = useState({ issuerId, currency });
  const liveScope = useRef(scope);

  useEffect(() => {
    function readScope() {
      const form = hidden.current?.form;
      if (!form) return;
      const data = new FormData(form);
      const next = {
        issuerId: String(data.get("vendorId") || issuerId),
        currency: String(data.get("currency") || currency),
      };
      const current = liveScope.current;
      if (current.issuerId === next.issuerId && current.currency === next.currency) return;
      liveScope.current = next;
      setScope(next);
      if (hidden.current) hidden.current.value = "";
      setSelectedId("");
    }
    const form = hidden.current?.form;
    // Capture a changed issuer/currency before the CRM's draft recovery listener.
    form?.addEventListener("input", readScope);
    form?.addEventListener("change", readScope);
    readScope();
    return () => {
      form?.removeEventListener("input", readScope);
      form?.removeEventListener("change", readScope);
    };
  }, [issuerId, currency]);

  useEffect(() => {
    if (hidden.current) hidden.current.value = initialId;
    setSelectedId(initialId);
  }, [initialId]);

  return <>
    <input ref={hidden} type="hidden" name="paymentBankAccountId" value={selectedId} readOnly />
    {directory && <div data-tl-bank-controls>
      <TradeLinkPaymentBanks scope={scope} selectedId={selectedId} persistedId={persistedId} directory={directory} onChange={id => {
        const input = hidden.current;
        if (!input) return;
        input.value = id;
        setSelectedId(id);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }} />
    </div>}
  </>;
}
