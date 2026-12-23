import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAuthMarkup} from '../auth/markup.js';

test('each account page exposes one form with resolvable guidance and password controls', () => {
 for (const mode of ['login', 'forgot', 'reset', 'register']) {
  const html = renderAuthMarkup({mode});
  assert.equal(html.match(/<form\b/g)?.length, 1, mode);
  assert.ok(html.includes('id="' + mode + '-form"'));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const unique = new Set(ids);
  assert.equal(unique.size, ids.length, mode);
  for (const [, references] of html.matchAll(/(?:aria-describedby|aria-labelledby|aria-controls|for)="([^"]+)"/g)) {
   for (const id of references.split(' ')) assert.ok(unique.has(id), mode + ' references ' + id);
  }
 }
});

test('expired recovery offers a direct route to request another link without enabling reset', () => {
 const expired = renderAuthMarkup({mode:'reset'});
 assert.match(expired, /role="alert">[^<]+<a href="#\/forgot-password">Request a new link<\/a>/);
 assert.match(expired, /<button type="submit"[^>]+disabled>Update password/);
 const ready = renderAuthMarkup({mode:'reset',resetReady:true});
 assert.doesNotMatch(ready, /Request a new link/);
 assert.doesNotMatch(ready, /\sdisabled/);
});
