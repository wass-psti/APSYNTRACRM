import { useEffect, useRef } from "react";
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
  activeIndex: number;
  shortcut: string;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onSelect: (index: number) => void;
  onReady?: () => void;
};

function resultIcon(type: string): AppIconName {
  if (type === "module") return "layout-dashboard";
  if (type === "board") return "folder-open";
  if (type === "record" || type === "native-record") return "file-text";
  return "arrow-up-right";
}

export function GlobalSearchPalette({
  open,
  query,
  results,
  status,
  activeIndex,
  shortcut,
  onQueryChange,
  onClose,
  onSelect,
  onReady,
}: GlobalSearchPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const active = resultsRef.current?.querySelector<HTMLElement>(
      '[data-result-index="' + activeIndex + '"]',
    );
    active?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, results.length]);

  const emptyMessage =
    query.trim().length >= 2
      ? "No matching applications, boards or records."
      : "Type at least 2 characters to search.";

  return (
    <div
      className="aps-global-search-backdrop"
      data-global-search-layer="true"
      data-global-search-react-ready="true"
      hidden={!open}
    >
      <section
        className="aps-global-search-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="aps-global-search-title"
        aria-describedby="aps-global-search-description"
        data-global-search-layer="true"
      >
        <div className="aps-global-search-heading">
          <div className="aps-global-search-heading-copy">
            <span className="aps-global-search-eyebrow">WORKSPACE SEARCH</span>
            <h2 id="aps-global-search-title">Search APSYNTRA CRM</h2>
            <p id="aps-global-search-description">
              Find applications, boards, records and workspace content.
            </p>
          </div>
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

        <div className="aps-global-search-input-wrap">
          <AppIcon
            name="search"
            size={20}
            className="aps-global-search-glyph"
          />
          <input
            ref={inputRef}
            type="text"
            className="aps-global-search-input"
            value={query}
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            placeholder="Search applications, boards and records…"
            autoComplete="off"
            spellCheck={false}
            maxLength={160}
            role="combobox"
            aria-label="Search applications, boards and records"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-expanded={results.length > 0}
            aria-controls="aps-global-search-results"
            aria-activedescendant={
              activeIndex >= 0
                ? "aps-global-search-option-" + activeIndex
                : undefined
            }
            data-aps-search-native="true"
            data-aps-input-native="true"
          />
          <kbd className="aps-global-search-shortcut" aria-hidden="true">
            {shortcut}
          </kbd>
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
        >
          {results.length > 0 ? (
            results.map((item, index) => (
              <button
                key={item.type + "|" + item.id}
                type="button"
                role="option"
                tabIndex={-1}
                id={"aps-global-search-option-" + index}
                className={
                  "aps-global-search-option" +
                  (activeIndex === index ? " is-active" : "")
                }
                aria-selected={activeIndex === index}
                data-result-index={index}
                data-result-type={item.type}
                onClick={() => onSelect(index)}
              >
                <span
                  className="aps-global-search-option-icon"
                  aria-hidden="true"
                >
                  <AppIcon name={resultIcon(item.type)} size={17} />
                </span>
                <span className="aps-global-search-option-copy">
                  <strong className="aps-global-search-option-title">
                    {item.title}
                  </strong>
                  <span className="aps-global-search-option-subtitle">
                    {item.subtitle}
                  </span>
                </span>
                <span
                  className={
                    "aps-global-search-option-kind" +
                    (item.kind === "Application" ? " is-application" : "")
                  }
                >
                  {item.kind}
                </span>
                {item.excerpt ? (
                  <span className="aps-global-search-option-excerpt">
                    {item.excerpt}
                  </span>
                ) : null}
              </button>
            ))
          ) : (
            <div className="aps-global-search-empty">{emptyMessage}</div>
          )}
        </div>

        <div className="aps-global-search-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>↵</kbd> Open
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </section>
    </div>
  );
}

[executed on device: Mac (7dc33a38-eaac-402f-bd53-f57d7f7dc385)]