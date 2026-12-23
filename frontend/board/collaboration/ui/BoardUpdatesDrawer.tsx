import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Maximize2, Minimize2, MessageCircle, Send, X } from "lucide-react";

export type UpdateEntry = { id: string; body: string; createdAt: string; authorId: string };
export type UpdateSnapshot = {
  status: "VERIFIED_READ" | "LOCKED";
  updates: UpdateEntry[];
  canPost: boolean;
  hasMore?: boolean;
  totalCount?: string;
  paged?: boolean;
};

export type BoardUpdatesProps = {
  title: string;
  details: { label: string; value: string }[];
  notes: string;
  authorNames: Record<string, string>;
  actorId: string;
  load: () => Promise<UpdateSnapshot>;
  loadMore: (before: UpdateEntry) => Promise<UpdateSnapshot>;
  post: (body: string) => Promise<UpdateEntry>;
  current: () => boolean;
  canEdit: () => boolean;
  onCount: (count: string) => void;
  close: () => void;
  expand: (expanded: boolean) => void;
};

const dateTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila"
});

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
}

function countLabel(snapshot: UpdateSnapshot) {
  return snapshot.totalCount ?? (snapshot.paged ? "…" : String(snapshot.updates.length) + (snapshot.hasMore ? "+" : ""));
}

export function BoardUpdatesDrawer(props: BoardUpdatesProps) {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot | null>(null);
  const [readError, setReadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [tab, setTab] = useState<"updates" | "details">("updates");
  const [expanded, setExpanded] = useState(false);
  const inFlight = useRef(false);
  const historyInFlight = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const draftLength = Array.from(draft).length;
  const verified = snapshot?.status === "VERIFIED_READ";
  const canPost = verified && snapshot.canPost && props.canEdit();

  useEffect(() => {
    if (!props.current()) return;
    closeButton.current?.focus({ preventScroll: true });
  }, [props]);
  useEffect(() => {
    let alive = true;
    setReadError(false);
    setHistoryError(false);
    setSnapshot(null);
    void props.load().then(result => {
      if (!alive || !props.current()) return;
      setSnapshot(result);
      if (result.status === "VERIFIED_READ") props.onCount(countLabel(result));
    }).catch(() => {
      if (alive && props.current()) setReadError(true);
    });
    return () => { alive = false; };
  }, [attempt, props]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!canPost || !props.current() || inFlight.current || historyInFlight.current || uncertain ||
        !draft.trim() || draftLength > 5000) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback("Posting update…");
    try {
      const receipt = await props.post(draft);
      if (!props.current()) return;
      if (receipt.authorId !== props.actorId) throw new Error("Unexpected update author");
      const entries = [receipt, ...snapshot.updates.filter(entry => entry.id !== receipt.id)];
      const next: UpdateSnapshot = {
        ...snapshot, updates: entries, totalCount: undefined
      };
      setSnapshot(next);
      setDraft("");
      setFeedback("Update posted.");
      // A write receipt proves the new update, not the total under concurrency.
      // Refresh the count from a signed read, without discarding loaded history.
      if (snapshot.paged) {
        props.onCount("");
        try {
          const fresh = await props.load();
          if (!props.current()) return;
          if (fresh.status === "VERIFIED_READ" && fresh.totalCount !== undefined) {
            setSnapshot(current => current ? { ...current, totalCount: fresh.totalCount, canPost: fresh.canPost } : current);
            props.onCount(fresh.totalCount);
          }
        } catch {
          if (props.current()) setFeedback("Update posted. The total could not be refreshed.");
        }
      } else {
        props.onCount(countLabel(next));
      }
    } catch {
      if (props.current()) {
        setUncertain(true);
        setFeedback("Update not confirmed. Your draft is still here. Reopen this item and review the signed updates before trying again.");
      }
    } finally {
      inFlight.current = false;
      if (props.current()) setBusy(false);
    }
  }

  async function loadEarlier() {
    if (!snapshot?.paged || !snapshot.hasMore || !snapshot.updates.length ||
        !props.current() || historyInFlight.current || inFlight.current) return;
    historyInFlight.current = true;
    setHistoryBusy(true);
    setHistoryError(false);
    try {
      const page = await props.loadMore(snapshot.updates[snapshot.updates.length - 1]);
      if (!props.current()) return;
      if (page.status !== "VERIFIED_READ" || !page.paged) throw new Error("History unavailable");
      const seen = new Set(snapshot.updates.map(entry => entry.id));
      if (page.updates.some(entry => seen.has(entry.id))) throw new Error("Overlapping history page");
      const next = { ...page, updates: [...snapshot.updates, ...page.updates] };
      setSnapshot(next);
      props.onCount(countLabel(next));
    } catch {
      if (props.current()) setHistoryError(true);
    } finally {
      historyInFlight.current = false;
      if (props.current()) setHistoryBusy(false);
    }
  }

  return <>
    <header className="bu-header">
      <button ref={closeButton} type="button" className="bu-icon" aria-label="Close item updates" onClick={props.close}><X size={20} aria-hidden="true" /></button>
      <h2 id="board-updates-title">{props.title}</h2>
      <button type="button" className="bu-icon bu-expand" aria-label={expanded ? "Restore side panel" : "Expand updates"} aria-pressed={expanded} onClick={() => {
        props.expand(!expanded); setExpanded(!expanded);
      }}>{expanded ? <Minimize2 size={19} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>
    </header>
    <nav className="bu-tabs" aria-label="Item views">
      <button type="button" aria-pressed={tab === "updates"} onClick={() => setTab("updates")}><MessageCircle size={17} aria-hidden="true" /> Updates{verified && <span className="bu-tab-count">{countLabel(snapshot)}</span>}</button>
      <button type="button" aria-pressed={tab === "details"} onClick={() => setTab("details")}><ArrowUpRight size={17} aria-hidden="true" /> Item details</button>
    </nav>
    <div className="bu-scroll" data-board-updates-scroll>
      <section aria-label="Item details" hidden={tab !== "details"}>
        <dl className="bu-details">{props.details.map(detail => <div key={detail.label}><dt>{detail.label}</dt><dd>{detail.value}</dd></div>)}</dl>
        {props.notes && <div className="bu-notes"><h3>Notes</h3><p>{props.notes}</p></div>}
      </section>
      <section aria-label="Item updates" hidden={tab !== "updates"}>
        {readError ? <div className="bu-state" role="status"><h3>Updates could not be loaded</h3><p>Check the connection and retry.</p><button className="bu-secondary" type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>
          : !snapshot ? <div className="bu-state" role="status" aria-live="polite"><span className="bu-skeleton" aria-hidden="true"/><p>Loading signed updates…</p></div>
          : !verified ? <div className="bu-state"><h3>Updates unavailable</h3><p>Signed updates are not available for this item.</p></div>
          : <>
            {canPost ? <form className="bu-composer" onSubmit={submit} aria-label="New update">
              <label htmlFor="board-update-body" className="bu-sr">Write an update</label>
              <textarea id="board-update-body" name="body" value={draft} placeholder="Write an update…" readOnly={busy || uncertain} onChange={event => setDraft(event.target.value)} maxLength={10000}/>
              <div className="bu-composer-footer">
                <span className="bu-counter" role={draftLength > 5000 ? "alert" : undefined}>{draftLength.toLocaleString("en-PH")} / 5,000{draftLength > 5000 ? " — reduce to 5,000 characters" : ""}</span>
                <button className="bu-primary" type="submit" disabled={busy || historyBusy || uncertain || !draft.trim() || draftLength > 5000}><Send size={16} aria-hidden="true"/> {busy ? "Posting…" : "Post update"}</button>
              </div>
              {feedback && <p className="bu-feedback" role="status" aria-live="polite">{feedback}</p>}
            </form> : <p className="bu-view-only">You can view updates in this board.</p>}
            {snapshot.hasMore && !snapshot.paged && <p className="bu-window">Showing the latest 50 updates. Earlier history is not available yet.</p>}
            {snapshot.updates.length === 0 ? <div className="bu-state bu-empty"><div className="bu-empty-icon"><MessageCircle size={34} aria-hidden="true"/></div><h3>No updates yet</h3><p>{canPost ? "Share progress or leave a note for your team." : "No updates have been posted on this item."}</p></div> :
              <ol className="bu-feed">{snapshot.updates.map(entry => {
                const name = props.authorNames[entry.authorId] || (entry.authorId === props.actorId ? "You" : "Board member");
                const when = new Date(entry.createdAt);
                return <li className="bu-card" key={entry.id}>
                  <div className="bu-card-header"><span className="bu-avatar" aria-hidden="true">{initials(name)}</span><div><strong>{name}</strong><time dateTime={entry.createdAt} title={dateTime.format(when)}>{dateTime.format(when)}</time></div></div>
                  <p className="bu-body">{entry.body}</p>
                </li>;
              })}</ol>}
            {snapshot.paged && snapshot.hasMore && <div className="bu-state">
              <button className="bu-secondary" type="button" disabled={historyBusy || busy} onClick={loadEarlier}>{historyBusy ? "Loading earlier updates…" : historyError ? "Retry earlier updates" : "Load earlier updates"}</button>
              {historyError && <p role="status">Earlier updates could not be loaded. Your current history and draft are unchanged.</p>}
            </div>}
          </>}
      </section>
    </div>
  </>;
}
