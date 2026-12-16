# Revision 91 — Advanced filters and split-button refinement

Apply over Revision 90. Overlay paths are relative to the CRM root.

- Full-width 94px minimum Filter split control; both segments fill the summary and keep independent hover states. Active filter counters may increase the width.
- Searchable custom Column, Condition and Value selectors, with grouped column labels, type glyphs, inline clear, independent chevrons, hover/focus borders, selected highlights and scrollable lists. Lists use browser popovers to avoid clipping inside the advanced panel. No inline markup styles or CSP changes.
- Condition and Value can open before selecting a column and show “Choose a column”. Empty search shows “No options”. Text operators accept a typed value on Enter; equality uses actual loaded choices.
- Disabled Clear all shows “There are no active filters”; disabled Save as new view retains “No changes were made” when no active rule exists. Shared view persistence is still unavailable.
- Escape closes a filter dropdown before the parent toolbar. Existing tooltip controller supports popover-layer value tooltips.
- Only existing authorized item columns and Group are supported. Subitem columns are explicitly unavailable; Last updated is not separately added. No AI filter or schema changes.

Validation: 44 targeted toolbar tests passed and changed JS modules passed syntax checks. Browser navigation in this environment was blocked by administrator policy, so no rendered preview or live browser verification is claimed. Full CRM integration remains untested. Browser Popover API support is required (modern Chromium).
