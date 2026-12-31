/**
 * Manage workspace page (reference layout): workspace header with members and
 * "Invite / N", tabs (Recents, Content, Collaborators, Teams, Permissions), the Content
 * asset table, and the "Invite to this workspace" dialog.
 *
 * Read-only for now: every active employee is listed (apsyntra_workspace_people_v1).
 * Workspace invitations, owners and removal come with the workspace backend.
 * Rendering only; app.js supplies signed data and handles navigation.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

export const WORKSPACE_PEOPLE_CONTRACT = 'apsyntra-workspace-people-v1';
export const WORKSPACE_TABS = Object.freeze(['recents', 'content', 'collaborators', 'teams']);
/** Teams is split into separate pages (CP-WS-TEAMS-PAGES-08), each with its own address. */
export const TEAMS_PAGES = Object.freeze([
  ['departments', 'Teams & Job Titles'],
  ['roles', 'Role Configuration'],
  ['app-roles', 'App Role Configuration'],
  ['ojt', 'OJT Interns'],
  ['accounts', 'Employee Accounts']
]);
const TEAMS_PAGE_KEYS = new Set(TEAMS_PAGES.map(([key]) => key));
export const teamsPageKey = (value) => TEAMS_PAGE_KEYS.has(value) ? value : TEAMS_PAGES[0][0];
/** Address of a Manage workspace tab, or of one page inside Teams. */
export const workspaceTabHref = (tab, page = '') => '#/workspace/' + tab + (tab === 'teams' ? '/' + teamsPageKey(page) : '');
/** Employees without a department are listed under this heading in Teams. */
export const NO_DEPARTMENT = 'No main team';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Workspace roles set in Teams (CP-WS-TEAMS-DIRECTORY-02). */
export const WORKSPACE_ROLES = Object.freeze([
  ['owner', 'Owner', 'Full control, including who else is an owner'],
  ['admin', 'Admin', 'Manages people, departments, roles and every board'],
  ['member', 'Member', 'Works in boards and apps by their app roles'],
  ['viewer', 'Viewer', 'Read-only everywhere']
]);
const ROLE_KEYS = new Set(WORKSPACE_ROLES.map(([key]) => key));
const roleLabel = (key) => (WORKSPACE_ROLES.find(([k]) => k === key) || WORKSPACE_ROLES[2])[1];

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const icon = (name, size = 18) => '<svg class="aps-ws-icon" viewBox="0 0 24 24" width="' + size + '" height="' + size +
  '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  lucideMarkup(name) + '</svg>';

/** "OJT - IT Specialists": department, then team names that differ from it. */
export function personSubtitle(department, teams = []) {
  const dept = typeof department === 'string' ? department.trim() : '';
  const seen = new Set(dept ? [dept.toLowerCase()] : []);
  const extra = [];
  for (const team of Array.isArray(teams) ? teams : []) {
    const name = typeof team === 'string' ? team.trim() : '';
    if (name && !seen.has(name.toLowerCase())) {seen.add(name.toLowerCase());extra.push(name);}
  }
  return [dept, extra.join(', ')].filter(Boolean).join(' - ');
}

/** Validates the signed read. Returns null when it cannot be trusted. */
export function parseWorkspacePeople(result, workspaceId) {
  if (!result || typeof result !== 'object' || result.contract !== WORKSPACE_PEOPLE_CONTRACT ||
      result.workspaceId !== workspaceId || !Array.isArray(result.people)) return null;
  const people = [];
  const ids = new Set();
  for (const raw of result.people) {
    if (!raw || !UUID.test(String(raw.id || '')) || ids.has(raw.id)) return null;
    ids.add(raw.id);
    const department = typeof raw.department === 'string' && raw.department.trim() ? raw.department.trim().slice(0, 60) : null;
    const jobTitle = typeof raw.jobTitle === 'string' && raw.jobTitle.trim() ? raw.jobTitle.trim().slice(0, 80) : null;
    people.push({
      id: raw.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 120) : 'Employee',
      avatarPath: typeof raw.avatarPath === 'string' ? raw.avatarPath : null,
      subtitle: [jobTitle, personSubtitle(department, raw.teams)].filter(Boolean).join(' · '),
      department,
      extraTeams: [...new Set((Array.isArray(raw.teams) ? raw.teams : []).filter((name) => typeof name === 'string' && name.trim() && name.trim().toLowerCase() !== (department || '').toLowerCase()).map((name) => name.trim().slice(0, 60)))],
      jobTitle,
      admin: raw.admin === true,
      workspaceRole: ROLE_KEYS.has(raw.workspaceRole) ? raw.workspaceRole : (raw.admin === true ? 'admin' : 'member'),
      roleLocked: raw.roleLocked === true,
      systemAdmin: raw.systemAdmin === true
    });
  }
  const catalog = [];
  const catalogIds = new Set();
  for (const row of Array.isArray(result.departmentCatalog) ? result.departmentCatalog : []) {
    if (!row || !UUID.test(String(row.id || '')) || catalogIds.has(row.id) || typeof row.name !== 'string' || !row.name.trim()) continue;
    catalogIds.add(row.id);
    catalog.push({id: row.id, name: row.name.trim().slice(0, 60), kind: row.kind === 'internship' ? 'internship' : 'department',
      count: Number.isSafeInteger(row.count) && row.count >= 0 ? row.count : 0});
  }
  const departments = [];
  for (const name of Array.isArray(result.departments) ? result.departments : []) {
    if (typeof name === 'string' && name.trim() && !departments.includes(name.trim())) departments.push(name.trim());
  }
  const creators = new Map();
  const map = result.boardCreators && typeof result.boardCreators === 'object' ? result.boardCreators : {};
  for (const [boardId, userId] of Object.entries(map)) {
    if (UUID.test(boardId) && UUID.test(String(userId || ''))) creators.set(boardId, userId);
  }
  return {workspaceId, workspaceName: typeof result.workspaceName === 'string' ? result.workspaceName : '', people, creators,
    departments, canManageTeams: result.canManageTeams === true,
    catalog, catalogRevision: Number.isSafeInteger(result.catalogRevision) ? result.catalogRevision : null,
    canManageRoles: result.canManageRoles === true,
    actorRole: ROLE_KEYS.has(result.actorRole) ? result.actorRole : 'member'};
}

/** Department -> people, catalog order first, then any other stored department, then "No department". */
export function groupByDepartment(people, departments = []) {
  const groups = new Map(departments.map((name) => [name, []]));
  const none = [];
  for (const person of people || []) {
    if (!person.department) {none.push(person);continue;}
    if (!groups.has(person.department)) groups.set(person.department, []);
    groups.get(person.department).push(person);
  }
  const list = [...groups].map(([name, members]) => ({name, members}));
  if (none.length) list.push({name: NO_DEPARTMENT, members: none, none: true});
  return list;
}

/** Workspace role: a select for people who may change it, otherwise a chip. */
export function workspaceRoleControl(person, {canManageRoles = false, actorId = '', actorRole = 'member', saving = null} = {}) {
  const badge = person.systemAdmin ? '<span class="aps-ws-role-badge" title="Managed by the platform">System Admin</span>' : '';
  const ownerOnly = (key) => key === 'owner' || person.workspaceRole === 'owner';
  const editable = canManageRoles && !person.roleLocked && person.id !== actorId &&
    !(person.workspaceRole === 'owner' && actorRole !== 'owner');
  if (!editable) {
    return '<span class="aps-ws-role-chip is-' + esc(person.workspaceRole) + '">' + esc(roleLabel(person.workspaceRole)) + '</span>' + badge;
  }
  const busy = saving === 'role:' + person.id;
  return '<label class="aps-ws-sr" for="aps-ws-role-' + esc(person.id) + '">Workspace role for ' + esc(person.name) + '</label>' +
    '<select id="aps-ws-role-' + esc(person.id) + '" class="aps-ws-role-select" data-aps-ws-role="' + esc(person.id) + '"' +
      (busy ? ' disabled aria-busy="true"' : '') + '>' +
    WORKSPACE_ROLES.filter(([key]) => actorRole === 'owner' || !ownerOnly(key) || key === person.workspaceRole)
      .map(([key, label, help]) => '<option value="' + key + '" title="' + esc(help) + '"' + (key === person.workspaceRole ? ' selected' : '') + '>' + esc(label) + '</option>').join('') +
    '</select>' + badge;
}

/** Name cell shared by every Teams page. */
function personCell(person, renderAvatar, detail = '') {
  return '<span class="aps-ws-person-cell"><span class="aps-ws-avatar">' + renderAvatar(person) + '</span>' +
    '<span class="aps-ws-person-copy"><strong>' + esc(person.name) + '</strong>' + (detail ? '<small>' + esc(detail) + '</small>' : '') + '</span></span>';
}

/** Department and job title for one person: a form for Teams managers, text for everyone else. */
function teamsPersonRow(person, {renderAvatar, canManage, departments, saving, extra = '', detail = '', lockDepartment = false}) {
  const busy = saving === person.id;
  const cell = personCell(person, renderAvatar, detail || (person.extraTeams?.length ? 'Also in ' + person.extraTeams.join(', ') : ''));
  if (!canManage) {
    return '<li class="aps-ws-team-person">' + cell + extra + '<span class="aps-ws-cell">' + esc(person.department || NO_DEPARTMENT) + '</span>' +
      '<span class="aps-ws-cell' + (person.jobTitle ? '' : ' is-empty') + '">' + esc(person.jobTitle || 'No job title') + '</span></li>';
  }
  const options = (person.department && !departments.includes(person.department) ? [person.department, ...departments] : departments);
  return '<li class="aps-ws-team-person">' + cell + extra +
    '<form class="aps-ws-team-edit" data-aps-ws-team-edit="' + esc(person.id) + '" aria-label="Edit ' + esc(person.name) + '">' +
      (lockDepartment ? '<span class="aps-ws-cell" title="The shared login needs this team so interns can clock in">' + esc(person.department) + '</span>' :
      '<span class="aps-ws-field"><label class="aps-ws-sr" for="aps-ws-dept-' + esc(person.id) + '">Main team for ' + esc(person.name) + '</label>' +
      '<select id="aps-ws-dept-' + esc(person.id) + '" name="department"' + (busy ? ' disabled' : '') + '>' +
        (person.department ? '' : '<option value="" selected>Choose main team</option>') +
        options.map((name) => '<option value="' + esc(name) + '"' + (name === person.department ? ' selected' : '') + '>' + esc(name) + '</option>').join('') +
      '</select></span>') +
      '<span class="aps-ws-field"><label class="aps-ws-sr" for="aps-ws-title-' + esc(person.id) + '">Job title for ' + esc(person.name) + '</label>' +
      '<input id="aps-ws-title-' + esc(person.id) + '" name="jobTitle" type="text" maxlength="80" autocomplete="off" list="aps-ws-job-titles" placeholder="Add job title" value="' +
        esc(person.jobTitle || '') + '"' + (busy ? ' disabled' : '') + '></span>' +
      '<button type="submit" class="aps-ws-team-save"' + (busy ? ' disabled aria-busy="true"' : '') + ' aria-label="Save ' + esc(person.name) + '">' + (busy ? 'Saving…' : 'Save') + '</button>' +
    '</form></li>';
}

/** Departments: add, rename and delete (Teams managers). The internship department
 * powers the OJT login, so it can be renamed but not deleted. */
export function renderDepartmentManager({catalog = [], editing = null, confirmDelete = null, busy = false, status = ''} = {}) {
  const row = (dept) => {
    const disabled = busy ? ' disabled' : '';
    if (editing === dept.id) {
      return '<li class="aps-ws-dept-row is-editing"><form class="aps-ws-dept-form" data-aps-ws-dept-rename="' + esc(dept.id) + '">' +
        '<label class="aps-ws-sr" for="aps-ws-dept-name-' + esc(dept.id) + '">New name for ' + esc(dept.name) + '</label>' +
        '<input id="aps-ws-dept-name-' + esc(dept.id) + '" name="name" type="text" minlength="2" maxlength="60" autocomplete="off" required value="' + esc(dept.name) + '"' + disabled + '>' +
        '<button type="submit" class="aps-ws-team-save"' + disabled + '>Save</button>' +
        '<button type="button" class="aps-ws-dept-link" data-aps-ws-dept-action="cancel"' + disabled + '>Cancel</button></form></li>';
    }
    if (confirmDelete === dept.id) {
      return '<li class="aps-ws-dept-row is-confirming" role="alert"><span class="aps-ws-dept-name">Delete “' + esc(dept.name) + '”?</span>' +
        '<small>' + (dept.count ? dept.count + ' ' + (dept.count === 1 ? 'person' : 'people') + ' will have no main team. Records already filed keep it.' : 'This is no one’s main team.') + '</small>' +
        '<span class="aps-ws-dept-actions"><button type="button" class="aps-ws-dept-link" data-aps-ws-dept-action="cancel"' + disabled + '>Cancel</button>' +
        '<button type="button" class="aps-ws-dept-danger" data-aps-ws-dept-action="confirm-delete" data-id="' + esc(dept.id) + '" data-count="' + dept.count + '"' + disabled + '>Delete</button></span></li>';
    }
    const internship = dept.kind === 'internship';
    return '<li class="aps-ws-dept-row"><span class="aps-ws-dept-name">' + esc(dept.name) + '</span>' +
      (internship ? '<span class="aps-ws-role-badge" title="Used by the OJT shared login">Internship</span>' : '') +
      '<small>' + dept.count + ' ' + (dept.count === 1 ? 'person' : 'people') + '</small>' +
      '<span class="aps-ws-dept-actions"><button type="button" class="aps-ws-dept-icon" data-aps-ws-dept-action="rename" data-id="' + esc(dept.id) + '" aria-label="Rename ' + esc(dept.name) + '" title="Rename"' + disabled + '>' + icon('pencil', 16) + '</button>' +
      '<button type="button" class="aps-ws-dept-icon" data-aps-ws-dept-action="delete" data-id="' + esc(dept.id) + '" aria-label="Delete ' + esc(dept.name) + '"' +
        (internship ? ' disabled title="The internship team is used by the OJT login and cannot be deleted"' : ' title="Delete"' + disabled) + '>' + icon('trash-2', 16) + '</button></span></li>';
  };
  return '<section class="aps-ws-dept-manager" aria-labelledby="aps-ws-dept-title">' +
    '<h3 id="aps-ws-dept-title" class="aps-ws-team-head">' + icon('building-2', 18) + '<span>Teams</span><small>' + catalog.length + '</small></h3>' +
    '<ul class="aps-ws-dept-list">' + catalog.map(row).join('') + '</ul>' +
    '<form class="aps-ws-dept-form aps-ws-dept-add" data-aps-ws-dept-add>' +
      '<label class="aps-ws-sr" for="aps-ws-dept-new">New team name</label>' +
      '<input id="aps-ws-dept-new" name="name" type="text" minlength="2" maxlength="60" autocomplete="off" placeholder="New team" required' + (busy ? ' disabled' : '') + '>' +
      '<button type="submit" class="aps-ws-team-save"' + (busy ? ' disabled' : '') + '>' + icon('plus', 16) + '<span>Add team</span></button></form>' +
    '<p class="aps-ws-dept-status" role="status" aria-live="polite">' + esc(status) + '</p></section>';
}

/** OJT late rules as named in Teams. TimeTracker stores 'standard' for Regular. */
export const OJT_LATE_RULES = Object.freeze([
  ['standard', 'Regular', 'Late after 8:00 AM'],
  ['extended', 'Extended', 'Late after 10:00 AM'],
  ['flexible', 'Flexible', 'Never late; always 9 hours']
]);
const RULE_KEYS = new Set(OJT_LATE_RULES.map(([key]) => key));
/** The internship department: flagged in the catalog, or named OJT before that migration. */
export function ojtDepartmentName(catalog = [], departments = []) {
  return catalog.find((d) => d.kind === 'internship')?.name ||
    departments.find((name) => /^ojt$|on-the-job training/i.test(name)) || null;
}
const nameKey = (name) => String(name || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** True when two different names are at most two letters apart ("Otto" / "Otoo"). */
function nearName(a, b) {
  if (a.length < 6 || b.length < 6 || Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= 2;
}
/**
 * Every account that belongs under OJT (CP-WS-TEAMS-PAGES-08): the shared logins,
 * everyone in the OJT department, and any account with the same name as an intern.
 * The intern list and accounts are not linked in the database, so they are paired by
 * name. A close but different spelling is reported, never treated as the same person.
 */
export function ojtAccounts({people = [], groups = [], department = null} = {}) {
  const shared = new Map(groups.map((g) => [g.userId, g]));
  const interns = groups.flatMap((g) => g.interns.map((i) => ({id: i.id, name: i.name, key: nameKey(i.name)})));
  const accounts = [];
  for (const person of people) {
    if (shared.has(person.id)) {accounts.push({person, shared: true, intern: null, similar: null});continue;}
    const key = nameKey(person.name);
    const intern = interns.find((i) => i.key === key) || null;
    if (!intern && (!department || person.department !== department)) continue;
    accounts.push({person, shared: false, intern, similar: intern ? null : interns.find((i) => nearName(i.key, key)) || null});
  }
  return accounts.sort((a, b) => Number(b.shared) - Number(a.shared) || a.person.name.localeCompare(b.person.name));
}
/**
 * OJT interns (CP-WS-TEAMS-OJT-03), moved here from TimeTracker -> Employees.
 * Interns are names under one shared OJT login; the server (TimeTracker OJT
 * functions) decides who may manage them and audits every change.
 */
export function renderOjtManager({status = 'idle', groups = [], rules = new Map(), people = [], busy = null, message = '', editing = null, accounts = [], emails = new Map()} = {}) {
  const head = '<h3 class="aps-ws-team-head">' + icon('book-open', 18) + '<span>Intern list</span>' +
    '<small>' + groups.reduce((n, g) => n + g.interns.filter((i) => i.active).length, 0) + ' active</small></h3>' +
    '<p class="aps-ws-panel-note">Interns pick their name from the shared OJT login before clocking in. TimeTracker uses this list.</p>';
  if (status === 'loading' && !groups.length) return '<section class="aps-ws-ojt" aria-label="OJT interns">' + head + '<p class="aps-ws-empty" role="status">Loading interns…</p></section>';
  if (status === 'error') return '<section class="aps-ws-ojt" aria-label="OJT interns">' + head +
    '<p class="aps-ws-empty" role="status">' + esc(message || 'Interns could not be loaded.') + ' <button type="button" class="aps-ws-dept-link" data-aps-ws-ojt-action="retry">Retry</button></p></section>';
  if (!groups.length) return '<section class="aps-ws-ojt" aria-label="OJT interns">' + head + '<p class="aps-ws-empty">No shared OJT login is set up in this workspace.</p></section>';
  const nameOf = (userId) => people.find((p) => p.id === userId)?.name || 'OJT shared login';
  const disabled = busy ? ' disabled' : '';
  // Shared login first, then the intern's own account when one has the same name.
  const accountChip = (person, kind) => '<span class="aps-ws-account-chip" title="' + kind + '">' + icon(kind === 'Shared login' ? 'users' : 'user-round', 14) +
    '<span>' + esc(emails.get(person.id) || (kind === 'Shared login' ? person.name + ' shared login' : 'Own account')) + '</span></span>';
  const internAccounts = (group, intern) => {
    const login = people.find((p) => p.id === group.userId) || {id: group.userId, name: 'OJT'};
    return '<span class="aps-ws-intern-accounts">' + accountChip(login, 'Shared login') +
      accounts.filter((a) => a.intern?.id === intern.id).map((a) => accountChip(a.person, 'Own account')).join('') + '</span>';
  };
  const internRow = (group, intern) => {
    const rule = rules.get(intern.id) || 'standard';
    if (editing === intern.id) {
      return '<li class="aps-ws-dept-row is-editing"><form class="aps-ws-ojt-form" data-aps-ws-ojt-edit="' + esc(intern.id) + '" data-group="' + esc(group.userId) + '" data-rule="' + esc(rule) + '" data-active="' + intern.active + '">' +
        '<label class="aps-ws-sr" for="aps-ws-ojt-name-' + esc(intern.id) + '">Name</label>' +
        '<input id="aps-ws-ojt-name-' + esc(intern.id) + '" name="name" type="text" minlength="2" maxlength="100" required autocomplete="off" value="' + esc(intern.name) + '"' + disabled + '>' +
        '<label class="aps-ws-sr" for="aps-ws-ojt-rule-' + esc(intern.id) + '">Late rule</label>' +
        '<select id="aps-ws-ojt-rule-' + esc(intern.id) + '" name="rule"' + disabled + '>' +
          OJT_LATE_RULES.map(([key, label, help]) => '<option value="' + key + '"' + (key === rule ? ' selected' : '') + '>' + label + ' — ' + help + '</option>').join('') + '</select>' +
        '<label class="aps-ws-sr" for="aps-ws-ojt-reason-' + esc(intern.id) + '">Reason for a late rule change</label>' +
        '<input id="aps-ws-ojt-reason-' + esc(intern.id) + '" name="reason" type="text" maxlength="500" autocomplete="off" placeholder="Reason (needed when the late rule changes)"' + disabled + '>' +
        '<button type="submit" class="aps-ws-team-save"' + disabled + '>Save</button>' +
        '<button type="button" class="aps-ws-dept-link" data-aps-ws-ojt-action="cancel"' + disabled + '>Cancel</button></form></li>';
    }
    return '<li class="aps-ws-dept-row' + (intern.active ? '' : ' is-inactive') + ' aps-ws-intern-row"><span class="aps-ws-intern-copy"><span class="aps-ws-dept-name">' + esc(intern.name) + '</span>' + internAccounts(group, intern) + '</span>' +
      '<span class="aps-ws-role-chip">' + esc((OJT_LATE_RULES.find(([k]) => k === rule) || OJT_LATE_RULES[0])[1]) + '</span>' +
      '<small>' + (intern.active ? 'Active' : 'Inactive') + '</small>' +
      '<span class="aps-ws-dept-actions">' +
        '<button type="button" class="aps-ws-dept-icon" data-aps-ws-ojt-action="edit" data-id="' + esc(intern.id) + '" aria-label="Edit ' + esc(intern.name) + '" title="Edit"' + disabled + '>' + icon('pencil', 16) + '</button>' +
        '<button type="button" class="aps-ws-dept-link" data-aps-ws-ojt-action="' + (intern.active ? 'deactivate' : 'activate') + '" data-id="' + esc(intern.id) + '" data-group="' + esc(group.userId) + '"' + disabled + '>' +
          (intern.active ? 'Deactivate' : 'Reactivate') + '</button></span></li>';
  };
  return '<section class="aps-ws-ojt aps-ws-dept-manager" aria-label="OJT interns">' + head + groups.map((group) =>
    '<div class="aps-ws-ojt-group">' +
      '<div class="aps-ws-ojt-login"><span class="aps-ws-dept-name">' + esc(nameOf(group.userId)) + '</span>' +
        '<span class="aps-ws-role-chip ' + (group.enabled ? 'is-admin' : 'is-viewer') + '">' + (group.enabled ? 'Shared login enabled' : 'Shared login disabled') + '</span>' +
        '<span class="aps-ws-dept-actions"><button type="button" class="aps-ws-dept-link" data-aps-ws-ojt-action="' + (group.enabled ? 'disable-login' : 'enable-login') + '" data-group="' + esc(group.userId) + '"' + disabled + '>' +
          (group.enabled ? 'Disable OJT login' : 'Enable OJT login') + '</button></span></div>' +
      '<ul class="aps-ws-dept-list">' + (group.interns.length ? group.interns.map((intern) => internRow(group, intern)).join('') :
        '<li class="aps-ws-dept-row"><small>No interns yet.</small></li>') + '</ul>' +
      '<form class="aps-ws-dept-form aps-ws-dept-add" data-aps-ws-ojt-add="' + esc(group.userId) + '">' +
        '<label class="aps-ws-sr" for="aps-ws-ojt-new-' + esc(group.userId) + '">New intern name</label>' +
        '<input id="aps-ws-ojt-new-' + esc(group.userId) + '" name="name" type="text" minlength="2" maxlength="100" required autocomplete="off" placeholder="Intern full name"' + disabled + '>' +
        '<button type="submit" class="aps-ws-team-save"' + disabled + '>' + icon('plus', 16) + '<span>Add intern</span></button></form>' +
    '</div>').join('') +
    '<p class="aps-ws-dept-status" role="status" aria-live="polite">' + esc(message) + '</p></section>';
}

// CP-WS-ACCOUNT-INVITE-06: System Admins create employee accounts here. The person
// receives Supabase Auth's invite email and sets their own password; on first
// sign-in they are in this workspace with the department, job title and role chosen.
export const ACCOUNT_ROLE_CHOICES = Object.freeze([['member', 'Member'], ['admin', 'Admin'], ['viewer', 'Viewer']]);
const INVITE_DATE = new Intl.DateTimeFormat('en-PH', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'});
export function renderAccountInvites({status = 'idle', invites = [], catalog = [], formOpen = false, busy = null, message = '', confirmCancel = null, draft = {}} = {}) {
  if (status === 'idle' || status === 'denied') return '';
  const disabled = busy ? ' disabled' : '';
  const pending = invites.filter((i) => i.status === 'pending');
  const head = '<h3 class="aps-ws-team-head">' + icon('user-plus', 18) + '<span>New employee accounts</span>' +
    '<small>' + pending.length + ' waiting</small>' +
    (formOpen ? '' : '<button type="button" class="aps-ws-team-save aps-ws-acct-open" data-aps-ws-acct-action="open"' + disabled + '>' + icon('plus', 16) + '<span>Add employee</span></button>') + '</h3>' +
    '<p class="aps-ws-panel-note">The employee gets an email from APSYNTRA to set their own password. When they first sign in, they are already in this workspace with the department, job title and role below. Set their app roles in App Role Configuration. OJT interns share the OJT login, so add them in OJT Interns instead.</p>';
  const departments = catalog.filter((d) => d.kind !== 'internship');
  const value = (key) => esc(draft[key] || '');
  const form = formOpen ? '<form class="aps-ws-acct-form" data-aps-ws-acct-form>' +
    '<div class="aps-ws-acct-grid">' +
      '<label for="aps-ws-acct-name"><span>Full name</span><input id="aps-ws-acct-name" name="displayName" type="text" minlength="2" maxlength="120" required autocomplete="off" value="' + value('displayName') + '"' + disabled + '></label>' +
      '<label for="aps-ws-acct-email"><span>Work email</span><input id="aps-ws-acct-email" name="email" type="email" maxlength="254" required autocomplete="off" inputmode="email" value="' + value('email') + '"' + disabled + '></label>' +
      '<label for="aps-ws-acct-dept"><span>Department</span><select id="aps-ws-acct-dept" name="department"' + disabled + '><option value="">No department</option>' +
        departments.map((d) => '<option value="' + esc(d.name) + '"' + (draft.department === d.name ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('') + '</select></label>' +
      '<label for="aps-ws-acct-title"><span>Job title</span><input id="aps-ws-acct-title" name="jobTitle" type="text" maxlength="80" autocomplete="off" value="' + value('jobTitle') + '"' + disabled + '></label>' +
      '<label for="aps-ws-acct-role"><span>Workspace role</span><select id="aps-ws-acct-role" name="workspaceRole"' + disabled + '>' +
        ACCOUNT_ROLE_CHOICES.map(([key, label]) => '<option value="' + key + '"' + ((draft.workspaceRole || 'member') === key ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>' +
    '</div><div class="aps-ws-acct-actions"><button type="submit" class="aps-ws-team-save"' + disabled + '>' + icon('send', 16) + '<span>Send invitation</span></button>' +
    '<button type="button" class="aps-ws-dept-link" data-aps-ws-acct-action="close"' + disabled + '>Cancel</button></div></form>' : '';
  const roleName = (key) => (ACCOUNT_ROLE_CHOICES.find(([k]) => k === key) || ACCOUNT_ROLE_CHOICES[0])[1];
  const when = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? INVITE_DATE.format(new Date(t)) : ''; };
  const row = (invite) => {
    const detail = [invite.department, invite.jobTitle, roleName(invite.workspaceRole)].filter(Boolean).map(esc).join(' · ');
    const sent = invite.lastSentAt ? 'Sent ' + when(invite.lastSentAt) + (invite.sendCount > 1 ? ' (' + invite.sendCount + ' times)' : '') : 'Not sent yet';
    if (confirmCancel === invite.id) {
      return '<li class="aps-ws-dept-row is-confirming"><span class="aps-ws-dept-name">Cancel the invitation for ' + esc(invite.displayName) + '?</span>' +
        '<small>The link in their email stops working.</small><span class="aps-ws-dept-actions">' +
        '<button type="button" class="aps-ws-dept-danger" data-aps-ws-acct-action="cancel-confirm" data-id="' + esc(invite.id) + '"' + disabled + '>Cancel invitation</button>' +
        '<button type="button" class="aps-ws-dept-link" data-aps-ws-acct-action="cancel-keep"' + disabled + '>Keep</button></span></li>';
    }
    return '<li class="aps-ws-dept-row aps-ws-acct-row"><span class="aps-ws-acct-who"><span class="aps-ws-dept-name">' + esc(invite.displayName) + '</span>' +
      '<small>' + esc(invite.email) + (detail ? ' · ' + detail : '') + '</small></span>' +
      '<small class="aps-ws-acct-sent">' + esc(sent) + '</small><span class="aps-ws-dept-actions">' +
      '<button type="button" class="aps-ws-dept-link" data-aps-ws-acct-action="resend" data-id="' + esc(invite.id) + '"' + disabled + '>Resend</button>' +
      '<button type="button" class="aps-ws-dept-link" data-aps-ws-acct-action="cancel" data-id="' + esc(invite.id) + '"' + disabled + '>Cancel</button></span></li>';
  };
  const body = status === 'loading' && !invites.length ? '<p class="aps-ws-empty" role="status">Loading invitations…</p>' :
    status === 'error' ? '<p class="aps-ws-empty" role="status">' + esc(message || 'Invitations could not be loaded.') +
      ' <button type="button" class="aps-ws-dept-link" data-aps-ws-acct-action="retry">Retry</button></p>' :
    pending.length ? '<ul class="aps-ws-dept-list" aria-label="Invitations waiting for the employee">' + pending.map(row).join('') + '</ul>' : '';
  return '<section class="aps-ws-acct aps-ws-dept-manager" aria-label="New employee accounts">' + head + form + body +
    '<p class="aps-ws-dept-status" role="status" aria-live="polite">' + (status === 'error' ? '' : esc(message)) + '</p></section>';
}

const MIGRATION_NOTE = (what) => '<p class="aps-ws-note" role="note">' + icon('info', 16) + '<span>' + what +
  ' will be available after the Teams directory update (20261230110000) is applied to the database.</span></p>';

/** The Teams pages this person can open. The server still checks every read and change. */
export function availableTeamsPages({canManage = false, ojt = null, appRoles = false, accounts = null} = {}) {
  return TEAMS_PAGES.filter(([key]) =>
    key === 'app-roles' ? appRoles :
    key === 'ojt' ? canManage && ojt?.status !== 'denied' :
    key === 'accounts' ? !!accounts && (accounts.status === 'ready' || accounts.status === 'error' || accounts.status === 'loading' && accounts.invites?.length > 0) :
    true);
}

/** Page bar inside Teams, in the style of the TimeTracker page bar. */
export function renderTeamsNav(pages, current) {
  return '<nav class="aps-ws-pages" aria-label="Teams pages"><div class="aps-ws-pages-scroll">' + pages.map(([key, label]) =>
    '<a class="aps-ws-page-link' + (key === current ? ' is-current' : '') + '" href="' + workspaceTabHref('teams', key) + '" data-aps-ws-teams-page="' + key + '"' +
    (key === current ? ' aria-current="page"' : '') + '>' + esc(label) + '</a>').join('') + '</div></nav>';
}

function teamsPageHead(title, note, count = '') {
  return '<header class="aps-ws-page-head"><div><h2>' + esc(title) + '</h2><p>' + note + '</p></div>' +
    (count ? '<span class="aps-ws-count">' + esc(count) + '</span>' : '') + '</header>';
}

function teamsSearch(query, status, placeholder) {
  return '<div class="aps-ws-tools"><label class="aps-ws-search is-open">' + icon('search', 18) +
    '<input id="aps-ws-teams-search" type="text" inputmode="search" role="searchbox" data-aps-ws-teams-search value="' + esc(query) +
    '" placeholder="' + placeholder + '" aria-label="Search teams"></label>' +
    '<span class="aps-ws-count" role="status" data-aps-ws-teams-status>' + esc(status) + '</span></div>';
}

function matchesPerson(person, words) {
  return !words || [person.name, person.jobTitle, person.department, roleLabel(person.workspaceRole)]
    .some((value) => String(value || '').toLowerCase().includes(words));
}

function renderRolesPage({people, query, status, renderAvatar, saving, canManage, canManageRoles, actorId, actorRole, catalog}) {
  const shown = people.filter((p) => matchesPerson(p, query.trim().toLowerCase()));
  return teamsPageHead('Role Configuration', 'What each person can do in this workspace. ' +
      (canManageRoles ? 'A new role saves as soon as you choose it.' : 'Roles for a single app are separate.'), people.length + ' people') +
    (canManage && !canManageRoles && !catalog.length ? MIGRATION_NOTE('Changing workspace roles') : '') +
    '<dl class="aps-ws-role-legend">' + WORKSPACE_ROLES.map(([key, label, help]) =>
      '<div><dt>' + label + '<span>' + people.filter((p) => p.workspaceRole === key).length + '</span></dt><dd>' + help + '</dd></div>').join('') + '</dl>' +
    teamsSearch(query, status, 'Search people, departments or roles') +
    (shown.length ? '<div class="aps-ws-table-wrap aps-ws-roles-wrap"><table class="aps-ws-table aps-ws-roles-table"><thead><tr><th scope="col">Person</th><th scope="col">Department</th><th scope="col">Workspace role</th></tr></thead><tbody>' +
      shown.map((p) => '<tr><td>' + personCell(p, renderAvatar, p.jobTitle || '') + '</td><td>' + esc(p.department || NO_DEPARTMENT) + '</td><td><span class="aps-ws-role">' +
        workspaceRoleControl(p, {canManageRoles, actorId, actorRole, saving}) + '</span></td></tr>').join('') + '</tbody></table></div>' :
      '<p class="aps-ws-empty">No one matches this search.</p>');
}

const jobTitleOptions = (people) => '<datalist id="aps-ws-job-titles">' + [...new Set(people.map((p) => p.jobTitle).filter(Boolean))].sort()
  .map((title) => '<option value="' + esc(title) + '"></option>').join('') + '</datalist>';

function renderDepartmentsPage({people, departments, query, status, renderAvatar, saving, canManage, catalog, departmentState, ojtPage, ojtDepartment}) {
  const words = query.trim().toLowerCase();
  // OJT accounts have a page of their own, so they are not repeated here.
  const moved = ojtPage && ojtDepartment ? people.filter((p) => p.department === ojtDepartment) : [];
  const listed = moved.length ? people.filter((p) => p.department !== ojtDepartment) : people;
  const names = ojtPage && ojtDepartment ? departments.filter((name) => name !== ojtDepartment) : departments;
  const groups = groupByDepartment(listed.filter((p) => matchesPerson(p, words)), names).filter((g) => g.members.length || !words);
  const options = {renderAvatar, canManage, departments, saving};
  return teamsPageHead('Teams & Job Titles', 'A team is also a department. Each person has one main team, used by TimeTracker and the other apps, and one job title.' +
      (canManage ? ' Change them here, then select Save.' : ''), departments.length + ' teams · ' + people.length + ' people') +
    '<button type="button" class="aps-ws-teams-open" data-action="teams-open">' + icon('users', 18) + '<span>Open Teams</span><small>' + (canManage ? 'Extra teams, team owners, pictures and boards' : 'See who is in each team, or ask to join') + '</small>' + icon('chevron-right', 18) + '</button>' +
    (canManage ? catalog.length ? renderDepartmentManager({catalog, ...departmentState}) : MIGRATION_NOTE('Adding, renaming and deleting teams') : '') +
    teamsSearch(query, status, 'Search people, job titles or teams') + (canManage ? jobTitleOptions(people) : '') +
    (groups.length ? '<div class="aps-ws-directory"><div class="aps-ws-column-head" aria-hidden="true"><span>Person</span><span>Main team</span><span>Job title</span></div>' + groups.map((g) =>
      '<section class="aps-ws-team' + (g.none ? ' is-unassigned' : '') + '" aria-label="' + esc(g.name) + '">' +
        '<h3 class="aps-ws-team-head">' + icon(g.none ? 'users' : 'building-2', 18) + '<span>' + esc(g.name) + '</span><small>' + g.members.length + '</small></h3>' +
        (g.members.length ? '<ul class="aps-ws-people">' + g.members.map((p) => teamsPersonRow(p, options)).join('') + '</ul>' :
          '<p class="aps-ws-empty">No one in this team yet.</p>') +
      '</section>').join('') + '</div>' : '<p class="aps-ws-empty">No one matches this search.</p>') +
    (moved.length ? '<a class="aps-ws-ojt-link" href="' + workspaceTabHref('teams', 'ojt') + '" data-aps-ws-teams-page="ojt">' + icon('book-open', 18) +
      '<span><strong>' + esc(ojtDepartment) + '</strong><small>' + moved.length + (moved.length === 1 ? ' account' : ' accounts') + ', managed in OJT Interns</small></span>' + icon('chevron-right', 18) + '</a>' : '');
}

function renderOjtPage({people, departments, status, renderAvatar, saving, canManage, ojt, ojtDepartment}) {
  const groups = ojt?.groups || [], emails = ojt?.emails || new Map();
  const accounts = ojtAccounts({people, groups, department: ojtDepartment});
  const activeInterns = (id) => groups.find((g) => g.userId === id)?.interns.filter((i) => i.active).length || 0;
  const usedBy = (a) => {
    if (a.shared) {const n = activeInterns(a.person.id);return ['Shared login', 'Used by ' + n + ' active intern' + (n === 1 ? '' : 's')];}
    if (a.intern) return ['Own account', a.person.department === ojtDepartment ? 'On the intern list' : 'On the intern list, but not in ' + (ojtDepartment || 'OJT')];
    if (ojt?.status !== 'ready') return ['Own account', ''];
    return ['Own account', a.similar ? 'Not matched. The intern list has “' + a.similar.name + '”; make the names the same.' : 'Not on the intern list'];
  };
  return teamsPageHead('OJT Interns', 'Interns and the accounts they use, in one place. TimeTracker uses the intern list at clock-in.',
      accounts.length + (accounts.length === 1 ? ' account' : ' accounts')) +
    renderOjtManager({status: 'loading', ...(ojt?.status === 'idle' ? {} : ojt), people, accounts, emails}) +
    '<section class="aps-ws-ojt-accounts aps-ws-dept-manager" aria-label="OJT accounts"><h3 class="aps-ws-team-head">' + icon('users', 18) + '<span>OJT accounts</span><small>' + accounts.length + '</small></h3>' +
    '<p class="aps-ws-panel-note">The shared login, everyone in the ' + esc(ojtDepartment || 'OJT') + ' team, and any account with an intern’s name.</p>' +
    (canManage ? jobTitleOptions(people) : '') +
    (accounts.length ? '<div class="aps-ws-column-head" aria-hidden="true"><span>Account</span><span>Used by</span><span>Main team</span><span>Job title</span></div><ul class="aps-ws-people">' + accounts.map((a) => {
      const [kind, note] = usedBy(a);
      return teamsPersonRow(a.person, {renderAvatar, canManage, departments, saving, detail: emails.get(a.person.id) || '',
        lockDepartment: a.shared && !!a.person.department && a.person.department === ojtDepartment,
        extra: '<span class="aps-ws-cell aps-ws-used-by' + (a.similar ? ' is-warning' : '') + '"><strong>' + kind + '</strong>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span>'});
    }).join('') + '</ul>' : '<p class="aps-ws-empty">No OJT accounts yet.</p>') +
    '<p class="aps-ws-dept-status" role="status" data-aps-ws-teams-status>' + esc(status) + '</p></section>';
}

/** CP-WS-VIEW-ONLY-01: everyone can look; the database lets only Admins and System Admins change it. */
export function teamsViewOnlyNote({canManage = false, canManageRoles = false} = {}) {
  return canManage || canManageRoles ? '' : '<p class="aps-ws-view-only" role="note">' + icon('lock', 16) +
    '<span><strong>View only.</strong> Only Admins and System Admins can make changes here.</span></p>';
}

/** Teams: a page bar, and one page at a time (CP-WS-TEAMS-PAGES-08). */
export function renderTeamsPanel({people = [], departments = [], canManage = false, query = '', saving = null, status = '', renderAvatar,
  catalog = [], canManageRoles = false, actorId = '', actorRole = 'member', departmentState = {}, ojt = null, appRoles = false, accounts = null, page = ''}) {
  const pages = availableTeamsPages({canManage, ojt, appRoles, accounts});
  const current = teamsPageKey(page);
  const allowed = pages.some(([key]) => key === current);
  const ojtDepartment = ojtDepartmentName(catalog, departments);
  const shared = {people, departments, canManage, query: String(query || ''), saving, status, renderAvatar, catalog, ojtDepartment};
  let body;
  if (!allowed) {
    body = current === 'accounts' && canManage && (!accounts || ['idle', 'loading'].includes(accounts.status)) ? '<p class="aps-ws-empty" role="status">Loading…</p>' :
      '<p class="aps-ws-empty" role="status">This page is not available to your account.</p>';
  } else if (current === 'roles') body = renderRolesPage({...shared, canManageRoles, actorId, actorRole});
  // CP-WS-APP-ROLES-05: System Admins set every app role here. The signed
  // editor keeps its own host across repaints and is placed in this slot.
  else if (current === 'app-roles') body = '<div class="aps-ws-app-roles-slot" data-aps-ws-app-roles-slot></div>';
  else if (current === 'ojt') body = renderOjtPage({...shared, ojt});
  else if (current === 'accounts') body = teamsPageHead('Employee Accounts', 'Create a sign-in for a new employee.') + renderAccountInvites({...accounts, catalog});
  else body = renderDepartmentsPage({...shared, departmentState, ojtPage: pages.some(([key]) => key === 'ojt')});
  return renderTeamsNav(pages, current) + teamsViewOnlyNote({canManage, canManageRoles}) + '<div class="aps-ws-teams-page" data-teams-page="' + current + '">' + body + '</div>';
}

/**
 * Content assets from the sidebar Content view (buildContentView), with their folder path.
 * @returns {Array<{key, kind, name, href, item, path: Array<{name, color}>}>}
 */
export function contentAssetRows(view) {
  const rows = [];
  const walk = (nodes, path) => {
    for (const node of nodes || []) {
      if (node.kind === 'folder') walk(node.children, [...path, {name: node.name, color: node.color}]);
      else if (node.kind === 'app') rows.push({key: 'app:' + node.route, kind: 'app', name: node.item?.label || node.route, href: node.route, item: node.item, path});
      else if (node.kind === 'board') rows.push({key: 'board:' + node.id, kind: 'board', name: node.item?.name || 'Untitled board', href: '#/boards/' + node.id, item: node.item, path});
    }
  };
  walk(view, []);
  return rows;
}

const DATE = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
export function assetDate(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? DATE.format(new Date(time)) : '';
}

export function filterAssets(rows, {query = '', type = 'all'} = {}) {
  const words = String(query || '').trim().toLowerCase();
  return rows.filter((row) => (type === 'all' || row.kind === type) &&
    (!words || row.name.toLowerCase().includes(words) || row.path.some((folder) => folder.name.toLowerCase().includes(words))));
}

function personRow(person, {renderAvatar}) {
  return '<li class="aps-ws-person">' +
    '<span class="aps-ws-avatar">' + renderAvatar(person) + '</span>' +
    '<span class="aps-ws-person-copy"><strong>' + esc(person.name) + '</strong>' +
      (person.subtitle ? '<small>' + esc(person.subtitle) + '</small>' : '') + '</span>' +
    (person.admin ?
      '<span class="aps-ws-crown is-owner" tabindex="0" aria-label="' + esc(person.name) + ' is a workspace administrator" data-aps-board-tip-side="top" data-aps-board-tip="Workspace administrator">' + icon('crown', 18) + '</span>' :
      '<span class="aps-ws-crown" aria-hidden="true">' + icon('crown', 18) + '</span>') +
    '<button type="button" class="aps-ws-remove" aria-disabled="true" aria-label="Remove ' + esc(person.name) + ' (available with workspace management)"' +
      ' data-aps-board-tip-side="top" data-aps-board-tip="Removing people comes with workspace management">' + icon('x', 16) + '</button>' +
    '</li>';
}

function peopleList(people, query, options) {
  const words = String(query || '').trim().toLowerCase();
  const shown = words ? people.filter((p) => p.name.toLowerCase().includes(words) || p.subtitle.toLowerCase().includes(words)) : people;
  return shown.length ? '<ul class="aps-ws-people" aria-label="Workspace members">' + shown.map((p) => personRow(p, options)).join('') + '</ul>' :
    '<p class="aps-ws-empty">No one matches this search.</p>';
}

export function renderWorkspaceInviteDialog({workspaceName = '', people = null, error = '', query = '', renderAvatar}) {
  return '<div class="aps-invite-overlay aps-ws-invite-overlay" data-aps-ws-invite data-aps-dark-skip>' +
    '<section class="aps-invite-dialog aps-ws-invite" role="dialog" aria-modal="true" aria-labelledby="aps-ws-invite-title">' +
    '<header class="aps-invite-heading"><h2 id="aps-ws-invite-title">Invite to this workspace</h2>' +
      '<button type="button" class="aps-invite-close" data-aps-ws-invite-close aria-label="Close">' + icon('x', 20) + '</button></header>' +
    '<div class="aps-ws-invite-search"><input id="aps-ws-invite-search" type="text" inputmode="search" role="searchbox" autocomplete="off" value="' + esc(query) + '"' +
      ' placeholder="Search by name, team, or email address" aria-label="Search workspace members"></div>' +
    '<p class="aps-ws-policy"><span aria-hidden="true">' + icon('building-2', 18) + '</span>Anyone at ' +
      esc(workspaceName || 'this workspace') + ' can access this workspace</p>' +
    '<div class="aps-ws-invite-list" data-aps-ws-invite-list>' +
      (error ? '<p class="aps-ws-empty is-error" role="alert">' + esc(error) + '</p>' :
        people === null ? '<p class="aps-ws-empty" role="status">Loading members…</p>' :
          peopleList(people, query, {renderAvatar})) +
    '</div></section></div>';
}

/** Only the member list, for in-place filtering while typing. */
export function renderWorkspacePeopleList(people, query, renderAvatar) {
  return peopleList(people || [], query, {renderAvatar});
}

function folderPath(path) {
  if (!path.length) return '<span class="aps-ws-muted">—</span>';
  return path.map((folder) => '<span class="aps-ws-folder">' + icon('folder', 15) + esc(folder.name) + '</span>')
    .join('<span class="aps-ws-folder-sep" aria-hidden="true">' + icon('chevron-right', 14) + '</span>');
}

function assetTable(rows, {renderAvatar, peopleById, creators, iconFor, emptyText}) {
  if (!rows.length) return '<p class="aps-ws-empty">' + esc(emptyText) + '</p>';
  return '<div class="aps-ws-table-wrap"><table class="aps-ws-table"><thead><tr>' +
    '<th scope="col">Asset name</th><th scope="col">Creator</th><th scope="col">Creation date</th>' +
    '<th scope="col">Last modified</th><th scope="col">Folder</th></tr></thead><tbody>' +
    rows.map((row) => {
      const creatorId = row.kind === 'board' ? creators.get(row.item?.board?.id || row.key.slice(6)) : null;
      const creator = creatorId ? peopleById.get(creatorId) : null;
      const created = row.kind === 'board' ? assetDate(row.item?.board?.created_at) : '';
      const modified = row.kind === 'board' ? assetDate(row.item?.board?.updated_at) : '';
      return '<tr><td><a class="aps-ws-asset" href="' + esc(row.href) + '"><span class="aps-ws-asset-icon" aria-hidden="true">' +
        iconFor(row) + '</span><span>' + esc(row.name) + '</span></a></td>' +
        '<td>' + (creator ? '<span class="aps-ws-avatar is-small" title="' + esc(creator.name) + '" aria-label="' + esc(creator.name) + '">' +
          renderAvatar(creator) + '</span>' : '<span class="aps-ws-muted">' + (row.kind === 'app' ? 'Application' : '—') + '</span>') + '</td>' +
        '<td>' + (created || '<span class="aps-ws-muted">—</span>') + '</td>' +
        '<td>' + (modified || '<span class="aps-ws-muted">—</span>') + '</td>' +
        '<td class="aps-ws-folder-cell">' + folderPath(row.path) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}

/**
 * @param {object} o
 * @param {string} o.workspaceName
 * @param {Array|null} o.people null while loading
 * @param {Map} o.creators board id -> creator user id
 * @param {Array} o.assets contentAssetRows()
 * @param {string} o.tab recents | content | collaborators
 * @param {string} o.query search text
 * @param {string} o.type all | app | board
 * @param {(person)=>string} o.renderAvatar
 * @param {(row)=>string} o.iconFor
 */
export function renderManageWorkspace({workspaceName = '', people = null, error = '', creators = new Map(), assets = [],
  tab = 'content', query = '', type = 'all', searchOpen = false, renderAvatar, iconFor,
  departments = [], canManageTeams = false, teamsQuery = '', teamsSaving = null, teamsStatus = '',
  catalog = [], canManageRoles = false, actorId = '', actorRole = 'member', departmentState = {}, ojt = null, appRoles = false, accounts = null, teamsPage = ''}) {
  const list = Array.isArray(people) ? people : [];
  const peopleById = new Map(list.map((p) => [p.id, p]));
  const initial = (workspaceName.trim()[0] || 'W').toUpperCase();
  const faces = list.slice(0, 3).map((p) => '<span class="aps-ws-face" title="' + esc(p.name) + '">' + renderAvatar(p) + '</span>').join('');
  const more = list.length > 3 ? '<span class="aps-ws-face aps-ws-more">+' + (list.length - 3) + '</span>' : '';
  const tabButton = (key, label, iconName) => '<button type="button" role="tab" class="aps-ws-tab" data-aps-ws-tab="' + key + '"' +
    ' id="aps-ws-tab-' + key + '" aria-controls="aps-ws-panel" aria-selected="' + (tab === key) + '" tabindex="' + (tab === key ? '0' : '-1') + '">' +
    icon(iconName, 18) + '<span>' + label + '</span></button>';
  const tableOptions = {renderAvatar, peopleById, creators, iconFor};
  let panel;
  if (tab === 'collaborators') {
    panel = error ? '<p class="aps-ws-empty is-error" role="alert">' + esc(error) + '</p>' :
      people === null ? '<p class="aps-ws-empty" role="status">Loading members…</p>' :
        '<p class="aps-ws-panel-note">' + list.length + ' people in ' + esc(workspaceName || 'this workspace') + '</p>' +
        peopleList(list, '', {renderAvatar});
  } else if (tab === 'teams') {
    panel = error ? '<p class="aps-ws-empty is-error" role="alert">' + esc(error) + '</p>' :
      people === null ? '<p class="aps-ws-empty" role="status">Loading teams…</p>' :
        renderTeamsPanel({people: list, departments, canManage: canManageTeams, query: teamsQuery,
          saving: teamsSaving, status: teamsStatus, renderAvatar, catalog, canManageRoles, actorId, actorRole, departmentState, ojt, appRoles, accounts, page: teamsPage});
  } else if (tab === 'recents') {
    const recent = assets.filter((row) => row.kind === 'board' && row.item?.board?.updated_at)
      .sort((a, b) => Date.parse(b.item.board.updated_at) - Date.parse(a.item.board.updated_at)).slice(0, 20);
    panel = assetTable(recent, {...tableOptions, emptyText: 'No recently changed boards yet.'});
  } else {
    const rows = filterAssets(assets, {query, type});
    panel = '<div class="aps-ws-tools">' +
      '<label class="aps-ws-search' + (searchOpen || query ? ' is-open' : '') + '">' + icon('search', 18) +
        '<input id="aps-ws-content-search" type="text" inputmode="search" role="searchbox" data-aps-ws-search value="' + esc(query) + '" placeholder="Search" aria-label="Search content"></label>' +
      '<label class="aps-ws-filter">' + icon('filter', 18) + '<span>Filters</span>' +
        '<select id="aps-ws-content-filter" data-aps-ws-filter aria-label="Filter content by type">' +
          ['all:All content', 'app:Apps', 'board:Boards'].map((pair) => {
            const [value, label] = pair.split(':');
            return '<option value="' + value + '"' + (type === value ? ' selected' : '') + '>' + label + '</option>';
          }).join('') + '</select></label>' +
      '<span class="aps-ws-count" role="status">' + rows.length + ' of ' + assets.length + '</span></div>' +
      assetTable(rows, {...tableOptions, emptyText: query || type !== 'all' ? 'Nothing matches these filters.' : 'No apps or boards yet.'});
  }
  // The page carries its own light and dark styles, so the generic dark adapter skips it.
  return '<section class="aps-ws-page" data-aps-dark-skip aria-labelledby="aps-ws-title">' +
    '<div class="aps-ws-cover" aria-hidden="true"></div>' +
    '<header class="aps-ws-header">' +
      '<span class="aps-ws-logo" aria-hidden="true">' + esc(initial) + '</span>' +
      '<div class="aps-ws-titles"><div class="aps-ws-title-row"><h1 id="aps-ws-title">' + esc(workspaceName || 'Workspace') + '</h1>' +
        '<button type="button" class="aps-ws-title-menu" data-action="ws-m-more" aria-haspopup="menu" aria-expanded="false" aria-label="Workspace actions" title="Workspace actions">' + icon('chevron-down', 20) + '</button></div>' +
        '<p>' + (people === null ? 'Loading workspace…' : list.length + ' members · ' +
          assets.filter((r) => r.kind === 'app').length + ' apps · ' + assets.filter((r) => r.kind === 'board').length + ' boards') + '</p></div>' +
      '<div class="aps-ws-actions">' +
        (faces ? '<span class="aps-ws-faces" aria-hidden="true">' + faces + more + '</span>' : '') +
        // CP-WS-VIEW-ONLY-02: only Admins and System Admins may invite (the server refuses everyone else).
        (people === null || canManageTeams || canManageRoles ?
          '<button type="button" class="aps-ws-invite-button" data-aps-ws-invite-open aria-haspopup="dialog">Invite / ' + list.length + '</button>' :
          '<span class="aps-ws-invite-button is-disabled" aria-disabled="true" data-aps-board-tip="Only Admins and System Admins can invite people">' + icon('lock', 14) + '<span>Invite / ' + list.length + '</span></span>') +
        '<button type="button" class="aps-ws-more-button" data-action="ws-m-page-options" aria-haspopup="menu" aria-expanded="false" aria-label="Workspace options" title="Options">' + icon('ellipsis', 18) + '</button>' +
      '</div></header>' +
    '<div class="aps-ws-tabs" role="tablist" aria-label="Workspace sections">' +
      tabButton('recents', 'Recents', 'history') + tabButton('content', 'Content', 'file-text') +
      tabButton('collaborators', 'Collaborators', 'users') +
      tabButton('teams', 'Teams', 'users-round') +
      '<span class="aps-ws-tab is-disabled" aria-disabled="true" data-aps-board-tip="Workspace permissions come with workspace management">' +
        icon('lock', 16) + '<span>Permissions</span></span>' +
    '</div>' +
    // CP-WS-VIEW-ONLY-02: the view-only note on every tab, not only Teams.
    '<div class="aps-ws-panel" id="aps-ws-panel" role="tabpanel" aria-labelledby="aps-ws-tab-' + esc(tab) + '">' +
      (people !== null && tab !== 'teams' ? teamsViewOnlyNote({canManage: canManageTeams, canManageRoles}) : '') + panel + '</div>' +
    '</section>';
}
