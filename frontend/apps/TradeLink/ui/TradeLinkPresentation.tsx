import { createElement as h, type ComponentProps, type ReactNode } from "react";
import { AppIcon, type AppIconName } from "../../../react/ui/AppIcon";
import { Button } from "../../../react/ui/Button";

const tabs: Record<string, AppIconName> = {
  create: "plus", documents: "documents", activity: "activity",
  analytics: "analytics", manual: "book-open"
};
const modules: Record<string, AppIconName> = {
  esi: "esi", packing: "packing", delivery: "delivery",
  payment: "payment", quotation: "quotation", po: "po"
};

/** Translate only known, UI-owned presentation slots; leave data and actions intact. */
export function renderTradeLinkPresentation(
  node: Element, tag: string, props: Record<string, unknown>, children: ReactNode[]
): ReactNode | undefined {
  const parent = node.parentElement;
  let icon: AppIconName | undefined;
  if (node.matches(".tl-reference-logo")) icon = "brand";
  else if (node.matches(".tl-module-short")) {
    const name = parent?.getAttribute("data-tl-module-nav") || "";
    if (Object.hasOwn(modules, name)) icon = modules[name];
  } else if (node.matches(".tl-module-chevron")) icon = "chevron-right";
  else if (node.matches(".tl-reference-document-icon")) icon = "quotation";
  else if (node.matches(".tl-ref-item-handle")) icon = "grip";
  else if (node.matches(".tl-reference-approval-creator > span[aria-hidden]")) icon = "user";
  else if (node.matches(".tl-reference-portal-links span[aria-hidden]") && parent?.hasAttribute("data-tl-tab")) {
    const name = parent.getAttribute("data-tl-tab") || "";
    if (Object.hasOwn(tabs, name)) icon = tabs[name];
  }
  if (icon) return h(tag, props, <AppIcon name={icon} size={20} />);

  if (tag !== "button") return undefined;
  const action = node.getAttribute("data-action");
  const title = node.getAttribute("title") || "";
  let actionIcon: AppIconName | undefined;
  let iconOnly = false;
  let variant: "default" | "outline" | "ghost" | "destructive" = "outline";
  if (node.matches(".tl-reference-save") || action === "tradelink-draft-submit") {
    actionIcon = "save"; variant = "default";
  } else if (node.matches(".tl-reference-tool")) {
    actionIcon = title.startsWith("Templates") ? "templates" : "print";
  } else if (action === "tradelink-draft-move-line") {
    actionIcon = node.getAttribute("data-direction") === "up" ? "arrow-up" : "arrow-down";
    iconOnly = !!node.getAttribute("aria-label"); variant = "ghost";
  } else if (action === "tradelink-draft-remove-line") {
    actionIcon = "remove"; iconOnly = !!node.getAttribute("aria-label"); variant = "destructive";
  } else if (action === "tradelink-draft-add-line") {
    actionIcon = "plus"; iconOnly = !!node.getAttribute("aria-label");
  }
  if (!actionIcon) return undefined;
  const buttonProps = {
    ...props, variant, size: iconOnly ? "icon" : "default"
  } as ComponentProps<typeof Button>;
  const label = iconOnly ? [] : children.map(child =>
    typeof child === "string" ? child.replace(/^\s*＋\s*/, "") : child
  );
  return h(Button, buttonProps, <AppIcon name={actionIcon} size={16} />, ...label);
}
