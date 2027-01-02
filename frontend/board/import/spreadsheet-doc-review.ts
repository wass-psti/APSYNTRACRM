/** Review author-supplied Doc content without creating a Board, row or document.
 * Uses the existing native document model. No attachment or identity inference. */
import {
  BOARD_DOC_BYTES, boardUpdatePlainText, inlineImageKeys, mentionTargets, normalizeBoardDoc,
  type BoardUpdateNode
} from '../collaboration/ui/board-update-document.ts';

const PG_DOC_BYTES = 1048576; // Native Doc save: octet_length(p_content::text).
const encoder = new TextEncoder();

export type DocImportReviewInput =
  | { mode: 'skip' }
  | { mode: 'literal' | 'native-json'; title: string; source: string };

export type DocImportReview =
  | { kind: 'none'; reason: 'skip' | 'blank' }
  | { kind: 'doc'; format: 'literal' | 'native-json'; title: string; content: BoardUpdateNode;
      plainText: string; utf8Bytes: number; lineEndingsNormalized: boolean };

const invalidUnicode = (text: string) => /[\uD800-\uDFFF]/u.test(text);
function reviewTitle(raw: string): string {
  if (typeof raw !== 'string') throw new Error('Supply a document title.');
  const title = raw.trim();
  if (!title || Array.from(title).length > 240 || /[\u0000-\u001f\u007f-\u009f]/.test(title) || invalidUnicode(title))
    throw new Error('A document title must contain 1–240 valid characters.');
  return title;
}

/** JSONB text uses a space after object colons and array/object commas.
 * Count the resulting UTF-8 upper bound for the normalized native tree.
 * This is a conservative review check, not a substitute for native save validation. */
function jsonbTextBytes(value: unknown): number {
  if (typeof value === 'string' && invalidUnicode(value)) throw new Error('Invalid Unicode in document.');
  if (Array.isArray(value)) {
    return 2 + Math.max(0, value.length - 1) * 2 + value.reduce((sum, item) => sum + jsonbTextBytes(item), 0);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    return 2 + Math.max(0, entries.length - 1) * 2 + entries.reduce(
      (sum, [key, item]) => sum + jsonbTextBytes(key) + 2 + jsonbTextBytes(item), 0
    );
  }
  return encoder.encode(JSON.stringify(value)).length;
}

function literalDocument(text: string): BoardUpdateNode {
  // Native paragraphs preserve empty and trailing lines; line separators
  // are represented as structural breaks, with a visible LF normalization flag.
  return { type: 'doc', content: text.split('\n').map(line => ({
    type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {})
  })) };
}

/** The caller selects the format explicitly. This produces only a review value:
 * it never allocates a UUID, resolves a link, loads media or sends a write. */
export function reviewAuthorSuppliedDoc(input: DocImportReviewInput): DocImportReview {
  if (input.mode === 'skip') return { kind: 'none', reason: 'skip' };
  if (input.mode !== 'literal' && input.mode !== 'native-json') throw new Error('Choose an explicit Doc source format.');
  if (typeof input.source !== 'string') throw new Error('Supply document text or native JSON.');
  if (!input.source.trim()) return { kind: 'none', reason: 'blank' };
  const title = reviewTitle(input.title);
  if (invalidUnicode(input.source)) throw new Error('Invalid Unicode in document.');
  // Bound author-supplied input before parsing, independently of normalized output.
  if (encoder.encode(input.source).length > PG_DOC_BYTES) throw new Error('The document source is too large to review.');
  const text = input.mode === 'literal' ? input.source.replace(/\r\n?/g, '\n') : input.source;
  let raw: unknown;
  if (input.mode === 'literal') {
    raw = literalDocument(text);
  } else {
    try { raw = JSON.parse(text); } catch { throw new Error('Supply valid native document JSON.'); }
  }
  const { document } = normalizeBoardDoc(raw);
  // Imported image keys and mentions have no proven destination identity.
  // Hold these explicit references for a separately reviewed native mapping.
  if (inlineImageKeys(document).length || mentionTargets(document).length)
    throw new Error('Import of image or mention references requires separate review.');
  const utf8Bytes = encoder.encode(JSON.stringify(document)).length;
  if (utf8Bytes > BOARD_DOC_BYTES || jsonbTextBytes(document) > PG_DOC_BYTES)
    throw new Error('This document is too large to save.');
  return {
    kind: 'doc', format: input.mode, title, content: document,
    plainText: boardUpdatePlainText(document), utf8Bytes,
    lineEndingsNormalized: input.mode === 'literal' && text !== input.source
  };
}
