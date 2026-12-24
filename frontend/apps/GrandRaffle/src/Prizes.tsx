import { Input } from "../../../react/ui/Input";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "./ui/Button";
import { secure, type Round, type Edit } from "./selection";

export type Editor = {
  data: Round;
  save: (edit: Edit) => Promise<boolean>;
};

export function Prizes({ data, save }: Editor) {
  const count = data.history.length;
  const locked = count > 0;

  function addPrize() {
    save((round) => {
      if (round.history.length)
        throw Error("Prize setup is locked until draws are reset.");
      round.prizes.push({
        id: secure().randomUUID(),
        title: "Prize " + (round.prizes.length + 1),
        description: "",
      });
      return "Prize added";
    });
  }

  function updatePrize(index: number, title: string, description: string) {
    const cleanTitle = title.trim();
    if (!cleanTitle) return Promise.resolve(false);
    return save((round) => {
      if (round.history.length)
        throw Error("Prize setup is locked until draws are reset.");
      const prize = round.prizes[index];
      if (!prize) throw Error("Prize no longer exists. Refresh and try again.");
      prize.title = cleanTitle;
      prize.description = description.trim();
      return "Prize saved";
    });
  }

  function removePrize(index: number) {
    save((round) => {
      if (round.history.length)
        throw Error("Prize setup is locked until draws are reset.");
      if (!round.prizes[index]) return;
      round.prizes.splice(index, 1);
      return "Prize removed";
    });
  }

  function movePrize(index: number, offset: number) {
    save((round) => {
      if (round.history.length)
        throw Error("Prize order is locked until draws are reset.");
      const destination = index + offset;
      if (destination < 0 || destination >= round.prizes.length) return;
      const [prize] = round.prizes.splice(index, 1);
      round.prizes.splice(destination, 0, prize);
      return "Prize order updated";
    });
  }

  return (
    <>
      <div className="row">
        <div>
          <h2>Prize setup</h2>
          <small>{data.prizes.length} configured prizes</small>
        </div>
        <Button type="button" disabled={locked} onClick={addPrize}>
          <Plus />
          Add Prize
        </Button>
      </div>
      <p>
        {locked
          ? "Prize setup and draw order are locked after the first draw. Reset draws to change the configuration."
          : "Add, edit, remove, and arrange prizes in the order they will be drawn."}
      </p>
      {!data.prizes.length && (
        <p role="status">
          No prizes configured. Add a prize before starting the draw.
        </p>
      )}
      {data.prizes.map((prize, index) => (
        <article key={prize.id ?? prize.title + "-" + index}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              void updatePrize(
                index,
                String(values.get("title") ?? ""),
                String(values.get("description") ?? ""),
              );
            }}
          >
            <div className="row">
              <b>
                {index + 1}. {prize.title}
              </b>
              <small>{index < count ? "Completed" : "Pending"}</small>
              <Button
                type="button"
                size="icon"
                disabled={locked || index === 0}
                aria-label={"Move " + prize.title + " up"}
                onClick={() => movePrize(index, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                size="icon"
                disabled={locked || index === data.prizes.length - 1}
                aria-label={"Move " + prize.title + " down"}
                onClick={() => movePrize(index, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="destructive"
                disabled={locked}
                aria-label={"Remove " + prize.title}
                onClick={() => {
                  if (confirm("Remove " + prize.title + "?"))
                    removePrize(index);
                }}
              >
                <Trash2 />
              </Button>
            </div>
            <label>
              Prize name
              <Input
                name="title"
                aria-label={"Prize name " + (index + 1)}
                disabled={locked}
                defaultValue={prize.title}
                required
                maxLength={100}
              />
            </label>
            <label>
              Description
              <Input
                name="description"
                aria-label={"Prize description " + (index + 1)}
                disabled={locked}
                defaultValue={prize.description}
                placeholder="Prize description"
                maxLength={500}
              />
            </label>
            {!locked && <Button type="submit">Save Prize</Button>}
          </form>
        </article>
      ))}
      <label>
        <Input
          type="checkbox"
          checked={data.repeat}
          onChange={() =>
            save((round) => {
              round.repeat = !round.repeat;
            })
          }
        />{" "}
        Allow repeat winners
      </label>
    </>
  );
}
