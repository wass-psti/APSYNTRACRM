# CP-FUELTRACK-USER-OWN-REFUELING-01A

## Objective

Extend the existing FuelTrack+ workflow so a regular User can mark their own approved fuel requests as Refueling Done, record the actual refueling result, and upload or attach the matching private receipt. Admins retain their existing workspace-wide workflow.

## Existing behavior and cause

The LightFuels projection and action handlers were Admin-only even though the signed request read already returned a User's own full request records. Receipt-read authorization already supported the request owner, but the write path for refueling completion and receipt registration required Admin.

The result was an inconsistent workflow: a User could see their requests in the other FuelTrack+ sections but could not complete the refueling stage or attach the receipt from LightFuels.

## Implemented behavior

### Regular User

A regular User can:

1. Retain the shared LightFuels queue and completed-history references while seeing full private details only for their own requests.
2. Mark an owned request as Refueling Done only when its state is Approved and the supplied revision is current.
3. Record actual amount, fuel quantity and the optional receipt number when completing their own Refueling Done request.
4. Upload and attach a private receipt to their own request while it is Refueling Done or Completed.
5. View and verify the private receipt attached to their own request.

The React and legacy LightFuels presentations preserve shared queue and history visibility. Per-row refueling and receipt actions are enabled only for the authenticated request owner. The New Fuel Request screen links the owner to LightFuels for the later refueling and receipt steps.

### Admin

Admins retain the existing workspace-wide approval, refueling, completion, receipt attachment, receipt verification and audit workflow.

### Unchanged boundaries

- A User cannot approve or reject requests.
- A User cannot mark another person's request as Refueling Done or Completed.
- A User cannot prepare, upload, attach, read or verify another person's receipt.
- Generic Board edit membership is not granted or changed.
- Module role assignments, RLS policies, table grants and the FuelTrack data model are not broadened.
- The internal Board-file registration helper remains unavailable to direct authenticated callers.
- Existing revision checks, state transitions, audit events, idempotent receipt replay, file validation, private Storage bucket, and Board linkage remain in place.

## Implementation details

- The signed mark-refueled and complete RPCs accept Admin workspace operations or the authenticated request owner.
- Receipt preparation, Storage upload eligibility, receipt attachment and the internal Board-file registration helper enforce the same owner-or-Admin boundary.
- Owner checks use the authoritative requested_by = auth.uid() relationship. State and revision compare-and-set conditions remain mandatory.
- The LightFuels projection preserves the verified shared summary and shared reference rows. The verified personal row set supplies owner-only private details; shared summary-only peer rows remain visible but are explicitly non-actionable. Receipt actions require an owned full row.
- The application enables LightFuels actions for Admin and User roles while keeping approval controls Admin-only.

## Validation

The disposable PostgreSQL acceptance suite covers:

- A User cannot refuel before approval.
- A User can mark their own approved requests Refueling Done.
- A User can complete their own Refueling Done requests.
- Receipt upload and attachment work both before and after completion.
- Receipt registration is idempotent and duplicate upload is blocked after registration.
- The User cannot mark, complete, upload to, attach to, or read a peer-owned request or receipt.
- The internal Board-file helper remains inaccessible to direct authenticated calls.
- Admin workspace-wide refueling and receipt behavior remains functional.
- The User's Board membership remains view-only.

Frontend unit and browser acceptance cover shared queue/history visibility, owner-only per-row actions, Admin-only approval and deletion controls, the receipt route, and the React LightFuels layout.

## Production acceptance

After deployment, sign in as a regular FuelTrack+ User and open LightFuels. Verify that shared queue/history references remain visible, only owned rows expose refueling and receipt actions, peer rows remain read-only, and the applicable owner actions are enabled.

Use a designated controlled request to perform the actual production write acceptance. Do not test against a live operational request unless its owner and business state have been explicitly selected for that purpose.
