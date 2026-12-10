import { createElement as h, useMemo } from "react";
import "./styles.css";

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
  "meta", "param", "source", "track", "wbr"
]);

const DROP_TAGS = new Set([
  "embed", "iframe", "link", "meta", "noscript", "object", "script", "style",
  "template"
]);

const ALLOWED_TAGS = new Set([
  "a", "abbr", "address", "article", "aside", "b", "blockquote", "br",
  "button", "caption", "code", "col", "colgroup", "dd", "del", "details",
  "div", "dl", "dt", "em", "fieldset", "figcaption", "figure", "footer",
  "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "i", "img",
  "input", "label", "legend", "li", "main", "mark", "nav", "ol", "optgroup",
  "option", "output", "p", "picture", "pre", "progress", "section", "select",
  "small", "source", "span", "strong", "sub", "summary", "sup", "svg", "g",
  "path", "circle", "rect", "line", "polyline", "polygon", "defs", "use",
  "title", "desc", "table", "tbody", "td", "tfoot", "th", "thead", "time",
  "tr", "u", "ul"
]);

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
  formnovalidate: "formNoValidate",
  formaction: "formAction",
  formenctype: "formEncType",
  formmethod: "formMethod",
  formtarget: "formTarget",
  for: "htmlFor",
  height: "height",
  inputmode: "inputMode",
  maxlength: "maxLength",
  minlength: "minLength",
  novalidate: "noValidate",
  readonly: "readOnly",
  rowspan: "rowSpan",
  spellcheck: "spellCheck",
  srcset: "srcSet",
  strokeLinecap: "strokeLinecap",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-width": "strokeWidth",
  tabindex: "tabIndex",
  viewbox: "viewBox",
  width: "width",
  "xlink:href": "xlinkHref"
});

function reactStyle(element) {
  const style = element.style;
  if (!style || !style.length) return undefined;

  const result = {};
  for (let index = 0; index < style.length; index += 1) {
    const property = style.item(index);
    const name = property.startsWith("--")
      ? property
      : property.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    result[name] = style.getPropertyValue(property).trim();
  }
  return result;
}

function stableKey(element, path) {
  if (element.id) return element.id;

  if (element.matches?.("[data-tradelink-line-item]")) {
    const lineId = element.querySelector('[name="lineId"]')?.value;
    if (lineId) return "line-" + lineId;
  }

  const action = element.getAttribute("data-action");
  if (action) {
    return "action-" + action + "-" +
      (element.getAttribute("data-id") || path);
  }

  return element.tagName.toLowerCase() + "-" + path;
}

function reactProps(element, tag) {
  const props = { key: stableKey(element, "node") };

  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.name.toLowerCase();
    const value = attribute.value;

    if (name.startsWith("on") || name === "selected") continue;

    if (name === "style") {
      const style = reactStyle(element);
      if (style) props.style = style;
      continue;
    }

    if ((name === "href" || name === "src") &&
        /^\s*javascript:/i.test(value)) {
      continue;
    }

    if (tag === "input" && name === "value") {
      props.defaultValue = value;
      continue;
    }

    if (tag === "input" && name === "checked") {
      props.defaultChecked = true;
      continue;
    }

    if (BOOLEAN_ATTRIBUTES.has(name)) {
      props[ATTRIBUTE_NAMES[name] || name] = true;
      continue;
    }

    props[ATTRIBUTE_NAMES[name] || name] = value;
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

function toReactNode(node, path) {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1) return null;

  const tag = node.tagName.toLowerCase();

  if (DROP_TAGS.has(tag)) return null;

  if (!ALLOWED_TAGS.has(tag)) {
    return Array.from(node.childNodes)
      .map((child, index) => toReactNode(child, path + "-" + index))
      .filter(child => child !== null);
  }

  const props = reactProps(node, tag);
  const children = VOID_TAGS.has(tag) || tag === "textarea"
    ? []
    : Array.from(node.childNodes)
      .map((child, index) => toReactNode(child, path + "-" + index))
      .filter(child => child !== null);

  const element = h(tag, props, ...children);

  if (tag === "section" &&
      node.classList.contains("tl-draft-panel") &&
      node.classList.contains("tl-reference-editor")) {
    const documentType =
      node.querySelector('[name="documentType"]')?.value || "quotation";
    return h(TradeLinkDocumentEditor, {
      key: "document-editor-" + documentType,
      documentType
    }, element);
  }

  return element;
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

function TradeLinkDocumentEditor({ documentType, children }) {
  const quotation = documentType === "quotation";
  return h("div", {
    className: "tl-react-document-editor" +
      (quotation ? " tl-react-quotation-editor" : ""),
    "data-tl-react-component": quotation
      ? "quotation-editor"
      : "document-editor",
    "data-tl-document-type": documentType
  }, children);
}

function TradeLinkPortalShell({ screen, children }) {
  return h("div", {
    className: "tl-react-app-root",
    "data-tl-react-root": "true",
    "data-tl-renderer": "react",
    "data-tl-react-screen": screen
  }, children);
}

export function TradeLinkApp({ html = "", screen = "drafts" }) {
  const content = useMemo(() => parseTradeLinkMarkup(html), [html]);
  return h(TradeLinkPortalShell, { screen }, ...content);
}
