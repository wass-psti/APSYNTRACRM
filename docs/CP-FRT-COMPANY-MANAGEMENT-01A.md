# CP-FRT-COMPANY-MANAGEMENT-01A — Company Selection and Manage Companies

## Objective

Complete the Fund Tracker company-management experience by extending the existing company selector and company profile editor. Preserve the existing WAO, WASS and PSTI company records, signed bootstrap, profile persistence and voucher integration.

## Existing implementation retained

- The Fund Tracker selector continues to choose the active company for the current register and financial views.
- The existing company profile editor remains the source of truth for legal name, registered address, telephone, email, TIN and logo.
- Existing private `frt-attachments` storage remains in use for company logos (PNG/JPEG/WebP, up to 3 MB).
- Company profile reads continue to use the existing signed `frt_bootstrap` response.
- Existing voucher projections and PDF output continue to consume the persisted company profile.

## Delivered changes

1. Add `short_name` to `public.frt_companies`, backfilling current company records from their existing company codes.
2. Add the uniquely named `frt_update_company_profile_v2` RPC. It delegates existing profile validation, membership checks, row locking and field updates to the original eight-argument RPC, then persists the short name in the same transaction.
3. Keep `frt_update_company_profile` unchanged for already deployed clients. The new RPC uses a unique name rather than an overloaded PostgREST function.
4. Replace the single-company profile dialog with a Manage Companies panel containing WAO, WASS and PSTI profile tabs.
5. Keep the active company in the register unchanged when the user selects another company profile tab.
6. Warn before switching tabs when the current profile has unsaved changes.
7. Keep logo upload, preview, replacement, removal, cleanup and persisted readback behavior intact.
8. Refresh the active company labels after a profile save and version the affected browser assets.

## Company profile fields

- Short company name (1–80 characters)
- Legal company name (2–180 characters)
- Registered address (up to 500 characters)
- Official contact telephone (up to 120 characters)
- Official contact email (up to 180 characters)
- Tax Identification Number (up to 32 characters)
- Company logo (existing private-storage behavior)

## Boundaries

- No new company table or duplicate company directory.
- No new role tier, role assignment, RLS policy or authorization model.
- No changes to request ownership, approval routing, voucher numbering, liquidation lifecycle or financial amounts.
- No production financial records are used for acceptance.
- Bank account management, currency configuration, VAT/tax-rate tables, chart-of-accounts management and document-numbering settings are not invented in this milestone; they require separate authoritative requirements if later requested.
- No model training, gradient descent, backpropagation or model-parameter update paths.

## Acceptance criteria

- WAO, WASS and PSTI appear as profile tabs in the prescribed order.
- Each tab reads and saves its own persisted company profile.
- Short names save through `frt_update_company_profile_v2` and are read back from `frt_bootstrap`.
- The original eight-argument RPC remains callable.
- The active register company does not change when a profile tab changes.
- Unsaved form and logo changes are preserved unless the user explicitly confirms discarding them.
- Company name and logo changes remain visible in voucher preview/PDF output.
- Unit, disposable PostgreSQL, frontend regression, build, and responsive browser checks pass.
