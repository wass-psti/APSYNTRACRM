# M10E: Recent update message indicator
Monday.com’s Updates reference documents blue when a root update was posted within seven days and grey otherwise. The current signed workspace displayed grey counted bubbles on items with September updates.

- Extend the existing signed, 500-item bounded count projection using max(created_at) in the same aggregate pass. No new endpoint, extra network call, polling, timestamps in writes, role/policy adjustment or index change.
- Preserve old count-only receipts and authoritative counts. Recompute from timestamps on existing renders and signed count/history responses, with route identity and stale-batch version protection. A confirmed post updates the recency immediately; deletion resets recency until a signed full history returns. Bookmarked-only history never establishes a global latest date.
- Exactly seven elapsed 24-hour days inclusive; timezone-independent; future/invalid dates are not blue. Older/empty/unknown remain neutral.
- Validate source migration against installed count routine MD5 fb205326d81bd8c220a10c84ba8c30a0 with unchanged ACL, scope and STABLE/security-definer attributes. Candidate SQL only, activation and ledger reconciliation require signed CI and production preflight.
