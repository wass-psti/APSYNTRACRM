export type Entry = {
  id: string;
  name: string;
  ticket: string;
  excluded: boolean;
};
export type Prize = { id?: string; title: string; description: string };
export type Draw = {
  // Keep the method of previously recorded awards without enabling new ones.
  method?: "random" | "designated";
  pool: Entry[];
  winner: Entry;
  prize: Prize;
  sequence: number;
  start: number;
  end: number;
};
export type Round = {
  cued?: boolean;
  revision: string;
  round: number;
  people: Entry[];
  prizes: Prize[];
  repeat: boolean;
  history: Draw[];
};
export type Edit = (r: Round) => string | void;
export type Mode = "Live" | "Rehearsal";
export function initial(): Round {
  return {
    revision: "empty",
    round: 1,
    people: [],
    prizes: ["Third", "Second", "First"].map((p) => ({
      id: "default-" + p.toLowerCase(),
      title: p + " Prize",
      description: "",
    })),
    repeat: false,
    history: [],
  };
}
export function secure() {
  if (!globalThis.crypto?.getRandomValues || !crypto.randomUUID)
    throw Error(
      "Secure randomness unavailable. Use HTTPS or the localhost launcher.",
    );
  return crypto;
}
export function randomIndex(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32)
    throw Error("Check the eligible count before drawing.");
  const limit = 2 ** 32 - (2 ** 32 % n);
  let value;
  do {
    value = secure().getRandomValues(new Uint32Array(1))[0];
  } while (value >= limit);
  return value % n;
}
export const display = (p: Entry) =>
  p.name + (p.ticket ? " · " + p.ticket : "");
export const normalize = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export const key = (p: Entry) =>
  JSON.stringify([normalize(p.name), normalize(p.ticket)]);
export function eligible(r: Round) {
  const winners = new Set(r.history.map((d) => d.winner.id));
  return r.people.filter(
    (p) => !p.excluded && (r.repeat || !winners.has(p.id)),
  );
}
export function commit(r: Round, revision: string, edit: Edit) {
  if (r.revision !== revision)
    throw Error(
      "Another tab changed this round. Review the latest settings and try again.",
    );
  if ((r.history.at(-1)?.end ?? 0) > Date.now())
    throw Error("Wait for the reveal.");
  const message = edit(r);
  r.revision = secure().randomUUID();
  return message;
}
export function draw(r: Round) {
  const prize = r.prizes[r.history.length];
  if (!prize) throw Error("All configured prizes have been drawn.");
  const pool = eligible(r),
    winner = pool[randomIndex(pool.length)],
    start = Date.now();
  r.cued = false;
  r.history.push({
    prize: {
      ...(prize.id !== undefined ? { id: prize.id } : {}),
      title: prize.title,
      description: prize.description,
    },
    pool: structuredClone(pool),
    winner: { ...winner },
    sequence: r.history.length + 1,
    start,
    end: start + 8500,
  });
}
export function reset(r: Round) {
  r.cued = false;
  r.history = [];
  r.round++;
}
