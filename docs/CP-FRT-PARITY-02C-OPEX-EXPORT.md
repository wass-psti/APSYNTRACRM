# CP-FRT-PARITY-02C — Consolidated OPEX analytics reports

## Reference verified December 31, 2026
Signed Monday.com Fund Release Tracker > OPEX Analytics exposes CSV, Excel, PDF and IC Register in the download menu. The built-in User Manual v2.0 confirms these formats. The first two direct download attempts did not produce accessible completed-file events, so their exact schemas/bytes could not be verified. APS therefore reproduces the confirmed workflow and format categories, not an assumed Monday-specific schema. Save/automatic refresh preferences are not changed; no new polling.

## Scope
The existing signed OPEX result is the only source of report financial values. The selected company, Finance filed-date range, and displayed trend period are included; no read or mutation is dispatched on export. Amounts are exact PHP decimal strings; signed differences and zero totals are retained. A consolidated summary, displayed monthly rows, top categories and role-visible department aggregates are provided. The signed company risk/aging and intercompany summary have explicit independent scope labels. The detailed IC Register and existing per-chart CSV downloads remain separate. No financial, permission, or schema change.

Excel is actual OOXML using existing fflate, not renamed CSV; literal string cells preserve large decimals and prevent evaluation of formulas. PDF uses the existing lazy APS PDF engine, rather than inlining it into the dashboard startup bundle. All formats share one projection. If analytics fail or the scope changes during report generation, the download is suppressed and the user receives visible feedback. 

## Acceptance
Pure format tests verify a fractional-cent difference, large exact financial strings, safe CSV, literal OOXML cells, deterministic worksheet contents and PDF definition, ordinary-requestor scope, absent analytics and stale projection rejection. Actual browser checks require CSV/XLSX/PDF downloads in desktop/mobile light/dark, exact content and scope, safe failure and stale PDF behavior. The existing disposable signed staging path compares actual exports to authenticated PostgREST OPEX responses for Finance and ordinary Requestor. The exact existing migration's read function is extracted into the disposable fixture only; no production migration is introduced. Existing CI and hosted checks remain mandatory.
