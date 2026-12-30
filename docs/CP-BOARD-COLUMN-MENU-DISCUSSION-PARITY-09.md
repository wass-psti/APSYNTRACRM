# CP-BOARD-COLUMN-MENU-DISCUSSION-PARITY-09

Port of the verified localhost column-security patch to current main (base
678a158fd41b776117342602c2c64b216c437b86), retaining the current Essential
pickers, board virtualization, pagination, and header-sort implementation.

## Scope
- Signed Status policy and generic independent custom column ACL / duplication
  integration, using the server's exact eligibility and revision receipts.
- Independent custom types: Text, Long text, Number, Status, Dropdown, Date,
  People, Checkbox, URL, Email, Timeline. Protected/system, generated Item ID
  and unsupported dependent types are not granted new capabilities. Existing
  legacy actions remain under their existing permission gates.
- Current header sort sits above the centered title, with independent
  24-pixel horizontal options and 6-pixel resize regions. Ordinary boards only.
  Cell row heights, preference widths and protected module layouts remain
  unchanged. Status menu excludes column validation and CRM inbox notifications.
- Existing Board Discussion drawer is accessible beside the activity avatar.
  It is a **local preview**, not a persisted posting or notification service.
  External notification providers remain connection setup previews.

## Database prerequisites
The six files under sql/status-production-*/applied and
sql/column-production-08/applied are historical exact applied SQL records
from the previously qualified production rollout (04–08). They are **not**
new automatic Supabase migrations. Do not reapply them to production.
New security controls must remain unavailable until the signed backend returns
eligible capabilities; nonproduction environments need separately rehearsed
backend installation. No database change is made by this pull request.

## Verification
Focused Node regression suite: 62/62 passed on the main-source overlay
over the supplied development archive. The new suite verifies eligible
types, signed capability and mutation receipts, both duplicate modes,
discussion entry point, and current header layout CSS. Existing reviewed
read/write contracts now include six new signed mutations and remain disjoint.
Full checkout CI/deployed signed-browser checks were not executed locally.
Chromium could not launch in the available workspace because its executable
was missing. Confirm hover/focus, sort controls, resize, discussion preview and
permission behavior with authorized test accounts before merging.

## CI follow-up
First PR run: 40/53 workflows succeeded. The follow-up preserves the pinned
Order Intake icon ordering, uses the already-reviewed Essential popup placement
helper, restores notification scope initialization order, records the updated
runtime hash without replacing the original archive hash, and adds the exact
new projection module to two isolated browser servers. No CSP policy, source
archive receipt, fixture authorization, or production schema was weakened.

The hosted Chromium follow-up measured a 3px vertical intersection between
the 20px sort button and title in the ordinary board header. The next pass
raises the sort control another 4px and adds an equal amount of real space
inside the horizontal scroll clip, preserving the 36px header height.
The real browser fixture retains its geometry assertions in both themes.
