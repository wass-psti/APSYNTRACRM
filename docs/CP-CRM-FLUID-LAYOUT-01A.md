# CP-CRM-FLUID-LAYOUT-01A: Expand the layout before wrapping controls

## Design rule

Give task-heavy dialogs and drawers enough width and height for their contents.
Keep field labels, action labels, and comparable values on one line where they
fit. Allocate more width to descriptive fields than to numeric fields. Keep
short confirmations compact. On phones, use nearly the full viewport, switch to
one field per row, and keep controls complete even if their groups need a
deliberate second row. Long descriptions, validation messages, and user content
should still wrap. Wide tables should scroll within their own region, not the
page. Preserve theme colors, focus behavior, and the foreground menu layer.

## First candidate: New/Edit Fund Request

The native wizard had a 610 px width cap; optional React presentation used a
separate 760 px cap. The shared layout now reserves up to 58 rem (928 px at the
default text size) in both presentations. The expense category gets two thirds
of each field row on larger screens. At 620 px and below, the form keeps one
column and uses the available screen area. The existing wizard body remains
scrollable independently of the header and actions. Changes are CSS-only in
runtime, with no change to authorization, draft or submission behavior.

## Qualification and rollout

- First gate: all three wizard steps at 320, 390, 620, 621, 834, 1280, and
  1440 px in both themes; no page overflow, clipped action labels, or offscreen
  dialog edges. Desktop actions stay in one row. Existing dropdown and draft
  behavior must pass its own checks.
- Next: inspect the shared CRM dialog and toolbar variants and app-owned
  surfaces. Prioritize TimeTracker Edit Attendance, TradeLink document tools,
  Material Sourcing filters, Project Leads detail drawers, and Boards/Teams.
  Preserve intentional mobile layouts and upgrade surfaces in tested batches.
- Closure: route-by-route desktop, tablet, and phone checks, including long
  labels and short viewports; no clipped controls, overlapping menus, or
  unwanted page-level horizontal scrolling. Sign in for production smoke tests
  without submitting real records. A first pilot is not platform-wide acceptance.
