// CP-FT-TYPE-31: register the FuelTrans typefaces at document level.
//
// The portal renders inside a shadow root, and @font-face inside a shadow tree
// is ignored — the CSS Scoping spec resolves font faces against the document's
// font set, not the shadow tree's. A stylesheet linked into the shadow root can
// *use* a family but cannot *define* one. So the @font-face block is linked from
// document.head while every other FuelTrans stylesheet stays scoped to the
// shadow root.
//
// Nothing else leaks into the host page: the file declares font faces only, no
// selectors and no custom properties, so it cannot restyle APSYNTRA CRM around
// the portal.

export const FUELTRANS_FONTS_ID = 'fueltrans-typography31';

/**
 * Link the font stylesheet into the document once.
 *
 * Idempotent by element id, so repeated mounts, a remount after navigation and
 * two portals on one page all share a single link. Returns the element, or null
 * where there is no document to attach to.
 */
export function ensureFuelTransFonts(href, doc = globalThis.document) {
 if (!doc?.head || !href) return null;
 const existing = doc.getElementById(FUELTRANS_FONTS_ID);
 if (existing) return existing;
 const link = doc.createElement('link');
 link.id = FUELTRANS_FONTS_ID;
 link.rel = 'stylesheet';
 link.href = String(href);
 // Font loading must never hold up or break the portal.
 link.addEventListener('error', () => {}, {once: true});
 doc.head.append(link);
 return link;
}
