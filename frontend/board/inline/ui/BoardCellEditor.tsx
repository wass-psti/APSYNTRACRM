import React, { useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
export interface CellOption {
  id: string;
  label: string;
  color?: string | null;
}
export interface CellEditorProps {
  type: string;
  name: string;
  required: boolean;
  value: string;
  checked: boolean;
  start: string;
  end: string;
  options: CellOption[];
  maxLength?: number;
  step?: string;
}
function useAnchoredPicker(ref: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const anchor = panel.parentElement;
    if (!anchor) return;
    const place = () => {
      if (!panel.isConnected) return;
      const box = anchor.getBoundingClientRect();
      const width = Math.min(Math.max(220, box.width), window.innerWidth - 16);
      panel.style.width = width + "px";
      panel.style.left =
        Math.max(8, Math.min(box.left, window.innerWidth - width - 8)) + "px";
      const height = panel.offsetHeight;
      panel.style.top =
        Math.max(8, Math.min(box.bottom + 4, window.innerHeight - height - 8)) +
        "px";
    };
    panel.showPopover();
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (panel.matches(":popover-open")) panel.hidePopover();
    };
  }, [ref]);
}
function ChoiceEditor(props: CellEditorProps) {
  const { options, name, value, required, type } = props;
  const field = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const selected = options.find((option) => option.id === value);
  const searchable = type === "people" || type === "dropdown";
  const choices = [
    ...(!required ? [{ id: "", label: "Clear selection" }] : []),
    ...options,
  ].filter(
    (option) =>
      !query ||
      option.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  useAnchoredPicker(picker);
  useLayoutEffect(() => {
    (
      searchField.current ||
      picker.current?.querySelector<HTMLElement>("button")
    )?.focus({ preventScroll: true });
  }, []);
  function choose(id: string) {
    const input = field.current;
    if (!input?.form) return;
    input.value = id;
    input.form.requestSubmit();
  }
  return (
    <div className="board-cell-choice-anchor">
      <input ref={field} type="hidden" name="value" defaultValue={value} />
      <span className="board-cell-choice-current">
        <span>{selected?.label || "—"}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
      <div
        ref={picker}
        popover="manual"
        className="board-cell-picker"
        aria-label={name}
      >
        {searchable && (
          <div className="board-cell-choice-search">
            <Search size={14} aria-hidden="true" />
            <input
              ref={searchField}
              role="combobox"
              aria-label={"Find " + name}
              aria-expanded="true"
              aria-controls="board-cell-options"
              aria-autocomplete="list"
              value={query}
              placeholder="Search"
              onChange={(event) => {
                setQuery(event.target.value);
                setHighlight(0);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setHighlight((i) =>
                    Math.max(
                      0,
                      Math.min(
                        choices.length - 1,
                        i + (event.key === "ArrowDown" ? 1 : -1),
                      ),
                    ),
                  );
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  if (choices[highlight]) choose(choices[highlight].id);
                }
              }}
            />
          </div>
        )}
        <div
          id="board-cell-options"
          role="listbox"
          aria-label={name}
          className="board-cell-choice-options"
        >
          {choices.map((option, index) => (
            <button
              key={option.id}
              type="button"
              role="option"
              aria-selected={option.id === value}
              className={
                "board-cell-choice-option" +
                (index === highlight && searchable ? " highlighted" : "")
              }
              onClick={() => choose(option.id)}
            >
              {"color" in option &&
                option.color &&
                /^#[0-9a-f]{6}$/i.test(option.color) && (
                  <span
                    className="board-cell-option-color"
                    style={{ backgroundColor: option.color }}
                    aria-hidden="true"
                  />
                )}
              <span>{option.label}</span>
              {option.id === value ? (
                <Check size={14} aria-hidden="true" />
              ) : !option.id ? (
                <X size={14} aria-hidden="true" />
              ) : null}
            </button>
          ))}
          {!choices.length && <p role="status">No matching options</p>}
        </div>
      </div>
    </div>
  );
}
function LongTextEditor(props: CellEditorProps) {
  const picker = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [length, setLength] = useState(props.value.length);
  useAnchoredPicker(picker);
  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="board-cell-choice-anchor">
      <span className="board-cell-choice-current">{props.value || "—"}</span>
      <div
        ref={picker}
        popover="manual"
        className="board-cell-picker board-cell-long-text"
        aria-label={props.name}
      >
        <textarea
          ref={input}
          name="value"
          aria-label={props.name}
          required={props.required}
          defaultValue={props.value}
          maxLength={5000}
          rows={4}
          onInput={(event) => setLength(event.currentTarget.value.length)}
        />
        <span className="board-cell-character-count" aria-live="off">
          {length} / 5000
        </span>
      </div>
    </div>
  );
}
function TimelineEditor({ name, required, start, end }: CellEditorProps) {
  const picker = useRef<HTMLDivElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  useAnchoredPicker(picker);
  useLayoutEffect(() => {
    startInput.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="board-cell-choice-anchor">
      <span className="board-cell-choice-current">
        {start && end ? start + " → " + end : "—"}
      </span>
      <div
        ref={picker}
        popover="manual"
        className="board-cell-picker"
        aria-label={name}
      >
        <div className="board-inline-range">
          <label>
            Start{" "}
            <input
              ref={startInput}
              name="start"
              type="date"
              aria-label={name + " start"}
              defaultValue={start}
              required={required}
            />
          </label>
          <label>
            End{" "}
            <input
              name="end"
              type="date"
              aria-label={name + " end"}
              defaultValue={end}
              required={required}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
export function BoardCellEditor(props: CellEditorProps) {
  const { name, type, required, value, checked, maxLength, step } = props;
  if (["status", "dropdown", "people", "rating"].includes(type))
    return <ChoiceEditor {...props} />;
  if (type === "long_text") return <LongTextEditor {...props} />;
  if (type === "checkbox")
    return (
      <label className="board-inline-boolean">
        <input
          autoFocus
          name="value"
          type="checkbox"
          defaultChecked={checked}
          aria-label={name}
        />{" "}
        Yes
      </label>
    );
  if (type === "timeline") return <TimelineEditor {...props} />;
  const inputType =
    (
      {
        number: "number",
        date: "date",
        email: "email",
        url: "url",
        phone: "tel",
        percentage: "number",
      } as Record<string, string>
    )[type] || "text";
  return (
    <input
      autoFocus
      name="value"
      type={inputType}
      aria-label={name}
      defaultValue={value}
      required={required}
      maxLength={maxLength}
      step={step}
      inputMode={
        ["number", "percentage"].includes(type) ? "decimal" : undefined
      }
      min={type === "percentage" ? 0 : undefined}
      max={type === "percentage" ? 100 : undefined}
    />
  );
}
