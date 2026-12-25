import {
  eligible,
  normalize,
  randomIndex,
  type Entry,
  type Round,
} from "./selection.ts";

function shuffle<T>(values: T[]) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export function adjacentNamePairs(people: readonly Entry[]) {
  if (people.length < 2) return 0;
  const names = people.map((person) => normalize(person.name));
  return names.filter((name, i) => name === names[(i + 1) % names.length])
    .length;
}

// Place the largest name groups in alternating positions. On a circular
// wheel, this achieves the minimum possible adjacent pairs: max(0, 2m - n),
// where m is the largest group and n is the roster size.
export function randomizedRoster(people: readonly Entry[]) {
  if (people.length < 2) return [...people];
  const byName = new Map<string, Entry[]>();
  for (const entry of people) {
    const name = normalize(entry.name);
    const group = byName.get(name);
    if (group) group.push(entry);
    else byName.set(name, [entry]);
  }
  const groups = shuffle([...byName.values()]).sort(
    (a, b) => b.length - a.length,
  );
  const ordered = new Array<Entry>(people.length);
  let position = 0;
  for (const group of groups) {
    for (const entry of shuffle(group)) {
      if (position >= people.length) position = 1;
      ordered[position] = entry;
      position += 2;
    }
  }
  // Vary the starting segment and direction as well as the groups and tickets.
  if (randomIndex(2) === 1) ordered.reverse();
  const offset = randomIndex(ordered.length);
  const shuffled = ordered.slice(offset).concat(ordered.slice(0, offset));
  if (shuffled.every((entry, index) => entry.id === people[index].id))
    shuffled.push(shuffled.shift()!);
  return shuffled;
}

export function randomizeRoster(round: Round) {
  round.people = randomizedRoster(round.people);
  const conflicts = adjacentNamePairs(round.people);
  const eligibleConflicts = adjacentNamePairs(eligible(round));
  const summary =
    "Randomized " +
    round.people.length +
    " entries · " +
    (conflicts
      ? conflicts + " unavoidable adjacent name pairs"
      : "no adjacent names");
  // Removing excluded tickets or previous winners can change adjacency.
  return (
    summary +
    (eligibleConflicts !== conflicts
      ? " · " + eligibleConflicts + " adjacent pairs in current eligible pool"
      : "")
  );
}
