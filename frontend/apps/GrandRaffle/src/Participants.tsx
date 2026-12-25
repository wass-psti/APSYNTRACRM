import { Input, NativeSelect, Textarea } from "../../../react/ui/Input";
import { useMemo, useState } from "react";
import {
  Plus,
  Upload,
  Download,
  Pencil,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Shuffle,
} from "lucide-react";
import { Button } from "./ui/Button";
import { addRows, download, parse, pasteRows } from "./csv";
import {
  display,
  key,
  normalize,
  eligible,
  protectedParticipantIds,
  removeParticipants,
  type Entry,
} from "./selection";
import type { Editor } from "./Prizes";
import { randomizeRoster } from "./roster-order";
export function Participants({ data, save }: Editor) {
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("All"),
    [edit, setEdit] = useState<Entry>(),
    [paste, setPaste] = useState(""),
    [separateTickets, setSeparateTickets] = useState(false),
    [error, setError] = useState(""),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<Set<string>>(() => new Set()),
    [importing, setImporting] = useState(false);
  const pageSize = 50;
  const winners = useMemo(
    () => new Set(data.history.map((d) => d.winner.id)),
    [data.history],
  );
  const pool = useMemo(() => new Set(eligible(data).map((p) => p.id)), [data]);
  const labels = useMemo(
    () => data.people.map((p) => normalize(display(p))),
    [data.people],
  );
  const query = normalize(search);
  const shown = useMemo(
    () =>
      data.people.filter(
        (p, index) =>
          labels[index].includes(query) &&
          (filter === "All" ||
            (filter === "Eligible"
              ? pool.has(p.id)
              : filter === "Excluded"
                ? p.excluded
                : winners.has(p.id))),
      ),
    [data.people, labels, query, filter, pool, winners],
  );
  const protectedIds = useMemo(
    () => protectedParticipantIds(data),
    [data.history, data.prizes],
  );
  const removable = useMemo(
    () => shown.filter((p) => !protectedIds.has(p.id)).map((p) => p.id),
    [shown, protectedIds],
  );
  const selectedIds = useMemo(
    () => removable.filter((id) => selected.has(id)),
    [removable, selected],
  );
  const selectedCount = selectedIds.length;
  const allSelected =
    removable.length > 0 && selectedCount === removable.length;
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize));
  const activePage = Math.min(page, pageCount - 1);
  const pageRows = shown.slice(
    activePage * pageSize,
    (activePage + 1) * pageSize,
  );

  function changeQuery(value: string) {
    setSearch(value);
    setPage(0);
    setSelected(new Set());
  }
  function changeFilter(value: string) {
    setFilter(value);
    setPage(0);
    setSelected(new Set());
  }
  function toggle(id: string) {
    setSelected((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function removeSelected() {
    if (!selectedCount) return;
    if (
      !confirm(
        "Remove " +
          selectedCount +
          " selected participant" +
          (selectedCount === 1 ? "" : "s") +
          "? This does not change draw history or prize assignments.",
      )
    )
      return;
    if (await save(removeParticipants(selectedIds))) {
      setSelected(new Set());
      if (edit && selected.has(edit.id)) setEdit(undefined);
    }
  }

  async function upload(file: File) {
    if (importing) return;
    setImporting(true);
    setError("");
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      await save(addRows(parse(text)));
    } catch {
      setError("Check UTF-8, CSV quotes and columns.");
    } finally {
      setImporting(false);
    }
  }
  return (
    <>
      <h2>Participants</h2>
      <form
        className="row"
        key={edit?.id || "new"}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            values = new FormData(form);
          const name = String(values.get("name")).trim(),
            ticket = String(values.get("ticket")).trim();
          const ok = await save(
            edit
              ? (r) => {
                  if (r.history.some((d) => d.winner.id === edit.id))
                    throw Error("Winner locked until reset.");
                  const next = { ...edit, name, ticket };
                  if (
                    !normalize(name) ||
                    r.people.some(
                      (p) => p.id !== edit.id && key(p) === key(next),
                    )
                  )
                    throw Error("Enter a unique name or ticket.");
                  const person = r.people.find((p) => p.id === edit.id);
                  if (!person) throw Error("Entry removed.");
                  Object.assign(person, { name, ticket });
                  return "Entry updated";
                }
              : addRows([[name, ticket]]),
          );
          if (ok) {
            form.reset();
            setEdit(undefined);
          }
        }}
      >
        <Input
          name="name"
          aria-label="Full name"
          placeholder="Full name"
          defaultValue={edit?.name}
          required
        />
        <Input
          name="ticket"
          aria-label="Ticket"
          placeholder="Ticket or label"
          defaultValue={edit?.ticket}
        />
        <Button>
          {edit ? (
            "Update"
          ) : (
            <>
              <Plus />
              Add
            </>
          )}
        </Button>
        {edit && (
          <Button type="button" onClick={() => setEdit(undefined)}>
            Cancel
          </Button>
        )}
      </form>
      <details>
        <summary>Paste names or import CSV</summary>
        <Textarea
          rows={4}
          placeholder="One name per line"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        <label className="row roster-selection">
          <Input
            type="checkbox"
            checked={separateTickets}
            onChange={(event) => setSeparateTickets(event.target.checked)}
          />
          Keep repeated names as separate tickets
        </label>
        <small>
          Optional: each repeated name gets a distinct ticket and remains a
          separate entry. Reimporting the same list skips duplicates.
        </small>
        <div className="row">
          <Button
            disabled={!paste.trim() || importing}
            onClick={async () => {
              if (await save(addRows(pasteRows(paste, separateTickets))))
                setPaste("");
            }}
          >
            Add names
          </Button>
          <Button
            disabled={importing}
            onClick={() =>
              document.querySelector<HTMLInputElement>("#file")?.click()
            }
          >
            <Upload />
            {importing ? "Importing…" : "Import CSV"}
          </Button>
          <Input
            hidden
            id="file"
            type="file"
            accept=".csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload(file);
              e.target.value = "";
            }}
          />
        </div>
        <small>
          UTF-8 columns — Name, Ticket, Excluded (yes/no). Only Name is
          required. Paste a list or import a large roster in one batch.
        </small>
        {error && <p role="alert">{error}</p>}
      </details>
      <div className="row">
        <Search />
        <Input
          type="search"
          aria-label="Search entries"
          placeholder="Search entries"
          value={search}
          onChange={(e) => changeQuery(e.target.value)}
        />
        <NativeSelect
          aria-label="Filter entries"
          value={filter}
          onChange={(e) => changeFilter(e.target.value)}
        >
          {["All", "Eligible", "Excluded", "Winners"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </NativeSelect>
        <Button
          variant="outline"
          title="Shuffle all entries, including entries outside the current filter"
          disabled={data.people.length < 2 || importing}
          onClick={async () => {
            if (await save(randomizeRoster)) {
              setPage(0);
              setSelected(new Set());
            }
          }}
        >
          <Shuffle />
          Randomize
        </Button>
        <Button
          className="raffle-roster-export"
          aria-label="Export roster"
          title="Export roster"
          size="icon"
          onClick={() =>
            download("roster", [
              ["Name", "Ticket", "Excluded"],
              ...data.people.map((p) => [p.name, p.ticket, String(p.excluded)]),
            ])
          }
        >
          <Download />
        </Button>
      </div>
      <small>{shown.length} matching entries</small>
      <div className="row roster-bulk-actions">
        <label className="roster-selection">
          <Input
            type="checkbox"
            aria-label="Select all matching removable entries"
            checked={allSelected}
            ref={(input) => {
              if (input)
                input.indeterminate = selectedCount > 0 && !allSelected;
            }}
            disabled={!removable.length}
            onChange={() =>
              setSelected(allSelected ? new Set() : new Set(removable))
            }
          />
          Select all matching
        </label>
        <small aria-live="polite">{selectedCount} selected</small>
        <Button
          variant="outline"
          size="sm"
          disabled={!selectedCount}
          onClick={() => setSelected(new Set())}
        >
          Clear
        </Button>
        <Button
          variant="destructive"
          disabled={!selectedCount}
          onClick={removeSelected}
        >
          <Trash2 />
          Delete selected
        </Button>
      </div>
      {protectedIds.size > 0 && (
        <small>
          Completed winners and pending designated recipients are kept.
        </small>
      )}
      {pageRows.map((p) => (
        <article className="row roster-entry" key={p.id}>
          <Input
            type="checkbox"
            aria-label={"Select " + display(p)}
            checked={selected.has(p.id) && !protectedIds.has(p.id)}
            disabled={protectedIds.has(p.id)}
            onChange={() => toggle(p.id)}
          />
          <div style={{ flex: 1 }}>
            <b>{display(p)}</b>
            <br />
            <small>
              {pool.has(p.id)
                ? "Eligible"
                : p.excluded
                  ? "Excluded"
                  : "Ineligible"}
              {winners.has(p.id) && " · Winner"}
              {!winners.has(p.id) &&
                protectedIds.has(p.id) &&
                " · Designated recipient"}
            </small>
          </div>
          <label>
            <Input
              type="checkbox"
              checked={p.excluded}
              onChange={() =>
                save((r) => {
                  r.people.find((q) => q.id === p.id)!.excluded = !p.excluded;
                })
              }
            />
            Exclude
          </label>
          <Button
            size="icon"
            aria-label={"Edit " + display(p)}
            disabled={winners.has(p.id)}
            onClick={() => setEdit(p)}
          >
            <Pencil />
          </Button>
          <Button
            size="icon"
            aria-label={"Remove " + display(p)}
            disabled={protectedIds.has(p.id)}
            onClick={async () => {
              if (
                confirm("Remove " + display(p) + "?") &&
                (await save(removeParticipants([p.id])))
              ) {
                setSelected((old) => {
                  const next = new Set(old);
                  next.delete(p.id);
                  return next;
                });
                if (edit?.id === p.id) setEdit(undefined);
              }
            }}
          >
            <Trash2 />
          </Button>
        </article>
      ))}
      {pageCount > 1 && (
        <div className="row roster-pagination" aria-label="Roster pages">
          <Button
            variant="outline"
            size="sm"
            disabled={activePage === 0}
            onClick={() => setPage(activePage - 1)}
          >
            <ChevronLeft /> Previous
          </Button>
          <small>
            Page {activePage + 1} of {pageCount}
          </small>
          <Button
            variant="outline"
            size="sm"
            disabled={activePage + 1 === pageCount}
            onClick={() => setPage(activePage + 1)}
          >
            Next <ChevronRight />
          </Button>
        </div>
      )}
    </>
  );
}
