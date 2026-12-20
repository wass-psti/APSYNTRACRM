import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "../../../react/ui/Button";

export type TradeLinkPartyKind = "client" | "supplier";
export type TradeLinkPartyOption = { id: string; name: string; secondary?: string };
export type TradeLinkPartyDetails = TradeLinkPartyOption & {
  address?: string; contact?: string; email?: string; phone?: string;
};
export type TradeLinkPartyDirectory = {
  search(kind: TradeLinkPartyKind, query: string): Promise<TradeLinkPartyOption[]>;
  read(kind: TradeLinkPartyKind, id: string): Promise<TradeLinkPartyDetails>;
};

export const TradeLinkPartyDirectoryContext = createContext<TradeLinkPartyDirectory | null>(null);

export function TradeLinkPartyPicker({ kind }: { kind: TradeLinkPartyKind }) {
  const directory = useContext(TradeLinkPartyDirectoryContext);
  const inputId = useId();
  const container = useRef<HTMLDivElement>(null);
  const selection = useRef(0);
  const alive = useRef(false);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<TradeLinkPartyOption[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; selection.current++; };
  }, []);
  useEffect(() => {
    const term = query.trim();
    if (!directory || term.length < 2) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      setMessage("Searching…");
      try {
        const results = await directory.search(kind, term);
        if (!current) return;
        setOptions(results);
        setMessage(results.length ? "" : "No matches. You can still enter details manually.");
      } catch (error) {
        if (!current) return;
        const limited = error instanceof Error && "code" in error && error.code === "TL_SUPPLIER_SEARCH_LIMIT";
        setMessage(limited
          ? "Use a more specific supplier name, or enter details manually."
          : "Directory unavailable for this session. Enter details manually.");
      }
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [directory, kind, query]);

  function changeQuery(value: string) {
    selection.current++;
    setBusy(false);
    setOptions([]);
    setMessage("");
    setQuery(value);
  }

  async function select(option: TradeLinkPartyOption) {
    if (!directory || busy) return;
    const attempt = ++selection.current;
    setBusy(true);
    setMessage("Reading selected record…");
    try {
      const item = await directory.read(kind, option.id);
      const form = container.current?.closest<HTMLFormElement>("form[data-tradelink-draft-form]");
      if (!alive.current || attempt !== selection.current || !form?.isConnected) return;
      if (item.id !== option.id) throw new Error("Unexpected directory selection.");
      const fields = {
        customerName: item.name, customerAddress: item.address || "",
        customerContact: item.contact || "", customerEmail: item.email || "",
        customerPhone: item.phone || "", customerTin: "",
      };
      for (const [name, value] of Object.entries(fields)) {
        const input = form.elements.namedItem(name);
        if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.value = value;
      }
      // Notify the existing draft/recovery handler only after every field is filled.
      const name = form.elements.namedItem("customerName");
      if (name instanceof HTMLInputElement) name.dispatchEvent(new Event("input", { bubbles: true }));
      setOptions([]);
      setQuery("");
      setMessage("Contact fields filled in this draft. Review before saving.");
    } catch {
      if (alive.current && attempt === selection.current)
        setMessage("Could not read that record. No draft fields were changed by the picker.");
    } finally {
      if (alive.current && attempt === selection.current) setBusy(false);
    }
  }

  if (!directory) return null;
  return (
    <div className="tl-draft-field tl-party-picker" ref={container} aria-busy={busy} data-tl-party-picker-ui>
      <label htmlFor={inputId}>{kind === "supplier" ? "Select Supplier" : "Select Client"}</label>
      <input id={inputId} type="search" autoComplete="off" maxLength={120}
        value={query} placeholder="Type at least 2 characters"
        onChange={event => changeQuery(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
      <small>Choose a result to replace the draft’s contact fields, or enter them manually.</small>
      {message && <span role="status">{message}</span>}
      {options.length > 0 && (
        <ul aria-label={kind === "supplier" ? "Supplier results" : "Client results"}>
          {options.map(option => (
            <li key={option.id}>
              <Button type="button" variant="outline" disabled={busy}
                onClick={() => void select(option)}><Search size={14} aria-hidden="true" />
                <span>{option.name}{option.secondary ? " · " + option.secondary : ""}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
