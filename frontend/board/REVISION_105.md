# Revision 105 — Remove Teams theme toggle

Apply over Revision 104. Removes the moon/sun theme toggle from the Teams header, leaving the Close button intact. Existing theme initialization and light/dark rendering are unchanged.

Changed files: frontend/teams/teams-ui.js and frontend/tests/teams-console.test.mjs.

Verification: Teams console suite 8/8 passed, including absence of toggle and presence of Close in both themes. JavaScript syntax check passed. Live browser integration not tested.
