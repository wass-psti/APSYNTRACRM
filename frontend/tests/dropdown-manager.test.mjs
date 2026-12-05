import test from 'node:test';
import assert from 'node:assert/strict';
import {
  registerDropdownTrigger, registerOpenDropdown, getOpenDropdownCount
} from '../dropdown-manager.js';

function emitter() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, callback, capture) {
      const key = type + ':' + Boolean(capture);
      const list = listeners.get(key) || [];
      list.push(callback);
      listeners.set(key, list);
    },
    removeEventListener(type, callback, capture) {
      const key = type + ':' + Boolean(capture);
      listeners.set(key, (listeners.get(key) || []).filter(item => item !== callback));
    },
    fire(type, event = {}) {
      for (const callback of listeners.get(type + ':true') || []) callback(event);
    }
  };
}

function setup() {
  const doc = {...emitter(), body: {}, documentElement: {}};
  function node(name) {
    return {
      name,
      ownerDocument: doc,
      isConnected: true,
      children: new Set(),
      focusCalls: 0,
      contains(target) {
        return target === this || this.children.has(target);
      },
      focus() { this.focusCalls++; doc.fire('focusin', {target: this}); }
    };
  }
  return {doc, node};
}

test('independent dropdowns stay open when another registered trigger is used', () => {
  const {doc, node} = setup();
  const firstTrigger = node('first trigger');
  const secondTrigger = node('second trigger');
  const firstMenu = node('first menu');
  const secondMenu = node('second menu');
  const closed = [];
  const releaseFirstTrigger = registerDropdownTrigger(firstTrigger);
  const releaseSecondTrigger = registerDropdownTrigger(secondTrigger);

  const releaseFirst = registerOpenDropdown(firstTrigger, firstMenu,
    reason => closed.push('first:' + reason));
  doc.fire('pointerdown', {target: secondTrigger});
  assert.equal(getOpenDropdownCount(doc), 1);
  assert.deepEqual(closed, []);

  const releaseSecond = registerOpenDropdown(secondTrigger, secondMenu,
    reason => closed.push('second:' + reason));
  doc.fire('pointerdown', {target: firstMenu});
  assert.equal(getOpenDropdownCount(doc), 2);
  assert.deepEqual(closed, []);

  doc.fire('keydown', {
    key: 'Escape',
    target: secondMenu,
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  assert.deepEqual(closed, ['second:escape']);
  assert.equal(getOpenDropdownCount(doc), 1);
  assert.equal(secondTrigger.focusCalls, 1);

  doc.fire('keydown', {
    key: 'Escape',
    target: firstMenu,
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  assert.deepEqual(closed, ['second:escape', 'first:escape']);
  assert.equal(getOpenDropdownCount(doc), 0);

  releaseFirst(); releaseSecond();
  releaseFirstTrigger(); releaseSecondTrigger();
  assert.equal(doc.listeners.get('pointerdown:true').length, 0);
  assert.equal(doc.listeners.get('focusin:true').length, 0);
  assert.equal(doc.listeners.get('keydown:true').length, 0);
});

test('outside interaction dismisses all open independent menus', () => {
  const {doc, node} = setup();
  const firstTrigger = node('first trigger');
  const secondTrigger = node('second trigger');
  const firstMenu = node('first menu');
  const secondMenu = node('second menu');
  const closed = [];
  registerDropdownTrigger(firstTrigger);
  registerDropdownTrigger(secondTrigger);
  registerOpenDropdown(firstTrigger, firstMenu, reason => closed.push('first:' + reason));
  registerOpenDropdown(secondTrigger, secondMenu, reason => closed.push('second:' + reason));

  doc.fire('pointerdown', {target: node('outside')});
  assert.deepEqual(closed, ['second:outside', 'first:outside']);
  assert.equal(getOpenDropdownCount(doc), 0);
});

test('closing a parent dropdown closes its nested child first', () => {
  const {doc, node} = setup();
  const parentTrigger = node('parent trigger');
  const parentMenu = node('parent menu');
  const childTrigger = node('child trigger');
  const childMenu = node('child menu');
  parentMenu.children.add(childTrigger);
  const closed = [];

  registerDropdownTrigger(parentTrigger);
  registerDropdownTrigger(childTrigger);
  registerOpenDropdown(parentTrigger, parentMenu,
    reason => closed.push('parent:' + reason));
  registerOpenDropdown(childTrigger, childMenu,
    reason => closed.push('child:' + reason));

  doc.fire('keydown', {
    key: 'Escape',
    target: parentMenu,
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  assert.deepEqual(closed, ['child:parent', 'parent:escape']);
  assert.equal(getOpenDropdownCount(doc), 0);
});

test('duplicate menu registration is rejected without sharing the owner cleanup handle', () => {
  const {doc, node} = setup();
  const trigger = node('trigger');
  const menu = node('menu');
  let dismissals = 0;
  const first = registerOpenDropdown(trigger, menu, () => dismissals++);
  const second = registerOpenDropdown(trigger, menu, () => dismissals++);
  assert.equal(getOpenDropdownCount(doc), 1);
  assert.equal(second, null);
  assert.equal(getOpenDropdownCount(doc), 1);
  first();
  assert.equal(getOpenDropdownCount(doc), 0);
  assert.equal(dismissals, 0);
});

test('one trigger or one menu cannot be claimed by a second open controller', () => {
  const {doc, node} = setup();
  const trigger = node('trigger');
  const otherTrigger = node('other trigger');
  const menu = node('menu');
  const otherMenu = node('other menu');
  const first = registerOpenDropdown(trigger, menu);
  assert.equal(registerOpenDropdown(trigger, otherMenu), null);
  assert.equal(registerOpenDropdown(otherTrigger, menu), null);
  assert.equal(getOpenDropdownCount(doc), 1);
  first();
  assert.equal(getOpenDropdownCount(doc), 0);
});

test('focus moving to a registered trigger preserves the other open menus', () => {
  const {doc, node} = setup();
  const trigger = node('trigger');
  const otherTrigger = node('other trigger');
  const menu = node('menu');
  let dismissed = false;
  registerDropdownTrigger(trigger);
  registerDropdownTrigger(otherTrigger);
  registerOpenDropdown(trigger, menu, () => { dismissed = true; });

  doc.fire('focusin', {target: otherTrigger});
  doc.fire('focusin', {target: doc.body});
  assert.equal(dismissed, false);
  assert.equal(getOpenDropdownCount(doc), 1);

  doc.fire('focusin', {target: node('unrelated focus target')});
  assert.equal(dismissed, true);
  assert.equal(getOpenDropdownCount(doc), 0);
});
