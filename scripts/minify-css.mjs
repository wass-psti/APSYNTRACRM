/**
 * Deterministic, zero-dependency CSS minifier for APSYNTRA CRM (CRIT-02).
 * Strips comments and redundant whitespace in linear time while preserving
 * quoted strings, calc()/var() spacing, media queries, and exact cascade order.
 */
export function minifyCss(input) {
  const parts = [];
  let i = 0;
  const len = input.length;
  let inString = '';
  let inParen = 0;
  let lastChar = '';
  let segStart = 0;

  const flush = (end) => {
    if (end > segStart) {
      const slice = input.slice(segStart, end);
      parts.push(slice);
      lastChar = slice[slice.length - 1];
    }
  };

  while (i < len) {
    const ch = input[i];

    if (inString) {
      if (ch === '\\' && i + 1 < len) {
        i += 2;
        continue;
      }
      if (ch === inString) inString = '';
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = ch;
      i++;
      continue;
    }

    if (ch === '/' && input[i + 1] === '*') {
      flush(i);
      const end = input.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      segStart = i;
      continue;
    }

    if (ch === '(') {
      inParen++;
      i++;
      continue;
    }
    if (ch === ')' && inParen > 0) {
      inParen--;
      i++;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f') {
      flush(i);
      let j = i + 1;
      while (
        j < len &&
        (input[j] === ' ' || input[j] === '\t' || input[j] === '\n' || input[j] === '\r' || input[j] === '\f')
      ) {
        j++;
      }
      const nextChar = j < len ? input[j] : '';
      const dropSpace =
        !lastChar ||
        !nextChar ||
        '{};,>~'.includes(lastChar) ||
        '{};,>~'.includes(nextChar) ||
        (lastChar === ':' && inParen === 0 && !/^[a-zA-Z_-]/.test(nextChar) && nextChar !== ':') ||
        lastChar === '(' ||
        nextChar === ')';
      if (!dropSpace) {
        parts.push(' ');
        lastChar = ' ';
      }
      i = j;
      segStart = j;
      continue;
    }

    if (ch === ';' && input[i + 1] === '}') {
      flush(i);
      i++;
      segStart = i;
      continue;
    }

    i++;
  }

  flush(len);
  return parts.join('').replace(/;}/g, '}').trim() + '\n';
}
