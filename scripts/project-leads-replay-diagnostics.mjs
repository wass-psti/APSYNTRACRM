import { createHash } from 'node:crypto';

const digest = (value) => createHash('sha256').update(value).digest('hex');

// Preserve exact line endings and hash object blocks without exporting SQL or rows.
function dumpBlocks(dump) {
  const blocks = [];
  let name = '<preamble>';
  let lines = [];
  function flush() {
    blocks.push({ name, sha256: digest(lines.join('')), lines: lines.length });
  }
  for (const line of dump.match(/[^\n]*\n|[^\n]+$/g) || []) {
    const header = line.trimEnd();
    if (/^-- (?:Data for )?Name: .+; Type: .+; Schema: .+; Owner: .+$/.test(header)) {
      flush();
      name = header.slice(3, 243);
      lines = [];
    }
    lines.push(line);
  }
  flush();
  return blocks;
}

export function describeDumpDifference(before, after) {
  const left = dumpBlocks(before);
  const right = dumpBlocks(after);
  const leftByName = new Map();
  const rightByName = new Map();
  for (const [blocks, index] of [[left, leftByName], [right, rightByName]]) {
    for (const block of blocks) {
      const group = index.get(block.name) || [];
      group.push({ sha256: block.sha256, lines: block.lines });
      index.set(block.name, group);
    }
  }
  let changedCount = 0;
  const changed = [];
  for (const name of new Set([...leftByName.keys(), ...rightByName.keys()])) {
    const a = leftByName.get(name) || [];
    const b = rightByName.get(name) || [];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    changedCount++;
    if (changed.length < 25) changed.push({ name, before: a.slice(0, 3), after: b.slice(0, 3) });
  }
  const first = left.findIndex((block, i) => block.name !== right[i]?.name);
  const orderIndex = first === -1 && left.length !== right.length
    ? Math.min(left.length, right.length) : first;
  return {
    equal: before === after,
    beforeSha256: digest(before),
    afterSha256: digest(after),
    beforeBlocks: left.length,
    afterBlocks: right.length,
    changedCount,
    changed,
    firstOrderDifference: orderIndex === -1 ? null : {
      index: orderIndex, before: left[orderIndex]?.name ?? null, after: right[orderIndex]?.name ?? null,
    },
  };
}
