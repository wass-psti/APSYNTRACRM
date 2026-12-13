import { Input } from "../../../react/ui/Input";
import { ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "./ui/Button";
import type { Round, Edit } from "./selection";
export type Editor = { data: Round; save: (edit: Edit) => Promise<boolean> };
export function Prizes({ data, save }: Editor) {
  const count = data.history.length;
  return (
    <>
      <h2>Prize setup</h2>
      <p>
        {count
          ? "Order locked until reset."
          : "Use the arrows to set the draw order."}
      </p>
      {data.prizes.map((p, i) => (
        <article key={p.title + data.revision}>
          <div className="row">
            <b>
              {i + 1}. {p.title}
            </b>
            <small>{i < count ? "Completed" : "Pending"}</small>
            {!count &&
              [-1, 1].map((n) => (
                <Button
                  key={n}
                  size="icon"
                  disabled={!data.prizes[i + n]}
                  aria-label={"Move " + p.title + (n < 0 ? " up" : " down")}
                  onClick={() =>
                    save((r) => {
                      if (!r.history.length)
                        r.prizes.splice(i + n, 0, ...r.prizes.splice(i, 1));
                    })
                  }
                >
                  {n < 0 ? <ArrowUp /> : <ArrowDown />}
                </Button>
              ))}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(
                new FormData(e.currentTarget).get("desc"),
              ).trim();
              save((r) => {
                if (i >= r.history.length) r.prizes[i].description = value;
                return "Prize saved";
              });
            }}
          >
            <Input
              aria-label={p.title}
              name="desc"
              disabled={i < count}
              defaultValue={p.description}
              placeholder="Prize description"
            />
            {i >= count && <Button>Save</Button>}
          </form>
        </article>
      ))}
      <label>
        <Input
          type="checkbox"
          checked={data.repeat}
          onChange={() =>
            save((r) => {
              r.repeat = !r.repeat;
            })
          }
        />{" "}
        Allow repeat winners
      </label>
    </>
  );
}
