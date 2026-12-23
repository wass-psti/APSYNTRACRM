import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import { FuelTrackAvatar } from "./FuelTrackAvatar";
import { MetaCount, PageHead, countFormat, formatDateTime, timeAgo, type Tone } from "./FuelTrackKit";
import type { FuelTrackActivityEvent, FuelTrackActivityModel } from "../types";

/**
 * CP-FT-MONDAY-PARITY-02 — Activity, 1:1 with the reference: today's pulse,
 * search, filter chips with counts, and a timeline grouped by period.
 * The shell still owns search (it toggles `.ft3-activity-entry` and
 * `.ft3-activity-group` by `data-search-text`), filters, export and refresh.
 */
type Props = { model: FuelTrackActivityModel | null; busy: boolean; error: string };

const TYPE_META: Record<string, { icon: FuelTrackIconName; tone: Tone; verb: string }> = {
  submitted: { icon: "send", tone: "blue", verb: "submitted a fuel request" },
  approved: { icon: "circle-check", tone: "green", verb: "approved a fuel request" },
  rejected: { icon: "x", tone: "red", verb: "rejected a fuel request" },
  completed: { icon: "receipt", tone: "teal", verb: "completed fueling" },
  other: { icon: "circle-dot", tone: "neutral", verb: "" },
};
const STATE_WORDS: Record<string, string> = {
  new: "New", submitted: "Pending", approved: "Awaiting Refueling", rejected: "Rejected",
  refueling_done: "Refueling Done", completed: "Completed",
};
const prettyTransition = (message: string) =>
  message.split("→").map((part) => STATE_WORDS[part.trim()] ?? part.trim()).join(" → ");
const reference = (id: string) => (id ? "FT-" + id.replace(/-/g, "").slice(0, 12).toUpperCase() : "");

function EventRow({ event: e, model }: { event: FuelTrackActivityEvent; model: FuelTrackActivityModel }) {
  const expanded = model.expandedId === e.id;
  const search = [e.actor, e.title, e.message, e.requestId, e.eventType].join(" ").toLocaleLowerCase();
  const hidden = !!model.query && !search.includes(model.query);
  // "refuel" is the Refueling Done step; the model files it under "other".
  const refuel = e.type === "other" && /(^|_)refuel$/.test(e.eventType);
  const meta = refuel ? { icon: "fuel" as FuelTrackIconName, tone: "blue" as Tone, verb: "marked Refueling Done" } : TYPE_META[e.type] ?? TYPE_META.other;
  const verb = meta.verb || e.title;
  const tag = refuel ? "refueled" : e.type === "other" ? e.eventType.replace(/^request_/, "") : e.type;
  return (
    <li className={cn("ft3-activity-entry ftx-event", "is-" + meta.tone)} data-search-text={search} hidden={hidden}>
      <span className="ftx-event-marker" aria-hidden="true"><FuelTrackIcon name={meta.icon} /></span>
      <div className="ftx-event-body">
        <button type="button" className="ftx-event-row" data-action="ft3-activity-expand" data-id={e.id}
          aria-expanded={expanded} aria-label={(expanded ? "Hide" : "Show") + " details for " + e.actor + " " + verb}>
          <span className="ftx-event-copy">
            <span className="ftx-event-who">
              <FuelTrackAvatar name={e.actor} userId={e.actorId ?? null} size="sm" />
              <strong>{e.actor}</strong>
              <span className={cn("ftx-pill", "is-" + meta.tone)}>{tag}</span>
            </span>
            <span className="ftx-event-what">{verb}{e.requestId ? <> · <b>{reference(e.requestId)}</b></> : null}</span>
            {e.message ? <small>{prettyTransition(e.message)}</small> : null}
          </span>
          <span className="ftx-event-when">
            <time dateTime={e.at} title={formatDateTime(e.at)}>{timeAgo(e.at)}</time>
            <FuelTrackIcon name={expanded ? "chevron-down" : "chevron-right"} />
          </span>
        </button>
        {expanded ? (
          <dl className="ftx-facts ftx-event-detail">
            <div><dt>Actor</dt><dd>{e.actor}</dd></div>
            <div><dt>Event type</dt><dd>{e.eventType}</dd></div>
            <div><dt>Change</dt><dd>{e.message ? prettyTransition(e.message) : "—"}</dd></div>
            <div><dt>Request</dt><dd>{reference(e.requestId) || "—"}</dd></div>
            <div><dt>Recorded</dt><dd>{formatDateTime(e.at)}</dd></div>
          </dl>
        ) : null}
      </div>
    </li>
  );
}

function Group({ title, events, model }: { title: string; events: FuelTrackActivityEvent[]; model: FuelTrackActivityModel }) {
  if (!events.length) return null;
  return (
    <section className="ft3-activity-group ftx-group" data-ft3-activity-group="">
      <header><span className="ftx-label">{title}</span><span className="ftx-muted">{events.length}</span></header>
      <ol>{events.map((e) => <EventRow key={e.id} event={e} model={model} />)}</ol>
    </section>
  );
}

function Filter({ type, label, count, active, tone }: { type: string; label: string; count: string | number; active: string | undefined; tone?: Tone }) {
  return (
    <button type="button" data-action="ft3-activity-filter" data-type={type} aria-pressed={active === type}
      className={cn("ftx-chip", tone && "is-" + tone, active === type && "is-active")}>
      {tone ? <i aria-hidden="true" /> : null}{label} <b>{count}</b>
    </button>
  );
}

export function FuelTrackActivity({ model, busy, error }: Props) {
  const disabled = !model || busy, rows = model?.searchGroups;
  const pulse: { key: keyof FuelTrackActivityModel["daily"]; label: string; icon: FuelTrackIconName; tone: Tone }[] = [
    { key: "submitted", label: "Submitted", icon: "send", tone: "blue" },
    { key: "approved", label: "Approved", icon: "circle-check", tone: "green" },
    { key: "rejected", label: "Rejected", icon: "x", tone: "red" },
    { key: "completed", label: "Completed", icon: "receipt", tone: "teal" },
  ];
  return (
    <div className="ftx-page ftx-page-activity">
      <PageHead
        icon="history"
        title="Activity"
        meta={[<MetaCount key="e" value={model ? countFormat.format(model.events.length) : "—"} label="events tracked" />]}
        actions={
          <>
            <Button variant="outline" size="sm" type="button" data-action="ft3-activity-export" disabled={disabled}
              title="Export matching events from the loaded page"><FuelTrackIcon name="download" /> Audit Export</Button>
            <Button variant="outline" size="sm" type="button" data-action="ft3-activity-refresh" disabled={busy} aria-label="Refresh activity">
              <FuelTrackIcon name="refresh-cw" /> Refresh</Button>
          </>
        }
      />
      {busy ? <p className="ftx-banner" role="status">Loading authorized activity…</p> : null}
      {error ? <p className="ftx-banner is-red" role="alert">{error}</p> : null}

      <section className="ftx-pulse" aria-label="Today's pulse">
        <span className="ftx-label"><FuelTrackIcon name="trending-up" /> Today’s pulse</span>
        <div>
          {pulse.map((item) => (
            <div key={item.key} className={"ftx-pulse-cell is-" + item.tone}>
              <small><FuelTrackIcon name={item.icon} /> {item.label}</small>
              <strong>{model ? model.daily[item.key] : "—"}</strong>
            </div>
          ))}
        </div>
      </section>

      <label className="ftx-search" htmlFor="ft3-activity-search">
        <FuelTrackIcon name="search" />
        <Input id="ft3-activity-search" type="search" placeholder="Search by name, vehicle, or detail…" maxLength={120}
          defaultValue={model?.query ?? ""} disabled={!model} aria-label="Search activity" />
      </label>

      <div className="ftx-chips" role="group" aria-label="Activity type filters">
        <Filter type="all" label="All" count={model ? model.counts.all : "—"} active={model?.type} />
        <Filter type="submitted" label="Submitted" count={model ? model.counts.submitted : "—"} active={model?.type} tone="blue" />
        <Filter type="approved" label="Approved" count={model ? model.counts.approved : "—"} active={model?.type} tone="green" />
        <Filter type="rejected" label="Rejected" count={model ? model.counts.rejected : "—"} active={model?.type} tone="red" />
        <Filter type="completed" label="Completed" count={model ? model.counts.completed : "—"} active={model?.type} tone="teal" />
      </div>

      <div className="ftx-timeline">
        {model && rows ? (
          <>
            <Group title="Today" events={rows.today} model={model} />
            <Group title="This week" events={rows.week} model={model} />
            <Group title="Earlier" events={rows.earlier} model={model} />
            <div className="ftx-empty" data-ft3-activity-empty="" role="status" hidden={model.visible.length > 0}>
              <span aria-hidden="true"><FuelTrackIcon name="filter" /></span>
              <strong>No activities</strong>
              <p>No matching activities found for this filter.</p>
            </div>
          </>
        ) : (
          <div className="ftx-empty" role="status">
            <span aria-hidden="true"><FuelTrackIcon name="shield-check" /></span>
            <strong>Activity unavailable</strong>
            <p>A signed FuelTrack Admin session is required to load the activity stream. Nothing is inferred from Board items.</p>
          </div>
        )}
      </div>
    </div>
  );
}
