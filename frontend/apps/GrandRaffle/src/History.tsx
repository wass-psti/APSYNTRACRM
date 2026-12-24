import { Download } from "lucide-react";
import { Button } from "./ui/Button";
import { display, type Draw } from "./selection";
import { download } from "./csv";
export function Export({ list, file }: { list: Draw[]; file: string }) {
  const historicalAwards = list.some((d) => d.method === "designated");
  return (
    <Button
      disabled={!list.length}
      onClick={() =>
        download(file, [
          [
            "Sequence",
            "Name",
            "Ticket",
            "Prize",
            "Description",
            "Selected UTC",
            "Status",
            ...(historicalAwards ? ["Method"] : []),
          ],
          ...list.map((d) => [
            String(d.sequence),
            d.winner.name,
            d.winner.ticket,
            d.prize.title,
            d.prize.description,
            new Date(d.start).toISOString(),
            "Completed",
            ...(historicalAwards
              ? [d.method === "designated" ? "Designated award" : "Random draw"]
              : []),
          ]),
        ])
      }
    >
      <Download />
      Export results
    </Button>
  );
}
export function History({ list, file }: { list: Draw[]; file: string }) {
  return (
    <>
      <div className="row">
        <h2>Draw history</h2>
        <Export {...{ list, file }} />
      </div>
      {!list.length && (
        <p>Completed draws will appear here after the reveal.</p>
      )}
      {list.map((d) => (
        <article key={d.sequence}>
          <b>
            #{d.sequence} · {d.prize.title} {d.prize.description}
          </b>
          <h3>{display(d.winner)}</h3>
          <small>
            {new Date(d.start).toLocaleString()} · Completed
            {d.method === "designated" ? " · Designated award" : ""}
          </small>
        </article>
      ))}
    </>
  );
}
