/**
 * Manage workspace page (reference layout): workspace header with members and
 * "Invite / N", tabs (Recents, Content, Collaborators, Permissions), the Content
 * asset table, and the "Invite to this workspace" dialog.
 *
 * Read-only for now: every active employee is listed (apsyntra_workspace_people_v1).
 * Workspace invitations, owners and removal come with the workspace backend.
 * Rendering only; app.js supplies signed data and handles navigation.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

export const WORKSPACE_PEOPLE_CONTRACT = 'apsyntra-workspace-people-v1';
export const WORKSPACE_TABS = Object.freeze(['recents', 'content', 'collaborators']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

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
    people.push({
      id: raw.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 120) : 'Employee',
      avatarPath: typeof raw.avatarPath === 'string' ? raw.avatarPath : null,
      subtitle: personSubtitle(raw.department, raw.teams),
      admin: raw.admin === true
    });
  }
  const creators = new Map();
  const map = result.boardCreators && typeof result.boardCreators === 'object' ? result.boardCreators : {};
  for (const [boardId, userId] of Object.entries(map)) {
    if (UUID.test(boardId) && UUID.test(String(userId || ''))) creators.set(boardId, userId);
  }
  return {workspaceId, workspaceName: typeof result.workspaceName === 'string' ? result.workspaceName : '', people, creators};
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
  tab = 'content', query = '', type = 'all', searchOpen = false, renderAvatar, iconFor}) {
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
      '<div class="aps-ws-titles"><h1 id="aps-ws-title">' + esc(workspaceName || 'Workspace') + '</h1>' +
        '<p>' + (people === null ? 'Loading workspace…' : list.length + ' members · ' +
          assets.filter((r) => r.kind === 'app').length + ' apps · ' + assets.filter((r) => r.kind === 'board').length + ' boards') + '</p></div>' +
      '<div class="aps-ws-actions">' +
        (faces ? '<span class="aps-ws-faces" aria-hidden="true">' + faces + more + '</span>' : '') +
        '<button type="button" class="aps-ws-invite-button" data-aps-ws-invite-open aria-haspopup="dialog">Invite / ' + list.length + '</button>' +
        '<button type="button" class="aps-ws-more-button" data-aps-ws-menu aria-haspopup="menu" aria-expanded="false" aria-label="Workspace options">' + icon('ellipsis', 18) + '</button>' +
      '</div></header>' +
    '<div class="aps-ws-tabs" role="tablist" aria-label="Workspace sections">' +
      tabButton('recents', 'Recents', 'history') + tabButton('content', 'Content', 'file-text') +
      tabButton('collaborators', 'Collaborators', 'users') +
      '<span class="aps-ws-tab is-disabled" aria-disabled="true" data-aps-board-tip="Workspace permissions come with workspace management">' +
        icon('lock', 16) + '<span>Permissions</span></span>' +
    '</div>' +
    '<div class="aps-ws-panel" id="aps-ws-panel" role="tabpanel" aria-labelledby="aps-ws-tab-' + esc(tab) + '">' + panel + '</div>' +
    '</section>';
}
