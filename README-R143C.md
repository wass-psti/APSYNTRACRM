# Revision 143C — Populated Group Lifecycle (local qualification candidate)

## Scope

Extends the qualified Revision 143B1 ordinary-board lifecycle to groups with active and/or already archived items. Archive and Delete (Trash) retain the original group row, item rows, cell values, item updates, subitems, file references and imported extended references; the lifecycle changes the group/board revision and adds a private recovery marker. Restore removes the marker. The group is omitted from canonical active board reads, item counts, and active extended-reference reads. Existing board/viewer authorization remains in force. This is lifecycle visibility, not a new confidentiality boundary. No physical group/item purge or production deployment is permitted.

The SQL candidate restricts deletion and schema conversion of columns, parent board deletion/archiving/identity changes and whole-board duplication while the board has groups in recovery. Presentation-only column changes can still be attempted. Legacy unpaged board reads are rejected while the board has recovery records; the current application uses paged reads. Module-owned/protected boards and groups with detected unreviewed/native inbound references are not supported. The existing last-active-group restriction remains. If the previous R143B recovery table is nonempty the new candidate refuses installation; restore old entries first using the B1 application. This avoids stranding the older recovery records. Ordinary direct authorized item reads are not an isolation guarantee; server-side guards protect the reviewed mutation paths. Physical storage retention and stale direct Storage deletion prevention must pass the supplied real local attachment test. Concurrent mutations, every legacy/native RPC, cross-module interactions and performance are not yet fully qualified.

## Install only on the existing local APSYNTRACRM-main source folder

Requires the previously qualified R143B1 source and disposable replay prerequisites. Extract this archive into `C:\Dev\APSYNTRACRM-main` with the frontend stopped. The new source files are staged in `release/r143c/frontend-patch`; extraction alone does not overwrite the live source files.

```powershell
& "C:\Program Files\nodejs\node.exe" ".\scripts\r143c-apply.mjs" --apply
```

The exact seven pre-patch and post-patch LF-normalized hashes, SQL and runner checksums are verified. A byte-exact source backup is saved under `artifacts/r143c-backup-*`. Record the backup directory. If source changed unexpectedly, stop; do not override pins. A source-only rollback is available as `--restore "<printed backup_directory>"`. It is not a database rollback. Do not use a rolled-back frontend against a database with active R143C recovery markers.

```powershell
$env:CP_TT_OT_CUMULATIVE_REPLAY = '1'
Remove-Item Env:CP_INV_CRM_02A1_REPLAY,Env:CP_PL_PDE_NATIVE_REPLAY,Env:CP_TT_LRM_LIFECYCLE_ACCEPTANCE,Env:CP_TT_CRM_02A8_KEEP_STACK -ErrorAction SilentlyContinue
$env:R142_NPX_CLI_JS = 'C:\Program Files\nodejs\node_modules\npm\bin\npx-cli.js'
$env:R142_BROWSER_EXE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
& "C:\Program Files\nodejs\node.exe" ".\scripts\run-r143c-recovery-windows.mjs" --source-only
& "C:\Program Files\nodejs\node.exe" ".\scripts\run-r143c-recovery-windows.mjs"
```

Use the same Chrome and npx paths as the prior accepted local run if they differ. Start Docker Desktop before the runtime command. The runner retains the previous disposable-only checks, replays prior R142 and R143B candidates, rehearses R143C installation with rollback, then applies it to the disposable database. It runs populated-group SQL smoke checks in a rollback-only transaction and a real signed compiled browser sequence. It tests both empty and populated group Archive/Trash/Restore, original group and descendant records, prior item archive status, signed owner/viewer reads and viewer rejection, and uploads a synthetic local private attachment to verify its bytes survive attempted deletion and restoration. It checks the ledger remains unchanged. The runner rejects changed prerequisite RPC fingerprints, and never registers new production migrations. No GitHub sync, linked project, `supabase db push`, or production SQL execution. Do not test the newly patched frontend against a production-configured API: the new v2 RPCs are not deployed there.

## Results

Upload `artifacts/r143c-recovery-backend-result.json` and `artifacts/r143c-signed-browser-result.json`. If either fails, upload the available failure report and terminal error. The prerequisite R143B report is also recorded as `r143c-prerequisite-r143b-backend-result.json`. Both primary reports must pass; the browser must include `r143c_populated_group_lifecycle_verified: true`. Previous R143B1 evidence is retained.

## Authoring validation

45/45 targeted frontend Node tests passed on a reconstructed source fixture using previously uploaded local board sources and retained import dependencies. JavaScript syntax checks passed. Seven-file source installer check, apply, repeat, restore and unrelated-change rejection passed on a copied exact baseline. SQL was source-reviewed, not executed here: PostgreSQL/Docker are unavailable in the authoring environment. The new compiled browser and real Storage test are prepared but not run here. This package is not yet a stable release.
