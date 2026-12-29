-- CP-WM-INVITATION-WORKFLOW-01 (2026-12-29): workspace Admins and System Admins
-- may send, list and revoke workspace email invitations.
--
-- Root cause: "Invite people to Work Management" showed "Invitation history is
-- unavailable for this workspace." The ws02d-manage Edge Function returned 403
-- because private.ws11_list_invitations raised 42501: private.ws02d_sender_authorized
-- only accepted a ws01 'owner' relation, an advanced-role admin (flag off in
-- production) or a bootstrap identity. The shared "Work Management" workspace has no
-- ws01 owner, so CRM Admins and System Admins who are not bootstrap identities were
-- refused, although they own every board there
-- (20261229110000_board_admins_default_owners.sql).
--
-- Change: one extra branch, private.wm_is_workspace_board_admin(actor, workspace),
-- the same Admin / System Admin rule as board ownership (active profile, active
-- member, platform_role admin_general_manager or CRM effective role admin).
-- Every existing branch and guard is kept unchanged:
--  * the actor's selected workspace must be this workspace,
--  * the actor must be an active member,
--  * the function stays private, SECURITY DEFINER, with no browser EXECUTE grant.
-- Issuance quotas, duplicate and existing-member refusals, recipient-bound acceptance
-- and the feature flags are untouched.
--
-- Apply by hand. Repository-only until applied. Re-runnable.

BEGIN;

DO $check$
BEGIN
 IF to_regprocedure('private.ws02d_sender_authorized(uuid,uuid)') IS NULL
 OR to_regprocedure('private.wm_is_workspace_board_admin(uuid,uuid)') IS NULL
 OR to_regprocedure('public.current_workspace_id(uuid)') IS NULL
 OR to_regclass('private.ws01_member_roles') IS NULL
 OR to_regclass('private.ws02d_member_access') IS NULL
 OR to_regclass('private.ws02d_invitation_flags') IS NULL
 OR to_regclass('public.apsyntra_role_bootstrap_identities') IS NULL
 THEN RAISE EXCEPTION 'Workspace invitation manager prerequisites missing'
  USING ERRCODE = '42501';
 END IF;
END $check$;

CREATE OR REPLACE FUNCTION private.ws02d_sender_authorized(p_workspace uuid, p_actor uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $s$
 SELECT p_workspace IS NOT NULL AND p_actor IS NOT NULL
  AND public.current_workspace_id(p_actor) = p_workspace
  AND EXISTS(SELECT 1 FROM public.workspace_members m
   WHERE m.workspace_id = p_workspace AND m.user_id = p_actor AND m.active)
  AND (
   EXISTS(SELECT 1 FROM private.ws01_member_roles r
    WHERE r.workspace_id = p_workspace AND r.user_id = p_actor AND r.relation = 'owner')
   OR EXISTS(SELECT 1 FROM private.ws02d_member_access a
    JOIN private.ws02d_invitation_flags f ON f.id IS TRUE
    WHERE a.workspace_id = p_workspace AND a.user_id = p_actor
     AND a.role = 'admin' AND f.advanced_roles_enabled IS TRUE)
   OR EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
    JOIN auth.users u ON u.id = b.user_id
    JOIN public.profiles p ON p.id = b.user_id
    WHERE b.user_id = p_actor AND lower(u.email) = b.canonical_email
      AND lower(p.email) = b.canonical_email
      AND u.email_confirmed_at IS NOT NULL
      AND p.status = 'active' AND p.platform_role = 'admin_general_manager'
      AND public.apsyntra_crm_effective_role(p_actor, p_workspace) = 'admin')
   -- New: workspace Admins and System Admins (same rule as board ownership).
   OR private.wm_is_workspace_board_admin(p_actor, p_workspace)
  );
$s$;

REVOKE ALL ON FUNCTION private.ws02d_sender_authorized(uuid,uuid)
 FROM PUBLIC, anon, authenticated;

COMMIT;
