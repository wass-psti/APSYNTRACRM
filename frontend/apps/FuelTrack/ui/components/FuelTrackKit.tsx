import type { ReactNode } from "react";
import { cn } from "../../../../react/ui/utils";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";

/**
 * CP-FT-MONDAY-PARITY-02 — the small set of pieces every FuelTrack+ screen is
 * built from, so all seven read as one application: a page head, a stat strip,
 * filter chips, status pills, a card and an empty state. Everything here uses
 * the `ftx-` class namespace, which nothing in the shared CRM bundle styles.
 */

export const pesoFormat = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const countFormat = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
export const literFormat = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dayFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const dateTimeFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatPeso(value: unknown) {
  const parsed = toNumber(value);
  return parsed === null ? "—" : pesoFormat.format(parsed);
}

export function formatDay(value: string | null | undefined) {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? dayFormat.format(new Date(parsed)) : "—";
}

export function formatDateTime(value: string | null | undefined) {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? dateTimeFormat.format(new Date(parsed)) : "—";
}

/** "Just now", "12h ago", "5d ago", "2w ago", "3mo ago" — as in the reference. */
export function timeAgo(value: string | null | undefined, now = Date.now()) {
  const parsed = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(parsed)) return "";
  const minutes = Math.max(0, Math.floor((now - parsed) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h ago";
  const days = Math.floor(hours / 24);
  if (days < 7) return days + "d ago";
  if (days < 30) return Math.floor(days / 7) + "w ago";
  if (days < 365) return Math.floor(days / 30) + "mo ago";
  return Math.floor(days / 365) + "y ago";
}

export function hoursSince(value: string | null | undefined, now = Date.now()) {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? Math.max(0, Math.floor((now - parsed) / 3600000)) : null;
}

export type Tone = "neutral" | "teal" | "green" | "amber" | "red" | "blue";

/** Workflow states, labelled as the reference register labels them. */
export const STATE_META: Record<string, { label: string; tone: Tone }> = {
  submitted: { label: "Pending Approval", tone: "amber" },
  approved: { label: "Awaiting Refueling", tone: "teal" },
  refueling_done: { label: "Refueling Done", tone: "blue" },
  completed: { label: "Fully Processed", tone: "green" },
  rejected: { label: "Rejected", tone: "red" },
};

export function stateMeta(state: string) {
  return STATE_META[state] ?? { label: state || "Unknown", tone: "neutral" as Tone };
}

export function PageHead({
  icon,
  title,
  meta,
  actions,
}: {
  icon: FuelTrackIconName;
  title: string;
  meta?: ReactNode[];
  actions?: ReactNode;
}) {
  const items = (meta ?? []).filter((item) => item !== null && item !== undefined && item !== false && item !== "");
  return (
    <header className="ftx-head">
      <div className="ftx-head-copy">
        <h2 className="ftx-title">
          <FuelTrackIcon name={icon} />
          {title}
        </h2>
        {items.length ? (
          <p className="ftx-meta">
            {items.map((item, index) => (
              <span key={index}>{item}</span>
            ))}
          </p>
        ) : null}
      </div>
      {actions ? <div className="ftx-head-actions">{actions}</div> : null}
    </header>
  );
}

/** A live dot plus a figure, the first item of most page meta lines. */
export function MetaCount({ value, label, tone = "green" }: { value: ReactNode; label: string; tone?: Tone }) {
  return (
    <>
      <i className={cn("ftx-dot", "is-" + tone)} aria-hidden="true" />
      <b>{value}</b> {label}
    </>
  );
}

export function Pill({ tone = "neutral", children, dot = true }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn("ftx-pill", "is-" + tone)}>
      {dot ? <i aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function StatePill({ state }: { state: string }) {
  const meta = stateMeta(state);
  return <Pill tone={meta.tone}>{meta.label}</Pill>;
}

export function TypeTag({ kind }: { kind: string }) {
  return <span className="ftx-tag">{kind === "container" ? "Container" : "Vehicle"}</span>;
}

export type ChipOption = { key: string; label: string; count?: number; tone?: Tone };

/**
 * Filter chips. Either controlled from React (onSelect) or, where the shell owns
 * the filter, rendered as data-action buttons the delegated handler reads.
 */
export function Chips({
  options,
  value,
  onSelect,
  label,
  action,
  dataKey,
}: {
  options: ChipOption[];
  value: string;
  onSelect?: (key: string) => void;
  label: string;
  action?: string;
  dataKey?: string;
}) {
  return (
    <div className="ftx-chips" role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.key === value;
        const data: Record<string, string> = {};
        if (action) data["data-action"] = action;
        if (action && dataKey) data["data-" + dataKey] = option.key;
        return (
          <button
            key={option.key}
            type="button"
            className={cn("ftx-chip", active && "is-active", option.tone && "is-" + option.tone)}
            aria-pressed={active}
            onClick={onSelect ? () => onSelect(option.key) : undefined}
            {...data}
          >
            {option.tone ? <i aria-hidden="true" /> : null}
            {option.label}
            {option.count !== undefined ? <b>{countFormat.format(option.count)}</b> : null}
          </button>
        );
      })}
    </div>
  );
}

export type StatItem = {
  key: string;
  label: string;
  value: ReactNode;
  icon: FuelTrackIconName;
  tone?: Tone;
};

/** One bordered strip divided into cells — the reference's metric row. */
export function StatStrip({ items, tinted = false, label }: { items: StatItem[]; tinted?: boolean; label: string }) {
  return (
    <div className={cn("ftx-stats", tinted && "is-tinted")} role="list" aria-label={label}>
      {items.map((item) => (
        <div className={cn("ftx-stat", "is-" + (item.tone || "neutral"))} role="listitem" key={item.key}>
          <span className="ftx-stat-icon" aria-hidden="true"><FuelTrackIcon name={item.icon} /></span>
          <span className="ftx-stat-copy">
            <strong>{item.value}</strong>
            <small>{item.label}</small>
          </span>
        </div>
      ))}
    </div>
  );
}

export function Card({
  title,
  subtitle,
  icon,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: FuelTrackIconName;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("ftx-card", className)}>
      {title ? (
        <header className="ftx-card-head">
          {icon ? <span className="ftx-card-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span> : null}
          <div className="ftx-card-copy">
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {actions ? <div className="ftx-card-actions">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn("ftx-card-body", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Empty({ icon = "inbox", title, children }: { icon?: FuelTrackIconName; title: string; children?: ReactNode }) {
  return (
    <div className="ftx-empty" role="status">
      <span aria-hidden="true"><FuelTrackIcon name={icon} /></span>
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
    </div>
  );
}

/** A small segmented control, e.g. Cost / Volume / Trips. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  label: string;
}) {
  return (
    <div className="ftx-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className={cn(option.key === value && "is-active")}
          aria-pressed={option.key === value}
          onClick={() => onChange(option.key)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
