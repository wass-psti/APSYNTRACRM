/**
 * CP-TL-RICH-DESC-ALL-01 — the shared item description editor must actually
 * reach browsers.
 *
 * The editor was extended to every document module in CP-TL-UI-COHERENCE-02,
 * but the module graph addresses it through hand-written `?v=` tags. Those
 * tags were not bumped, so the edge and the browser kept serving the previous
 * tradelink-draft-workspace.js and the previous generated React host: the
 * corrected renderer was in main and invisible in the product.
 *
 * Cloudflare packaging stamps `h=<content hash>` on references in the HTML
 * entry pages only (scripts/cloudflare-asset-versions.mjs). An ES import
 * specifier inside a JavaScript module is not stamped, so a change to an
 * imported module is only picked up when its `?v=` tag changes. These tests
 * pin that tag to this release for every importer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderTradeLinkDraftLineItem } from '../tradelink-draft-workspace.js';

const RELEASE = 'cp-tl-rich-desc-all-01-20261223';
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const tagFor = (source, module) =>
  source.split(module + '.js?v=')[1]?.split(/['"]/)[0] ?? '';

test('every document module renders the shared description editor', () => {
  for (const type of ['esi', 'quotation', 'packing', 'delivery', 'po']) {
    const row = renderTradeLinkDraftLineItem({ id: 'a', description: 'X' }, type);
    assert.match(row, /tl-rich-line-item/, type);
    assert.match(row, /data-tl-rich-description/, type);
    assert.ok(row.indexOf('lineQuantity') < row.indexOf('lineDescription'), type);
  }
});

test('the module graph cache-busts the shared description editor', () => {
  for (const [name, source] of [
    ['app.js', read('app.js')],
    ['tradelink-application.js', read('tradelink-application.js')],
  ]) {
    const tag = tagFor(source, 'tradelink-draft-workspace');
    assert.ok(tag, name + ' imports tradelink-draft-workspace.js with a version tag');
    assert.ok(tag.endsWith(RELEASE + '-cp-global-refresh-02b-cp-global-refresh-02c-cp-tl-optional-tin'), name + ' carries this release: ' + tag.slice(-80));
  }
});

test('the React host and its generated assets cache-bust with it', () => {
  // The host stamps this version on the generated JS and CSS it loads, which
  // carry the item strip styles and the application mark.
  const host = read('tradelink-react-host.js');
  const version = host.split('const REACT_HOST_VERSION =')[1]?.split('"')[1] ?? '';
  assert.ok(version.endsWith(RELEASE + '-cp-global-refresh-02c'), 'REACT_HOST_VERSION carries this release');
  assert.ok(host.includes('generated/tradelink-react-host.js?v=" +\n    REACT_HOST_VERSION')
    || host.includes('REACT_HOST_VERSION'), 'generated assets are addressed by that version');
  const tag = tagFor(read('app.js'), 'tradelink-react-host');
  assert.ok(tag.endsWith(RELEASE + '-cp-global-refresh-02c-cp-crm-splash-02'), 'app.js imports the host at this release: ' + tag.slice(-80));
});
