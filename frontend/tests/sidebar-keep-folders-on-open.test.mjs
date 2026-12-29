import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app = readFileSync('frontend/app.js', 'utf8');
test('opening an app or board never unfolds the folder that holds it', () => {
  assert.match(app, /  forceOpen:\[\],/);
  assert.doesNotMatch(app, /foldersForCurrent\(/);
  assert.match(app, /Folders are left as the person set them when an app or board opens/);
});
