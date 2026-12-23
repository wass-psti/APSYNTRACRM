# CP-CRM-AUTH-PASSWORD-06 — Six-Character Minimum Password Policy

## Objective
Align APSYNTRA CRM password validation at a six-character minimum and retain the existing 72-character maximum.

## Implementation
- Add `frontend/auth/password-policy.js` as the single source of truth for the 6–72 character length policy and existing recovery complexity rule (at least one letter and one number).
- Reuse the policy in password recovery, the reset-password form, and signed-in `AuthClient.changePassword()`.
- Keep password confirmation, recovery bearer verification, provider update, session clearing and sign-in behavior unchanged.
- No database migration, role change, permission change, account mutation or new authentication flow.

## Acceptance
- Five characters rejected; six, seven, eleven, twelve and 72 accepted by the shared validator when they satisfy the existing letter/number rule.
- 73 characters rejected.
- Reset and confirmation inputs render matching six-character minimum and 72-character maximum.
- Signed-in password change rejects five characters before network activity and submits six characters through the existing authenticated update endpoint.
- Recovery accepts six characters, still verifies the same recovery identity and confirmation, and preserves existing logout/session-clearing behavior.
- Existing authentication regression suite and production build pass.

## Provider configuration boundary
Supabase Auth independently enforces the project's configured minimum password length. Supabase documents this setting in Authentication → Sign In / Providers → Email (Auth settings). The repository connector does not expose the project's Auth password-policy setting for readback or mutation. Therefore a frontend deployment alone cannot certify that the production provider accepts six characters. Verify the current project setting is six or lower before claiming end-to-end production acceptance; do not change unrelated Auth settings.

## Execution constraints
No SQL migration, production data write, account reset, authorization change, gradient descent, training loop, model parameter update or training dependency.
