# CP-BOARD-UPDATES-06 — Rich replies and attachment parity

Reference: [Monday Updates Section](https://support.monday.com/hc/en-us/articles/115005900249-The-Updates-Section)
and [Teams](https://support.monday.com/hc/en-us/articles/115005884405-All-about-teams).
The previously authenticated workspace redirected to sign-in during this scan;
the current official reference confirms replies with files, images, emoji and
mentions, but exact signed visual parity is not claimed.

## Implementation
- Existing threaded replies now support the same lazily-loaded rich editor as
  root updates. Existing plain replies and reaction/read state are unchanged.
- Private reply attachments reuse existing immutable Storage staging with
  readback before one atomic signed registration. Pasted images are selected
  as files and can be previewed directly in the reply after signed byte and
  checksum verification; arbitrary-position embedding inside formatted text
  and third-party GIF/cloud-drive pickers are not included.
- Individual/team selections are explicit signed IDs. A team resolves only
  existing eligible Board members; duplicate person/team recipients are
  deduplicated. A replay checks the original selection, even if the roster
  changes. Copying file-free groups retains reply formatting and selection
  labels without issuing fresh mention notifications.
- No new role, Board access policy or Storage bucket. Existing parent-update
  deletion detaches registered reply attachments rather than deleting stored
  files; existing file-bearing group transfer guard remains intact.
- Failed or uncertain saves retain the draft and request ID; no unsafely
  repeated response or unconfirmed file cleanup. Existing M1–M5 fallback
  remains available when the new RPC isn't deployed.

## Release acceptance
- Disposable signed owner/viewer SQL and Storage: exactly one reply and audit
  on replay, attachment metadata/bytes, recipient isolation, roster change,
  correct notification target, rich reply copy, retained legacy records.
- Synthetic and genuine signed desktop/mobile light/dark browser: rich editor,
  team mention, one commit under lost response, exact download.
- Production migration only after exact candidate CI; reconcile actual ledger,
  rerun CI, merge to public main and verify 11 hosted checks and exact assets.
- Existing access, M5 scheduler and all production operational records preserved.

## Production migration ledger
- Applied once to the existing production project as `20261224053014` after all 63/63 candidate workflows passed, including four signed owner and four viewer cases.
- Exact candidate SHA-256: `a464195e3d4c4c2b8dbb5e77482a50dd97825a4cc73bbcc1cf771772aed0bab3`.
- Existing Board update, reply, file, Storage, membership and team fingerprints and all eleven scheduled jobs unchanged. No production test records or permission changes.
