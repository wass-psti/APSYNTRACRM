# CP-DB-CPU-21A — Production CPU Stability and Performance Certification

**Evidence date:** 2026-12-10 (Asia/Manila, UTC+08:00)  
**Production project:** `jtlusodorfnyzgyuewkz`  
**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `main` (public)

## Disposition

**Partially verified.** M1, M2 and M4 are verified. M3 and M5 have measurable evidence but remain partial because the current Supabase telemetry does not expose per-service CPU attribution and the inspected CPU trend covers 60 minutes rather than a full 24-hour certification window.

This package records production observations and provides a repeatable read-only PostgreSQL snapshot. It does not modify production data, schema, indexes, extensions, grants, RLS, cron schedules, or application behavior.

## M1 — Comparable production CPU baseline

Supabase Observability > Database showed these CPU readings:

| Capture | Selected interval | Displayed CPU |
|---|---|---:|
| First capture | Dec 10, 10:49–11:49 PHT | 2.53% |
| Second capture | Dec 10, 10:55–11:55 PHT | 3.54% |

The intervals overlap by 54 minutes, so these are two observations of the same rolling hour, not independent samples. Both readings are low and far from the previously reported 100% condition. They establish a current low-CPU baseline, but do not replace a 24-hour trend.

Other database observations in the same period:

- PostgreSQL 17.6; compute tier Micro.
- 16 database connections observed against a 60-connection limit.
- Memory usage 901.08 MB against 1.41 GB total RAM.
- Memory commitment 1.49 GB, shown by Supabase as **Warning**.
- Database size 0.53 GB; disk usage 1,001.79 MB of 2 GB.
- CPU and database activity were observed while normal API, Auth, Realtime and background workloads were present.

The memory-commitment warning is recorded as a separate capacity watch item; no memory or compute change is included in this CPU scope.

## M2 — Highest-cost PostgreSQL statements

Supabase Query Performance reported a 100.00% cache-hit rate, 23.0 average rows per call and 293 slow-query entries. The following values are cumulative statement execution statistics, not CPU time and not a 60-minute breakdown.

| Statement / operation | Share of recorded execution time | Calls | Mean time |
|---|---:|---:|---:|
| `wm_list_boards` | 18.0% | 60,639 | 122 ms |
| `tt_reconcile_auto_clockout_sessions` | 10.4% | 41,330 | 103 ms |
| `apsyntra_crm_my_effective_access` | 9.6% | 49,175 | 80 ms |
| `tt_process_auto_clockouts` | 8.0% | 56,169 | 58 ms |
| `list_module_directory` | 7.1% | 17,916 | 163 ms |
| PostgREST transaction setup | 6.5% | 86,721,313 | <1 ms |
| `supabase_migrations.schema_migrations` lookup | 5.1% | 1,732 | 1,203 ms |
| `wm_auth_access_context` | 5.0% | 274,337 | 8 ms |
| `wm_import_board_wizard_extended_atomic` | 4.9% | 1,831 | 1,107 ms |
| `list_module_state` | 4.1% | 15,981 | 104 ms |

Interpretation:

1. `wm_list_boards` remains the largest cumulative application query-cost item and should be the first candidate for a later, evidence-led optimization if its current interval cost remains high.
2. The two TimeTracker scheduled functions are significant recurring background statements. Their schedules and behavior are retained.
3. Import and migration-history queries have high per-call execution time but comparatively low call counts; their historical totals do not establish that they are current CPU drivers.
4. PostgREST setup has a very high call count but sub-millisecond mean execution time. It should not be optimized by removing required request context.
5. Query execution time is not equivalent to CPU time. The table is a ranking of observed statement cost, not a per-query CPU allocation.

## M3 — Service and background workload attribution

The last-24-hour log stream showed these event counts:

| Workload | Events |
|---|---:|
| Edge / API Gateway | 93,487 |
| PostgreSQL | 46,228 |
| Auth | 5,059 |
| PgBouncer | 2,958 |
| Storage | 1,409 |
| Workflow runs | 749 |
| Auth audit | 382 |
| Edge Functions | 255 |
| PostgREST | 242 |
| Database Functions | 201 |
| Realtime | 170 |

These are event volumes, not CPU percentages.

Additional observations:

- An exact rolling-60-minute log query returned 7,281 Edge/API events, 55 HTTP errors and zero HTTP 5xx responses. The errors were predominantly HTTP 403 responses from `project_leads_context_v1`, plus two HTTP 404 responses. The separate dashboard view displayed 7,631 requests and 64 errors; its aggregation/window differed, so the counts are not combined.
- Auth displayed 442 requests in its selected 60-minute dashboard view. The exact log query found 404 Auth events and one internal `unexpected EOF` refresh-token error. This is one observed Auth error, not evidence of database CPU pressure.
- Realtime displayed 99 WebSocket upgrade requests and 25 broadcast events. The exact log query found 19 Realtime events, including 11 internal unauthorized board-topic events. These are authorization outcomes, not CPU measurements; no authorization policy was changed.
- PostgreSQL produced 1,454 log events and 64 error-severity events in the same exact 60-minute window. These included 53 `Project Leads access unavailable` errors (`42501`) and three OT duration-constraint validation errors (`55000`). One `blk_read_time` missing-column error was generated by an early diagnostic query in this investigation; the final snapshot script does not reference that column. Other isolated SQL errors were also present and are not attributed to this CPU work.
- All six monitored 30-second jobs each recorded 2,878 successful executions in the last 24 hours, with zero failures or cancellations:
  
  | Job | p50 runtime | p95 runtime | p99 runtime | Maximum |
  |---|---:|---:|---:|---:|
  | `fm1-sla-deadline-processor` | 6.59 ms | 16.59 ms | 20.99 ms | 35.30 ms |
  | `fm1-notification-outbox-processor` | 5.49 ms | 16.35 ms | 20.53 ms | 39.31 ms |
  | `fm1-sla-approaching-warning-processor` | 9.28 ms | 24.97 ms | 33.03 ms | 92.37 ms |
  | `tt-ojt-auto-clockout-9h` | 3.85 ms | 11.49 ms | 18.69 ms | 39.09 ms |
  | `tt-auto-clockout-processor` | 68.13 ms | 252.69 ms | 297.21 ms | 718.21 ms |
  | `tt-auto-clockout-reconcile` | 84.36 ms | 566.40 ms | 671.37 ms | 946.40 ms |

  The two TimeTracker jobs are the most expensive recurring jobs in this set. These are cron job elapsed runtimes, not direct CPU measurements. Both schedules remain unchanged.

The database currently has `pg_stat_statements` 1.11 with `pg_stat_statements.track = top`. `track_functions = none`, `track_io_timing = off`, and `pg_stat_kcache` is not installed. Therefore, direct CPU attribution to each individual PostgreSQL query, API, Auth, Realtime or background function is not available from the installed telemetry. Workload volumes, statement execution costs, job runtimes and service response metrics are available and recorded above.

No monitoring extension or global PostgreSQL setting was added. This avoids unneeded instrumentation overhead and configuration changes.

## M4 — Previous optimization verification

### CP-DB-CPU-19A attendance revision preflight

The inspected 24-hour window contained 18,602 `TT_ATTENDANCE_REVISION_CONFLICT` errors before the CP-DB-CPU-19A deployment boundary, one event at the exact deployment boundary, and zero matching errors after that boundary.

The live production function definition was inspected and confirms:

- A stale revision is detected before acquiring the attendance row lock.
- The stale response is returned as structured HTTP 409.
- The authoritative `FOR UPDATE` compare-and-swap remains for races after preflight.
- Existing function ownership and security-definer configuration remain unchanged.

The existing frontend regression suite covers local suppression of the same or older rejected revision, allows a newer revision to reach server validation, and does not suppress unrelated HTTP 409 errors.

### CP-DB-CPU-20A workspace context

The live `wm_auth_access_context()` definition contains one workspace-resolution assignment. The current cumulative statement record showed 274,337 calls and an 8 ms mean.

A one-hour before/after API comparison for this RPC showed 1,310 requests at 6.63 ms mean upstream time before the 20A deployment and 1,126 requests at 6.96 ms after. Both periods returned HTTP 200. This shows continued operation without a regression in the measured comparison; it does not demonstrate a measurable latency improvement.

### Transaction counter interval

Two `pg_stat_database` samples approximately 3 minutes apart recorded:

- 928 additional commits.
- 6 additional rollbacks.
- No additional deadlocks.

This short interval is useful as a snapshot delta, not as a 24-hour rollback rate.

CP-DB-CPU-20A acceptance, CP-DB-CPU-20B migration-ledger reconciliation and the PostgreSQL 17 migration replay workflows were reported successful. The production repository remains public and `main` remains the deployment branch.

## M5 — Sustained CPU recovery and application functionality

Evidence supports a low-CPU recovery state, but not a full application-wide clean-log certification:

- Two rolling-hour CPU readings were 2.53% and 3.54%.
- Normal API, Auth and Realtime activity was present during the observation.
- The exact rolling-60-minute Edge/API log query showed zero HTTP 5xx responses.
- One Auth internal refresh-token error, 11 Realtime board-topic authorization errors, 53 Project Leads access errors and three OT constraint validation errors were present in the same broad window. These are recorded as functional/logging follow-ups, not misclassified as CPU consumption.
- The hosted TimeTracker Clock route rendered its current signed-session attendance view. No attendance action was submitted during this inspection.
- The previous attendance conflict storm is absent after the CP-DB-CPU-19A deployment boundary.

**M5 remains partial** because a full 24-hour CPU trend and a broader multi-application hosted regression run have not been captured in this certification window. The current browser observation is not represented as a complete application acceptance suite.

## Recommended next implementation

**CP-DB-CPU-21B — 24-hour CPU Trend and Hosted Regression Closure**

1. Capture Supabase Database CPU for a complete 24-hour period, recording average, p95 and maximum.
2. Take read-only PostgreSQL counter and `pg_stat_statements` snapshots at the beginning and end of the same period; compare deltas, not cumulative totals.
3. Correlate the interval with API, Auth, Realtime and cron workload metrics.
4. Re-run read-only hosted smoke checks for TimeTracker, Work Management boards, Chatroom, Inventory and Fund Tracker.
5. Make no further query, index, cron or compute changes unless the new interval identifies a current measurable hotspot.

Proposed certification thresholds for 21B:

- 24-hour CPU average at or below 10%.
- 24-hour CPU p95 at or below 20%.
- No CPU interval above 50% sustained for five minutes.
- Zero new `TT_ATTENDANCE_REVISION_CONFLICT` SQL errors.
- Zero failed runs for the monitored TimeTracker cron jobs.
- Zero API 5xx responses during the acceptance window.
- All selected hosted read-only application smoke checks pass.

These are proposed engineering acceptance thresholds based on the current low-CPU readings, not pre-existing Supabase service guarantees.

## Constraints preserved

- Read-only diagnostics only; no production migration or data mutation.
- No index removal, cron schedule change, compute resize, extension installation, global setting change, grant/RLS/role change, or authorization-policy change.
- Existing application behavior and business rules remain intact.
- No gradient descent, backpropagation, model training, fine-tuning, or model-parameter update path is introduced.
- Repository visibility remains public.
