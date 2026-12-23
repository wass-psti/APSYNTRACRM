import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {viewEnterAxis, viewEnterAxisClass, markViewEnter, VIEW_ENTER_CLASS} from '../fueltrans/view-motion32.js';

/** Minimal element stand-in: these tests are about which classes land where. */
const el = (id = '') => {
 const set = new Set();
 return {id, classList: {add: (...c) => c.forEach(x => set.add(x)), has: c => set.has(c)}, classes: set};
};
const main = (...children) => ({children});

test('Ticket Queue comes in from the left; everything else rises', () => {
 assert.equal(viewEnterAxis('tickets'), 'x');
 for (const r of ['dashboard', 'create-ticket', 'handover', 'station-history',
                  'analytics', 'notifications', 'users', 'sessions', 'audit', 'logos']) {
  assert.equal(viewEnterAxis(r), 'y', `${r} should rise`);
 }
});

test('a ticket detail keeps the default, so opening one does not slide sideways again', () => {
 assert.equal(viewEnterAxis('ticket/abc-123'), 'y');
});

test('an unknown, empty or missing route falls back to rising', () => {
 assert.equal(viewEnterAxis('nonsense'), 'y');
 assert.equal(viewEnterAxis(''), 'y');
 assert.equal(viewEnterAxis(undefined), 'y');
 assert.equal(viewEnterAxis(null), 'y');
});

test('the axis class names match the stylesheet', () => {
 assert.equal(viewEnterAxisClass('tickets'), 'ft-view-enter-x');
 assert.equal(viewEnterAxisClass('dashboard'), 'ft-view-enter-y');
 const css = readFileSync('frontend/fueltrans/view-motion32.css', 'utf8');
 assert.match(css, /#main-content > \.ft-view-enter\b/);
 assert.match(css, /#main-content > \.ft-view-enter-x\s*\{[^}]*animation-name:\s*ft-view-enter-left/);
});

test('every top-level block of the view is tagged, with the same axis', () => {
 const m = main(el('a'), el('b'), el('c'));
 assert.equal(markViewEnter(m, 'tickets'), 3);
 for (const c of m.children) {
  assert.ok(c.classes.has(VIEW_ENTER_CLASS));
  assert.ok(c.classes.has('ft-view-enter-x'));
  assert.ok(!c.classes.has('ft-view-enter-y'));
 }
});

test('the live region is shell furniture and is never animated', () => {
 const feedback = el('feedback');
 const m = main(el('panel'), feedback);
 assert.equal(markViewEnter(m, 'dashboard'), 1);
 assert.equal(feedback.classes.size, 0);
});

test('a missing or empty main is a no-op, not a crash', () => {
 assert.equal(markViewEnter(null, 'tickets'), 0);
 assert.equal(markViewEnter(undefined, 'tickets'), 0);
 assert.equal(markViewEnter({}, 'tickets'), 0);
 assert.equal(markViewEnter(main(), 'tickets'), 0);
});

test('a child without a classList does not stop the rest being tagged', () => {
 const good = el('b');
 const m = main({id: 'a'}, good);
 assert.equal(markViewEnter(m, 'dashboard'), 2);
 assert.ok(good.classes.has('ft-view-enter-y'));
});

test('the entrance is bound to navigation, never to a data refresh', () => {
 const js = readFileSync('frontend/fueltrans/app.js', 'utf8');
 // Both conditions matter: presentationChanged alone would fire with no new
 // nodes; markupChanged alone would replay on every auto-refresh.
 assert.match(js, /if\(presentationChanged&&markupChanged\)markViewEnter\(currentMain,state\.route\)/);
 assert.match(js, /markViewEnter\(root\.querySelector\('#main-content'\),state\.route\)/);
});

test('the stylesheet uses the original’s easing and honours reduced motion', () => {
 const css = readFileSync('frontend/fueltrans/view-motion32.css', 'utf8');
 assert.match(css, /--ft-view-enter-ease:\s*cubic-bezier\(0\.25,\s*1,\s*0\.5,\s*1\)/);
 assert.match(css, /@keyframes ft-view-enter-up\b/);
 assert.match(css, /@keyframes ft-view-enter-left\b/);
 assert.match(css, /translate3d\(calc\(-1 \* var\(--ft-view-enter-distance-x\)\), 0, 0\)/);
 assert.match(css, /translate3d\(0, var\(--ft-view-enter-distance-y\), 0\)/);
 const reduced = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/);
 assert.ok(reduced, 'no reduced-motion block');
 assert.match(reduced[0], /animation:\s*none/);
 assert.match(reduced[0], /ft-view-enter-x/);
 // A permanent compositor hint on every block costs more than it saves.
 assert.doesNotMatch(css, /will-change/);
});

test('the stylesheet is loaded into the shadow root, where it belongs', () => {
 const js = readFileSync('frontend/fueltrans-native.js', 'utf8');
 assert.match(js, /view-motion32\.css/);
 assert.match(js, /shadow\.append\([^)]*motionStyles[^)]*\)/);
});
