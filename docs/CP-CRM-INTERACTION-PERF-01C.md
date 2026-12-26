# CP-CRM-INTERACTION-PERF-01C — Inventory loaded-list interaction

## Scope

The native WASS/PSTI Inventory registry uses the existing signed CRM repository and load-more contract. The improvement is presentation-only: no database migration, change to company or role access, new query, production write, or model training.

## Root cause and solution

The native registry recomputed nested category/location paths, searched the stock overview for every item, and constructed both desktop table rows and mobile cards on every search change. Restoring a broad 200-item result repeatedly mounted the entire list. The isolated deployed baseline reproduced desktop p95 above 100 ms.

Two pilots (single responsive layout with lookup indexing, and stable hidden rows) improved the observed delay but a broad-result restoration still exceeded the strict p95 gate in a paired sample. Neither pilot was released.

The final candidate:

- Precomputes exact per-loaded-snapshot search fields and display labels, and indexes the existing stock projection by item ID. Searches use the same case/whitespace normalization, field boundaries and existing category hierarchy behavior.
- Uses the browser and actual Inventory container breakpoints to mount one layout instead of both, including a narrow CRM panel on a desktop screen. Resize observers are disposed with the host.
- Bounds the mounted result to 50 records per client page; the existing server Load more action still appends authorized records and the current filtered count reflects every loaded match. Previous/Next navigate all loaded matching results, and changing search/company/include-archived resets the page.
- Exports the entire filtered loaded result, not just the currently displayed page. Item actions, status, scope, and repository calls retain their existing semantics.

## Acceptance

The dedicated actual-native-host browser fixture uses a synthetic signed-contract transport, no production reads or writes. It compares desktop, mobile and narrow desktop-panel layouts, tests physical input-to-two-frame latency and broad-result restoration, checks ordered visible record parity across all client pages, case/whitespace and all search fields including ancestor category and barcode, exact full/narrow CSV bytes, and zero typing/filter/resize/export RPCs. Both overall and restoration p95 must be under 100 ms. Existing package unit, type, build, signed host action, release and all 11 hosted gates remain unchanged.

This measures synthetic populated lists in Chromium, not a production signed-in user on a physical phone.

## Eight paired comparisons — exact deployed baseline 1c81dbe

| Viewport/host/theme | Baseline p95, ms (two runs) | Candidate p95, ms (two runs) |
| ------------------- | --------------------------: | ---------------------------: |
| 1440/1068 light     |                117.4, 118.9 |                   33.1, 40.9 |
| 1440/1068 dark      |                104.8, 113.9 |                   35.0, 33.2 |
| 390/366 light       |                  72.9, 59.0 |                   33.0, 31.2 |
| 820/513 dark        |                  91.4, 64.3 |                   33.1, 29.4 |

All eight candidates passed. 384 physical candidate keystrokes, p95 range 29.4–40.9 ms; restoration p95 29.1–64.8 ms. Largest individual sample 140.2 ms (reported, not excluded). All 200 loaded ordered records across pages, all eight search results and full/narrow CSV hashes matched the exact deployed baseline in every pair. No interaction RPCs, errors, dropped records or scope changes.

## Larger loaded-list stress test

Candidate-only stress with 500 loaded records and 50 mounted records passed all four layouts. Overall p95 ranged 25.1–26.8 ms and restoration p95 25.1–26.9 ms. All 500 ordered results were accessible across pages; every search count and downloaded full/narrow CSV row count was verified and there were zero interaction RPCs. This stress run is not represented as a paired baseline comparison.
