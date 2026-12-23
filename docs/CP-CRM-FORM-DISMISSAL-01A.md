# CP-CRM-FORM-DISMISSAL-01A: protect forms from backdrop dismissal

## Contract

A click or tap outside an editor must not hide it, reset a step, cancel its draft listener, or submit anything. The user can still choose Close, Cancel, or Save/Submit, and existing intentional keyboard Cancel and focus return remain available. Nested menus and read-only overlays retain their own dismissal rules. This change does not introduce browser persistence for passwords, bank account numbers, QR uploads or other sensitive fields.

## Source assessment

| Area | Dismissal mechanism and disposition |
| --- | --- |
| Shared CRM form, including New/Repeat/Edit Fund Request and Order Intake create/edit | Shared body-level modal previously treated a backdrop click as Cancel. The Fund Tracker draft listener separately treated the same click as close, stopping future autosaves. Only explicit controls or the existing keyboard cancellation now dismiss; draft close notification occurs before actual dismissal. |
| Fund Tracker attachment upload, discussion and Manage Companies | Shared collaboration modal and separate preview cleanup used backdrop as close. An editor opts out; view-only voucher, notification and activity overlays retain their existing behavior. |
| TimeTracker | Overtime backdrop cleared the in-memory draft; Add Department dismissed when empty. Both now stay open. Attendance editors already have explicit form actions; read-only Log details retain their normal close gesture. Leave Manager uses a native dialog with its own cancel policy. |
| WorkTracer Portal | Native create/edit task and employee-setup dialog manually closed on backdrop coordinates. Removed that handler; explicit actions and native keyboard Cancel remain. |
| CRM workspaces, Boards, Charter Navigator and APS AIMS | Workspace create/configure/invite used a shared backdrop-close handler; menu/browser panels without forms can still dismiss. Board import, invitation, configuration, mention composer and editable row details now protect their inputs. |
| Teams | A click on the outer Teams backdrop could close the console around an active nested editor or add-users panel. Keep both open until an explicit action, while retaining ordinary read-only Teams dismissal. |
| Material Sourcing | The shared editors and editable record drawer are covered. Procurement/request panes are inline; bulk import and batch use native dialogs that do not light-dismiss by default. |
| FuelTrack+ and FuelTrans | Refueling already blocks outside interaction; FuelTrans create-ticket fields are inline. Existing routes and permission rules unchanged. |
| Project Leads, Tool Traceability, Inventory and Employee Evaluation | Source review found native dialogs or inline editors rather than an outside-pick-to-dismiss editor handler. Existing explicit actions and busy guards retained. |
| Chatroom | Create group used pointer-down on the backdrop to hide the picker. The backdrop now preserves its filter and selected participants without moving focus. |
| TradeLink, IntraCom, FM1 Ticketing, TalkBox and Toolbox Issues | Reviewed active editors and native routes. Inline editors are not affected by a dialog backdrop; confirmation, search, and preview dismissal did not require replacing their handlers. Toolbox uses the TalkBox route. |
| Paseo de Lomboy and linked Grand Raffle | Reviewed the linked experiences separately. Booking editors are inline; proof preview and raffle confirmation are not backdrop-dismissing data-entry editors. No change to booking or draw operations. |

This inventory is a source assessment of registered surfaces, not a claim of signed acceptance for every account, field, dialog, or route. Explicit navigation, tab closure, browser storage limits, and request-level validation remain separate from clicking a form backdrop.

## Verification

- Chromium runs the actual shared modal controller with the real Fund Request wizard and draft controller on desktop/tablet/mouse and mobile/touch. It checks empty and dirty backdrop interactions, in-memory account-number retention without persisting that number, focus return, explicit dismissal and submit-once. The same fixture fails when given the pre-fix shared controller.
- Chatroom verifies the participant filter and selection after a backdrop interaction at desktop/tablet/phone widths in light and dark themes. Teams verifies the outer backdrop does not close a nested editor.
- WorkTracer Chromium clicks the native backdrop after filling a category form, verifies the text stays, then checks intentional Cancel and Save.
- Unit tests cover scoped close controls, disabled controls, read-only opt-in and draft behavior. Full regression, packaged build, exact-head branch CI and signed hosted acceptance are separate gates.
