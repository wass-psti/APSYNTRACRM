import { useEffect, useRef, useState } from "react";
import { NativeSelect } from "../../../react/ui/Input";
import { Button } from "./ui/Button";
import {
  configureRecipients,
  display,
  eligible,
  type Round,
  type Edit,
} from "./selection";

export function AwardConfiguration({
  data,
  save,
  close,
}: {
  data: Round;
  save: (edit: Edit, revision: string) => Promise<boolean>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [revision] = useState(data.revision);
  const [recipients, setRecipients] = useState(() =>
    data.prizes.map((p) => p.recipientId ?? ""),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pool = eligible(data);
  const stale = data.revision !== revision;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || stale) return;
    setError("");
    try {
      configureRecipients(structuredClone(data), recipients);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the recipients.");
      return;
    }
    setSaving(true);
    if (await save((r) => configureRecipients(r, recipients), revision))
      close();
    else {
      setSaving(false);
      setError(
        "Configuration could not be saved. Review the latest round and retry.",
      );
    }
  }
  return (
    <dialog
      className="award-config"
      ref={dialog}
      aria-labelledby="award-config-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) close();
      }}
    >
      <h2 id="award-config-title">Award configuration</h2>
      <p>
        Select a designated recipient from the eligible participant list, or
        leave a prize as a random draw. Designated awards are identified on
        stage before, during and after the reveal.
      </p>
      {!data.repeat && (
        <small>
          A recipient may win only once. Random draws still include all eligible
          entries; if a designated recipient wins earlier, review the later
          award.
        </small>
      )}
      <form onSubmit={submit}>
        <div className="award-config-list">
          {data.prizes.map((prize, index) => {
            const completed = index < data.history.length;
            const selected = recipients[index] ?? "";
            const unavailable =
              selected && !pool.some((p) => p.id === selected);
            return (
              <article key={prize.id ?? index} className="award-config-prize">
                <label>
                  <b>
                    {index + 1}. {prize.title}
                  </b>
                  {completed ? (
                    <small>
                      Completed ·{" "}
                      {data.history[index].method === "designated"
                        ? "Designated award"
                        : "Random draw"}
                    </small>
                  ) : (
                    <NativeSelect
                      aria-label={"Recipient for " + prize.title}
                      value={selected}
                      disabled={stale || saving}
                      onChange={(event) => {
                        const value = event.target.value;
                        setRecipients((old) =>
                          old.map((id, i) => (i === index ? value : id)),
                        );
                      }}
                    >
                      <option value="">Random draw</option>
                      {unavailable && (
                        <option value={selected}>
                          Recipient unavailable — review
                        </option>
                      )}
                      {pool.map((person) => (
                        <option key={person.id} value={person.id}>
                          {display(person)}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </label>
              </article>
            );
          })}
          {!data.prizes.length && <p>No prizes configured.</p>}
        </div>
        {(stale || error) && (
          <p role="alert">
            {stale
              ? "Round changed. Close and review the latest settings."
              : error}
          </p>
        )}
        <div className="row award-config-actions">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={close}
          >
            Close
          </Button>
          <Button
            type="submit"
            disabled={
              saving || stale || data.history.length === data.prizes.length
            }
          >
            Save configuration
          </Button>
        </div>
      </form>
    </dialog>
  );
}
