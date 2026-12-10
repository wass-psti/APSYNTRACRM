-- CP-DB-CPU-21A — Production CPU stability snapshot
-- READ ONLY: SELECT statements only. No schema/data/configuration changes.
--
-- Run this script twice against the same production project, at least five
-- minutes apart. Compare counters and pg_stat_statements deltas between runs.
-- pg_stat_statements totals are cumulative since stats_reset. Treat
-- total_exec_time as statement execution time, never as CPU or interval time.
--
-- Use Supabase Observability > Database for the actual CPU time series.
-- Correlate the CPU window with API, Auth, Realtime and cron metrics.

-- 1. Environment, instrumentation and statistics reset boundary.
select
  now() as captured_at,
  current_database() as database_name,
  current_setting('server_version') as server_version,
  current_setting('pg_stat_statements.track', true) as pgss_track,
  current_setting('track_functions', true) as track_functions,
  current_setting('track_io_timing', true) as track_io_timing,
  (select stats_reset from pg_stat_statements_info) as pgss_stats_reset,
  (select extversion from pg_extension where extname = 'pg_stat_statements') as pgss_version,
  (select extversion from pg_extension where extname = 'pg_stat_kcache') as pg_stat_kcache_version;

-- 2. Highest cumulative statement execution costs.
select
  queryid,
  calls,
  round(total_exec_time::numeric, 2) as total_exec_ms,
  round(mean_exec_time::numeric, 2) as mean_exec_ms,
  rows,
  shared_blks_hit,
  shared_blks_read,
  temp_blks_written,
  left(regexp_replace(query, '\s+', ' ', 'g'), 1000) as query_sample
from pg_stat_statements
where calls > 0
order by total_exec_time desc
limit 30;

-- 3. Database transaction and temporary-file counters.
-- Take two samples and compare the deltas.
select
  datname,
  numbackends,
  xact_commit,
  xact_rollback,
  deadlocks,
  temp_files,
  temp_bytes,
  stats_reset
from pg_stat_database
where datname = current_database();

-- 4. Current backend workload by service/application and wait state.
select
  backend_type,
  coalesce(application_name, '') as application_name,
  state,
  coalesce(wait_event_type, '') as wait_event_type,
  count(*) as sessions
from pg_stat_activity
where datname = current_database()
group by backend_type, application_name, state, wait_event_type
order by sessions desc, backend_type, application_name;

-- 5. User-table sequential scan activity.
-- These counters are cumulative; compare two snapshots for interval deltas.
select
  schemaname,
  relname,
  seq_scan,
  seq_tup_read,
  idx_scan,
  n_live_tup
from pg_stat_user_tables
order by seq_tup_read desc
limit 30;

-- 6. Scheduled-job volume and runtime over the preceding 24 hours.
select
  j.jobid,
  j.jobname,
  j.schedule,
  count(r.jobid) as runs_24h,
  count(r.jobid) filter (where r.status = 'succeeded') as succeeded_24h,
  count(r.jobid) filter (where r.status = 'failed') as failed_24h,
  count(r.jobid) filter (where r.status = 'cancelled') as cancelled_24h,
  round((
    percentile_cont(0.50) within group (
      order by extract(epoch from (r.end_time - r.start_time)) * 1000
    ) filter (where r.status = 'succeeded')
  )::numeric, 2) as p50_success_ms,
  round((
    percentile_cont(0.95) within group (
      order by extract(epoch from (r.end_time - r.start_time)) * 1000
    ) filter (where r.status = 'succeeded')
  )::numeric, 2) as p95_success_ms,
  round((
    percentile_cont(0.99) within group (
      order by extract(epoch from (r.end_time - r.start_time)) * 1000
    ) filter (where r.status = 'succeeded')
  )::numeric, 2) as p99_success_ms,
  round(max(extract(epoch from (r.end_time - r.start_time)) * 1000)::numeric, 2) as max_runtime_ms
from cron.job j
left join cron.job_run_details r
  on r.jobid = j.jobid
 and r.start_time >= now() - interval '24 hours'
group by j.jobid, j.jobname, j.schedule
order by runs_24h desc, j.jobid;
