# CP-DB-CPU-21B — 24-hour CPU trend and hosted regression closure

**Status: PARTIAL — evidence checkpoint committed; 24-hour acceptance window is running.**  
**Captured:** 2026-12-10 12:25:52 PHT (UTC+8)  
**Project:** APSYNTRACRM / Supabase `jtlusodorfnyzgyuewkz`  
**Repository:** `wass-psti/APSYNTRACRM` (public)  
**Production branch:** `main`

## Executive result

This milestone remains read-only. No production migration, DDL, DML, index change, cron change, compute resize, extension installation, PostgreSQL setting change, role/grant/RLS change, or application code change was made.

Evidence collected:

- Supabase project status is `ACTIVE_HEALTHY`; PostgreSQL 17.6.1.
- Current Overview sample: CPU 6%, RAM 60%, disk 51%, 20/60 connections. This is a point-in-time reading, not the 24-hour CPU average/p95/maximum.
- The inspected 24-hour Edge API log window had 94,890 events and zero HTTP 5xx.
- Six monitored 30-second cron jobs each completed 2,878 successful runs, with zero failures or cancellations.
- No `TT_ATTENDANCE_REVISION_CONFLICT` events were observed after the CP-DB-CPU-19A migration boundary.
- CP-DB-CPU-19A and CP-DB-CPU-20A live function behavior was independently inspected.
- A fresh read-only PostgreSQL/`pg_stat_statements` baseline was captured at **2026-12-10 04:25:52.622184 UTC**. The matching 24-hour end snapshot is due **2026-12-11 04:25:52.622184 UTC**.

The milestone is not closed because the full aligned 24-hour CPU series, the end-of-window database counters, and controlled hosted UI smoke checks are not yet available.

## M1 — 24-hour CPU trend

### Current evidence

| Metric | Current Overview sample |
|---|---:|
| CPU | 6% |
| RAM | 60% |
| Disk | 51% |
| Connections | 20/60 |

CP-DB-CPU-21A recorded two rolling-hour CPU readings of 2.53% and 3.54%. Those readings and the current 6% Overview value are not substitutes for a full 24-hour series.

The official Supabase Reports documentation states that:

- The Database CPU usage chart is available on Free and Pro plans.
- The chart reports average CPU usage percentage.
- The Last 24 hours time range is available on Pro.
- The Metrics API exposes Prometheus-compatible database metrics, but requires HTTP Basic Auth using the service_role username and a project Secret API key.

The connected browser context currently exposes the project Overview, not the Database report. No Secret API key was accessed, created, copied, or stored. No Grafana integration or new metrics collector was installed.

**M1 status: PENDING.** Capture the 24-hour CPU average from Reports → Database. The p95 and maximum requirements must remain open unless an existing historical metrics collector or an export provides the required samples; they must not be inferred from a single CPU gauge.

References:
- https://supabase.com/docs/guides/observability/reports
- https://supabase.com/docs/guides/observability/metrics

## M2 — PostgreSQL counter and statement snapshots

### Instrumentation

| Setting | Production value |
|---|---|
| PostgreSQL | 17.6 |
| pg_stat_statements | 1.11 |
| pg_stat_statements.track | top |
| pg_stat_statements stats reset | 2026-10-20 05:09:04.110272 UTC |
| track_functions | none |
| track_io_timing | off |
| pg_stat_kcache | not installed |

Statement execution time is not CPU time. The current instrumentation does not provide direct per-query CPU attribution.

### Five-minute statement-rate sample

A separate short sample was captured from 2026-12-10 04:16:01.779904 UTC to 04:21:42.196984 UTC (340.417 seconds). This is a short diagnostic interval, not the required 24-hour delta.

| Statement | Additional calls | Additional execution time |
|---|---:|---:|
| wm_list_boards | 24 | 174.07 ms |
| tt_reconcile_auto_clockout_sessions | 11 | 2,810.78 ms |
| apsyntra_crm_my_effective_access | 27 | 1,427.69 ms |
| tt_process_auto_clockouts | 11 | 1,128.97 ms |
| list_module_directory | 0 | 0 ms |
| PostgREST set_config | 585 | 21.42 ms |

Mean execution times remained stable across the sample. The two TimeTracker worker statements advanced by 11 calls each, consistent with their existing 30-second schedules. No current query-rate spike was identified in this sample.

### 11-minute database counter sample

From 2026-12-10 04:10:06.391354 UTC to 04:21:44.539313 UTC (698.148 seconds):

| Counter | Delta |
|---|---:|
| Transactions committed | +2,379 |
| Transactions rolled back | +9 |
| Deadlocks | 0 |
| Temporary files | +34 |
| Temporary bytes | +153,185,767 bytes (146.09 MiB) |
| Backends | 17 → 17 |

These counters are not a 24-hour delta. Temporary activity can include the read-only diagnostic and reporting queries run during this investigation; it is not attributed solely to application workload.

### 24-hour baseline captured

The following read-only snapshot was captured in one PostgreSQL statement at **2026-12-10 04:25:52.622184 UTC**.

Database counters:

| Counter | Baseline |
|---|---:|
| numbackends | 17 |
| xact_commit | 5,951,182 |
| xact_rollback | 87,374,539 |
| deadlocks | 6 |
| temp_files | 83,732 |
| temp_bytes | 349,074,981,834 |

Selected cumulative pg_stat_statements baseline:

| Statement | Calls | Mean execution |
|---|---:|---:|
| wm_list_boards | 60,740 | 121.96 ms |
| tt_reconcile_auto_clockout_sessions | 41,396 | 103.67 ms |
| apsyntra_crm_my_effective_access | 49,310 | 80.16 ms |
| tt_process_auto_clockouts | 56,235 | 58.53 ms |
| list_module_directory | 17,916 | 162.74 ms |
| PostgREST set_config | 86,723,941 | 0.03 ms |

These are cumulative values since the 2026-10-20 statistics reset, not 24-hour totals. The baseline is preserved without resetting any PostgreSQL statistics.

**Required end snapshot:** Repeat the same read-only snapshot at or after **2026-12-11 04:25:52.622184 UTC**. Compare counter and statement deltas against this baseline, not cumulative totals.

**M2 status: PARTIAL.** Baseline captured; 24-hour end snapshot pending.

## M3 — API, Auth, Realtime and cron correlation

### Preliminary 24-hour Edge API window

Window: 2026-12-09 04:06 UTC through 2026-12-10 04:06 UTC.

| Status | Events |
|---|---:|
| HTTP 200 | 93,624 |
| WebSocket 101 | 825 |
| HTTP 4xx | 439 |
| HTTP 5xx | 0 |
| HTTP 204 | 2 |

The Overview page separately displayed an 87.2% success-rate aggregate. That aggregate is not directly equivalent to the Edge API status distribution above and must not be substituted for it.

The 439 Edge 4xx events consisted of 420 HTTP 403, seven 409, six 404, five 400 and one 401. These are recorded as functional/access outcomes, not CPU failures. No authorization or permission change was made.

### Production module traffic

| Module | Observed production responses |
|---|---|
| Work Management | 19,602 HTTP 200 |
| TimeTracker | 24,077 HTTP 200; two HTTP 409 |
| Chatroom | 12,280 HTTP 200; six HTTP 403; four HTTP 404 |
| Inventory | 23 HTTP 200 across snapshot, metrics, operational summary and purchase metrics |
| Fund Tracker | 4,653 HTTP 200; five HTTP 403 |

These are real production request observations, not controlled UI smoke tests.

### Background jobs

Each of the following jobs ran 2,878 times in the inspected window, with all runs successful and zero failed/cancelled runs.

| Job | p95 runtime | p99 runtime | Maximum |
|---|---:|---:|---:|
| fm1-notification-outbox-processor | 16.32 ms | 20.53 ms | 39.31 ms |
| fm1-sla-approaching-warning-processor | 24.88 ms | 32.98 ms | 92.37 ms |
| fm1-sla-deadline-processor | 16.50 ms | 20.71 ms | 35.30 ms |
| tt-auto-clockout-processor | 251.67 ms | 292.93 ms | 718.21 ms |
| tt-auto-clockout-reconcile | 565.38 ms | 659.52 ms | 946.40 ms |
| tt-ojt-auto-clockout-9h | 11.26 ms | 18.69 ms | 39.09 ms |

### Attendance conflict boundary

The inspected window contained 17,431 matching attendance revision-conflict events before or at the CP-DB-CPU-19A migration boundary. The latest matching event was at 2026-12-09 08:56:46.080 UTC, the migration boundary itself. A separate query for events strictly after that boundary returned **zero**.

The same log correlation must be repeated over the exact 24-hour interval beginning at the M2 baseline before M3 can be fully accepted.

**M3 status: PARTIAL.** Workload and job evidence exists for the preceding window; aligned 24-hour correlation and direct per-service CPU attribution remain pending.

## M4 — Previous optimization verification

### CP-DB-CPU-19A

Live production definitions were inspected for the attendance admin mutation functions.

- The structured attendance conflict code remains present.
- The authoritative row-lock compare-and-swap remains present.
- The preflight path is retained in the main attendance mutation function.
- Existing owner and SECURITY DEFINER configuration remain unchanged.
- No new attendance conflict events were observed after the deployment boundary.

### CP-DB-CPU-20A

The live public.wm_auth_access_context() definition contains one current_workspace_id(v_actor) resolution.

- Owner remains postgres.
- SECURITY DEFINER remains enabled.
- Empty search_path remains unchanged.
- The JSON response contract and existing assignment projection remain present.

The production migration ledger contains 450 registered migrations. The latest registered migration is 20261210023703, cp_intracom_06a1_follow_read_notification. CP-DB-CPU-19A and CP-DB-CPU-20A are registered.

The current public main branch advanced during this investigation through Project Leads PR #1326. This evidence update is committed on top of that latest mainline rather than overwriting or reverting the concurrent change.

**M4 status: VERIFIED.**

## M5 — Hosted application regression

The existing browser context exposed the Supabase project Overview and an APSYNTRA CRM TradeLink Documents page. It did not expose the five target application routes.

Production logs confirm activity in all five modules, but log traffic alone cannot prove that the signed-in UI loaded, rendered, and remained functional.

Controlled read-only hosted UI smoke checks remain pending for:

1. TimeTracker.
2. Work Management boards.
3. Chatroom.
4. WASS/PSTI Inventory.
5. Fund Tracker.

No mutation was submitted during this investigation.

**M5 status: PARTIAL.**

## Other observations and disposition

- The Supabase performance advisor reports one duplicate-index warning on public.material_tracker_materials. It is not linked to a measured CPU hotspot in this evidence window and was not changed.
- TimeTracker OT and shared-read snapshot routes show higher tail latency than the other sampled routes. Their underlying cumulative statement means and low physical-read counts do not establish CPU saturation. Record as latency watch items, not CPU findings.
- The long-lived Realtime WAL sender was waiting for WAL using WalSenderWaitForWal. It is a replication connection, not a long-running application query.
- No client application query was active for more than five seconds in the inspected activity sample. There were zero ungranted locks and zero idle-in-transaction sessions older than five seconds.
- The existing CP-DB-CPU-21A diagnostic SQL file was inspected; its executable statements are SELECT-only.
- No new extension, instrumentation setting, monitoring integration, index, cron schedule, compute tier or permission change was introduced.
- No gradient descent, backpropagation, model training, fine-tuning, or model-parameter update path was introduced.

## Acceptance status

| Work item | Status | Remaining requirement |
|---|---|---|
| M1 — CPU trend | PENDING | Full 24-hour average, p95 and maximum evidence |
| M2 — Database counters | PARTIAL | 24-hour end snapshot and delta comparison |
| M3 — Workload correlation | PARTIAL | Same-window logs/cron and CPU correlation |
| M4 — Previous optimizations | VERIFIED | None |
| M5 — Hosted application regression | PARTIAL | Five controlled read-only UI smoke checks |

**Overall: 20% fully verified (1 of 5 work items); three partially evidenced and one pending.**

## Next required execution — CP-DB-CPU-21B.1

1. At or after 2026-12-11 04:25:52.622184 UTC, rerun the exact read-only PostgreSQL and pg_stat_statements snapshot. Compare it with the baseline above.
2. Inspect Supabase Reports → Database with Last 24 hours selected. Record the CPU average. Obtain p95 and maximum only from an existing historical metrics source or an export; do not invent them or introduce a secret/integration merely to fill the report.
3. Rerun Edge/API, Auth, Realtime, Postgres log and cron queries for the exact same 24-hour window.
4. Complete read-only hosted smoke checks for the five target modules.
5. Close 21B only when the existing thresholds are genuinely evidenced:
   - CPU average ≤10%.
   - CPU p95 ≤20%.
   - No CPU interval above 50% sustained for five minutes.
   - Zero new attendance revision conflicts after 19A.
   - Zero failed monitored cron jobs.
   - Zero API 5xx responses.
   - All five hosted read-only smoke checks pass.

If the aligned evidence passes, close CP-DB-CPU-21B without further database changes. If it identifies a sustained CPU hotspot, define a narrowly targeted CP-DB-CPU-22 implementation from that measured hotspot.

## Constraints preserved

- Repository remains public; production branch remains main.
- No local setup.
- No production data mutation or schema migration.
- No unrelated security, authorization, grant, RLS or role changes.
- No unnecessary dependencies or monitoring infrastructure.
- Existing functionality and business behavior remain intact.
- Inference-only architecture preserved; no training or gradient-descent execution paths introduced.
