/**
 * CP-SHELL-04 brand typography: Montserrat (headers, titles) and Roboto (body).
 * Self-hosted, Latin subset, variable weights (OFL 1.1, see assets/fonts/*-OFL.txt).
 * Registered through the FontFace API because the concatenated CSS bundle may not
 * reference external files; CSP allows same-origin fonts (font-src 'self').
 * Presentation only: no network calls beyond the three same-origin font files.
 */
const FONTS = [
  ['Roboto', 'Roboto-Variable.woff', {weight: '300 700', style: 'normal'}],
  ['Roboto', 'Roboto-Italic-Variable.woff', {weight: '300 700', style: 'italic'}],
  ['Montserrat', 'Montserrat-Variable.woff', {weight: '400 800', style: 'normal'}]
];
export function registerBrandFonts(doc = globalThis.document, base = import.meta.url) {
  if (!doc?.fonts || typeof FontFace !== 'function') return [];
  const faces = [];
  for (const [family, file, descriptors] of FONTS) {
    const url = new URL('./assets/fonts/' + file, base).href;
    // FontFace descriptors (not CSS styles): family, slant and weight range.
    const known = [...doc.fonts].some(({family: name, style: slant, weight}) => name.replace(/["']/g, '') === family &&
      slant === descriptors.style && String(weight).includes(descriptors.weight.split(' ')[0]));
    if (known) continue;
    try {
      const face = new FontFace(family, 'url("' + url + '") format("woff")', {...descriptors, display: 'swap'});
      doc.fonts.add(face);
      face.load().catch(() => doc.fonts.delete(face));
      faces.push(face);
    } catch { /* the system fallback stack stays in use */ }
  }
  return faces;
}
registerBrandFonts();
