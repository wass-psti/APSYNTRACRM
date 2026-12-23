import { Input } from "../../../react/ui/Input";
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CornerDownLeft } from "lucide-react";
import { AppIcon, type AppIconName } from "../../../react/ui/AppIcon";
import { Button } from "../../../react/ui/Button";

type SearchResult = {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  href: string;
  score: number;
  excerpt?: string;
  kind: string;
};

type GlobalSearchPaletteProps = {
  open: boolean;
  query: string;
  results: SearchResult[];
  status: string;
  busy?: boolean;
  activeIndex: number;
  shortcut: string;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onSelect: (index: number) => void;
  onReady?: () => void;
};

function resultIcon({ type, kind }: SearchResult): AppIconName {
  if (kind === "Application") return "layout-dashboard";
  if (type === "board") return "folder-open";
  if (type === "record" || type === "native-record") return "file-text";
  return "arrow-up-right";
}

type ResultGroup = { label: string; start: number; rows: SearchResult[] };

// Keep the search engine's ranking and selection indices intact. If scores
// interleave categories, show a single ranked list instead of sorting again.
function groupResults(results: SearchResult[]): ResultGroup[] {
  const groups: ResultGroup[] = [];
  for (const [index, item] of results.entries()) {
    const label =
      item.type === "record" || item.type === "native-record"
        ? "Records"
        : item.type === "board"
          ? "Boards"
          : "Shortcuts";
    const previous = groups.at(-1);
    if (previous?.label === label) previous.rows.push(item);
    else if (groups.some((group) => group.label === label))
      return [{ label: "Best matches", start: 0, rows: results }];
    else groups.push({ label, start: index, rows: [item] });
  }
  return groups;
}

type OptionProps = {
  item: SearchResult;
  index: number;
  selected: boolean;
  onSelect: GlobalSearchPaletteProps["onSelect"];
};

const SearchOption = memo(function SearchOption({
  item,
  index,
  selected,
  onSelect,
}: OptionProps) {
  return (
    <button
      type="button"
      role="option"
      tabIndex={-1}
      id={"aps-global-search-option-" + index}
      className={"aps-global-search-option" + (selected ? " is-active" : "")}
      aria-selected={selected}
      data-result-index={index}
      data-result-type={item.type}
      onClick={() => onSelect(index)}
    >
      <span className="aps-global-search-option-icon" aria-hidden="true">
        <AppIcon name={resultIcon(item)} size={17} />
      </span>
      <span className="aps-global-search-option-copy">
        <strong className="aps-global-search-option-title">{item.title}</strong>
        <span className="aps-global-search-option-subtitle">
          {item.subtitle}
        </span>
        {item.excerpt && (
          <span className="aps-global-search-option-excerpt">
            {item.excerpt}
          </span>
        )}
      </span>
      <span
        className={
          "aps-global-search-option-kind" +
          (item.kind === "Application" ? " is-application" : "")
        }
      >
        {item.kind}
      </span>
    </button>
  );
});

export function GlobalSearchPalette({
  open,
  query,
  results,
  status,
  busy = false,
  activeIndex,
  shortcut,
  onQueryChange,
  onClose,
  onSelect,
  onReady,
}: GlobalSearchPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => groupResults(results), [results]);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useLayoutEffect(() => {
    if (open && document.activeElement !== inputRef.current)
      inputRef.current?.focus({ preventScroll: true });
  }, [open]);

  useLayoutEffect(() => {
    const list = resultsRef.current;
    if (!open || !list) return;
    if (activeIndex < 0) {
      if (list.scrollTop) list.scrollTop = 0;
      return;
    }
    const active = list.querySelector<HTMLElement>(
      '[data-result-index="' + activeIndex + '"]',
    );
    active?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex, results]);

  return (
    <div
      id="aps-search-palette"
      className="aps-global-search-backdrop"
      data-global-search-layer="true"
      data-global-search-react-ready="true"
      hidden={!open}
    >
      <section
        id="aps-search-panel"
        className="aps-global-search-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="aps-global-search-title"
        aria-describedby="aps-global-search-description"
        data-global-search-layer="true"
      >
        <h2 id="aps-global-search-title" className="tw:sr-only">
          Search APSYNTRA CRM
        </h2>
        <p id="aps-global-search-description" className="tw:sr-only">
          Find applications, boards, records and workspace content.
        </p>
        <div className="aps-global-search-input-wrap">
          <AppIcon
            name="search"
            size={21}
            className="aps-global-search-glyph"
          />
          <Input
            ref={inputRef}
            type="text"
            className="aps-global-search-input"
            value={query}
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            placeholder="Search this workspace"
            autoComplete="off"
            spellCheck={false}
            maxLength={160}
            role="combobox"
            aria-label="Search applications, boards and records"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-expanded={open && results.length > 0}
            aria-controls="aps-global-search-results"
            aria-activedescendant={
              open && activeIndex >= 0 && activeIndex < results.length
                ? "aps-global-search-option-" + activeIndex
                : undefined
            }
            data-aps-search-native="true"
            data-aps-input-native="true"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="aps-global-search-close"
            aria-label="Close search"
            data-global-search-focusable="true"
            onClick={onClose}
          >
            <AppIcon name="x" size={18} />
          </Button>
        </div>
        <p
          className="aps-global-search-status"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {status}
        </p>
        <div
          ref={resultsRef}
          className="aps-global-search-results"
          id="aps-global-search-results"
          role="listbox"
          aria-label="Search results"
          aria-busy={busy}
        >
          {groups.map(({ label, rows, start }) => (
            <div key={label} role="group" aria-label={label}>
              <div className="aps-search-group" aria-hidden="true">
                {label}
              </div>
              {rows.map((item, offset) => (
                <SearchOption
                  key={item.type + "|" + item.id}
                  item={item}
                  selected={activeIndex === start + offset}
                  index={start + offset}
                  onSelect={onSelect}
                />
              ))}
            </div>
          ))}
        </div>
        {!results.length && (
          <div className="aps-global-search-empty">
            <AppIcon name={busy ? "clock" : "package-search"} size={26} />
            {busy
              ? "Looking for matches…"
              : query.trim().length < 2
                ? "Type at least 2 characters to search."
                : status.includes("unavailable")
                  ? "Try a page or board name."
                  : "No matching applications, boards or records. Try a shorter search."}
          </div>
        )}
        <div className="aps-global-search-footer">
          <span>
            <kbd>
              <AppIcon name="arrow-up" size={12} />
            </kbd>
            <kbd>
              <AppIcon name="arrow-down" size={12} />
            </kbd>{" "}
            Navigate
          </span>
          <span>
            <kbd>
              <CornerDownLeft size={12} aria-hidden="true" />
            </kbd>{" "}
            Open
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
          <kbd className="aps-global-search-shortcut" aria-hidden="true">
            {shortcut}
          </kbd>
        </div>
      </section>
    </div>
  );
}
