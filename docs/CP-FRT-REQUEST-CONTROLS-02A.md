# CP-FRT-REQUEST-CONTROLS-02A — Fund Tracker request controls

Follows CP-FRT-REFERENCE-UI-01. Enables the controls that had no backend:
delete, archive and recover for Finance, Bulk Import, On Behalf Of, requestor and
amounts in the register, department totals and the OPEX date range.

## Rules (product decision, 2026-12-17)

"Finance and Admin" means the Fund Tracker roles `FINANCE_APPROVER`,
`FINANCE_MANAGER` and `GENERAL_MANAGER`. People are assigned through Role
Configuration; no name is written into the code.

| Action | Who | When |
|---|---|---|
| Delete Request | Finance and Admin | Until money is released or a liquidation is submitted |
| Delete Request | The person who submitted it | Until its first approval |
| Archive, recover | Finance and Admin | Any time |
| Permanent removal from Archive | Finance and Admin | Same limit as Delete Request |
| Bulk Import | Finance and Admin | Up to 200 rows, all or nothing |
| On Behalf Of | Everyone | Optional name; the filer stays the requestor |
| Requestor, amounts, peso totals | Everyone in Fund Tracker | |
| Department totals, OPEX date range | Finance and Admin | By date filed |

Archived requests count in OPEX Analytics. Deleted requests do not.

**Deletion is permanent.** Before erasing, the database copies the voucher, amount,
requestor, reason, actor and full activity history to `private.frt_deletion_log`.
No screen shows this log; read it in the SQL Editor. A request that funds an
inventory purchase order must be unlinked there first.

## Release order

This branch contains all of CP-FRT-REFERENCE-UI-01, so PR #1661 does not need a separate merge.

1. Apply `supabase/migrations/20261217200000_cp_frt_request_controls_02a.sql` by
   hand in the Supabase SQL Editor. One transaction; safe to run again.
2. Merge this change.

If step 2 happens first nothing breaks: Fund Tracker keeps the previous register
and the new controls stay disabled or explain that the update is missing.

Confirm after step 1 (expect `9`):

```sql
select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in
 ('frt_register_page','frt_delete_request','frt_archive_request','frt_restore_request','frt_archive_page',
  'frt_file_request','frt_revise_request','frt_bulk_import_requests','frt_opex_analytics');
```

Check who holds each role (read-only):

```sql
select coalesce(m.display_name,p.display_name) as name,
       case when p.platform_role='admin_general_manager' then 'GENERAL_MANAGER' else m.role end as role,
       m.enabled,m.status
from public.frt_memberships m join public.profiles p on p.id=m.user_id order by 2,1;
```

## Rollback

Revert the frontend first. The migration is additive, so the database can stay as
it is; only `frt_restore_request` was replaced (it now also accepts Finance roles).

## Speed

`frt_register_page` returns rows, totals, attachment counts, deadlines and the
archive count in one read per company, replacing the paged list reads, the attachment-count read, the
archive list read and one deadline read per released request. With 10,000 synthetic
requests on PostgreSQL 16 it took about 5 ms for 100 rows and 26 ms for 1,000.
The register loads 100 per company; **Load More** adds 100 at a time, up to 2,000.

## Bulk Import file

CSV with exactly these columns: Company, Fund Source, Category, Amount, Date Needed,
Department, Description, Recipient Bank, Account Name, Account Number, Order Intake No.
Dates are MM/DD/YYYY. Account Number is required, as in the request form. The
template's sample rows are rejected so they cannot be filed by mistake.

## Tests

- `sql/tests/cp-frt-request-controls-02a-disposable.sql`, run by
  `scripts/cp-frt-flow03g-disposable-lifecycle-acceptance.sh`
- `frontend/tests/frt-request-controls.test.mjs`
- `scripts/fund-tracker-native-route-browser.mjs` clicks through delete, archive, import and
  the OPEX range in the full app, and opens it against a database without the update
