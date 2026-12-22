import { Input, NativeSelect, Textarea } from "../../../react/ui/Input";
import { useMemo, useState } from "react";
import { Plus, Upload, Download, Pencil, Trash2, Search } from "lucide-react";
import { Button } from "./ui/Button";
import { addRows, download, parse } from "./csv";
import { display, key, normalize, eligible, type Entry } from "./selection";
import type { Editor } from "./Prizes";
export function Participants({ data, save }: Editor) {
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("All"),
    [edit, setEdit] = useState<Entry>(),
    [paste, setPaste] = useState(""),
    [error, setError] = useState(""),
    [limit, setLimit] = useState(50);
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
  async function upload(file: File) {
    setError("");
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      await save(addRows(parse(text)));
    } catch {
      setError("Check UTF-8, CSV quotes and columns.");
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
        <div className="row">
          <Button
            disabled={!paste}
            onClick={async () => {
              if (
                await save(addRows(paste.split(/\r?\n/).map((name) => [name])))
              )
                setPaste("");
            }}
          >
            Add names
          </Button>
          <Button
            onClick={() =>
              document.querySelector<HTMLInputElement>("#file")?.click()
            }
          >
            <Upload />
            Import CSV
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
          required.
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
          onChange={(e) => setSearch(e.target.value)}
        />
        <NativeSelect
          aria-label="Filter entries"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {["All", "Eligible", "Excluded", "Winners"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </NativeSelect>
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
      {shown.slice(0, limit).map((p) => (
        <article className="row" key={p.id}>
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
            disabled={winners.has(p.id)}
            onClick={() => {
              if (confirm("Remove " + display(p) + "?"))
                save((r) => {
                  r.people = r.people.filter((q) => q.id !== p.id);
                });
            }}
          >
            <Trash2 />
          </Button>
        </article>
      ))}
      {shown.length > limit && (
        <Button onClick={() => setLimit(limit + 50)}>Show more</Button>
      )}
    </>
  );
}
