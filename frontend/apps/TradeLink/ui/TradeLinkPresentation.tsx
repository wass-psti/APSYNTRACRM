import { createElement as h, type ComponentProps, type ReactNode } from "react";
import { AppIcon, type AppIconName } from "../../../react/ui/AppIcon";
import { Button } from "../../../react/ui/Button";
import { TradeLinkMark } from "../../../react/ui/TradeLinkMark";

const tabs: Record<string, AppIconName> = {
  create: "plus", documents: "documents", activity: "activity",
  analytics: "analytics", manual: "book-open"
};

const modules: Record<string, AppIconName> = {
  esi: "esi", packing: "packing", delivery: "delivery",
  payment: "payment", quotation: "quotation", po: "po"
};

const decorativeGlyphs: Record<string, AppIconName> = {
  "▦": "brand", "☷": "documents", "◷": "activity", "▥": "analytics",
  "▤": "book-open", "＋": "plus", "›": "chevron-right", "♙": "user",
  "⠿": "grip", "↑": "arrow-up", "↓": "arrow-down", "♲": "remove",
  "↻": "refresh", "↗": "arrow-up-right", "⌕": "search", "✓": "check",
  "→": "arrow-right", "×": "close", "⌄": "chevron-down", "←": "arrow-left", "⋯": "more"
};

const actionIcons: Record<string, AppIconName> = {
  "tradelink-attachment-download": "download",
  "tradelink-attachment-remove": "remove",
  "tradelink-attachment-upload": "upload",
  "tradelink-cheque-clearance": "check-circle",
  "tradelink-document-approve": "check",
  "tradelink-document-check-readiness": "clipboard-check",
  "tradelink-document-open": "eye",
  "tradelink-document-print": "print",
  "tradelink-document-preview-close": "close",
  "tradelink-document-reject": "reject",
  "tradelink-quotation-reject": "reject",
  "tradelink-quotation-request-revision": "edit",
  "tradelink-document-request-revision": "edit",
  "tradelink-document-review": "file-check",
  "tradelink-document-review-stage": "user-check",
  "tradelink-document-repeat": "file-plus",
  "tradelink-document-revision-open": "folder-open",
  "tradelink-document-revision-print": "print",
  "tradelink-document-status-update": "refresh",
  "tradelink-document-submit": "send",
  "tradelink-documents-apply-dates": "calendar-check",
  "tradelink-documents-clear-selection": "close",
  "tradelink-documents-date": "calendar",
  "tradelink-documents-delete-selection": "remove",
  "tradelink-documents-export-selection": "download",
  "tradelink-documents-hide-selection": "eye-off",
  "tradelink-documents-module": "filter",
  "tradelink-documents-next": "chevron-right",
  "tradelink-documents-previous": "chevron-left",
  "tradelink-documents-refresh": "refresh",
  "tradelink-documents-search": "search",
  "tradelink-documents-unhide-selection": "eye",
  "tradelink-draft-add-line": "plus",
  "tradelink-draft-add-note": "message-plus",
  "tradelink-draft-archive": "archive",
  "tradelink-draft-clear": "restore",
  "tradelink-draft-move-line": "arrow-up",
  "tradelink-draft-new": "file-plus",
  "tradelink-draft-open": "edit",
  "tradelink-draft-remove-line": "remove",
  "tradelink-draft-restore": "restore",
  "tradelink-draft-section": "list",
  "tradelink-draft-submit": "save",
  "tradelink-operational-checked": "check",
  "tradelink-operational-complete": "check-circle",
  "tradelink-operational-delivered": "delivery",
  "tradelink-operational-received": "package",
  "tradelink-operational-reopen": "restore",
  "tradelink-activity-refresh": "refresh",
  "tradelink-analytics-refresh": "refresh"
};

const iconOnlyActions = new Set([
  "tradelink-draft-move-line",
  "tradelink-draft-remove-line",
  "tradelink-draft-add-line"
]);

const destructiveActions = new Set([
  "tradelink-attachment-remove",
  "tradelink-document-reject",
  "tradelink-quotation-reject",
  "tradelink-documents-delete-selection",
  "tradelink-draft-archive",
  "tradelink-draft-remove-line"
]);

const primaryActions = new Set([
  "tradelink-document-approve",
  "tradelink-document-submit",
  "tradelink-draft-submit"
]);

/** Translate only known, UI-owned presentation slots; leave data and actions intact. */
export function renderTradeLinkPresentation(
  node: Element, tag: string, props: Record<string, unknown>, children: ReactNode[]
): ReactNode | undefined {
  const parent = node.parentElement;
  let icon: AppIconName | undefined;

  // The portal mark is the application's own artwork, not a generic icon.
  if (node.matches(".tl-reference-logo"))
    return h(tag, props, <TradeLinkMark size={26} />);
  if (node.matches(".tl-module-short")) {
    const name = parent?.getAttribute("data-tl-module-nav") || "";
    if (Object.hasOwn(modules, name)) icon = modules[name];
  } else if (node.matches(".tl-module-chevron")) icon = "chevron-right";
  else if (node.matches(".tl-reference-document-icon")) icon = "quotation";
  else if (node.matches(".tl-doc-visibility-icon")) {
    icon = node.parentElement?.classList.contains("tl-doc-visibility-status--hidden")
      ? "eye-off"
      : "eye";
  } else if (node.matches(".tl-ref-item-handle")) icon = "grip";
  else if (
    node.matches(".tl-reference-portal-links span[aria-hidden]") &&
    parent?.hasAttribute("data-tl-tab")
  ) {
    const name = parent.getAttribute("data-tl-tab") || "";
    if (Object.hasOwn(tabs, name)) icon = tabs[name];
  } else if (node.closest('.tl-reference-portal [aria-hidden="true"]')) {
    const glyph = node.textContent?.trim() || "";
    if (Object.hasOwn(decorativeGlyphs, glyph)) icon = decorativeGlyphs[glyph];
  }

  if (icon) {
    return h(tag, props, <AppIcon name={icon} size={node.matches(".tl-module-short") ? 19 : 17} />);
  }

  if (tag === "a" && node.matches(".tl-reference-back-documents")) {
    return h(tag, props, <AppIcon name="arrow-left" size={16} />, ...children);
  }

  if (tag !== "button") return undefined;

  const action = node.getAttribute("data-action") || "";
  const title = node.getAttribute("title") || "";
  let actionIcon = actionIcons[action];
  let iconOnly = iconOnlyActions.has(action) && !!node.getAttribute("aria-label");

  if (node.matches(".tl-reference-save")) actionIcon = "save";
  else if (node.matches(".tl-reference-tool")) {
    actionIcon = title.startsWith("Templates") ? "templates" : "print";
  } else if (node.matches(".tl-ref-add-blank")) actionIcon = "plus";
  else if (node.matches(".tl-ref-add-note")) actionIcon = "message-plus";
  else if (node.matches(".tl-ref-apply-filter")) actionIcon = "calendar-check";
  else if (node.matches(".tl-reference-new-draft")) actionIcon = "file-plus";
  else if (node.matches(".tl-ref-row-action-trigger")) {
    actionIcon = "more";
    iconOnly = true;
  }

  if (!actionIcon) return undefined;

  if (action === "tradelink-draft-move-line") {
    actionIcon = node.getAttribute("data-direction") === "up" ? "arrow-up" : "arrow-down";
  } else if (action === "tradelink-documents-module") {
    const module = node.getAttribute("data-module") || "";
    actionIcon = Object.hasOwn(modules, module) ? modules[module] : "filter";
  }

  const variant = destructiveActions.has(action)
    ? "destructive"
    : primaryActions.has(action) || node.matches(".tl-reference-save")
      ? "default"
      : iconOnly ? "ghost" : "outline";

  const buttonProps = {
    ...props,
    variant,
    size: iconOnly ? "icon" : "sm",
    className: [String(props.className || ""), "tl-action-button"].filter(Boolean).join(" ")
  } as ComponentProps<typeof Button>;

  const hasDecorativeIcon = Array.from(node.querySelectorAll('[aria-hidden="true"]'))
    .some(child => Object.hasOwn(decorativeGlyphs, child.textContent?.trim() || ""));

  const label = iconOnly ? [] : children.map(child =>
    typeof child === "string"
      ? child.replace(/^\s*[▦☷◷▥▤♙♲⠿↑↓＋›✓×⌕↻↗⌄←→]\s*/u, "")
      : child
  );

  return h(
    Button,
    buttonProps,
    ...(hasDecorativeIcon ? [] : [<AppIcon name={actionIcon} size={16} />]),
    ...label
  );
}
