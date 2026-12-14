# APSYNTRA CRM User Manual

## Purpose

The centralized User Manual is a shared, workspace-aware help surface. It uses the existing application navigation as its source of visible applications and preserves each application's native route, workflow and existing manual.

## Architecture

```mermaid
flowchart TD
  A[Existing workspace session] --> B[Existing signed application navigation]
  B --> C[Central User Manual entry]
  C --> D[Application and module filter]
  C --> E[Cross-application search]
  D --> F[Version-controlled article catalog]
  E --> F
  F --> G[Prerequisites and instructions]
  G --> H[Guided step reader]
  H --> I[Existing application route]
  I --> J[Existing application services and data]
```

- **Visibility:** application choices come from the currently rendered workspace navigation. The manual does not enumerate hidden applications or grant access.
- **Content:** articles live in `frontend/apps/CrmShell/ui/manual-catalog.ts`; presentation lives in `UserManual.tsx`.
- **Search:** local, dependency-free matching ranks article titles above body text and filters by the selected application.
- **Guided help:** each article exposes its ordered steps, prerequisites, expected outcome and troubleshooting.
- **Existing manuals:** Fund Tracker, TradeLink and Employee Evaluation remain authoritative and are linked instead of being replaced.
- **Runtime:** the existing CRM React host, shell observer, theme tokens, shadcn-style controls and Lucide icons are reused. No new database, CMS, search service or application permission is introduced.

## Article contract

Each article must have:
- A stable, unique `id`.
- An existing application ID and module name.
- A concise title and summary.
- Explicit prerequisites.
- Ordered, user-visible steps.
- An expected outcome.
- Troubleshooting guidance.
- Source evidence identifying the route, component, existing manual or acceptance record.

Navigation-only articles must set `navigationOnly: true` and must not imply that every feature in the application is fully documented or accepted. Do not write instructions for hidden controls, planned features, unactivated services or unavailable backend contracts.

## Content authority

Use this order when reconciling documentation:
1. The current signed-in application's rendered UI and available actions.
2. Its canonical route/navigation contract and source components.
3. Existing application user manuals and operational handoff documents.
4. Current automated tests and recorded acceptance evidence.

If these disagree, document the discrepancy and leave the workflow uncertified until reconciled. A source file proves that a code path exists; it does not by itself prove successful production operation.

## Screenshots and diagrams

- Use Mermaid for maintainable architecture and workflow diagrams.
- Browser qualification captures synthetic, sanitized light-desktop and dark-mobile screenshots as GitHub Actions artifacts.
- Do not commit production screenshots containing employee names, account details, financial values, customer information or live records to this public repository.
- Add a screenshot to a user-facing article only after the image has been reviewed for data exposure and matches the current production interface.

## Maintenance

When an application feature, route, label or workflow changes:
1. Update the matching article and evidence reference in the same change set.
2. Confirm the article still matches the live UI and route contract.
3. Update the coverage ledger and its status.
4. Add or update a catalog unit test.
5. Add a browser acceptance step when interaction, responsive behavior or navigation changes.
6. Re-run the shared frontend build and existing application regressions.
7. Reconcile the exact main revision and deployed Worker before marking production acceptance.

## Acceptance terminology

- **Navigation only:** a current application entry and its navigation are documented; detailed feature workflows are not certified.
- **Source reviewed:** steps are grounded in current source and existing manuals; hosted user acceptance may still be pending.
- **Workflow accepted:** the procedure has passed a recorded test using the appropriate synthetic or approved production context.
- **Production reconciled:** the exact main commit and Cloudflare Worker assets have been matched and hosted acceptance recorded.
