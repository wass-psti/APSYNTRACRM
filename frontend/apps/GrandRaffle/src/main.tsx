import { useEffect, useState, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Gift,
  MonitorUp,
  Users,
  Trophy,
  History as Clock,
  RotateCcw,
  Play,
} from "lucide-react";
import { Button } from "./ui/Button";
import {
  type Round,
  type Edit,
  type Mode,
  draw,
  eligible,
  reset,
  prizeMethod,
  recipientIssue,
} from "./selection";
import { transact } from "./storage";
import { Stage } from "./Stage";
import { Participants } from "./Participants";
import { Prizes } from "./Prizes";
import { AwardConfiguration } from "./AwardConfiguration";
import { History, Export } from "./History";
import "./style.css";
import "../../../react/ui/standalone-controls.css";
const query = new URLSearchParams(location.search);
const projector = query.has("stage");
const mode: Mode = query.get("mode") === "Live" ? "Live" : "Rehearsal";
document.title =
  mode + " · " + (projector ? "Stage" : "Control room") + " · Grand Raffle";
function App() {
  const [data, setData] = useState<Round>(),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("Participants");
  const [awardConfig, setAwardConfig] = useState(false);
  const [confirm, setConfirm] = useState<{
    reset: boolean;
    revision: string;
  }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const saving = useRef(false);
  const [now, setNow] = useState(Date.now);
  const pool = useMemo(() => (data ? eligible(data) : []), [data]);
  const end = data?.history.at(-1)?.end ?? 0;
  const spin = end > now;
  useEffect(() => {
    if (!spin) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(1, end - Date.now() + 5),
    );
    return () => clearTimeout(timer);
  }, [end, spin, now]);
  useEffect(() => {
    let active = true;
    async function sync() {
      try {
        const result = await transact(mode);
        if (active) {
          setData((old) =>
            old?.revision === result.data.revision ? old : result.data,
          );
          setNow(Date.now());
        }
      } catch {
        setError(
          "Cannot read event storage. Check browser permissions and reload.",
        );
        setData(undefined);
      }
    }
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("grand-raffle-" + mode);
      channel.current.onmessage = sync;
    }
    sync();
    const interval = setInterval(sync, channel.current ? 5000 : 750);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      channel.current?.close();
      clearInterval(interval);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useEffect(() => {
    if (confirm) dialog.current?.showModal();
  }, [confirm]);
  async function save(
    edit: Edit,
    revision = data!.revision,
    afterSave?: (round: Round) => void,
  ) {
    if (saving.current || projector) return false;
    saving.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await transact(mode, { revision, edit });
      setData(result.data);
      setNow(Date.now());
      setMessage(result.message);
      channel.current?.postMessage("refresh");
      afterSave?.(result.data);
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Save failed. Check browser storage.",
      );
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  if (!data) return <p role="alert">{error || "Opening event storage…"}</p>;
  const list = spin ? data.history.slice(0, -1) : data.history;
  const next = data.prizes[list.length];
  const designated = prizeMethod(next) === "designated";
  const issue = !spin ? recipientIssue(data) : undefined;
  function prepareDraw() {
    if (!data || busy || spin || issue || !next || !pool.length) return;
    if (designated && list.length > 0 && !data.cued) {
      // Prepare and publish the next award when Reveal is pressed. The usual
      // confirmation displays only after the new stage state is durable.
      void save(
        (round) => {
          round.cued = true;
        },
        data.revision,
        (round) => setConfirm({ reset: false, revision: round.revision }),
      );
      return;
    }
    setConfirm({ reset: false, revision: data.revision });
  }
  const file = mode + "-round-" + data.round;
  const stage = <Stage {...{ data, pool, mode, spin, projector }} />;
  if (projector) return stage;
  const stats = [
    ["Registered", data.people.length],
    ["Eligible", spin ? data.history.at(-1)!.pool.length : pool.length],
    ["Excluded", data.people.filter((p) => p.excluded).length],
    ["Winners", new Set(list.map((d) => d.winner.id)).size],
  ];
  return (
    <>
      <nav>
        <div className="brand">
          <button
            type="button"
            className="award-config-button"
            aria-label="Award configuration"
            title="Award configuration"
            disabled={busy || spin}
            onClick={() => setAwardConfig(true)}
          >
            <span aria-hidden="true" />
          </button>
          <Gift /> Grand Raffle <small>Control room</small>
        </div>
        <div className="modes">
          {["Rehearsal", "Live"].map((x) => (
            <a
              key={x}
              aria-current={mode === x ? "page" : undefined}
              href={"?mode=" + x}
            >
              {x}
            </a>
          ))}
        </div>
        <Button asChild>
          <a target="_blank" rel="noopener" href={"?stage&mode=" + mode}>
            <MonitorUp />
            Open projector
          </a>
        </Button>
      </nav>
      <main>
        <div>
          {stage}
          <div className="panel actions">
            {list.length > 0 && !data.cued && next && !spin && !designated && (
              <Button
                onClick={() =>
                  save((r) => {
                    r.cued = true;
                  })
                }
              >
                Show {next.title} on stage
              </Button>
            )}
            <Button
              className="primary"
              disabled={busy || spin || !pool.length || !next || !!issue}
              onClick={prepareDraw}
            >
              <Play />
              {spin
                ? "Drawing…"
                : next
                  ? (designated ? "Reveal " : "Draw ") + next.title
                  : data.prizes.length
                    ? "Round complete"
                    : "No prizes configured"}
            </Button>
            {issue && <p role="alert">{issue}</p>}
            <small>
              {mode} · Round {data.round} ·{" "}
              {data.repeat ? "Repeats allowed" : "One win per entrant"}
            </small>
          </div>
        </div>
        <div className="panel">
          <div className="stats">
            {stats.map(([name, n]) => (
              <div key={name}>
                <b>{n}</b>
                {name}
              </div>
            ))}
          </div>
          <div className="tabs">
            {[Users, Trophy, Clock].map((Icon, i) => {
              const label = ["Participants", "Prizes", "History"][i];
              return (
                <button
                  key={label}
                  aria-pressed={tab === label}
                  onClick={() => {
                    setTab(label);
                    setMessage("");
                  }}
                >
                  <Icon />
                  {label}
                </button>
              );
            })}
          </div>
          {error && <p role="alert">{error}</p>}
          <div role="status">{message}</div>
          <fieldset disabled={busy || spin}>
            {tab === "Participants" ? (
              <Participants {...{ data, save }} />
            ) : tab === "Prizes" ? (
              <Prizes {...{ data, save }} />
            ) : (
              <History {...{ list, file }} />
            )}
          </fieldset>
          <div className="bottom">
            <Button
              variant="destructive"
              disabled={busy || spin || !list.length}
              onClick={() =>
                setConfirm({ reset: true, revision: data.revision })
              }
            >
              <RotateCcw />
              Reset Draws &amp; Keep Participants
            </Button>
            <p>
              Saved in this browser profile across refreshes. Other devices and
              addresses have separate data. Clearing site storage removes all
              entries and results.
            </p>
          </div>
        </div>
      </main>
      {awardConfig && (
        <AwardConfiguration
          data={data}
          save={save}
          close={() => setAwardConfig(false)}
        />
      )}
      {confirm && (
        <dialog ref={dialog} onCancel={() => setConfirm(undefined)}>
          <div className="eyebrow">
            {mode} · Round {data.round}
          </div>
          {confirm.reset ? (
            <>
              <h2>Reset Draws &amp; Keep Participants</h2>
              <p>
                This permanently clears the winners and draw history for this
                round. Participants, eligibility settings, prize descriptions,
                and draw order will stay.
              </p>
              <Export {...{ list, file }} />
            </>
          ) : (
            <>
              <h2>
                {designated ? "Reveal" : "Draw"} {next?.title}?
              </h2>
              <p>{next?.description}</p>
              {designated && (
                <p>
                  This is a designated award. The stage identifies it as an
                  award reveal, not a random draw.
                </p>
              )}
              <p>
                {pool.length} eligible entries ·{" "}
                {data.repeat ? "Repeat winners allowed" : "No repeats"}. The
                result locks immediately.
              </p>
            </>
          )}
          {confirm.revision !== data.revision && (
            <p role="alert">Round changed. Close and review.</p>
          )}
          <div className="row">
            <Button variant="outline" onClick={() => setConfirm(undefined)}>
              Cancel
            </Button>
            <Button
              disabled={
                busy ||
                spin ||
                confirm.revision !== data.revision ||
                (!confirm.reset && !!issue)
              }
              onClick={() => {
                setConfirm(undefined);
                save(confirm.reset ? reset : draw, confirm.revision);
              }}
            >
              {confirm.reset ? "Confirm reset" : "Confirm draw"}
            </Button>
          </div>
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
