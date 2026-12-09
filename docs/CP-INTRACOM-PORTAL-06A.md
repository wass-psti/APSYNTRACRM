# CP-INTRACOM-PORTAL-06A — Company Announcements and Guided Onboarding

## Purpose

Add two native, workspace-scoped capabilities to the existing INTRACOM React portal:

1. Company announcements with drafts, publication, priority, pinning, archiving, read receipts and optional acknowledgement.
2. Guided onboarding with reusable templates, ordered required/optional steps, employee assignments, due dates and completion progress.

The implementation reuses the existing Work Management workspace identity, signed INTRACOM session and native Supabase repository. It does not introduce another application, employee directory, authentication system, role, permission matrix or demo persistence layer.

## Architecture

### Company announcements

- `intracom.announcement` stores the announcement and its current version.
- `intracom.announcement_read` stores one read/acknowledgement record per employee and announcement.
- `intracom.announcement_event` stores versioned create/edit/publish/archive/restore/pin events.
- The feed supports all, draft, published and archived filters.
- Read and acknowledgement counts are returned with the feed.
- Updates use an expected version so stale edits return `PT409`.
- Archive and restore preserve the original announcement record.

### Guided onboarding

- `intracom.onboarding_template` stores reusable checklists.
- `intracom.onboarding_step` stores ordered required or optional steps and optional HTTP(S) resources.
- `intracom.onboarding_assignment` assigns a template to an active workspace employee and supports a due date.
- `intracom.onboarding_step_progress` stores each employee's completion state and notes.
- Duplicate active assignments for the same employee/template are prevented transactionally.
- Completing all required steps completes the assignment. Reopening a required step reopens it; reopening an optional step does not undo required completion.
- Templates and steps are archived rather than destructively deleted.

## RPC contracts

| RPC | Purpose |
|---|---|
| `intracom_announcements_v1` | Filtered, paginated announcement feed |
| `intracom_announcement_submit_v1` | Create, edit, publish, archive, restore and pin |
| `intracom_announcement_read_v1` | Mark read and optionally acknowledge |
| `intracom_onboarding_v1` | Load templates, steps, assignments and progress |
| `intracom_onboarding_submit_v1` | Manage templates, steps, assignments and progress |

The public RPCs use the existing signed workspace actor check. No new employee role or department moderation requirement is introduced. All active members of the current workspace can use the company hub. Existing INTRACOM discussion roles and grants are unchanged.

Tables retain RLS and have no direct client table grants; the signed RPCs perform the data operations. This preserves the established INTRACOM data-access pattern without adding new feature-specific role restrictions.

## Frontend integration

- `CompanyAnnouncements.js` implements the feed, editor, publication actions and acknowledgement controls.
- `GuidedOnboarding.js` implements template and step management, employee assignment and progress checklists.
- Both pages are integrated into the existing `NativePortal.js` navigation.
- `company-hub.css` provides responsive desktop, tablet and mobile layouts and uses existing light/dark theme tokens.
- `native-repository.js` validates every response contract and uses the existing signed workspace RPC client.
- No browser-local persistence, synthetic production data, unsafe HTML rendering or model-training dependencies are introduced.

## Validation

The candidate includes:

- Repository contract tests for announcement and onboarding RPCs.
- PostgreSQL 17 disposable acceptance for persistence, optimistic version checks, read/acknowledgement, assignment idempotency, progress transitions, RLS and function grants.
- A disposable GoTrue/PostgREST harness with distinct authenticated accounts.
- Browser acceptance for cross-account announcement acknowledgement, template creation, employee assignment and step completion.
- Four viewport checks and light/dark theme checks across the two new pages.
- Migration source-manifest byte-length and SHA-256 verification.
- Existing INTRACOM discussion, directory, toolbox, report and receipt-recovery regression coverage.

## Activation and delivery notes

The migration is additive and does not alter existing INTRACOM records, directory data, department grants or group grants. The candidate is qualified against disposable PostgreSQL and GoTrue stacks before any production activation.

Production migration activation is a separate operational action. Do not insert synthetic announcements, onboarding templates or employee assignments into production as part of qualification. The application must report an unavailable backend contract clearly rather than substitute demo records if the migration has not yet been activated.

The repository remains public and the existing Cloudflare Worker remains the production frontend origin.

## Completion criteria

- [ ] PostgreSQL 17 migration replay passes.
- [ ] Signed GoTrue/PostgREST feature acceptance passes with distinct accounts.
- [ ] Frontend unit, lint, type and bundle checks pass.
- [ ] Desktop, tablet and mobile acceptance passes in light and dark themes.
- [ ] Existing INTRACOM regression checks pass.
- [ ] Candidate merges to public `main`.
- [ ] Production migration activation and hosted acceptance are independently verified.
