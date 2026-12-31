/**
 * CP-WS-TEAMS-14: the Teams window. Teams and departments are one list: a person
 * can be in several teams, has one main team and one job title. Everyone can look
 * and ask to join; Admins manage teams, and owners manage their own team. The
 * database decides every one of these again (apsyntra_team_change_v2).
 */
import {lucideMarkup} from '../lucide-icons.js?v=cp-crm-icon-01d-20261204';

export const TEAMS_CONTRACT = 'apsyntra-teams-v2';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PICTURE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const icon = (name, size = 18) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size +
  '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + lucideMarkup(name) + '</svg>';
const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const matches = (text, query) => fold(query).split(/\s+/).filter(Boolean).every((word) => fold(text).includes(word));
const plural = (n, one, many = one + 's') => n.toLocaleString('en-US') + ' ' + (n === 1 ? one : many);

/** Validates the signed read. Returns null when it cannot be trusted. */
export function parseTeams(raw, workspaceId, actorId) {
  if (raw?.contract !== TEAMS_CONTRACT || raw.workspaceId !== workspaceId || raw.actorId !== actorId ||
      !['teams', 'members', 'people', 'requests'].every((key) => Array.isArray(raw[key]))) return null;
  const people = new Map();
  for (const p of raw.people) {
    if (!UUID.test(p?.id) || typeof p.name !== 'string') return null;
    people.set(p.id, {id: p.id, name: p.name.trim() || 'Employee', email: typeof p.email === 'string' ? p.email : '',
      avatarPath: typeof p.avatarPath === 'string' && p.avatarPath.startsWith(p.id + '/') ? p.avatarPath : null,
      jobTitle: typeof p.jobTitle === 'string' ? p.jobTitle.trim() : '', teams: [], mainTeam: null});
  }
  const teams = new Map();
  for (const t of raw.teams) {
    if (!UUID.test(t?.id) || typeof t.name !== 'string' || !t.name.trim()) return null;
    teams.set(t.id, {id: t.id, name: t.name.trim(), internship: t.kind === 'internship', canEdit: t.canEdit === true, requested: t.requested === true,
      picture: typeof t.picture === 'string' && PICTURE.test(t.picture) ? t.picture : null, members: [], requests: []});
  }
  for (const m of raw.members) {
    const team = teams.get(m?.teamId), person = people.get(m?.userId);
    if (!team || !person) return null;
    team.members.push({person, owner: m.owner === true, main: m.main === true});
    person.teams.push(team.id);
    if (m.main === true) person.mainTeam = team.id;
  }
  for (const r of raw.requests) {
    const team = teams.get(r?.teamId), person = people.get(r?.userId);
    if (team && person) team.requests.push(person);
  }
  for (const team of teams.values()) team.members.sort((a, b) => Number(b.owner) - Number(a.owner) || a.person.name.localeCompare(b.person.name));
  return {canManage: raw.canManage === true, actorId, teams: [...teams.values()], people: [...people.values()],
    team: (id) => teams.get(id) || null, person: (id) => people.get(id) || null};
}

export function teamInitials(name) {
  const inside = /\(([^)]+)\)/.exec(name)?.[1]?.trim();
  if (inside && inside.length <= 4) return inside;
  const words = String(name).replace(/\([^)]*\)/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w && !/^(and|of|the)$/i.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
}
const tone = (id) => [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7) % 8;
const teamFace = (team, size = '') => '<span class="aps-teams-face' + (size ? ' is-' + size : '') + '" data-tone="' + tone(team.id) + '" aria-hidden="true">' +
  (team.picture ? '<img alt="" src="' + team.picture + '">' : esc(teamInitials(team.name))) + '</span>';

/** What the signed-in person may do with one member of one team. */
export function memberActions(data, team, member) {
  const self = member.person.id === data.actorId, actions = [];
  if (data.canManage && !member.main) actions.push(['main', 'star', 'Set as main team']);
  if (team.canEdit) actions.push([member.owner ? 'owner_off' : 'owner_on', 'crown', member.owner ? 'Remove as team owner' : 'Make team owner']);
  if (data.canManage) actions.push(['title', 'pencil', member.person.jobTitle ? 'Change job title' : 'Add job title']);
  if ((team.canEdit || self) && (!member.main || data.canManage)) actions.push(['remove', self ? 'log-out' : 'user-minus', self ? 'Leave team' : 'Remove from team']);
  return actions;
}
export function teamActions(data, team) {
  const actions = [];
  if (data.canManage) actions.push(['rename', 'pencil', 'Rename team']);
  if (team.canEdit) actions.push(['picture', 'image', team.picture ? 'Change picture' : 'Add picture']);
  if (team.canEdit && team.picture) actions.push(['picture-off', 'x', 'Remove picture']);
  if (data.canManage && !team.internship) actions.push(['delete', 'trash-2', 'Delete team']);
  return actions;
}
const menuItems = (actions, attr) => actions.map(([key, glyph, label]) =>
  '<button type="button" role="menuitem" class="' + (['remove', 'delete'].includes(key) ? 'is-danger' : '') + '" ' + attr + '="' + key + '">' + icon(glyph, 16) + '<span>' + esc(label) + '</span></button>').join('');

export function renderTeamList(data, {selected = null, query = ''} = {}) {
  const shown = data.teams.filter((team) => matches(team.name, query));
  const row = (id, face, name, count, waiting = 0) => '<li><button type="button" data-team-open="' + esc(id) + '" data-keep="open-' + esc(id) + '"' + ((selected || 'all') === id ? ' aria-current="true"' : '') + '>' +
    face + '<span class="aps-teams-name">' + esc(name) + '</span>' +
    (waiting ? '<span class="aps-teams-waiting" title="' + plural(waiting, 'request') + ' to join"><span class="aps-teams-sr">' + plural(waiting, 'request') + ' to join, </span></span>' : '') +
    '<span class="aps-teams-number">' + count + '<span class="aps-teams-sr"> ' + (id === 'all' ? 'teams' : 'people') + '</span></span></button></li>';
  return '<ul>' + row('all', '<span class="aps-teams-face is-plain" aria-hidden="true">' + icon('users', 17) + '</span>', 'All teams', data.teams.length) +
    shown.map((team) => row(team.id, teamFace(team), team.name, team.members.length, team.requests.length)).join('') + '</ul>' +
    (shown.length ? '' : '<p class="aps-teams-empty">No team matches this search.</p>');
}

function renderAllTeams(data, avatar) {
  return '<div class="aps-teams-all"><h3 tabindex="-1" data-keep="title">All teams</h3><div class="aps-teams-scroll"><table class="aps-teams-table"><thead><tr><th scope="col">Name</th><th scope="col">Members</th></tr></thead><tbody>' +
    data.teams.map((team) => '<tr><td><button type="button" class="aps-teams-link" data-team-open="' + team.id + '">' + teamFace(team) + '<span>' + esc(team.name) + '</span></button></td><td><span class="aps-teams-faces">' +
      team.members.slice(0, 5).map((m) => '<span class="aps-teams-avatar" data-person-id="' + m.person.id + '">' + avatar(m.person) + '</span>').join('') +
      (team.members.length > 5 ? '<span class="aps-teams-avatar is-more">+' + (team.members.length - 5) + '</span>' : '') + (team.members.length ? '' : '<span class="aps-teams-muted">No one yet</span>') + '</span></td></tr>').join('') +
    '</tbody></table></div></div>';
}

const TYPES = {main: 'Main board', private: 'Private board', shareable: 'Shareable board'};
export function renderTeamUsers(data, team, {query = '', avatar}) {
  const shown = team.members.filter(({person}) => matches(person.name + ' ' + person.email + ' ' + person.jobTitle, query));
  const requests = team.requests.length ? '<section class="aps-teams-requests" aria-label="Requests to join"><h4>' + plural(team.requests.length, 'request') + ' to join</h4><ul>' + team.requests.map((person) =>
    '<li><span class="aps-teams-avatar" data-person-id="' + person.id + '">' + avatar(person) + '</span><span class="aps-teams-name">' + esc(person.name) + '</span>' +
    '<button type="button" class="aps-teams-button is-primary" data-answer="approve" data-id="' + person.id + '">Approve</button><button type="button" class="aps-teams-button" data-answer="decline" data-id="' + person.id + '">Decline</button></li>').join('') + '</ul></section>' : '';
  if (!team.members.length) return requests + '<p class="aps-teams-empty">No one is in this team yet.</p>';
  return requests + (shown.length ? '<div class="aps-teams-scroll"><table class="aps-teams-table is-users"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Title</th><th><span class="aps-teams-sr">Options</span></th></tr></thead><tbody>' +
    shown.map((member) => {
      const {person} = member, main = data.team(person.mainTeam), actions = memberActions(data, team, member);
      return '<tr><td><span class="aps-teams-person"><span class="aps-teams-avatar" data-person-id="' + person.id + '" tabindex="0" role="button" aria-label="Contact card of ' + esc(person.name) + '">' + avatar(person) + '</span><span><span class="aps-teams-person-name">' + esc(person.name) + '</span>' +
        (member.main ? '' : '<small>' + (main ? 'Main team: ' + esc(main.name) : 'No main team') + '</small>') + '</span></span></td><td>' + esc(person.email) + '</td><td>' + (person.jobTitle ? esc(person.jobTitle) : '<span class="aps-teams-muted">No job title</span>') + '</td>' +
        '<td class="aps-teams-row-end">' + (member.owner ? '<span class="aps-teams-crown" title="Team owner">' + icon('crown', 17) + '<span class="aps-teams-sr">Team owner</span></span>' : '') +
        (actions.length ? '<button type="button" class="aps-teams-icon" data-member-menu="' + person.id + '" data-keep="member-' + person.id + '" aria-haspopup="menu" aria-expanded="false" aria-label="Options for ' + esc(person.name) + '">' + icon('ellipsis', 18) + '</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="aps-teams-empty">No one matches this search.</p>');
}
export function renderTeamBoards(data, boards, avatar, query = '') {
  if (boards === null) return '<p class="aps-teams-empty" role="status">Loading boards…</p>';
  if (typeof boards === 'string') return '<p class="aps-teams-empty" role="alert">' + esc(boards) + '</p>';
  if (!boards.length) return '<p class="aps-teams-empty">No boards yet. Boards appear here when everyone in this team is on them.</p>';
  const shown = boards.filter((board) => matches(board.name, query));
  return shown.length ? '<div class="aps-teams-scroll"><table class="aps-teams-table"><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Members</th></tr></thead><tbody>' + shown.map((board) =>
    '<tr><td><a class="aps-teams-link" href="#/boards/' + board.id + '" data-team-board>' + icon('layout-dashboard', 17) + '<span>' + esc(board.name) + '</span></a></td><td>' + (TYPES[board.type] || 'Board') + '</td><td><span class="aps-teams-faces">' +
    board.members.map((id) => data.person(id)).filter(Boolean).map((p) => '<span class="aps-teams-avatar" data-person-id="' + p.id + '">' + avatar(p) + '</span>').join('') +
    (board.memberCount > board.members.length ? '<span class="aps-teams-avatar is-more">+' + (board.memberCount - board.members.length) + '</span>' : '') + '</span></td></tr>').join('') + '</tbody></table></div>' :
    '<p class="aps-teams-empty">No board matches this search.</p>';
}

export function renderTeamPage(data, team, {tab = 'users', boards = null, busy = false, body = ''} = {}) {
  const inside = team.members.some((m) => m.person.id === data.actorId), off = busy ? ' disabled' : '';
  return '<div class="aps-teams-cover"></div><div class="aps-teams-head">' + teamFace(team, 'large') +
    '<div><h3 tabindex="-1" data-keep="title">' + esc(team.name) + '</h3><p>' + plural(team.members.length, 'member') + '</p></div><div class="aps-teams-head-actions">' +
    (team.canEdit ? '<button type="button" class="aps-teams-button is-primary" data-team-add data-keep="add"' + off + '>' + icon('plus', 17) + '<span>Add users</span></button>' :
      inside ? '' : '<button type="button" class="aps-teams-button' + (team.requested ? '' : ' is-primary') + '" data-team-request="' + (team.requested ? 'cancel' : 'request') + '" data-keep="request"' + off + '>' + (team.requested ? 'Cancel request' : 'Request to join') + '</button>') +
    (teamActions(data, team).length ? '<button type="button" class="aps-teams-icon" data-team-menu data-keep="team-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Team options">' + icon('ellipsis', 20) + '</button>' : '') + '</div></div>' +
    '<div class="aps-teams-tabs" role="tablist" aria-label="Team">' + [['users', 'Users: ' + team.members.length], ['content', 'Content' + (Array.isArray(boards) ? ': ' + boards.length : '')]].map(([key, label]) =>
      '<button type="button" role="tab" aria-selected="' + (tab === key) + '" data-team-tab="' + key + '" data-keep="tab-' + key + '">' + label + '</button>').join('') + '</div>' +
    '<label class="aps-teams-search is-inside">' + icon('search', 16) + '<span class="aps-teams-sr">Search</span><input type="search" autocomplete="off" data-team-filter data-keep="filter" placeholder="' + (tab === 'users' ? 'Search by name or email' : 'Search boards') + '"></label>' +
    '<div data-team-body>' + body + '</div>';
}

/** Search box, chosen people and matching names, used to create a team and to add people. */
export function renderPeoplePicker(data, {chosen, query = '', exclude = new Set(), avatar}) {
  const left = data.people.filter((p) => !exclude.has(p.id) && !chosen.has(p.id) && matches(p.name + ' ' + p.email + ' ' + p.jobTitle, query));
  return (chosen.size ? '<ul class="aps-teams-chips" aria-label="Chosen people">' + [...chosen].map((id) => data.person(id)).filter(Boolean).map((p) =>
      '<li><span class="aps-teams-avatar is-small">' + avatar(p) + '</span><span>' + esc(p.name) + '</span><button type="button" data-unpick="' + p.id + '" aria-label="Remove ' + esc(p.name) + '">' + icon('x', 14) + '</button></li>').join('') + '</ul>' : '') +
    '<ul class="aps-teams-options" aria-label="People">' + left.slice(0, 60).map((p) => '<li><button type="button" data-pick="' + p.id + '"><span class="aps-teams-avatar">' + avatar(p) + '</span><span class="aps-teams-name">' + esc(p.name) + '</span><small>' + esc(p.jobTitle || data.team(p.mainTeam)?.name || '') + '</small></button></li>').join('') + '</ul>' +
    (left.length ? '' : '<p class="aps-teams-empty">' + (query ? 'No one matches this search.' : 'Everyone is already here.') + '</p>');
}

export function teamsErrorMessage(err) {
  const message = String(err?.message || '');
  if (/does not exist|could not find the function|PGRST202|schema cache/i.test(message) || err?.code === 'PGRST202')
    return 'The Teams window needs a database update first (cp_ws_teams_departments_14). Please ask your administrator to apply it.';
  if (/apsyntra_org_teams_picture_check/.test(message)) return 'This picture could not be used. Choose another image.';
  return message.replace(/^(?:ERROR:\s*)/, '') || 'The change was not saved. Try again.';
}

/** Crops an image to a small square, so a team picture stays light. */
export async function teamPicture(file) {
  if (!/^image\/(?:png|jpeg|webp)$/.test(file?.type || '')) throw new Error('Choose a PNG, JPG or WebP image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');
  let bitmap;
  try {bitmap = await createImageBitmap(file);} catch {throw new Error('This image could not be opened.');}
  const side = Math.min(bitmap.width, bitmap.height), canvas = document.createElement('canvas');
  try {
    for (const size of [160, 112, 80]) {
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');ctx.fillStyle = '#fff';ctx.fillRect(0, 0, size, size);
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
      const url = canvas.toDataURL('image/webp', .84);
      if (url.length <= 60000 && PICTURE.test(url)) return url;
    }
  } finally {bitmap.close?.();}
  throw new Error('This picture could not be made small enough. Choose another image.');
}

let openWindow = null;
export function closeTeamsWindow() {openWindow?.close();}

/** options: {rpc(name,args), workspaceId, actorId, current(), avatar(person), mountAvatars(root), toast(message), navigate(href), changed(), teamId} */
export function openTeamsWindow(options) {
  openWindow?.close();
  const {rpc, workspaceId, actorId, current, avatar, toast} = options;
  const previous = options.returnFocus || document.activeElement, overlay = document.createElement('div');
  overlay.className = 'aps-teams-overlay';overlay.dataset.apsDarkSkip = '';
  overlay.innerHTML = '<section class="aps-teams" role="dialog" aria-modal="true" aria-labelledby="aps-teams-title"><header><div><h2 id="aps-teams-title">Teams</h2>' +
    '<p>A team is also a department. People can be in several teams, with one main team for TimeTracker and one job title.</p></div>' +
    '<button type="button" class="aps-teams-icon" data-teams-close aria-label="Close Teams">' + icon('x', 22) + '</button></header>' +
    '<div class="aps-teams-layout"><nav aria-label="Teams"><div data-teams-new></div><label class="aps-teams-search">' + icon('search', 16) + '<span class="aps-teams-sr">Search teams</span><input type="search" autocomplete="off" placeholder="Search teams" data-teams-search></label>' +
    '<div class="aps-teams-list" data-teams-list></div></nav><main data-teams-main><p class="aps-teams-empty" role="status">Loading teams…</p></main></div></section>';
  const at = (selector) => overlay.querySelector(selector), section = at('.aps-teams'), main = at('[data-teams-main]'), list = at('[data-teams-list]');
  const view = {data: null, selected: options.teamId || null, tab: 'users', query: '', filter: '', busy: false, boards: null, boardsFor: ''};
  let closed = false, menu = null, sub = null;
  const alive = () => !closed && current();

  function keepFocus(paint) {
    const key = section.contains(document.activeElement) ? document.activeElement.dataset.keep : null;
    paint();
    if (key && !sub) (section.querySelector('[data-keep="' + CSS.escape(key) + '"]') || section.querySelector('[data-keep="title"]'))?.focus({preventScroll: true});
    void options.mountAvatars?.(section);
  }
  function paintList() {
    if (!view.data) return;
    at('[data-teams-new]').innerHTML = view.data.canManage ? '<button type="button" class="aps-teams-button is-wide" data-team-new data-keep="new">' + icon('plus', 17) + '<span>New team</span></button>' : '';
    list.innerHTML = renderTeamList(view.data, {selected: view.selected, query: view.query});
  }
  function teamBody() {
    const team = view.data.team(view.selected);
    return view.tab === 'users' ? renderTeamUsers(view.data, team, {query: view.filter, avatar}) : renderTeamBoards(view.data, view.boardsFor === team.id ? view.boards : null, avatar, view.filter);
  }
  function paint() {
    if (!view.data) return;
    if (view.selected && !view.data.team(view.selected)) view.selected = null;
    const team = view.data.team(view.selected), scroll = main.scrollTop;
    keepFocus(() => {
      paintList();
      main.innerHTML = team ? renderTeamPage(view.data, team, {tab: view.tab, busy: view.busy, boards: view.boardsFor === team.id ? view.boards : null, body: teamBody()}) : renderAllTeams(view.data, avatar);
      const filter = at('[data-team-filter]');if (filter) filter.value = view.filter;
    });
    main.scrollTop = scroll;
  }
  async function loadBoards() {
    const id = view.selected;
    if (!id) return;
    view.boardsFor = id;view.boards = null;
    let next;
    try {
      const raw = await rpc('apsyntra_team_boards_v1', {p_workspace_id: workspaceId, p_team_id: id});
      if (raw?.contract !== 'apsyntra-team-boards-v1' || raw.teamId !== id || !Array.isArray(raw.boards)) throw new Error('Boards could not be loaded.');
      next = raw.boards.filter((b) => UUID.test(b?.id)).map((b) => ({id: b.id, name: String(b.name || 'Untitled board'), type: b.type, memberCount: Number(b.memberCount) || 0, members: Array.isArray(b.members) ? b.members : []}));
    } catch (err) {next = teamsErrorMessage(err);}
    if (alive() && view.boardsFor === id) {view.boards = next;if (view.selected === id) paint();}
  }
  function accept(raw) {
    const data = parseTeams(raw, workspaceId, actorId);
    if (!data) throw new Error('Teams could not be verified. Close this window and try again.');
    view.data = data;
  }
  function open(id) {
    closeMenu();
    Object.assign(view, {selected: id === 'all' ? null : id, tab: 'users', filter: ''});
    paint();main.scrollTop = 0;
    if (view.selected) void loadBoards();
  }
  async function change(action, teamId, extra = {}, message = '') {
    if (view.busy) return false;
    view.busy = true;section.setAttribute('aria-busy', 'true');
    try {
      const raw = await rpc('apsyntra_team_change_v2', {p_workspace_id: workspaceId, p_action: action, p_team_id: teamId, p_user_ids: null, p_name: null, p_picture: null, p_expected_count: null, ...extra});
      if (!alive()) return false;
      accept(raw);
      if (action === 'create' && UUID.test(raw.changed?.teamId)) view.selected = raw.changed.teamId;
      view.busy = false;paint();
      if (['create', 'add', 'approve', 'remove'].includes(action)) void loadBoards();
      if (message) toast(message);
      if (!['request', 'cancel', 'decline'].includes(action)) options.changed?.();
      return true;
    } finally {view.busy = false;section.removeAttribute('aria-busy');}
  }
  const attempt = (...args) => change(...args).catch((err) => {if (alive()) {paint();toast(teamsErrorMessage(err), {error: true});}});

  // ------------------------------------------------------------------ menus
  function closeMenu(focus = false) {
    if (!menu) return;
    const {panel, trigger} = menu;menu = null;panel.remove();trigger.setAttribute('aria-expanded', 'false');
    if (focus && trigger.isConnected) trigger.focus();
  }
  function openMenu(trigger, actions, run) {
    const same = menu?.trigger === trigger;closeMenu();
    if (same) return;
    const panel = document.createElement('div');
    panel.className = 'aps-teams-menu';panel.setAttribute('role', 'menu');panel.innerHTML = menuItems(actions, 'data-run');
    overlay.append(panel);trigger.setAttribute('aria-expanded', 'true');menu = {panel, trigger};
    const box = trigger.getBoundingClientRect(), below = box.bottom + 4 + panel.offsetHeight < window.innerHeight - 8;
    panel.style.left = Math.max(8, box.right - panel.offsetWidth) + 'px';
    panel.style.top = (below ? box.bottom + 4 : Math.max(8, box.top - panel.offsetHeight - 4)) + 'px';
    panel.addEventListener('click', (event) => {const item = event.target.closest('[data-run]');if (item) {closeMenu(true);run(item.dataset.run);}});
    panel.querySelector('button')?.focus();
  }

  // ---------------------------------------------------------- small dialogs
  function closeSub(focus = true) {
    if (!sub) return;
    const {layer, trigger} = sub;sub = null;layer.remove();section.inert = false;
    if (focus) (trigger?.isConnected ? trigger : section.querySelector('[data-keep="' + CSS.escape(trigger?.dataset?.keep || 'title') + '"]') || section.querySelector('[data-keep="title"]'))?.focus({preventScroll: true});
  }
  function openSub({title, body, action, danger = false, ready, submit}) {
    closeMenu();closeSub(false);
    const layer = document.createElement('div');layer.className = 'aps-teams-sub';
    layer.innerHTML = '<form role="dialog" aria-modal="true" aria-labelledby="aps-teams-sub-title" novalidate><header><h3 id="aps-teams-sub-title">' + esc(title) + '</h3><button type="button" class="aps-teams-icon" data-sub-close aria-label="Close">' + icon('x', 20) + '</button></header>' +
      '<div class="aps-teams-sub-body">' + body + '</div><p class="aps-teams-error" role="alert" hidden></p><footer><button type="button" class="aps-teams-button" data-sub-close>Cancel</button><button type="submit" class="aps-teams-button ' + (danger ? 'is-danger' : 'is-primary') + '">' + esc(action) + '</button></footer></form>';
    sub = {layer, trigger: document.activeElement};section.inert = true;overlay.append(layer);
    const form = layer.firstElementChild, error = layer.querySelector('.aps-teams-error'), button = layer.querySelector('[type="submit"]');
    const fail = (message) => {error.textContent = message;error.hidden = !message;};
    layer.addEventListener('click', (event) => {if (event.target === layer || event.target.closest('[data-sub-close]')) closeSub();});
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      fail('');button.disabled = true;button.setAttribute('aria-busy', 'true');
      try {if (await submit(form) && sub?.layer === layer) closeSub();}
      catch (err) {fail(teamsErrorMessage(err));}
      finally {button.disabled = false;button.removeAttribute('aria-busy');}
    });
    ready?.(form, {fail, button});
    (form.querySelector('input:not([type="file"])') || button).focus();
  }
  const picker = '<label class="aps-teams-search is-inside">' + icon('search', 16) + '<span class="aps-teams-sr">Search people</span><input type="search" autocomplete="off" placeholder="Search by name, title or email" data-picker-search></label><div data-picker></div>';
  function runPicker(form, chosen, exclude, onChange) {
    const search = form.querySelector('[data-picker-search]'), holder = form.querySelector('[data-picker]');
    const draw = () => {const top = holder.querySelector('.aps-teams-options')?.scrollTop || 0;holder.innerHTML = renderPeoplePicker(view.data, {chosen, exclude, query: search.value, avatar});
      const options_ = holder.querySelector('.aps-teams-options');if (options_) options_.scrollTop = top;void options.mountAvatars?.(holder);onChange?.();};
    search.addEventListener('input', draw);
    search.addEventListener('keydown', (event) => {if (event.key === 'Enter') {event.preventDefault();if (search.value.trim()) holder.querySelector('[data-pick]')?.click();}});
    holder.addEventListener('click', (event) => {
      const add = event.target.closest('[data-pick]')?.dataset.pick, drop = event.target.closest('[data-unpick]')?.dataset.unpick;
      if (!add && !drop) return;
      if (add) {chosen.add(add);search.value = '';} else chosen.delete(drop);
      draw();search.focus();
    });
    draw();
  }
  function newTeam() {
    const chosen = new Set();let picture = null;
    openSub({title: 'Create new team', action: 'Create team',
      body: '<div class="aps-teams-create"><label class="aps-teams-upload"><span data-upload-face>' + icon('image', 22) + '</span><span class="aps-teams-sr">Team picture</span><input type="file" accept="image/png,image/jpeg,image/webp" data-upload></label>' +
        '<label class="aps-teams-field"><span>Team name</span><input type="text" name="name" maxlength="60" autocomplete="off" placeholder="Type your team name" required></label></div><p class="aps-teams-label">Team members</p>' + picker,
      ready: (form, {fail}) => {
        runPicker(form, chosen, new Set());
        form.querySelector('[data-upload]').addEventListener('change', async (event) => {
          const file = event.target.files[0];if (!file) return;
          try {picture = await teamPicture(file);fail('');form.querySelector('[data-upload-face]').innerHTML = '<img alt="" src="' + picture + '">';} catch (err) {fail(err.message);}
        });
      },
      submit: async (form) => {
        const name = form.elements.name.value.replace(/\s+/g, ' ').trim();
        if (name.length < 2) {form.elements.name.focus();throw new Error('Enter a team name with at least 2 characters.');}
        view.tab = 'users';view.filter = '';
        return change('create', null, {p_name: name, p_picture: picture, p_user_ids: [...chosen]}, 'Team “' + name + '” created');
      }});
  }
  function addPeople(team) {
    const chosen = new Set();
    openSub({title: 'Add users to ' + team.name, action: 'Add', body: picker,
      ready: (form, {button}) => runPicker(form, chosen, new Set(team.members.map((m) => m.person.id)), () => {button.textContent = chosen.size ? 'Add ' + plural(chosen.size, 'user') : 'Add';}),
      submit: () => {
        if (!chosen.size) throw new Error('Choose at least one person.');
        return change('add', team.id, {p_user_ids: [...chosen]}, 'Added ' + plural(chosen.size, 'team member') + ' successfully');
      }});
  }
  function runTeam(team, key) {
    if (key === 'rename') openSub({title: 'Rename team', action: 'Save',
      body: '<label class="aps-teams-field"><span>Team name</span><input type="text" name="name" maxlength="60" autocomplete="off" value="' + esc(team.name) + '"></label><p class="aps-teams-muted">The new name is used everywhere, also in TimeTracker.</p>',
      submit: (form) => {
        const name = form.elements.name.value.replace(/\s+/g, ' ').trim();
        if (name === team.name) return true;
        if (name.length < 2) throw new Error('Enter a team name with at least 2 characters.');
        return change('rename', team.id, {p_name: name}, 'Team renamed');
      }});
    else if (key === 'delete') {
      const alone = team.members.filter(({person, main: isMain}) => isMain && person.teams.length === 1).length;
      openSub({title: 'Delete “' + team.name + '”?', action: 'Delete team', danger: true,
        body: '<p>This also deletes the department. The people and their boards stay.</p>' + (alone ? '<p><strong>' + plural(alone, 'person has', 'people have') + ' no other team</strong> and will have no department in TimeTracker until you choose one.</p>' : ''),
        submit: () => change('delete', team.id, {p_expected_count: team.members.length}, 'Team deleted')});
    } else if (key === 'picture-off') void attempt('picture', team.id, {}, 'Picture removed');
    else if (key === 'picture') {
      const input = document.createElement('input');input.type = 'file';input.accept = 'image/png,image/jpeg,image/webp';
      input.addEventListener('change', async () => {
        if (!input.files[0] || !alive()) return;
        try {const picture = await teamPicture(input.files[0]);if (alive()) await attempt('picture', team.id, {p_picture: picture}, 'Picture saved');} catch (err) {toast(err.message, {error: true});}
      });
      input.click();
    }
  }
  function runMember(team, person, key) {
    const ids = {p_user_ids: [person.id]};
    if (key === 'title') openSub({title: 'Job title of ' + person.name, action: 'Save',
      body: '<label class="aps-teams-field"><span>Job title</span><input type="text" name="title" maxlength="80" autocomplete="off" list="aps-teams-titles" value="' + esc(person.jobTitle) + '"></label><datalist id="aps-teams-titles">' +
        [...new Set(view.data.people.map((p) => p.jobTitle).filter(Boolean))].sort().map((title) => '<option value="' + esc(title) + '"></option>').join('') + '</datalist><p class="aps-teams-muted">One job title per person, the same in every team.</p>',
      submit: async (form) => {
        await rpc('apsyntra_workspace_employee_set_v1', {p_workspace_id: workspaceId, p_user_id: person.id, p_department: null, p_job_title: form.elements.title.value.trim()});
        await load();options.changed?.();toast('Job title saved');return true;
      }});
    else if (key === 'remove') {
      const self = person.id === actorId;
      openSub({title: self ? 'Leave ' + team.name + '?' : 'Remove ' + person.name + '?', action: self ? 'Leave team' : 'Remove', danger: true,
        body: '<p>' + (self ? 'You leave' : esc(person.name) + ' leaves') + ' ' + esc(team.name) + '. Boards and earlier updates stay as they are.</p>' + (person.mainTeam === team.id ? '<p>This is the main team. The next team becomes the main team for TimeTracker.</p>' : ''),
        submit: () => change('remove', team.id, ids, self ? 'You left ' + team.name : person.name + ' removed from ' + team.name)});
    } else if (key === 'main') void attempt('main', team.id, ids, team.name + ' is now the main team of ' + person.name);
    else void attempt(key, team.id, ids, key === 'owner_on' ? person.name + ' is now a team owner' : person.name + ' is no longer a team owner');
  }

  // ----------------------------------------------------------------- events
  async function load() {
    const raw = await rpc('apsyntra_teams_v2', {p_workspace_id: workspaceId});
    if (!alive()) return;
    accept(raw);paint();
  }
  const start = () => load().then(() => {if (alive() && view.selected) void loadBoards();}).catch((err) => {
    if (alive()) main.innerHTML = '<div class="aps-teams-empty" role="alert"><p>' + esc(teamsErrorMessage(err)) + '</p><button type="button" class="aps-teams-button" data-teams-retry>Try again</button></div>';
  });
  section.addEventListener('click', (event) => {
    const hit = (selector) => event.target.closest(selector), team = view.data?.team(view.selected);
    let node;
    if (hit('[data-teams-close]')) close();
    else if (hit('[data-teams-retry]')) void start();
    else if ((node = hit('[data-team-open]'))) open(node.dataset.teamOpen);
    else if (hit('[data-team-new]')) newTeam();
    else if ((node = hit('[data-team-board]'))) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();const href = node.getAttribute('href');close();options.navigate(href);
    } else if (!team) return;
    else if ((node = hit('[data-team-tab]'))) {view.tab = node.dataset.teamTab;view.filter = '';paint();}
    else if (hit('[data-team-add]')) addPeople(team);
    else if ((node = hit('[data-team-request]'))) void attempt(node.dataset.teamRequest, team.id, {}, node.dataset.teamRequest === 'request' ? 'Request sent to the team owners and Admins' : 'Request cancelled');
    else if ((node = hit('[data-answer]'))) {const person = view.data.person(node.dataset.id);void attempt(node.dataset.answer, team.id, {p_user_ids: [person.id]}, person.name + (node.dataset.answer === 'approve' ? ' joined ' + team.name : ' was not added'));}
    else if ((node = hit('[data-team-menu]'))) openMenu(node, teamActions(view.data, team), (key) => runTeam(team, key));
    else if ((node = hit('[data-member-menu]'))) {
      const member = team.members.find((m) => m.person.id === node.dataset.memberMenu);
      openMenu(node, memberActions(view.data, team, member), (key) => runMember(team, member.person, key));
    }
  });
  section.addEventListener('input', (event) => {
    if (event.target.matches('[data-teams-search]')) {view.query = event.target.value;if (view.data) paintList();}
    else if (event.target.matches('[data-team-filter]')) {view.filter = event.target.value;at('[data-team-body]').innerHTML = teamBody();void options.mountAvatars?.(section);}
  });
  section.addEventListener('scroll', () => closeMenu(), true);
  overlay.addEventListener('pointerdown', (event) => {if (menu && !menu.panel.contains(event.target) && !menu.trigger.contains(event.target)) closeMenu();});
  overlay.addEventListener('click', (event) => {if (event.target === overlay) close();});
  const keys = (event) => {
    // An open contact card handles its own keys.
    if (document.activeElement?.closest?.('.aps-person-card') || event.key === 'Escape' && document.querySelector('.aps-person-card')) return;
    if (event.key === 'Escape') {
      event.preventDefault();event.stopPropagation();
      if (menu) closeMenu(true);else if (sub) closeSub();else close();
    } else if (menu && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();const items = [...menu.panel.querySelectorAll('button')];
      items[(items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    } else if (event.key === 'Tab') {
      if (menu) {closeMenu(true);}
      const scope = sub?.layer || section, all = [...scope.querySelectorAll('button:not(:disabled),input:not(:disabled),a[href],[tabindex="0"]')].filter((el) => el.offsetParent !== null);
      if (!all.length) return;
      const inside = scope.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === all[0])) {event.preventDefault();all.at(-1).focus();}
      else if (!event.shiftKey && (!inside || document.activeElement === all.at(-1))) {event.preventDefault();all[0].focus();}
    }
  };
  function close() {
    if (closed) return;
    closed = true;closeMenu();closeSub(false);
    document.removeEventListener('keydown', keys, true);window.removeEventListener('hashchange', close);
    overlay.remove();document.documentElement.classList.remove('aps-teams-open');openWindow = null;
    if (previous?.isConnected) previous.focus?.();
  }
  document.addEventListener('keydown', keys, true);window.addEventListener('hashchange', close);
  document.documentElement.classList.add('aps-teams-open');document.body.append(overlay);
  at('[data-teams-close]').focus();
  openWindow = {close};void start();
  return openWindow;
}
