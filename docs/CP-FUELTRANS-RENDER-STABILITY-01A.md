# CP-FUELTRANS-RENDER-STABILITY-01A — Submitted-form dirty state reconciliation

## Confirmed regression
The FuelTrans shell-preservation update correctly deferred replacement while controls were dirty, but the shared dirty-control tracker retained a control in its WeakSet after a successful form submission. Since the same ticket route is reloaded after an escalation or note action, the old submitted form could incorrectly suppress the refreshed presentation.

## Correction
- Add a targeted `clearWithin(form)` operation to the existing dirty-control tracker.
- Clear a workflow-reason form when it is intentionally cancelled or reset for a new action.
- Pass the submitting form through the existing ticket action handler.
- Clear only that form's dirty controls after the server confirms the update and before the same-route refresh.
- Leave dirty state intact when a write fails, so the user can recover the entered text.
- Preserve unrelated dirty forms.

## Acceptance
- Unsaved form edits still defer same-route background replacement.
- A successful L1 escalation updates the visible ticket status and workflow actions.
- A successful ticket note updates the rendered ticket without a full shell remount.
- A failed write retains its entered text and does not falsely clear the dirty state.
- Cancelling a workflow dialog does not leave a stale dirty marker.
- Clearing one form does not clear unrelated dirty controls.
- No FuelTrans workflow, API, database, role, or permission behavior changes.
- No training or model-parameter update path is introduced.
