# CP-FRT-LIQUIDATION-FOLLOWUP-01A — pending liquidation follow-up and reminders

## What changes

- OPEX Analytics shows a **Pending liquidations** table to Finance Manager, Finance Approver and General Manager: deadline, days overdue, liquidation status, released, spent, amount to return, reimbursement due and the last reminder.
- Finance can select rows (or **Select overdue**) and press **Notify**. Each selected requestor gets a "Liquidation reminder from Finance" item in their existing Fund Tracker notifications and activity log. One reminder per request every 12 hours.
- The bank-execution deadline read now accepts the `UNDER_REVIEW` and `RETURNED` liquidation statuses, which the table already allows.

## What stays the same

- The deadline is 72 hours after the bank execution recorded by Finance. A request stays pending until the liquidation is approved **and** the cumulative spent covers the released amount.
- No existing function is redefined. The migration only adds `frt_liquidation_followup_company` and `frt_send_liquidation_reminders`.

## Apply by hand

1. Run `supabase/migrations/20261221090000_cp_frt_liquidation_followup_01a.sql` in the Supabase SQL Editor.
2. Merge the PR. The frontend shows "Pending liquidations are unavailable" until step 1 is done, so either order is safe.

## Not included

- **Return for correction.** The current submit flow always appends a partial submission and refuses settled requests, so a returned liquidation could not be corrected without new void-and-replace rules. This needs a separate decision.
- Weekend and holiday exclusion from the deadline.

## Checks

- `frontend/tests/frt-liquidation-followup.test.mjs` (contract, role gating, reminder validation).
- `sql/tests/cp-frt-liquidation-followup-01a-stub-harness.sql` ran on a local PostgreSQL 16 with stub tables: overdue, due-soon, on-track, excluded approved/settled and unexecuted requests, reimbursement due, 12-hour skip and requestor denial all behaved as expected. Not yet run against the real schema or signed in.
