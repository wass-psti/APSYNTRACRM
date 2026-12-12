# CP-CRM-UI-REDESIGN-01A · Shared frontend batch

Base `fdb31779db1fedcbe67314d131f1b26c6c541947`. This batch covers the common shell, dashboard directory, mobile home, auth pages, global search and notification presentation. Native views using the reference palette inherit the shared tokens. This does not certify the interiors of individual apps.

## Reproduction

Use Node with locked dependencies and set CHROME_BIN to a local Chromium executable. Run the following commands in the candidate with an unchanged base checkout as a sibling directory named baseline.

```sh
npm ci --no-audit --no-fund
node scripts/build-priority5-styles.mjs --check
npm run typecheck
npm run lint
npm run check
npm test
npm run build:cloudflare:production
node scripts/cp-crm-ui-01a-benchmark.mjs ../baseline
node scripts/cp-crm-ui-01a-benchmark.mjs
```

The benchmark uses seven cold, isolated browser contexts per checkout, local HTTP with external requests blocked, 1440 × 900, Chrome 158.0.8127.109. The time includes automation overhead through the login form visibility check. Request counts and decoded response sizes cover JS resources finished at that check. A late resource can vary by one request. The inbox test times HTML generation in Node after warmup for 200 synthetic records across multiple days, with 21 samples. It excludes network, browser layout and painting.

| Median | Base | Candidate |
| --- | ---: | ---: |
| JS requests | 378 | 367 |
| JS decoded bytes | 5,096,995 | 4,693,503 |
| Login visibility check | 251 ms | 266 ms |
| Inbox rendering | 4.93 ms | 0.43 ms |

A repeat base run measured 269 ms, 379 requests and 5,100,881 bytes. Loading time is inconclusive. The reduction in JS bytes and duplicate URLs is measurable. These are local measurements only. No transfer-compression or hosted speed claim is implied.

## Browser coverage

Run the following scripts under scripts/ with Node. They use disposable fixtures.

- cp-shell-01-navigation-browser.mjs covers sidebar search, reorder permissions, menu positioning, focus restoration, notification filter keys and theme changes.
- cp-shell-02-dashboard-splash-browser.mjs covers grid/list selection, keyboard search, board limit, rerender continuity and splash.
- cp-crm-global-search-02a-browser.mjs covers search categories, focus, dark appearance and reduced motion.
- cp-crm-ui-redesign-01a-mobile-browser.mjs and cp-crm-ui-restore-01-mobile-browser.mjs cover viewport transitions, filtering, favorites and reset.
- cp-mobile-workspace-switch-01-browser.mjs checks workspace switching and mobile navigation.
- cp-crm-ui-restore-01-boards-browser.mjs compares board layouts at eight widths and two themes.
- login-qol-browser.mjs checks public login controls and keyboard focus at four widths on macOS.

## Release scope

The existing application order, source-owned notifications, signed APIs, access checks, workspace state and Worker pipeline are preserved. No database or session changes. Check the hosted asset hashes and Worker run after merging. Verify signed account workflows, deep links, persisted permissions, performance under real workloads and each native app separately before closing the platform initiative.
