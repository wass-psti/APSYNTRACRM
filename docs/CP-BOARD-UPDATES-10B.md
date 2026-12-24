# CP-BOARD-UPDATES-10B — Item Files and Activity Log parity

Staging candidate on the verified M10A revision. No production database activation or deployment is included in this draft.

## Reference and scope

Monday's [item Files documentation](https://support.monday.com/hc/en-us/articles/115005339505-How-to-manage-files-in-monday-com) documents direct uploads and consolidated galleries. Its [Files Gallery documentation](https://support.monday.com/hc/en-us/articles/360001264249-The-Files-Gallery-View) documents list/grid views and ZIP download; these controls are useful inside the item drawer as well. Its [Activity Log documentation](https://support.monday.com/hc/en-us/articles/115005310745-The-Activity-Log) identifies person, time, group and column filters; Excel export includes column value changes only. The signed reference session was expired at this pass; a signed side-by-side certification remains necessary. External cloud sources, file editing/versioning/annotations and app-specific document previews are outside this scope.

## Implementation

- Add direct multi-file uploads from the item Files tab, no synthetic update. Reuse existing private Storage staging, immutable names, readback, file registration and audit events. A single batch receipt is idempotent; each file keeps its exact fingerprint, with no duplicate audit on replay.
- Use the one signed item workspace projection on demand. V2 returns file fingerprints, verified update references, and existing minimal event details, not legacy update bodies, raw payloads or emails. Only a missing endpoint may use the old contracted read; existing ordinary Board authorization and legacy behavior are retained. No schema table, policy, role, membership or scheduler changes.
- Toggle grid/list views and select files, preview image/text/PDF where supported, use existing signed Storage for individual and selected ZIP downloads. A ZIP request rechecks metadata once, then reads each requested object; duplicate filenames remain distinct and bytes are unchanged. For client memory, a batch over 100 MiB can be downloaded in smaller selected batches. Legacy files without a stored hash retain exact registered-size verification; new files are SHA-256 checked. There is no background list-thumbnail download.
- Search and filter signed activity by person, event, Manila dates and recorded columns/groups where available. No inferred historical field values. Local history pages show newest first; Excel is a genuine `.xlsx` of the filtered column-value-change records (matching the reference's export scope).

## Acceptance

- Synthetic integrated entry-path browser: desktop/tablet/mobile, light/dark, direct upload lost receipt/replay, exact ZIP bytes, preview, Excel, shared signed projection, retained update draft and earlier update/reply workflow checks.
- Signed disposable PostgreSQL/Storage/browser: one standalone file record and audit per file after replay; no item update created; exact uploaded/downloaded hashes, viewer denial on upload and unrelated item scope, signed owner/viewer reads, four layouts, Excel and ZIP. No production data is used.
- Final promotion requires the exact draft's full CI, signed reference review and migration reconciliation; then the established 11 hosted checks and matching deployed assets. Do not apply the staging SQL candidate to production until signed acceptance has passed and release is authorized.
