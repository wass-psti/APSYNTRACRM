import { createContext, createElement as h, useContext, useMemo } from "react";
import "./styles.css";
import { TradeLinkPaymentBankField } from "./TradeLinkPaymentBanks";

const PaymentBankContext = createContext(null);
function PaymentBankField(props) {
  return h(TradeLinkPaymentBankField, { ...props, directory: useContext(PaymentBankContext) });
}
import { TradeLinkRichDescription } from "./TradeLinkRichDescription";
import { renderTradeLinkPresentation } from "./TradeLinkPresentation";
import { TradeLinkPartyDirectoryContext, TradeLinkPartyPicker } from "./TradeLinkPartyPicker";

function childArray(children) {
  if (children === null || children === undefined) return [];
  return Array.isArray(children) ? children : [children];
}

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
  "meta", "param", "source", "track", "wbr"
]);

const DROP_TAGS = new Set(["script"]);



const BOOLEAN_ATTRIBUTES = new Set([
  "autofocus", "checked", "disabled", "hidden", "multiple", "novalidate",
  "open", "readonly", "required"
]);

const ATTRIBUTE_NAMES = Object.freeze({
  acceptcharset: "acceptCharset",
  autocapitalize: "autoCapitalize",
  autocomplete: "autoComplete",
  autofocus: "autoFocus",
  cellpadding: "cellPadding",
  cellspacing: "cellSpacing",
  class: "className",
  colspan: "colSpan",
  contenteditable: "contentEditable",
  crossorigin: "crossOrigin",
  datetime: "dateTime",
  enctype: "encType",
  fillrule: "fillRule",
  "fill-rule": "fillRule",
  "fill-opacity": "fillOpacity",
  "clip-path": "clipPath",
  "clip-rule": "clipRule",
  formnovalidate: "formNoValidate",
  formaction: "formAction",
  formenctype: "formEncType",
  formmethod: "formMethod",
  formtarget: "formTarget",
  for: "htmlFor",
  srcdoc: "srcDoc",
  inputmode: "inputMode",
  maxlength: "maxLength",
  minlength: "minLength",
  novalidate: "noValidate",
  readonly: "readOnly",
  rowspan: "rowSpan",
  spellcheck: "spellCheck",
  srcset: "srcSet",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-opacity": "strokeOpacity",
  "stroke-width": "strokeWidth",
  tabindex: "tabIndex",
  viewbox: "viewBox",
  "xlink:href": "xlinkHref"
});

function reactStyle(element) {
  if (!element.style || !element.style.length) return undefined;

  const result = {};
  for (let index = 0; index < element.style.length; index += 1) {
    const property = element.style.item(index);
    const name = property.startsWith("--")
      ? property
      : property.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const value = element.style.getPropertyValue(property).trim();

    if (/expression\s*\(|url\s*\(\s*['"]?javascript:/i.test(value)) {
      continue;
    }
    result[name] = value;
  }
  return result;
}

// A changed status message can insert a sibling before the register or preview.
// Give these signed presentation boundaries stable keys and child paths.
function repositoryKey(element) {
  if (element.matches(".tl-document-list-pane")) return "document-list-pane";
  if (element.matches(".tl-document-detail-view")) {
    const documentId = element.getAttribute("data-document-id");
    if (documentId) return "document-preview-" + documentId;
  }
  if (element.hasAttribute("data-tradelink-domain-record")) {
    const documentId = element.getAttribute("data-document-id");
    if (documentId) return "document-row-" + documentId;
  }
  return null;
}

function nodeKey(element, path) {
  if (element.id) return "id-" + element.id;
  const stableKey = repositoryKey(element);
  if (stableKey) return stableKey;

  if (element.matches?.("[data-tradelink-line-item]")) {
    const lineId = element.querySelector('[name="lineId"]')?.value;
    if (lineId) return "line-" + lineId;
  }

  const recordId = element.getAttribute("data-id") ||
    element.getAttribute("data-document-id");
  if (recordId && element.hasAttribute("data-tradelink-record")) {
    return "record-" + recordId;
  }

  const action = element.getAttribute("data-action");
  if (action) {
    return "action-" + [
      action,
      recordId || "",
      element.getAttribute("data-stage") || "",
      element.getAttribute("data-direction") || "",
      path
    ].join("-");
  }

  return "node-" + path;
}

function reactProps(element, tag, path) {
  const props = { key: nodeKey(element, path) };

  for (const attribute of Array.from(element.attributes)) {
    const sourceName = attribute.name.toLowerCase();
    const value = attribute.value;

    if (
      sourceName.startsWith("on") ||
      sourceName === "dangerouslysetinnerhtml" ||
      sourceName === "selected"
    ) {
      continue;
    }

    if (sourceName === "style") {
      const style = reactStyle(element);
      if (style) props.style = style;
      continue;
    }

    const name = ATTRIBUTE_NAMES[sourceName] || sourceName;

    if (tag === "input" && sourceName === "value") {
      props.defaultValue = value;
      continue;
    }

    if (tag === "input" && sourceName === "checked") {
      props.defaultChecked = true;
      continue;
    }

    if (BOOLEAN_ATTRIBUTES.has(sourceName)) {
      props[name] = true;
      continue;
    }

    props[name] = value;
  }

  if (tag === "textarea") {
    props.defaultValue = element.value ?? element.textContent ?? "";
  }

  if (tag === "select") {
    const selected = Array.from(element.options || [])
      .filter(option => option.selected)
      .map(option => option.value);
    props.defaultValue = element.multiple
      ? selected
      : (selected[0] ?? element.value ?? "");
  }

  return props;
}

function TradeLinkFormSection({ tag, elementProps, children }) {
  return h(tag, {
    ...elementProps,
    "data-tl-react-section": elementProps.id || "document-section"
  }, ...childArray(children));
}

function TradeLinkDocumentForm({ elementProps, children }) {
  return h("form", {
    ...elementProps,
    "data-tl-react-form": "true"
  }, ...childArray(children));
}

function TradeLinkDocumentEditor({ documentType, children }) {
  const type = documentType || "quotation";
  return h("div", {
    className: "tl-react-document-editor tl-react-" + type + "-editor",
    "data-tl-react-component": "document-editor",
    "data-tl-document-type": type
  }, ...childArray(children));
}

function toReactNode(node, path) {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1) return null;

  const tag = node.namespaceURI === "http://www.w3.org/2000/svg"
    ? node.tagName
    : node.tagName.toLowerCase();
  const tagName = tag.toLowerCase();
  if (DROP_TAGS.has(tagName)) return null;

  const props = reactProps(node, tagName, path);
  const key = props.key;
  delete props.key;

  const childPath = repositoryKey(node) || path;
  const children = VOID_TAGS.has(tagName) || tagName === "textarea"
    ? []
    : Array.from(node.childNodes)
      .map((child, index) => toReactNode(child, childPath + "-" + index))
      .filter(child => child !== null);

  if (tagName === "form" && node.hasAttribute("data-tradelink-draft-form")) {
    return h(TradeLinkDocumentForm, {
      key,
      elementProps: props
    }, ...childArray(children));
  }

  if (
    ["section", "fieldset", "details"].includes(tagName) &&
    (node.classList.contains("tl-reference-form-section") ||
      node.classList.contains("tl-reference-items") ||
      node.classList.contains("tl-reference-totals") ||
      node.classList.contains("tl-reference-approval") ||
      node.classList.contains("tl-reference-official-terms"))
  ) {
    return h(TradeLinkFormSection, {
      key,
      tag,
      elementProps: props
    }, ...childArray(children));
  }

  if (
    tagName === "section" &&
    node.classList.contains("tl-draft-panel") &&
    node.classList.contains("tl-reference-editor")
  ) {
    const documentType =
      node.querySelector('[name="documentType"]')?.value || "quotation";
    return h(TradeLinkDocumentEditor, {
      key: "document-editor-" + documentType,
      documentType
    }, h(tag, { ...props, key }, ...childArray(children)));
  }

  if (node.hasAttribute("data-tl-payment-bank-picker")) return h(PaymentBankField, {
    key, initialId: node.querySelector('[name="paymentBankAccountId"]')?.value || "",
    persistedId: node.getAttribute("data-persisted-bank") || "",
    issuerId: node.getAttribute("data-issuer"), currency: node.getAttribute("data-currency")
  });

  if (tagName === "textarea" && node.hasAttribute("data-tl-rich-description"))
    return h(TradeLinkRichDescription, { key, source: props });

  const partyKind = node.getAttribute("data-tl-party-picker");
  if (partyKind === "client" || partyKind === "supplier")
    return h(TradeLinkPartyPicker, { key, kind: partyKind });

  const presentation = renderTradeLinkPresentation(node, tagName, { ...props, key }, children);
  if (presentation !== undefined) return presentation;
  return h(tag, { ...props, key }, ...childArray(children));
}

function parseTradeLinkMarkup(markup) {
  if (typeof globalThis.DOMParser !== "function") {
    throw new Error("The browser HTML parser is unavailable.");
  }

  const document = new globalThis.DOMParser()
    .parseFromString(String(markup ?? ""), "text/html");

  return Array.from(document.body.childNodes)
    .map((node, index) => toReactNode(node, "root-" + index))
    .filter(node => node !== null);
}

function TradeLinkPortalShell({ screen, children }) {
  return h("div", {
    className: "tl-react-app-root",
    "data-tl-react-root": "true",
    "data-tl-renderer": "react",
    "data-tl-react-screen": screen
  }, h("div", {
    key: screen,
    className: "tl-react-screen",
    "data-tl-screen-content": screen
  }, ...childArray(children)));
}

export function TradeLinkApp({ html = "", screen = "drafts", partyDirectory = null, paymentBankDirectory = null }) {
  const content = useMemo(() => parseTradeLinkMarkup(html), [html]);
  return h(TradeLinkPartyDirectoryContext.Provider, { value: partyDirectory },
    h(PaymentBankContext.Provider, { value: paymentBankDirectory },
      h(TradeLinkPortalShell, { screen }, ...content)));
}
