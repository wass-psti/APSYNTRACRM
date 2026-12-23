import test from 'node:test';
import assert from 'node:assert/strict';
import { createToolTraceabilityDialogHost } from '../apps/ToolTraceability/dashboard.js';

function fakeNode(doc) {
  const attributes = new Map();
  return {
    ownerDocument: doc,
    parentNode: null,
    children: [],
    className: '',
    append(child) {
      child.parentNode?.children.splice(child.parentNode.children.indexOf(child), 1);
      child.parentNode = this;
      this.children.push(child);
    },
    remove() {
      if (!this.parentNode) return;
      const siblings = this.parentNode.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentNode = null;
    },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    removeAttribute(name) { attributes.delete(name); }
  };
}

test('management dialog is hosted outside the application panel and follows its theme', () => {
  let observerCallback;
  let disconnected = false;
  const doc = {
    body: null,
    documentElement: null,
    defaultView: {
      MutationObserver: class {
        constructor(callback) { observerCallback = callback; }
        observe() {}
        disconnect() { disconnected = true; }
      }
    },
    createElement() { return fakeNode(doc); }
  };
  doc.body = fakeNode(doc);
  doc.documentElement = fakeNode(doc);
  doc.documentElement.setAttribute('data-aps-monday-theme', 'dark');
  const root = fakeNode(doc);
  const dialog = fakeNode(doc);
  const hiddenApplicationPanel = fakeNode(doc);
  hiddenApplicationPanel.append(root);
  root.append(dialog);

  const host = createToolTraceabilityDialogHost(root, dialog);
  const dialogHost = doc.body.children[0];

  assert.equal(dialog.parentNode, dialogHost);
  assert.equal(dialogHost.parentNode, doc.body);
  assert.equal(dialogHost.className, 'ttr-dialog-host');
  assert.equal(dialogHost.getAttribute('data-theme'), 'dark');
  assert.equal(root.children.includes(dialog), false);

  doc.documentElement.setAttribute('data-aps-monday-theme', 'light');
  observerCallback();
  assert.equal(dialogHost.getAttribute('data-theme'), 'light');

  host.dispose();
  assert.equal(dialogHost.parentNode, null);
  assert.equal(dialog.parentNode, dialogHost);
  assert.equal(disconnected, true);
});
