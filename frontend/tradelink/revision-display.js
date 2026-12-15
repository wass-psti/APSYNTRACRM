/** Revision identity remains one-based in signed requests, links and audit data.
 * The document's original signed creation time (including on historical
 * snapshots) keeps published revision numbers stable across releases. */
export const TRADELINK_REVISION_ZERO_FROM = '2026-12-15T03:00:00.000Z';
const start = Date.parse(TRADELINK_REVISION_ZERO_FROM);

export function tradeLinkDisplayRevision(revision, documentCreatedAt) {
 if(!Number.isSafeInteger(revision)||revision<1)return revision;
 const created=typeof documentCreatedAt==='string'?Date.parse(documentCreatedAt):NaN;
 return Number.isFinite(created)&&created>=start?revision-1:revision;
}
