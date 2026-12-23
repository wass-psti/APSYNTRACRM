import { createElement as h, Fragment } from "react";
import { LogAvatar, LogIcon } from "./TimeTrackerLogRegister.js";

export const locations = values => values.map(value => ({ value, label: value }));
export const grid = (...children) => h("div", { className: "tt-admin-grid tt-admin-grid-two" }, ...children);
export const section = (title, ...children) => h("section", { className: "tt-admin-field-section" }, h("h4", null, title), ...children);
export function inputField(label, name, value = "", props = {}) {
  return h("label", { className: "tt-admin-field" }, h("span", null, label), h("input", { name, type: "text", defaultValue: value ?? "", ...props }));
}
export function selectField(label, name, items, value, { bulk = false, disabled = false, required = !bulk, emptyLabel = null, className = "tt-admin-field" } = {}) {
  return h("label", { className }, h("span", null, label),
    h("select", { name, defaultValue: value ?? "", disabled, required },
      (bulk || emptyLabel !== null) && h("option", { value: "" }, bulk ? "No change" : emptyLabel),
      items.map(item => h("option", { key: item.value, value: item.value, disabled: item.disabled }, item.label))));
}
export function textField(label, name, value = "", props = {}) {
  return h("label", { className: "tt-admin-field" }, h("span", null, label), h("textarea", { name, maxLength: 500, defaultValue: value ?? "", ...props }));
}
export function recordContext({ row, name, meta, status, completed }) {
  return h("div", { className: "tt-admin-record-context" },
    h(LogAvatar, { row: { name, ownerId: row?.ownerId ?? row?.userId }, className: "tt-admin-record-avatar" }),
    h("div", null, h("strong", null, name), h("small", null, meta)),
    h("span", { className: "tt-admin-record-status", "data-completed": completed }, status));
}
export function AdminForm({ title, description, eyebrow, modePill, busy, error, fieldsDisabled = busy, submitDisabled = busy, submitLabel, footnote, formProps = {}, bodyProps = {}, backdropClass = "", headingClass = "", icon, warning, children }) {
  const heading = h("div", { className: "tt-admin-editor-title-group" },
    eyebrow && h("span", { className: "tt-admin-eyebrow" }, eyebrow),
    modePill && h("span", { className: "tt-admin-mode-pill" }, modePill),
    h("h3", { id: "tt-admin-editor-title" }, title),
    description && h("p", { id: formProps["aria-describedby"] === "tt-edit-record-subtitle" ? "tt-edit-record-subtitle" : undefined }, description));
  return h("div", { className: "tt-admin-editor-backdrop" + (backdropClass ? " " + backdropClass : ""), "data-tt-admin-backdrop": "" },
    h("form", { id: "tt-attendance-admin-form", className: "tt-admin-editor", role: "dialog", "aria-modal": true, "aria-labelledby": "tt-admin-editor-title", "data-tt-admin-dialog": "", ...formProps },
      h("header", { className: "tt-admin-editor-head" },
        headingClass ? h("div", { className: headingClass }, h("span", { className: icon === "add" ? "tt-manual-add-icon" : "tt-edit-record-icon", "aria-hidden": true }, h(LogIcon, { name: icon })), heading) : heading,
        h("button", { type: "button", className: "tt-admin-close", "data-action": "tt-log-admin-cancel", disabled: busy, "aria-label": "Close editor" }, "×")),
      error && h("p", { className: "tt-admin-error", role: "alert" }, error),
      warning,
      h("fieldset", { className: "tt-admin-editor-fields", disabled: fieldsDisabled }, h("div", { className: "tt-admin-editor-body", ...bodyProps }, children)),
      h("footer", { className: "tt-admin-editor-actions" }, h("span", { className: "tt-admin-editor-footnote" }, footnote),
        h("div", null,
          h("button", { type: "button", className: "secondary", "data-action": "tt-log-admin-cancel", disabled: busy }, "Cancel"),
          h("button", { type: "submit", className: "primary", disabled: submitDisabled }, submitLabel)))));
}
export { h, Fragment };
