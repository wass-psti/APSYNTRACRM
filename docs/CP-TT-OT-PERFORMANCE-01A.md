# CP-TT-OT-PERFORMANCE-01A: TimeTracker Overtime entry

## Scope

Open a signed Overtime bookmark directly instead of loading the remembered Clock or Log first. Use one complete signed attendance snapshot for OT and Log, with signed access, revision and scope checks unchanged. Do not mount the React Log controls over a Clock-only snapshot while Log data is still loading. Shared OJT retains its existing path. No SQL, RPC, role, permission, attendance, payroll or approval changes.

## Why the narrowed read was withdrawn

The earlier candidate (e65bfcd) reduced initial OT work but made Log wait for a second signed snapshot. Three alternating runs per build in one signed desktop session, using loopback packages and live read-only APIs, measured these medians:

| Measure | Baseline 060f479 | Narrowed candidate e65bfcd |
| --- | ---: | ---: |
| Overview to OT ready | 4.638 s | 3.271 s |
| API requests completed before OT ready | 28 | 15 |
| OT to Log ready | 0.189 s | 2.983 s |
| OT to Clock ready | 0.095 s | 0.093 s |

All candidate transitions completed. The faster OT entry did not justify moving the delay to the next screen. The new candidate keeps direct navigation but removes the narrowed snapshot. It is not yet a verified speedup.

## Release gate

Compare exact packages in the same signed browser and role. Report OT, Log and Clock timings separately, failures, request counts and attendance/OT display parity. Require repeated successful transitions, no material Log or Clock slowdown, and an OT improvement before release. A handful of browser samples cannot establish production p95. Qualify any database optimization separately with representative nonproduction data.
