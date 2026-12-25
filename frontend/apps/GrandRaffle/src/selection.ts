export type Entry = {
  id: string;
  name: string;
  ticket: string;
  excluded: boolean;
};
export type Prize = {
  id?: string;
  title: string;
  description: string;
  recipientId?: string;
};
export type DrawMethod = "random" | "designated";
export type Draw = {
  method?: DrawMethod;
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
export const key = (p: Pick<Entry, "name" | "ticket">) =>
  JSON.stringify([normalize(p.name), normalize(p.ticket)]);
export function eligible(r: Round) {
  const winners = new Set(r.history.map((d) => d.winner.id));
  return r.people.filter(
    (p) => !p.excluded && (r.repeat || !winners.has(p.id)),
  );
}
// Keep completed results and pending award assignments intact during roster removal.
export function protectedParticipantIds(r: Round) {
  return new Set([
    ...r.history.map((d) => d.winner.id),
    ...r.prizes
      .slice(r.history.length)
      .flatMap((prize) => (prize.recipientId ? [prize.recipientId] : [])),
  ]);
}

export function removeParticipants(ids: Iterable<string>): Edit {
  const selected = new Set(ids);
  return (r) => {
    if (!selected.size) throw Error("Select participants to remove.");
    const existing = new Set(r.people.map((p) => p.id));
    const locked = protectedParticipantIds(r);
    for (const id of selected) {
      if (!existing.has(id))
        throw Error("Roster changed. Review your selection.");
      if (locked.has(id))
        throw Error(
          "Winners and designated recipients cannot be removed. Review the prize configuration first.",
        );
    }
    r.people = r.people.filter((p) => !selected.has(p.id));
    return selected.size + " removed";
  };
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
// Old rounds and draws have no recipient/method field and remain random.
export function prizeMethod(prize?: Prize): DrawMethod {
  return prize?.recipientId ? "designated" : "random";
}

export function recipientIssue(r: Round): string | undefined {
  const prize = r.prizes[r.history.length];
  if (!prize?.recipientId) return;
  if (!eligible(r).some((p) => p.id === prize.recipientId))
    return "The designated recipient is no longer eligible. Review award configuration.";
  if (r.history.length && !r.cued)
    return "Show the next prize on stage before its designated award reveal.";
}

// The dialog submits the whole pending prize list against its opening revision.
export function configureRecipients(r: Round, recipients: string[]) {
  if (recipients.length !== r.prizes.length)
    throw Error("Prize list changed. Reopen award configuration.");
  const available = new Set(eligible(r).map((p) => p.id));
  const assigned = new Set<string>();
  for (let i = r.history.length; i < recipients.length; i++) {
    const id = recipients[i];
    if (!id) continue;
    if (!available.has(id))
      throw Error(
        "Select an eligible recipient for " + r.prizes[i].title + ".",
      );
    if (!r.repeat && assigned.has(id))
      throw Error(
        "One win per entrant is enabled. Choose different recipients.",
      );
    assigned.add(id);
  }
  for (let i = r.history.length; i < recipients.length; i++) {
    if (recipients[i]) r.prizes[i].recipientId = recipients[i];
    else delete r.prizes[i].recipientId;
  }
  return "Award configuration saved";
}

export function draw(r: Round) {
  const prize = r.prizes[r.history.length];
  if (!prize) throw Error("All configured prizes have been drawn.");
  const issue = recipientIssue(r);
  if (issue) throw Error(issue);
  const pool = eligible(r),
    method = prizeMethod(prize),
    winner =
      method === "designated"
        ? pool.find((p) => p.id === prize.recipientId)!
        : pool[randomIndex(pool.length)],
    start = Date.now();
  r.cued = false;
  r.history.push({
    method,
    prize: { ...prize },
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
