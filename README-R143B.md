# Revision 143B — local recovery qualification candidate

Scope: restore original Revision 55 history RPC, retain Revision 143A signed-context fix, recoverably trash/archive/restore EMPTY groups. Populated groups (including groups containing only archived items) and last-group deletion remain blocked. No permanent group deletion. No production deployment or Git changes.

Extract into the existing `C:\Dev\APSYNTRACRM-main`. New source is under `release/r143b/frontend-patch`; extraction alone does not overwrite the application. From that directory, with local dev server stopped:

```powershell
& "C:\Program Files\nodejs\node.exe" ".\scripts\r143b-apply.mjs" --apply
```

The installer checks the exact six original file hashes (LF-normalized), the candidate file hashes, new test hash, SQL and runner hashes, performs syntax checks, and preserves byte-exact backups in `artifacts/r143b-backup-*`. No SQL execution. Record the printed backup directory. A source mismatch must be reviewed rather than bypassed. To restore use `--restore "<printed backup_directory>"`. Only restores the known R143B version, refuses to overwrite later edits. Keep the backup.

Do not run the normal application against the production-configured endpoint to test the lifecycle. The dedicated runner uses an ephemeral compiled distribution with a loopback-only Supabase configuration and network restrictions. It recreates the previously accepted R142 disposable stack, applies R143B after the accepted A/S/B and description contracts, verifies rollback, installs atomically, runs synthetic signed SQL assertions, and runs actual signed browser regression and new group lifecycle interactions. It leaves active migration files and registered ledger unchanged. Existing R142 replay artifacts may be regenerated; preserve old reports separately if desired. No `db push`, no linked-project SQL, no GitHub integration. Prior V11 dependencies, audit evidence, Chrome and Docker Desktop are required, same as V13F.

```powershell
$env:CP_TT_OT_CUMULATIVE_REPLAY = '1'
Remove-Item Env:CP_INV_CRM_02A1_REPLAY,Env:CP_PL_PDE_NATIVE_REPLAY,Env:CP_TT_LRM_LIFECYCLE_ACCEPTANCE,Env:CP_TT_CRM_02A8_KEEP_STACK -ErrorAction SilentlyContinue
$env:R142_NPX_CLI_JS = 'C:\Program Files\nodejs\node_modules\npm\bin\npx-cli.js'
$env:R142_BROWSER_EXE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
& "C:\Program Files\nodejs\node.exe" ".\scripts\run-r143b-recovery-windows.mjs" --source-only
```

Set the browser and npx paths to your installed locations if different. Use the same validated Chrome executable as V13F. Do not remove unrelated containers/volumes or change Docker contexts blindly. Runner refuses existing replay resources or non-desktop-linux Docker context. It requires the same V13F source and dependency inputs, except for the intentional R143B source changes. Do not rerun canonical restoration scripts after applying R143B; those would overwrite the patch.

```powershell
& "C:\Program Files\nodejs\node.exe" --test .\frontend\board\acceptance\revision143b.test.mjs
& "C:\Program Files\nodejs\node.exe" ".\scripts\run-r143b-recovery-windows.mjs"
```

If build inputs are missing, run the prior local V13F `npm run prebuild` workflow, without deploying. If source-only or any test fails, stop and preserve the output; do not run the SQL in another database. Expected R143B artifacts: `artifacts/r143b-recovery-backend-result.json` and `artifacts/r143b-signed-browser-result.json`. Both must report PASS, backend `atomic_rollback_verified`, `sql_smoke_passed`, `ledger_unchanged` true, browser `r143b_group_lifecycle_browser_verified`, `compiled_local_distribution_verified`, `ledger_unchanged` true. No full-release acceptance or production authorization is claimed.

Validation in the authoring environment: 38/38 targeted Node tests on a reconstructed fixture using the uploaded 143A board source, patched files, recovered V13F overlay assets and main snapshot for uncollected import dependencies. Source installer apply/repeat/restore/changed-source rejection tested against the exact six original files. New scripts syntax-checked. PostgreSQL and Docker are not installed in the authoring environment, so the actual SQL replay and real signed browser test are not yet executed. These are test candidates, not stable release evidence.
