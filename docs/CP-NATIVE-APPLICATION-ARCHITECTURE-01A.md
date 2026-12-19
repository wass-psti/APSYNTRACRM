# Native application architecture cutover

## Scope of the first change

Global Search now discovers application shortcuts from the signed workspace navigation catalog, not from the legacy board-module manifest. Native app names and their registered aliases are searchable; standalone active and archived Boards, including same-name boards, remain searchable. Canonical migrated app shells no longer appear as board shortcuts. Existing board record search remains in place until native record coverage is proven. Order Intake reads native records without resolving a board and respects the existing signed module access signal. TimeTracker search navigates directly to its native record route.

Role Configuration for migrated experiences uses the registered route and matching mounted application state. Existing administrator checks and signed module-role writes remain. Employee Evaluation no longer needs a catalog board for its role panel. Genuinely board-only experiences retain their old path during migration.

No production database mutations, role changes, permission changes, or data cleanup are included.

## Remaining cutover gates

| Dependency | Required transition and proof |
| --- | --- |
| Signed board-context contract | TimeTracker, Fund Tracker, FuelTrack+, and TradeLink still consume the canonical board context. Replace it with a signed application context. Verify direct launch, refresh, workspace switch, intended denial and bookmarked record navigation without the board catalog. |
| Legacy record routes and app surfaces | Port record routes for Tool Traceability, TalkBox, Material Sourcing, Employee Evaluation, Charter Navigator and APS AIMS. Preserve formerly issued links and verify that existing records open directly without changing ownership. Audit FuelTrans and FuelTrack+ query setup as well. |
| Board-backed global record index | Compare native versus existing record results and keep legacy-only records visible until migrated. Exclude verified application shells at the server before the limit so they cannot crowd out true Board results. |
| Shared role read snapshot | Local role writes already target a signed workspace and module. Add a native-only role read path, then verify signed administrator eligibility, write/readback and existing role assignments. Keep separate Board ACL handling intact. |
| Persistent board references | TradeLink, TimeTracker and Material Sourcing still store board-bound references. Inventory foreign keys and exact record counts, migrate with parity and rollback, then retire the confirmed unused backing rows. Do not delete current contract dependencies. |
