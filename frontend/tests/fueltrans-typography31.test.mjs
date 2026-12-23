import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {ensureFuelTransFonts, FUELTRANS_FONTS_ID} from '../fueltrans/document-fonts31.js';

const CSS = 'frontend/fueltrans/typography31.css';
const WEIGHTS = {Inter: [400, 500, 600, 700], 'JetBrains Mono': [400, 500]};

/** Minimal document stand-in: these tests are about DOM bookkeeping, not rendering. */
function fakeDocument() {
 const head = {children: [], append(...n) {this.children.push(...n);}};
 return {
  head,
  getElementById: id => head.children.find(c => c.id === id) || null,
  createElement: () => ({id: '', rel: '', href: '', addEventListener() {}})
 };
}

test('every weight the original loads is declared, and nothing else', () => {
 const css = readFileSync(CSS, 'utf8');
 const faces = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map(m => m[0]);
 assert.equal(faces.length, 6);
 for (const [family, weights] of Object.entries(WEIGHTS)) {
  for (const w of weights) {
   const match = faces.find(f => f.includes(`'${family}'`) && new RegExp(`font-weight:\\s*${w}\\b`).test(f));
   assert.ok(match, `missing ${family} ${w}`);
   assert.match(match, /font-display:\s*swap/);
   assert.match(match, /format\('woff2'\)/);
  }
 }
});

test('every referenced font file exists and is a real woff2', () => {
 const css = readFileSync(CSS, 'utf8');
 const urls = [...css.matchAll(/url\('\.\/([^']+)'\)/g)].map(m => `frontend/fueltrans/${m[1]}`);
 assert.equal(urls.length, 6);
 for (const u of urls) {
  assert.ok(existsSync(u), `missing file ${u}`);
  assert.ok(statSync(u).size > 5000, `${u} is suspiciously small`);
  // woff2 files begin with the signature "wOF2".
  assert.equal(readFileSync(u).subarray(0, 4).toString('latin1'), 'wOF2', `${u} is not woff2`);
 }
});

test('the stylesheet defines faces only, so it cannot restyle the host page', () => {
 const css = readFileSync(CSS, 'utf8');
 const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
 const blocks = withoutComments.replace(/@font-face\s*\{[^}]*\}/g, '').trim();
 assert.equal(blocks, '', `unexpected rules outside @font-face: ${blocks}`);
});

test('fonts are registered on the document, never in the shadow root', () => {
 const doc = fakeDocument();
 const link = ensureFuelTransFonts('/x/typography31.css', doc);
 assert.equal(doc.head.children.length, 1);
 assert.equal(link.id, FUELTRANS_FONTS_ID);
 assert.equal(link.rel, 'stylesheet');
 assert.equal(link.href, '/x/typography31.css');
});

test('repeated mounts share one link rather than stacking them up', () => {
 const doc = fakeDocument();
 const first = ensureFuelTransFonts('/x/typography31.css', doc);
 const second = ensureFuelTransFonts('/x/typography31.css', doc);
 const third = ensureFuelTransFonts('/other.css', doc);
 assert.equal(doc.head.children.length, 1);
 assert.equal(second, first);
 assert.equal(third, first);
});

test('a missing document or href is a no-op, not a crash', () => {
 assert.equal(ensureFuelTransFonts('/x.css', undefined), null);
 assert.equal(ensureFuelTransFonts('/x.css', {}), null);
 assert.equal(ensureFuelTransFonts('', fakeDocument()), null);
});

test('the mount registers the fonts and still scopes every other sheet to the shadow root', () => {
 const js = readFileSync('frontend/fueltrans-native.js', 'utf8');
 assert.match(js, /ensureFuelTransFonts\(new URL\('\.\/fueltrans\/typography31\.css(\?v=[\w.-]+)?'/);
 // The font sheet must not be appended to the shadow root as well.
 assert.doesNotMatch(js, /shadow\.append\([^)]*typography31/);
 assert.match(js, /shadow\.append\(stylesheet,/);
});

test('the body, heading and mono tokens all resolve to the original families', () => {
 const css = readFileSync('frontend/fueltrans/styles.css', 'utf8');
 assert.match(css, /--font-body:Inter,system-ui,sans-serif/);
 assert.match(css, /--font-heading:Inter,system-ui,sans-serif/);
 assert.match(css, /--font-mono:'JetBrains Mono'/);
 assert.match(css, /h1,h2,h3\{font-family:var\(--font-heading\)\}/);
});

test('no FuelTrans stylesheet fetches a font from a third party at render time', () => {
 for (const f of ['frontend/fueltrans/typography31.css', 'frontend/fueltrans/styles.css',
                  'frontend/fueltrans/queue-reference26.css', 'frontend/fueltrans/reference-design.css']) {
  const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /fonts\.googleapis\.com|fonts\.gstatic\.com/, `${f} reaches a font CDN`);
 }
});
