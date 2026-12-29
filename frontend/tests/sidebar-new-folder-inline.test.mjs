import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addFolder} from '../sidebar-content-tree.js';

const ui = readFileSync('frontend/sidebar-content-ui.js', 'utf8');
const css = readFileSync('frontend/sidebar-content-tree.css', 'utf8');

test('a new folder is created at once as "New Folder", with no name prompt', () => {
  const created = addFolder([], {id: 'f0000000-0000-4000-8000-000000000009'});
  assert.equal(created.tree[0].name, 'New Folder');
  assert.match(ui, /api\.ops\.addFolder\(model\.tree, \{parentId, name: 'New Folder', id: api\.newId\(\)\}\)/);
  assert.match(ui, /if \(await save\(created\.tree, 'Folder created', \(tree\) => api\.ops\.addFolder\(tree, folderSpec\)\?\.tree \|\| null\)\) startRename\(created\.id\);/);
  assert.doesNotMatch(ui, /openModal|prompt\(/);
});

test('the new folder shows open and its name is selected in place for renaming', () => {
  assert.match(ui, /set\.add\(created\.id\);/);
  assert.match(ui, /const expanded = open\.has\(entry\.id\);/);
  assert.doesNotMatch(ui, /This folder is empty/);
  assert.match(ui, /input\.setAttribute\('data-aps-input-native', ''\);/, 'no shared form-field chrome');
  assert.match(ui, /input\.focus\(\);\n    input\.select\(\);/);
  assert.match(ui, /if \(event\.key === 'Escape'\) \{event\.preventDefault\(\);finish\(false\);\}/, 'Escape keeps "New Folder"');
});

test('the rename box is a slim outline over the name, with the options button still showing', () => {
  assert.match(css, /\.aps-content-row > \.aps-content-rename \{[\s\S]*?height: 24px;[\s\S]*?border: 1px solid var\(--side-accent\);[\s\S]*?field-sizing: content;/);
  assert.match(css, /\.aps-content-row\.is-renaming > \.aps-content-more \{ opacity: 1; \}/);
  assert.doesNotMatch(ui, /\.style\./);
});
