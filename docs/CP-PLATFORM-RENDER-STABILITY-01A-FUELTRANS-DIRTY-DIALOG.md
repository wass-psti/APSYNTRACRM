# CP-PLATFORM-RENDER-STABILITY-01A.4 — FuelTrans Closed-Dialog Dirty-State Fix

## Reproduced failure
The disposable two-session browser acceptance created a ticket, claimed it as L1, and submitted a valid escalation reason. The database transition completed, but the page did not render the updated `Escalated to L2` state before the browser timeout.

## Root cause
The workflow-reason textarea was marked dirty by the shared refresh guard. Closing the native dialog did not detach the textarea from the DOM or clear its dirty marker. The subsequent successful `go()` refresh therefore saw a dirty control and intentionally skipped the main-content update. A closed dialog was incorrectly treated as an active editor.

## Correction
- Dirty-control checks ignore controls contained by a closed native dialog.
- The tracker exposes `clear(control)` for explicit lifecycle cleanup.
- Opening the workflow dialog resets its previous dirty marker.
- Cancel, successful submit, and native dialog close clear the reason textarea's dirty marker.
- Other active or dirty controls continue to block same-route background replacement.
- The FuelTrans disposable two-session browser test now runs on manual feature-branch workflow dispatch, while the production baseline check remains main-only and deployment remains main-only.

## Acceptance
- A closed workflow dialog never blocks a same-route refresh.
- An open dialog with user-entered text still blocks background replacement.
- Invalid short reasons keep the dialog open and retain validation behavior.
- Cancel and successful escalation/resolution release the dialog dirty marker.
- L1 escalation renders `Escalated to L2` after the persisted transition.
- L2 resolution renders `Resolved` and preserves the recorded resolution.
- Existing non-dialog dirty forms still protect user input.
- No database, role, permission, authentication, or financial workflow changes.
- No training or model-parameter update path is introduced.
