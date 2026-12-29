import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css = readFileSync('frontend/fueltrans/shell46.css', 'utf8');
test('in fullscreen the FuelTrans layout grows with long pages so the sticky sidebar stays in view', () => {
  assert.match(css, /:host\(:fullscreen\) \{ display: block; \}/);
  assert.match(css, /:host\(:fullscreen\) \.ft-root, :host\(:fullscreen\) \.ft-application \{ flex: none; height: auto; \}/);
  assert.match(readFileSync('frontend/fueltrans/layout39.css', 'utf8'), /\.ft-sidebar \{\n position: sticky;\n top: 0;/);
  assert.match(readFileSync('frontend/fueltrans-native.js', 'utf8'), /shell46\.css\?v=cp-ft-shell-46-20261217-sticky-01/);
});
