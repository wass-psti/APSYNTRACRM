import { createElement as h } from "react";
import {lucideIconNodes,resolveLucideIconName} from "../../../lucide-icon-system.js?v=cp-crm-icon-01";
import "./styles/tokens.css";
import "./styles/components.css";

const buttonVariants = new Set(["primary", "secondary", "ghost", "danger"]);
const buttonSizes = new Set(["small", "medium", "large"]);
const badgeTones = new Set(["neutral", "info", "success", "warning", "danger"]);

function joinClasses(...values) {
  return values.filter(Boolean).join(" ");
}

export function Icon({
  name = "activity",
  size = 16,
  strokeWidth = 1.8,
  className = "",
  label,
}) {
  const iconName = resolveLucideIconName(name, "activity");
  const definition = lucideIconNodes(iconName, "activity");
  const toReactAttribute = (key) =>
    key.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
  return h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      className: joinClasses("ic-lucide-icon", className),
      "data-lucide": iconName,
      role: label ? "img" : undefined,
      "aria-label": label,
      "aria-hidden": label ? undefined : "true",
      focusable: "false",
    },
    ...definition.map(([tag, attributes], index) =>
      h(
        tag,
        {
          ...Object.fromEntries(
            Object.entries(attributes).map(([key, value]) => [
              toReactAttribute(key),
              value,
            ]),
          ),
          key: index,
        },
      ),
    ),
  );
}

export function Button({
  variant = "secondary",
  size = "medium",
  type = "button",
  className = "",
  children,
  ...props
}) {
  const safeVariant = buttonVariants.has(variant) ? variant : "secondary";
  const safeSize = buttonSizes.has(size) ? size : "medium";

  return h(
    "button",
    {
      ...props,
      type,
      className: joinClasses(
        "ic-ui-button",
        "ic-ui-button--" + safeVariant,
        "ic-ui-button--" + safeSize,
        className,
      ),
    },
    children,
  );
}

export function Badge({
  tone = "neutral",
  children,
  className = "",
  ...props
}) {
  const safeTone = badgeTones.has(tone) ? tone : "neutral";

  return h(
    "span",
    {
      ...props,
      className: joinClasses(
        "ic-ui-badge",
        "ic-ui-badge--" + safeTone,
        className,
      ),
    },
    children,
  );
}

const statusTones = {
  Open: "info",
  Published: "info",
  "In Progress": "info",
  "Waiting for Input": "warning",
  Closed: "success",
  Resolved: "success",
  Rejected: "danger",
  Blocked: "danger",
};

const statusIcons = {
  Open: "circle-dot",
  "In Progress": "clock",
  "Waiting for Input": "clock",
  Closed: "circle-check",
};

export function StatusBadge({ status, className = "" }) {
  return h(
    Badge,
    { tone: statusTones[status] || "neutral", className },
    statusIcons[status]
      ? h(Icon, { name: statusIcons[status], size: 13 })
      : null,
    h("span", null, status),
  );
}

export function SurfaceCard({
  title,
  description,
  actions,
  children,
  className = "",
}) {
  const hasHeader = title || description || actions;

  return h(
    "section",
    {
      className: joinClasses("ic-ui-card", className),
    },
    hasHeader
      ? h(
          "header",
          { className: "ic-ui-card__header" },
          h(
            "div",
            { className: "ic-ui-card__heading" },
            title ? h("h2", { className: "ic-ui-card__title" }, title) : null,
            description
              ? h("p", { className: "ic-ui-card__description" }, description)
              : null,
          ),
          actions
            ? h("div", { className: "ic-ui-card__actions" }, actions)
            : null,
        )
      : null,
    h("div", { className: "ic-ui-card__content" }, children),
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = "",
}) {
  return h(
    "header",
    { className: joinClasses("ic-ui-page-header", className) },
    eyebrow
      ? h("p", { className: "ic-ui-page-header__eyebrow" }, eyebrow)
      : null,
    h(
      "div",
      { className: "ic-ui-page-header__row" },
      h(
        "div",
        { className: "ic-ui-page-header__copy" },
        h("h1", { className: "ic-ui-page-header__title" }, title),
        description
          ? h("p", { className: "ic-ui-page-header__description" }, description)
          : null,
      ),
      actions
        ? h("div", { className: "ic-ui-page-header__actions" }, actions)
        : null,
    ),
  );
}

export function SectionNav({
  items = [],
  activeId = "",
  onSelect,
  label = "INTRACOM sections",
}) {
  return h(
    "nav",
    {
      className: "ic-ui-section-nav",
      "aria-label": label,
    },
    h(
      "div",
      { className: "ic-ui-section-nav__list" },
      items.map((item) =>
        h(
          Button,
          {
            key: item.id,
            variant: "ghost",
            size: "medium",
            className: "ic-ui-section-nav__item",
            disabled: Boolean(item.disabled),
            "aria-current": activeId === item.id ? "page" : undefined,
            onClick: () => onSelect?.(item.id),
          },
          item.label,
        ),
      ),
    ),
  );
}

export function EmptyState({ title, description, action, className = "" }) {
  return h(
    "section",
    {
      className: joinClasses("ic-ui-empty-state", className),
      "aria-live": "polite",
    },
    h(
      "div",
      { className: "ic-ui-empty-state__mark", "aria-hidden": "true" },
      h(Icon, { name: "inbox", size: 20 }),
    ),
    h("h2", { className: "ic-ui-empty-state__title" }, title),
    description
      ? h("p", { className: "ic-ui-empty-state__description" }, description)
      : null,
    action
      ? h("div", { className: "ic-ui-empty-state__action" }, action)
      : null,
  );
}

export function LoadingState({ label = "Loading…" }) {
  return h(
    "div",
    {
      className: "ic-ui-loading",
      role: "status",
      "aria-live": "polite",
    },
    h("span", { className: "ic-ui-loading__spinner", "aria-hidden": "true" }),
    h("span", null, label),
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "The requested information could not be loaded.",
  onRetry,
  retryLabel = "Retry",
}) {
  return h(
    "section",
    {
      className: "ic-ui-error",
      role: "alert",
    },
    h("h2", { className: "ic-ui-error__title" }, title),
    h("p", { className: "ic-ui-error__description" }, description),
    onRetry
      ? h(
          "div",
          { className: "ic-ui-error__action" },
          h(Button, { variant: "secondary", onClick: onRetry }, retryLabel),
        )
      : null,
  );
}

export function FormField({
  id,
  label,
  hint,
  error,
  children,
  className = "",
}) {
  return h(
    "div",
    { className: joinClasses("ic-ui-field", className) },
    h("label", { className: "ic-ui-field__label", htmlFor: id }, label),
    children,
    hint ? h("p", { className: "ic-ui-field__hint" }, hint) : null,
    error
      ? h("p", { className: "ic-ui-field__error", role: "alert" }, error)
      : null,
  );
}
