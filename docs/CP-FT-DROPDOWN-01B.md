# CP-FT-DROPDOWN-01B — Shared Saved Account Catalog

## Objective

Expose the 57 user-approved preconfigured recipient profiles in the existing Fund Tracker **Select Saved Account** control for each operating company, while retaining personal saved recipients and the current signed backend contract.

## Implementation

- Reuses **public.frt_saved_recipients** and **public.frt_list_saved_recipients**.
- Adds catalog metadata (**is_preconfigured**, **catalog_key**, **catalog_order**) to the existing table.
- Uses one ordered set of 57 catalog keys in each existing company scope: WAO, WASS and PSTI.
- Leaves user-created recipient rows creator-scoped; preconfigured rows have no individual creator.
- Returns the existing recipient fields plus **isPreconfigured** through the existing signed list RPC.
- Keeps the 57 account profiles and all bank/account values exclusively in the existing Supabase backend. No actual bank account numbers are stored in this repository, its migrations, tests, documentation or public build.
- Uses stable catalog keys for idempotent backend provisioning. Account number is not a unique key; separate supplied entries with the same number remain distinct.
- Shows account name, bank and account number in the dropdown label. Selecting an entry fills Payee/Supplier, Account Name, Bank and Account Number.
- QR upload remains available for personal saved recipients. A shared preconfigured profile can be copied to the user's personal saved recipients before attaching a personal QR.

## Preserved behavior and boundaries

- No new table, application role, role assignment, RLS policy, direct table grant, storage bucket or storage policy.
- Existing signed workspace membership, company scope, recipient save and private QR RPC contracts remain in place.
- Existing personal saved accounts and QR references are retained.
- Existing manual recipient entry and request submission remain available.
- No gradient descent, model training, retraining, fine-tuning or training dependencies are introduced.

## Catalog integrity

- Exactly 57 ordered catalog profiles per company scope.
- Bank distribution in the approved input: BPI 26, UBP 23, GCash 6, GoTyme Bank 1, Landbank 1.
- The supplied duplicate account-number collision at entries #1 and #6 is retained as two separate profiles.
- Leading zeros are preserved by storing account numbers as text.
- Re-running provisioning updates the same stable catalog keys instead of creating duplicates.

## Acceptance

1. Disposable PostgreSQL migration and signed-RPC tests pass.
2. All three company scopes return the 57 profiles in source order.
3. Duplicate account numbers remain separate.
4. Personal saved recipients remain creator-scoped and remain saveable.
5. Dropdown labels include account number; selection autofills all four recipient fields.
6. QR upload is not offered for shared catalog rows, but remains available for personal saved rows.
7. Full frontend tests, production build, Cloudflare Worker deployment and hosted asset verification pass.
8. Supabase advisor review shows no new table-grant or RLS regression.
