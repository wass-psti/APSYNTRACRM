import { createElement as h } from "react";
import "./styles/tokens.css";
import "./styles/components.css";

const buttonVariants = new Set(["primary", "secondary", "ghost", "danger"]);
const buttonSizes = new Set(["small", "medium", "large"]);
const badgeTones = new Set(["neutral", "info", "success", "warning", "danger"]);

// Lucide SVG paths: https://lucide.dev/icons/
const iconDefinitions = {
  "messages-square": [
    [
      "path",
      {
        d: "M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z",
      },
    ],
    [
      "path",
      {
        d: "M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1",
      },
    ],
  ],
  "calendar-days": [
    ["path", { d: "M8 2v3" }],
    ["path", { d: "M16 2v3" }],
    ["rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }],
    ["path", { d: "M3 9h18" }],
    [
      "path",
      { d: "M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" },
    ],
  ],
  building: [
    [
      "path",
      {
        d: "M12 10h.01M12 14h.01M12 6h.01M16 10h.01M16 14h.01M16 6h.01M8 10h.01M8 14h.01M8 6h.01",
      },
    ],
    ["path", { d: "M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }],
    ["rect", { x: 4, y: 2, width: 16, height: 20, rx: 2 }],
  ],
  "file-plus": [
    [
      "path",
      {
        d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
      },
    ],
    ["path", { d: "M14 2v5a1 1 0 0 0 1 1h5M9 15h6M12 18v-6" }],
  ],
  bell: [
    ["path", { d: "M10.268 21a2 2 0 0 0 3.464 0" }],
    [
      "path",
      {
        d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326",
      },
    ],
  ],
  "chart-no-axes-column-increasing": [
    ["path", { d: "M5 21v-6M12 21V9M19 21V3" }],
  ],
  settings: [
    [
      "path",
      {
        d: "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915",
      },
    ],
    ["circle", { cx: 12, cy: 12, r: 3 }],
  ],
  "arrow-left": [["path", { d: "m12 19-7-7 7-7M19 12H5" }]],
  "chevron-right": [["path", { d: "m9 18 6-6-6-6" }]],
  bookmark: [
    [
      "path",
      {
        d: "M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z",
      },
    ],
  ],
  "volume-x": [
    [
      "path",
      {
        d: "M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z",
      },
    ],
    ["path", { d: "m16.5 14.5 5-5m-5 0 5 5" }],
  ],
  pin: [
    [
      "path",
      {
        d: "M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z",
      },
    ],
  ],
  "pin-off": [
    [
      "path",
      {
        d: "M12 17v5M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89M2 2l20 20M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11",
      },
    ],
  ],
  send: [
    [
      "path",
      {
        d: "M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z",
      },
    ],
    ["path", { d: "M20.7 3.3 9.34 14.66" }],
  ],
  paperclip: [
    [
      "path",
      {
        d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",
      },
    ],
  ],
  "at-sign": [
    ["circle", { cx: 12, cy: 12, r: 4 }],
    ["path", { d: "M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" }],
  ],
  reply: [["path", { d: "M20 18v-2a4 4 0 0 0-4-4H4m5 5-5-5 5-5" }]],
  clock: [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["path", { d: "M12 6v6l4 2" }],
  ],
  "circle-check": [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["path", { d: "m16 9-5.5 5.5L8 12" }],
  ],
  "arrow-left-right": [
    ["path", { d: "M8 3 4 7l4 4M4 7h16m-4 14 4-4-4-4m4 4H4" }],
  ],
  pencil: [
    [
      "path",
      {
        d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      },
    ],
    ["path", { d: "m15 5 4 4" }],
  ],
  flag: [
    [
      "path",
      {
        d: "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528",
      },
    ],
  ],
  "rotate-ccw": [
    [
      "path",
      { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" },
    ],
  ],
  eye: [
    ["path", { d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" }],
    ["circle", { cx: 12, cy: 12, r: 3 }],
  ],
  "eye-off": [
    [
      "path",
      {
        d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49M14.084 14.158a3 3 0 0 1-4.242-4.242M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143M2 2l20 20",
      },
    ],
  ],
  activity: [
    [
      "path",
      {
        d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
      },
    ],
  ],
  inbox: [
    ["path", { d: "M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4z" }],
    ["path", { d: "M2 14h5l2 3h6l2-3h5" }],
  ],
  "arrow-up-right": [["path", { d: "M7 17 17 7M7 7h10v10" }]],
  "message-square": [
    [
      "path",
      { d: "M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" },
    ],
  ],
  check: [["path", { d: "m20 6-11 11-5-5" }]],
  plus: [["path", { d: "M5 12h14M12 5v14" }]],
  "circle-dot": [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["circle", { cx: 12, cy: 12, r: 1 }],
  ],
  users: [
    ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }],
    ["path", { d: "M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87" }],
    ["circle", { cx: 9, cy: 7, r: 4 }],
  ],
};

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
  const definition = iconDefinitions[name] || iconDefinitions.activity;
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
      role: label ? "img" : undefined,
      "aria-label": label,
      "aria-hidden": label ? undefined : "true",
      focusable: "false",
    },
    ...definition.map(([tag, attributes], index) =>
      h(tag, { ...attributes, key: index }),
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
