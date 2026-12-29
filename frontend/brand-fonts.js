/**
 * Brand typography (2026-12-29): one typeface pair for the whole CRM, the Boards typography —
 * Figtree for all text, Poppins for titles. Roboto stays registered for printed documents
 * (TradeLink quotations). Self-hosted, Latin subsets (OFL 1.1, see assets/fonts/*-OFL.txt).
 * Registered through the FontFace API because the concatenated CSS bundle may not
 * reference external files; CSP allows same-origin fonts (font-src 'self').
 * Presentation only: no network calls beyond same-origin font files.
 */
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';
const FONTS = [
  ['Figtree', 'Figtree-Latin-Variable.woff2', {weight: '300 900', style: 'normal', unicodeRange: LATIN}],
  ['Figtree', 'Figtree-LatinExt-Variable.woff2', {weight: '300 900', style: 'normal', unicodeRange: LATIN_EXT}],
  ['Poppins', 'Poppins-Latin-400.woff2', {weight: '400', style: 'normal'}],
  ['Poppins', 'Poppins-Latin-500.woff2', {weight: '500', style: 'normal', unicodeRange: LATIN}],
  ['Poppins', 'Poppins-LatinExt-500.woff2', {weight: '500', style: 'normal', unicodeRange: LATIN_EXT}],
  ['Poppins', 'Poppins-Latin-600.woff2', {weight: '600', style: 'normal'}],
  ['Roboto', 'Roboto-Variable.woff', {weight: '300 700', style: 'normal'}],
  ['Roboto', 'Roboto-Italic-Variable.woff', {weight: '300 700', style: 'italic'}]
];
export function registerBrandFonts(doc = globalThis.document, base = import.meta.url) {
  if (!doc?.fonts || typeof FontFace !== 'function') return [];
  const faces = [];
  for (const [family, file, descriptors] of FONTS) {
    const url = new URL('./assets/fonts/' + file, base).href;
    // FontFace descriptors (not CSS styles): family, slant and weight range.
    const known = [...doc.fonts].some(({family: name, style: slant, weight, unicodeRange}) => name.replace(/["']/g, '') === family &&
      slant === descriptors.style && String(weight).includes(descriptors.weight.split(' ')[0]) &&
      (!descriptors.unicodeRange || String(unicodeRange).replace(/\s/g, '') === descriptors.unicodeRange.replace(/\s/g, '')));
    if (known) continue;
    try {
      const format = file.endsWith('.woff2') ? 'woff2' : 'woff';
      const face = new FontFace(family, 'url("' + url + '") format("' + format + '")', {...descriptors, display: 'swap'});
      doc.fonts.add(face);
      face.load().catch(() => doc.fonts.delete(face));
      faces.push(face);
    } catch { /* the system fallback stack stays in use */ }
  }
  return faces;
}
registerBrandFonts();
