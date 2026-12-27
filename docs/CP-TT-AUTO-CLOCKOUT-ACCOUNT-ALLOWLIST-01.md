# CP-TT-AUTO-CLOCKOUT-ACCOUNT-ALLOWLIST-01

## Scope
Automatic server-side clock-out is enabled only for:
- lmsenagan@watchdogautomation.com.ph
- asenagan@watchdogautomation.com.ph
- mvasquez@watchdogautomation.com.ph

All other TimeTracker accounts retain ordinary clock-in, manual clock-out, OT filing, OT review and approved-OT calculation. The existing nine credited-hour policy, unpaid Manila lunch handling, approved-OT extension and audit/projection behavior are unchanged.

## Enforcement
A private database predicate checks the current Auth email against the exact three-account allowlist. A trigger on the private scheduler-session table prevents any non-allowlisted account from entering or remaining in an active automatic-clock-out state. Existing active scheduler metadata for other accounts is cancelled. Canonical attendance rows and OT requests are not modified. The trigger only rewrites active scheduler states; terminal COMPLETED/CANCELLED history remains terminal and is not rewritten.

## Acceptance
1. Exactly the three designated Auth accounts pass the allowlist predicate.
2. Any other account's scheduler row is CANCELLED on insert/update.
3. Existing non-allowlisted active scheduler rows are cancelled.
4. Existing designated accounts can still be enrolled and processed by the existing scheduler.
5. Approved OT still extends the cutoff for designated accounts using the existing calculation.
6. Non-designated accounts can still file and receive OT decisions; OT RPCs are unchanged.
7. Manual attendance and historical attendance are unchanged.
