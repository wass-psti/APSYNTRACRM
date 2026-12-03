# CP-FT-DROPDOWN-01A — Canonical Configuration and Request Form

## Scope

Implement the shared dropdown configuration and connect it to the existing three-step Fund Tracker request wizard. Preserve the existing request creation RPC, request payload, company bootstrap, active-company context, recipient workflow, financial calculations and application architecture.

This phase does not implement recipient-account changes, tracker row actions, Activity Log, OPEX exports or accounting templates.

## Canonical configuration

### Expense categories

The source lists 70 enumerated category values across four groups. Its group-header counts are inconsistent; reconciliation against the enumerated entries yields 3 + 35 + 15 + 17 = 70 unique canonical values:

| Group | Canonical options |
| --- | ---: |
| Current Assets | 3 |
| Expenses | 35 |
| Cost of Goods / Service | 15 |
| Liabilities & Equity | 17 |
| **Total** | **70** |

The production legacy value Trainings & Seminars is not offered for new requests. It remains available only when restoring an existing saved draft, through a separate Previously saved value option. The other existing production category values (DC Supplies & Materials Expense, DC Travel & Subsistence, and Rental Expense) are already canonical.

### Fund sources

The reference enumerates 10 granular Executive options and three Standard options (13 in total). Its prose elsewhere describes 13 Executive options, but the supplied list contains only 10; no unsupported options are invented:

| Mode | Options |
| --- | ---: |
| Executive | 10 |
| Standard | 3 |
| **Total** | **13** |

Both modes are visible in the grouped selector. No user allowlist or new role-based restriction is introduced. The three production legacy values (CASH IN BANK, PSTI PNB, and WASS) are retained for saved-draft restoration but are not offered for new requests.

Each canonical fund-source option carries its originating company code. CASH ON HAND is explicitly non-intercompany. An unknown or legacy source without an encoded company is not assigned an inferred lender.

### Departments

Six canonical departments are provided:

- Management
- Accounting / Finance
- Human Resources
- Operations
- Technical
- Sales & Marketing

The four production legacy values (Engineering, FINANCE, HR/Admin, and Materials & Logistics) are retained for saved-draft restoration but are not offered for new requests.

Company codes and names continue to come from the existing signed company bootstrap. The configuration module does not duplicate company records.

## Request form behavior

- A new request opens with an empty company selection and a clear placeholder; the user explicitly selects the requesting company before proceeding.
- All companies supplied by the existing company bootstrap remain explicitly selectable.
- Company selector labels use the database-backed company codes in the canonical order WASS, WAO, PSTI; company names remain sourced from the existing bootstrap rather than hardcoded in this feature. Any additional company codes remain available after the three canonical entries.
- Fund source, expense category and department are required grouped selectors.
- The lender/borrower preview recalculates when either the requesting company or fund source changes and identifies the source and requesting company by code.
- A different source company produces an intercompany preview with source company as lender and requesting company as borrower.
- Same-company funding and cash-on-hand selections do not produce an intercompany classification.
- Legacy values with insufficient source metadata are retained without inventing a classification.
- New requests show only the canonical 70/13/6 choices. Draft restoration reintroduces any previously saved legacy value in a separate Previously saved value group without rewriting the stored value.
- Multiple expense rows and existing FormData payload mapping remain supported.

The preview is informational only. It does not write an intercompany ledger record or change accounting calculations.

## Production company names

The company selector continues to use the existing frt_companies records and their IDs/codes. Canonical company labels:

| Code | Name |
| --- | --- |
| WASS | Watchdog Automation Sales & Services |
| PSTI | PLC Systems Technik, Inc. |
| WAO | Watchdog Automation OPC |

PSTI name reconciliation retains its existing company record and financial relationships.

## Validation

The implementation adds:

- Unit tests for category/fund-source/department counts and legacy values.
- Classification tests for same-company, intercompany, cash-on-hand and unmapped legacy sources.
- Markup tests for database-backed company labels and escaped values.
- Chromium browser acceptance for grouped selectors, explicit company selection, dynamic classification, multiple expense rows, draft restoration and responsive layout.
- Full existing frontend regression and production build in GitHub Actions.

No database schema or migration changes are required. No gradient descent, model training, retraining, fine-tuning or training dependencies are introduced.
