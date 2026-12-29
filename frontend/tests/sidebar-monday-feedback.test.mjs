import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {folderDeleteMessage, UNDO_TOAST_MS} from '../sidebar-content-feedback.js';

const ui = readFileSync('frontend/sidebar-content-ui.js', 'utf8');
const feedback = readFileSync('frontend/sidebar-content-feedback.js', 'utf8');
const css = readFileSync('frontend/sidebar-content-tree.css', 'utf8');
const app = readFileSync('frontend/app.js', 'utf8');

test('item labels are a soft gray and the Content heading is near-black, in light and dark mode', () => {
  assert.match(css, /--side-ink: #565b65;\n  --rail-ink: #565b65;\n  --side-section-ink: #26282d;/);
  assert.match(css, /--side-ink: #c2c8d2;\n  --rail-ink: #c2c8d2;\n  --side-section-ink: #f3f5f8;/);
  assert.match(css, /\.aps-content-title \{\n  color: var\(--side-section-ink\) !important;/);
});

test('deleting a folder asks plainly, with Cancel and Delete, and never deletes apps', () => {
  assert.equal(folderDeleteMessage('New Folder'),
    'Deleting the "New Folder" folder moves everything inside it up to where the folder was. Apps and boards are never deleted.');
  assert.match(feedback, /role="alertdialog" aria-modal="true"/);
  assert.match(feedback, /if \(event\.key === 'Escape'\)/);
  assert.match(ui, /if \(!await confirmFolderDelete\(folder\.name\)\) return;/);
  assert.doesNotMatch(app, /openModal\('Delete folder'/);
});

test('moves, folder deletes and sorting offer Undo in a toast at the top', () => {
  assert.equal((ui.match(/\{undo: 'Asset moved', flash: key\}/g) || []).length, 3, 'Move to, top level and drag');
  assert.match(ui, /\{undo: 'Folder deleted'\}/);
  assert.match(ui, /\{undo: 'Content sorted'\}/);
  assert.match(ui, /if \(await api\.commit\(before, 'Undone'\)\)/);
  assert.equal(UNDO_TOAST_MS, 6000);
  assert.match(feedback, /toast\.addEventListener\('focusin', \(\) => clearTimeout\(timer\)\);/, 'Undo stays reachable by keyboard');
  assert.match(css, /\.aps-undo-toast \{\n  position: fixed; top: 10px; left: 50%;/);
});

test('motion follows the reference and respects reduced motion; no inline styles', () => {
  assert.match(css, /@keyframes aps-content-open/);
  assert.match(css, /@keyframes aps-undo-in/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(feedback + ui, /\.style\.|style="/);
});
