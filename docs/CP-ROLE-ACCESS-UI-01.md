# CP-ROLE-ACCESS-UI-01 — Native Role and Access Configuration UI Refresh

## Objective

Improve the presentation of Role Configuration and Access Configuration inside each native APSYNTRA application while preserving the existing application-scoped assignment services and persistence contracts.

## Architecture decisions

- Role Configuration remains application-scoped and changes only the selected application's operational role.
- Access Configuration remains application-scoped and changes only entry access; it does not overwrite the member's existing operational role.
- Teams remains the platform-level user and member directory. It is not a duplicate application-access console.
- Ordinary Boards retain their existing Invite and Permissions workflow. Native applications do not acquire a board-membership layer.
- No database migration, role hierarchy, permission model, or assignment service is introduced by this presentation change.

## UI changes

- Present Role Configuration and Access Configuration as two clearly separated settings cards within the native application's existing role panel.
- Distinguish operational role assignment from application entry management in headings and supporting copy.
- Improve role-editor hierarchy, member/role field labels, current assignment summary, and scrollable assignment table semantics.
- Improve access-editor hierarchy and member/action field labels.
- Apply responsive single-column layout, dark-theme surfaces, keyboard focus indicators, and reduced-motion behavior.

## Preserved contracts

- Existing role options, role mapping, batch planning, signed write paths, compare-and-swap revisions, and authoritative readback remain unchanged.
- Existing application access planning and signed assignment persistence remain unchanged.
- Role changes do not grant or revoke application entry.
- Access changes preserve existing operational roles.
- Member display names remain escaped and user IDs remain internal option values.

## Acceptance

- Targeted role/access workflow tests pass.
- Full frontend test suite passes.
- Deterministic stylesheet build passes.
- Curated Cloudflare production package includes the updated source and stylesheet.
- Signed production browser acceptance must verify both dialogs in the deployed native application before release certification.
