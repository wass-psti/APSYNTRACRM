import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sql = readFileSync('supabase/migrations/20261229110000_board_admins_default_owners.sql', 'utf8');
const manifest = JSON.parse(readFileSync('supabase/migration-source-manifest.json', 'utf8'));

test('Admins (CRM admin) and System Admins (admin_general_manager) of the workspace count as board admins', () => {
  assert.match(sql, /p\.platform_role = 'admin_general_manager'\n\s+OR public\.apsyntra_crm_effective_role\(p\.id, p_workspace\) = 'admin'/);
  assert.match(sql, /wm\.workspace_id = p_workspace AND wm\.active IS TRUE/);
  assert.match(sql, /p\.status = 'active'/);
});

test('every admin becomes an owner of every board, with a record of what was added or promoted', () => {
  assert.match(sql, /VALUES \(r\.board_id, r\.user_id, 'owner', NULL\)/);
  assert.match(sql, /UPDATE public\.work_board_members SET role = 'owner'/);
  assert.match(sql, /CASE WHEN r\.role IN \('editor','viewer'\) THEN r\.role END/);
  assert.match(sql, /SELECT private\.wm_board_admin_owner_sync\(NULL, NULL\);\s*$/, 'backfill at the end');
});

test('only rows this rule added or promoted are undone when someone stops being an admin', () => {
  assert.match(sql, /IF r\.previous_role IS NULL THEN\n\s+DELETE FROM public\.work_board_members WHERE board_id = r\.board_id AND user_id = r\.user_id AND role = 'owner';/);
  assert.match(sql, /UPDATE public\.work_board_members SET role = r\.previous_role/);
  assert.match(sql, /FROM private\.wm_board_admin_owner_grants g/);
});

test('new boards pick up admins after the creator row (deferred), and role changes re-sync', () => {
  assert.match(sql, /CREATE CONSTRAINT TRIGGER wm_board_admin_owner_new_board\n AFTER INSERT ON public\.work_boards\n DEFERRABLE INITIALLY DEFERRED/);
  for (const table of ['public.profiles', 'public.workspace_members', 'public.apsyntra_crm_platform_roles', 'private.ws01_member_roles', 'private.ws02_personal_workspaces']) {
    assert.match(sql, new RegExp('ON ' + table.replace('.', '\\.') + '\\n'), table);
  }
});

test('an admin owner cannot be removed or demoted by hand, but board and profile deletes still cascade', () => {
  assert.match(sql, /BEFORE UPDATE OF role OR DELETE ON public\.work_board_members/);
  assert.match(sql, /IF ws IS NULL OR NOT private\.wm_is_workspace_board_admin\(OLD\.user_id, ws\) THEN/);
  assert.match(sql, /RAISE EXCEPTION 'Admins and System Admins are owners of every board; they cannot be removed or made editors or viewers'/);
});

test('helpers are private and the migration is registered', () => {
  for (const fn of ['wm_is_workspace_board_admin(uuid, uuid)', 'wm_board_admin_owner_sync(uuid, uuid)', 'wm_board_admin_owner_guard()']) {
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION private.' + fn + ' FROM PUBLIC, anon, authenticated;'), fn);
  }
  assert.match(sql, /SECURITY DEFINER SET search_path = ''/);
  assert.ok(manifest.forward_migrations.some((m) => m.version === '20261229110000'));
  assert.match(readFileSync('scripts/run-stage-g-m45-migration-replay.mjs', 'utf8'), /'20261229110000'/);
});
