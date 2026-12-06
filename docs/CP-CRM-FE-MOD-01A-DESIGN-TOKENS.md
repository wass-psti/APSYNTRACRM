# CP-CRM-FE-MOD-01A — Existing Design Token Inventory

**Authoritative light-theme source:** `frontend/soft-minimalist.css`  
**Dark-theme source:** `frontend/dark-simplified-system.css`  
**Ordered stylesheet manifest:** `scripts/priority5-style-manifest.mjs`  
**Baseline:** `main` at `eb1c42e7998abd4b2c77fe3f60e418fa00edc14c`

This document records the existing design tokens. It does not introduce new values, replace the design system, or change stylesheet ordering.

## 1. Light-theme Soft Minimalist tokens

The authoritative `frontend/soft-minimalist.css` file defines 39 `--sm-*` tokens.

### Color and semantic tokens

| Token | Existing value |
|---|---|
| `--sm-bg` | `#F7F8FA` |
| `--sm-surface` | `#FFFFFF` |
| `--sm-surface-soft` | `#F1F3F7` |
| `--sm-surface-raised` | `#FAFBFD` |
| `--sm-ink` | `#253047` |
| `--sm-text` | `#405068` |
| `--sm-sub` | `#626C7D` |
| `--sm-muted` | `#647083` |
| `--sm-accent` | `#6667AB` |
| `--sm-accent-hover` | `#51528D` |
| `--sm-accent-soft` | `#EEEEF8` |
| `--sm-border` | `#E3E7ED` |
| `--sm-border-strong` | `#CFD6E1` |
| `--sm-success` | `#26745D` |
| `--sm-warning` | `#946527` |
| `--sm-danger` | `#B34755` |
| `--sm-success-soft` | `#E9F5F0` |
| `--sm-warning-soft` | `#FCF4E6` |
| `--sm-danger-soft` | `#FBEFF1` |

### Radius tokens

| Token | Existing value |
|---|---|
| `--sm-radius-xs` | `8px` |
| `--sm-radius-control` | `11px` |
| `--sm-radius-card` | `16px` |
| `--sm-radius-panel` | `20px` |
| `--sm-radius-pill` | `999px` |

### Spacing tokens

| Token | Existing value |
|---|---|
| `--sm-space-1` | `4px` |
| `--sm-space-2` | `8px` |
| `--sm-space-3` | `12px` |
| `--sm-space-4` | `16px` |
| `--sm-space-5` | `20px` |
| `--sm-space-6` | `24px` |
| `--sm-space-8` | `32px` |
| `--sm-space-10` | `40px` |
| `--sm-space-12` | `48px` |

### Shadow, focus, and motion tokens

| Token | Existing value |
|---|---|
| `--sm-shadow-sm` | `0 1px 3px rgba(29,43,68,.035)` |
| `--sm-shadow-card` | `0 4px 22px rgba(29,43,68,.045)` |
| `--sm-shadow-popover` | `0 14px 36px rgba(29,43,68,.12)` |
| `--sm-focus` | `0 0 0 3px rgba(102,103,171,.21)` |
| `--sm-fast` | `140ms ease-out` |
| `--sm-normal` | `180ms ease-out` |

## 2. Dark-theme tokens

`frontend/dark-simplified-system.css` defines 12 `--x-*` values. It maps the existing Soft Minimalist semantic tokens to these values for dark presentation.

| Token | Existing value |
|---|---|
| `--x-bg` | `#000000` |
| `--x-surface` | `#16181c` |
| `--x-raised` | `#202327` |
| `--x-hover` | `#1d1f23` |
| `--x-line` | `#2f3336` |
| `--x-line-strong` | `#3e4144` |
| `--x-ink` | `#e7e9ea` |
| `--x-muted` | `#8b9198` |
| `--x-accent` | `#a69cf5` |
| `--x-accent-fill` | `#6d5ce6` |
| `--x-accent-fill-hover` | `#7b6bf0` |
| `--x-accent-soft` | `rgba(139, 124, 246, 0.16)` |

The dark stylesheet aliases the following Soft Minimalist names to the dark palette: `--sm-ink`, `--sm-text`, `--sm-sub`, `--sm-surface`, `--sm-surface-soft`, `--sm-surface-raised`, `--sm-border`, `--sm-border-strong`, `--sm-accent`, `--sm-accent-hover`, and `--sm-accent-soft`.

The other light-theme tokens remain defined in the base file; their dark appearance must continue to be verified against the actual component stylesheet cascade rather than inferred from the token names.

## 3. CSS source order

The Priority 5 manifest lists 90 ordered CSS inputs and produces `frontend/apsyntra-styles.bundle.css`. Source order is part of the current compatibility baseline.

- Keep `frontend/soft-minimalist.css` as the authoritative light token source.
- Keep `frontend/dark-simplified-system.css` and the existing dark adapters in their current manifest positions.
- Do not reorder CSS inputs as part of the React foundation.
- Do not introduce a global reset or replace legacy theme behavior.
- Do not assume that a CSS-in-JS inline style or a new utility framework is compatible with the current `style-src-attr 'none'` policy.
- New React components should consume the existing tokens and be tested in both themes and all relevant viewport sizes.

## 4. Migration rule

This inventory is a record of the current design system, not a redesign proposal. A later component library may add semantic aliases when needed, but it must not silently change these source values or make the legacy CRM shell inherit new global styles.
