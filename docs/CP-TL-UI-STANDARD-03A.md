# CP-TL-UI-STANDARD-03A — TradeLink remaining screens

## Objective

Complete the remaining TradeLink screen acceptance using the existing React + TypeScript + Tailwind CSS + shadcn/ui + Lucide foundation. Preserve signed data contracts, document lifecycle and the legacy fallback.

## Production observations

Read-only walkthrough of the signed-in production Chromium session on 2026-12-11:

- Activity loaded the signed application audit feed and displayed 100 events.
- The Activity screen displayed 100 signed application audit events.
- A direct Analytics deep-link attempt returned the existing "Signed workspace context changed during loading" state; production Analytics remains pending in-app navigation acceptance.
- All Documents separately reported that its signed draft list was unavailable; the displayed zero count was not treated as an empty repository.
- No production records were written during the walkthrough.

## M1 — Activity request lifecycle

The previous Activity loader cleared its busy flag only when the original route identity remained current. Navigating away during an in-flight request could leave the shared busy flag set and prevent the next Activity visit from starting a read.

The correction assigns each read a run identity, releases only the owning run, rejects stale response writes and starts a fresh read when Activity is current again after route/workspace changes.

Acceptance:
- A completed request clears its busy flag after its originating route changes.
- An old run cannot clear a newer run's busy state.
- Stale data is never written into a different route or workspace.
- Re-entering Activity after an in-flight route change starts a fresh signed read.

## M2 — Analytics

Preserve the existing six signed KPIs, per-currency quotation reporting, tax summary and receivables-aging contract. Keep unavailable or empty results explicit. No currency conversion or synthetic production values are introduced.

Acceptance:
- All six KPI cards render.
- Quotation commercial status and workflow tables render without combining currencies.
- Tax summary and receivables-aging sections render from the validated aggregate response.
- Empty, unavailable and error states remain distinguishable.

## M3 — Six document editors

Extend the browser acceptance matrix for Electronic SI, Packing List, Delivery Receipt, Payment AR, Quotation and PO to Suppliers. For each editor, verify a non-empty line UUID remains stable across a React refresh and unsaved line description remains attached to that UUID.

Retain the existing reorder/insert/remove identity regression and revision remount checks.

## M4 — User Manual and dialogs

Exercise manual search, result count, clear behavior and topic navigation. Exercise the shared document action popover and confirm menu and dialog actions continue to reach the existing delegated event surface.

## M5 — Responsive and theme acceptance

Complete dark-theme parity for hardcoded Activity/Analytics surfaces and text not covered by shared semantic tokens. The correction is scoped to the TradeLink React host.

Browser checks cover:
- Desktop: 1440 px
- Tablet: 768 px
- Mobile: 390 px
- Light and dark themes
- WCAG AA 4.5:1 contrast for tested normal text
- Activity and Analytics container overflow
- Internal horizontal scrolling for wide financial tables

## M6 — Consolidated release

Activity lifecycle and remaining-screen presentation/browser acceptance are qualified on independent branches and consolidated through one integration PR. Only the integration PR is merged into public `main`; source PRs are closed as superseded after the consolidated merge.

## Preserved boundaries

- No database migration or production data mutation.
- No changes to roles, permissions, grants, RLS or authorization policy.
- Existing signed RPCs, data validation, currency separation, document persistence, line IDs, quotation calculations, approval workflow and print behavior remain authoritative.
- No new runtime dependencies.
- No gradient descent, training, fine-tuning, weight updates or model-parameter modification paths.
- Repository visibility remains public.
