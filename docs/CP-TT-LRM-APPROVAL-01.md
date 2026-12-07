# CP-TT-LRM-APPROVAL-01 — Leave Manager approval specification

Scope: TimeTracker › Leave Manager. Front-end only. The signed RPCs
(`timetracker_lrm_decide`, `timetracker_lrm_snapshot`) already enforce every
rule below (migration `20261201210000_cp_lrm_01_native_leave_foundation.sql`);
no schema or RPC change.

## Who can decide

| Actor | File own leave | Cancel own pending | Approve / Reject others |
| --- | --- | --- | --- |
| Employee (any other role) | Yes | Yes | No |
| HR | Yes | Yes | Yes |
| System Admin | Yes (and for others) | Yes | Yes |

Nobody can approve or reject their own request (self-approval is refused by the server).

## Decisions

Only **Pending** requests can be decided. Every decision is recorded in the
request history with the reviewer's name and time, and the employee is notified.

| Decision | Stored status | Pay | Leave credits | Note |
| --- | --- | --- | --- | --- |
| Approve with Pay | `Approved` | Paid | Deducts the request's working days from the employee's balance for that leave type | Needs enough remaining credits. Not available for leave types whose paid policy is `unconfigured` (Paternity/Maternity, VL-EO-002-SEC2.4). Types with deduction `none` (Official Business) are paid without using credits. Optional note. |
| Approve without Pay | `Approved Without Pay` | Unpaid | No deduction | Always available to a reviewer. Optional note. |
| Reject | `Rejected` | — | No deduction | **Final.** Feedback is required. The request cannot be reopened or approved later; the employee files a new request if needed. |
| Cancel (employee) | `Cancelled` | — | No deduction | Only the employee, only while Pending. |

The approve dialog shows both outcomes before the reviewer chooses, including
the credit change (e.g. "12 left → 9 left"). When paid approval is not possible
it explains why and only "Approve without Pay" stays enabled.

## Requests page (History merged)

The separate History tab is removed; Requests now covers pending and decided requests.

- Columns: Employee · Type · **Reason** · Dates · Duration · Status · **Decided by** (name and time; "Awaiting review" while pending) · Actions.
- Status filters: All, Pending, Approved with Pay, Approved without Pay, Rejected, Cancelled.
- Search across employee, reason and leave type.
- Leave dates: one preset select (Any dates, Upcoming, This month, Last month,
  Last 3 months, This year, Custom range…). From / To inputs appear only for
  Custom range. A request matches when any of its leave days fall in the range.
- Leave type filter, Reset filters (shown only when a filter is active), and
  CSV Export of the filtered rows (`leave-requests.csv`).
- "How leave approval works" summarises these rules in the page.
