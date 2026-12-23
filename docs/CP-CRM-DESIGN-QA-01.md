# CP-CRM-DESIGN-QA-01 — Shared dialog titles

Long purchase-order IDs and board titles can exceed the fixed bounds of an edit dialog and hide its Close action. Wrap the actual title instead of truncating it, and keep Close at the top-right of the header. Use the existing dark palette on these body-mounted dialogs. Do not change dialog actions, return focus, submission behavior, the light-surface palette, permissions, or data.

## Design review checklist

- **Audit first.** Use Impeccable to check legibility, theme, keyboard and geometry before styling. Follow the existing APSYNTRA visual system rather than introducing a new one.
- **Keep the important content visible.** Use Taste Skill's dashboard guidance to preserve task hierarchy. The record name and exit must both be easy to find; do not redesign the form around them.
- **Exercise realistic edge cases.** Use Emil Kowalski's Break UI and Mobile Native guidance: try long identifiers and names, test touch as well as keyboard, and respect reduced motion.
- **Verify in the browser.** Use the repository's locked Playwright. Inspect the affected component at 320, 390, 768 and 1440 CSS pixels in both themes using the shipped dark adapter. Verify title, field and action text contrast of at least 4.5:1 and the close icon at 3:1, full title, no side scrolling, reachable Close and restored focus. Emulated fixture acceptance is not signed-in deployment or physical-device acceptance.

References used read-only; no hooks, external analysis, or new runtime dependencies:

- [Impeccable, Apache-2.0](https://github.com/pbakaus/impeccable/tree/863e10a921be9122f24ed11539c09cc093e3e1b6)
- [Taste Skill, MIT](https://github.com/Leonxlnx/taste-skill/tree/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb)
- [Emil Kowalski's skills, MIT](https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95)
- [Playwright 1.56.1, Apache-2.0](https://github.com/microsoft/playwright/tree/v1.56.1)

Run `node scripts/cp-crm-form-dismissal-browser.mjs` with the installed Chromium. The fixture loads the shared production dialog controller and stylesheet with title patterns from the Order Intake, TimeTracker and Boards callers. Specialized dialogs and signed-in usage in each native app remain outside this first batch.
