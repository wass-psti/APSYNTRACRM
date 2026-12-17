# CI release timing pilot

This is a separate, opt-in experiment (or a path-scoped PR run). It does not
participate in, replace or relax any production, application or merge gate.
The release coordinator, exact-commit asset checks and rollback are unchanged.

## Timing baseline

Measure run scheduling, job scheduling and execution separately. A run can
start immediately and still wait minutes for individual jobs. For a dependent
job, elapsed time from the run's start also includes prerequisite execution;
do not label that interval runner queue time.

| Run | Run dispatch delay | Frontend job availability delay | Frontend job execution | Whole run |
| --- | ---: | ---: | ---: | ---: |
| 50011774646, previous main baseline | 0 s | 310 s | 445 s | 1,355 s |
| 50016172194, consolidation PR | 0 s | 2 s | 353 s | 591 s |
| 50018728321, verified production release | 0 s | 1 s | 418 s | 497 s |

Availability delay means GitHub's job creation timestamp to job start.
Dispatch delay means run creation to run start for a first attempt only.
The consolidation PR and production run are different trigger types; do not
treat this table as a controlled estimate of post-deployment speedup.

The three jobs in shared run 50023828985 spent 71, 137 and 235 seconds from
creation to start, versus 53, 18 and 15 seconds executing, respectively. On
that sample the last-finishing job was the shortest job.

## Pilot

Build once and reuse an unchanged package in one runner. Run the existing
11 read-only browser fixture checks, once with one lane and once with two
lanes. Alternate the order on the second round. Each phase must complete all
the same checks; any failed check invalidates the speed comparison.
No production Worker URL, credentials or records are supplied to the pilot.

The pilot confirms the loopback entry matches the package and hashes the
whole package before and after. The output contains elapsed time per check,
elapsed time per batch, and qualified paired savings. Start with two lanes,
not more. Promote only with all cases passing repeatedly, an improvement in
median wall time on comparable GitHub runners, and no increased flakiness.
Do not skip tests, relax rollback, or automate changes to concurrency based
on this small sample.

For a read-only timing report, pass the public GitHub Actions run JSON and its
complete jobs JSON to `node scripts/ci-run-timing.mjs run.json jobs.json`.
