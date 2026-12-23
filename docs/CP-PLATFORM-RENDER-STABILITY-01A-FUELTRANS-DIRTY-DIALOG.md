# CP-PLATFORM-RENDER-STABILITY-01A.4 — FuelTrans Submitted-Form Dirty-State Reconciliation

## Reproduced failure
The disposable two-session browser acceptance created a ticket, claimed it as L1, and submitted a valid escalation reason. The persisted transition succeeded, but the page did not render the updated `Escalated to L2` state before the browser timeout.

## Root cause
The workflow-reason textarea remained marked dirty after its form was submitted and the dialog closed. The shared refresh guard correctly avoided replacing dirty controls, but it had no targeted way to clear controls belonging to a successfully submitted form. The subsequent same-route refresh therefore remained blocked. The ticket-note form used the same submission path and had the same potential defect.

## Correction
- Add `clearWithin(form)` to the existing dirty-control tracker.
- Clear the workflow-reason form on explicit cancel or Escape.
- Pass the submitting form through the existing ticket action handler for workflow actions and ticket notes.
- Clear and reset only that form after the server confirms the write and before the same-route refresh.
- Preserve dirty state and entered values when a write fails.
- Preserve dirty state in unrelated forms.
- Exclude a focused control inside a closed dialog from the active-editor focus guard.
- Run the FuelTrans disposable two-session browser acceptance on manual feature-branch workflow dispatch; keep the production baseline and deployment main-only.

## Acceptance
- Unsaved form edits still defer same-route background replacement.
- Successful L1 escalation renders `Escalated to L2` and the updated workflow actions.
- Successful ticket notes refresh the rendered ticket without a full shell remount.
- A failed write retains its entered values and dirty state for recovery.
- Cancelling a workflow dialog clears only that dialog's dirty controls.
- Clearing one submitted form does not clear unrelated dirty controls.
- No FuelTrans workflow, API, database, role, permission, or financial behavior changes.
- No training or model-parameter update path is introduced.
