import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildGlobalSearchResults,
  startGlobalSearch,
} from "../global-search.js";

test("native application shortcuts preserve same-name standalone boards", () => {
  const boards = ["trashed", "archived", "active"].map((status) => ({
    id: status, status, name: "Field Service",
  }));
  const navigation = [{title: "Field Service", href: "#/field-service", isApplication: true}];
  assert.deepEqual(buildGlobalSearchResults("", {boards,navigation}).map(row=>row.href),["#/field-service"]);
  const found=buildGlobalSearchResults("field service",{boards,navigation});
  assert.equal(found[0].href,"#/field-service");
  assert.deepEqual(found.filter(row=>row.type==="board").map(row=>row.id),["archived","active"]);
});

// Exercise the real document-level handlers while the native fallback is
// active. No browser, remote records, stylesheet or React bundle is required.
function fallbackDocument() {
  const controls = [];
  const listeners = new Map();
  const doc = {
    defaultView: {},
    querySelectorAll: () => [],
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: (name) => listeners.delete(name),
    createElement() {
      const node = {
        ownerDocument: doc,
        dataset: {},
        classList: { add() {}, remove() {}, toggle() {} },
        children: [],
        append(...children) {
          this.children.push(...children);
        },
        replaceChildren() {
          this.children = [];
        },
        remove() {},
        setAttribute(name, value) {
          this[name] = value;
        },
        removeAttribute(name) {
          delete this[name];
        },
        querySelectorAll() {
          return this.children;
        },
        addEventListener() {},
        removeEventListener() {},
        focus() {
          doc.activeElement = this;
        },
      };
      controls.push(node);
      return node;
    },
  };
  doc.body = doc.createElement();
  const find = (name) =>
    controls.find((node) => node.className === "aps-global-search-" + name);
  function keydown(key, isComposing = false) {
    const event = {
      target: doc.activeElement,
      key,
      isComposing,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {},
    };
    listeners.get("keydown")(event);
    return event.defaultPrevented;
  }
  return { doc, keydown, find };
}

test("search wraps to the final item and preserves IME and close button activation", async () => {
  const { doc, keydown, find } = fallbackDocument();
  const selected = [];
  const controller = startGlobalSearch({
    root: doc.body,
    getScope: () => ({ userId: "u", workspaceId: "w" }),
    getNavigation: () =>
      ["first", "second", "third"].map((title) => ({
        title,
        href: "#/" + title,
      })),
    navigate: (item) => selected.push(item.title),
  });
  try {
    await controller.open();
    assert.equal(keydown("ArrowUp"), true);
    assert.equal(
      find("input")["aria-activedescendant"],
      "aps-global-search-option-2",
    );
    assert.equal(keydown("Enter", true), false);
    assert.equal(keydown("Tab"), true);
    assert.equal(doc.activeElement, find("close"));
    assert.equal(keydown("Enter"), false);
    assert.deepEqual(selected, []);
    assert.equal(keydown("Tab"), true);
    assert.equal(keydown("Enter"), true);
    assert.deepEqual(selected, ["third"]);
  } finally {
    controller.destroy();
  }
});
