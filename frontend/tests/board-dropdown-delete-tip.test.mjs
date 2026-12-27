import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const pickers = readFileSync('frontend/board/presentation/essential-pickers.js', 'utf8');
const css = readFileSync('frontend/board/presentation/essential-monday.css', 'utf8');

test('a used dropdown label explains why it cannot be deleted in a tooltip, not an always-on note', () => {
  assert.doesNotMatch(pickers, /<p class="mb144-tip" role="note">/);
  assert.match(pickers, /class="mb144-tip" role="tooltip" id="mb144-delete-tip-'/);
  assert.match(pickers, /aria-disabled="true" aria-describedby="mb144-delete-tip-'/);
  assert.doesNotMatch(pickers, /title="You can\\u2019t delete a label while in use"/);
});

test('the tooltip is hidden until the disabled Delete label is hovered or keyboard-focused', () => {
  assert.match(css, /#app \.mb144-tip \{[^}]*visibility: hidden;[^}]*opacity: 0;/);
  assert.match(css, /\.mb144-tip-host > button\[aria-disabled="true"\]:is\(:hover, :focus-visible\) \+ \.mb144-tip \{[^}]*visibility: visible;/);
  assert.match(css, /\.mb144-row-menu button\[aria-disabled="true"\] \{ opacity: \.45; cursor: not-allowed; \}/);
});
