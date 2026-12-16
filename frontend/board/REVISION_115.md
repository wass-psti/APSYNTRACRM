# Revision 115 — Item ID column settings menu parity

Apply over complete Revision 114 (staging). This is a frontend-only refinement; no additional migration is included.

- An authorized, eligible imported Number column (`Item ID` or `Item ID (auto generated)`, matching the existing candidate predicate) displays one `Customize Item ID column` entry rather than `Customize Number column` plus `Activate as Item ID`.
- The entry opens the same dedicated Item ID settings panel in explicit adoption mode. Opening it does not mutate the database. `Apply setting` still performs the existing signed adoption operation, subject to revision, authorization and data validation. The activation warning remains visible.
- Already activated Item ID columns use the normal settings operation. Ordinary Number and Formula columns keep their own menus.
- Item ID and eligible adoption menus omit column summary and disable Group by; the menu dispatcher also rejects those actions. Before adoption the underlying column remains a Number, including its behavior elsewhere in the board. No implicit conversion by name or activation on menu opening occurs.
- Compact filled Item ID icon approximates the supplied screenshot. Add column description remains disabled because a supported persistence operation has not been established. Existing permission restrictions and active Item ID deletion protection remain intact.

## Validation
All 164 board acceptance tests passed on reconstructed Revision 114 plus this overlay (including five new menu/dispatch tests and static frontend module linking). JavaScript syntax checks passed. Live browser/CRM/Supabase integration and database migration execution have not been tested. Revision 114 staging requirements remain in force; do not deploy that migration to production until validated. Review independent app.js changes before overlaying.
