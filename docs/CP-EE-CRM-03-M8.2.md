# CP-EE-CRM-03 M8.2 — release acceptance evidence

Recorded 2026-12-02 (Philippine time).

## Release
- PR #1033 merged as `8b9e44cbe0f1d65b539c25991c0686749c282e61`.
- Guidance-only correction `969299716341b56a9971bf58737913b9971fd052` (three strings in configuration.js).
- Employee Evaluation workflow 46708978055: six successful jobs. Production workflow 46708978052: seven successful jobs. Frontend job 142863450678: automatic Worker deployment and exact-main hosted asset validation succeeded; rollback skipped. Deployment completed 2026-12-01 17:59:16 UTC.
- Independent hosted configuration.js SHA-256: `d89b31434e412302131c92b193ae4b221ff1aad735ace72a58d9df17517d02a3`, equal to corrective source.

## Production acceptance
- Previously verified activated migrations: scoring 20261201174302, versioned persistence 20261201174314, period seed 20261201174323. Previously reconciled five employee records, zero evaluations, one Closed / Not configured period.
- Prior signed directory and full-page refresh passed; hosted synthetic scoring returned 4.50 (45/10) and 3.47 (52/15).
- Corrective release: signed Chromium on Informations-MacBook-Pro.local, dedicated tab, Employee Evaluation route, all three corrected messages present and outdated reference-only guidance absent. Desktop width 2056, no document overflow.
- Separate Chromium window: 430 x 779, directory and configuration rendered, no document overflow. At 375 x 779, configuration, save control, corrected guidance, ten Staff and fifteen Leadership criteria rendered, document scroll width 360. These are desktop browser narrow-viewport checks, not physical phone tests. The narrow viewport did not display the literal Secure session indicator; management controls and directory rendered in the existing authenticated browser context.

## Boundaries
- Isolated CI covers scoring, persistence, concurrency, lifecycle and historical snapshots. Populated production history and actual production evaluation/settings mutations were not exercised; no test performance records or settings changes were submitted during hosted acceptance.
- Date fields and grace days are stored; automatic date-based window transitions are not implemented by the V3 save contract. Quick criteria, leadership descriptions and unsupported department mappings remain source-recovery limitations.
- No additional migration, permission change, dependency, scoring logic change or model training was introduced in M8.2.

Disposition: corrective deployment and scoped signed read-only responsive acceptance verified. Production write lifecycle is supported by isolated regression evidence, not certified by a live mutation. This record does not assert physical-device acceptance or full production write certification.
