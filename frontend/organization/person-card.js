/**
 * CP-WS-TEAMS-14: the card shown when pointing at a person, for example an
 * @mention in an update: picture, name, job title, local time and role, with
 * "Contact Details" opening their phone and email. Any element with
 * data-person-id gets it. Reads apsyntra_person_card_v1, workspace members only.
 */
import {lucideMarkup} from '../lucide-icons.js?v=cp-crm-icon-01d-20261204';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const icon = (name, size = 16) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size +
  '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + lucideMarkup(name) + '</svg>';
const ROLES = {owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer'};
const clock = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Manila'});

export function parsePersonCard(raw, workspaceId, userId) {
  if (raw?.contract !== 'apsyntra-person-card-v1' || raw.workspaceId !== workspaceId || raw.id !== userId || typeof raw.name !== 'string') return null;
  const text = (value) => typeof value === 'string' ? value.trim() : '';
  return {id: userId, name: text(raw.name) || 'Employee', jobTitle: text(raw.jobTitle), team: text(raw.team),
    teams: Array.isArray(raw.teams) ? raw.teams.map(text).filter(Boolean) : [], role: ROLES[raw.role] || '', email: text(raw.email),
    phones: [...new Set([text(raw.mobile), text(raw.phone)].filter(Boolean))],
    avatarPath: typeof raw.avatarPath === 'string' && raw.avatarPath.startsWith(userId + '/') ? raw.avatarPath : null};
}
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

export function renderPersonCard(card, {open = false, now = new Date()} = {}) {
  const teams = [card.team, ...card.teams].filter(Boolean).join(', ');
  const line = (glyph, label, value) => '<li>' + icon(glyph, 17) + '<span class="aps-person-value"><span class="aps-person-sr">' + label + ': </span>' + esc(value) + '</span><button type="button" data-person-copy="' + esc(value) + '" aria-label="Copy ' + label.toLowerCase() + '">Copy</button></li>';
  return '<div class="aps-person-top"><span class="aps-person-photo"><span aria-hidden="true">' + esc(initials(card.name)) + '</span></span><div><strong>' + esc(card.name) + '</strong>' +
    (card.jobTitle ? '<p>' + esc(card.jobTitle) + '</p>' : '') + (teams ? '<p>' + esc(teams) + '</p>' : '') +
    '<p class="aps-person-time">' + icon('clock', 15) + '<span>' + clock.format(now) + ', Manila</span></p>' + (card.role ? '<span class="aps-person-role">' + card.role + '</span>' : '') + '</div></div>' +
    '<button type="button" class="aps-person-more" data-person-more aria-expanded="' + open + '"><span>Contact Details</span>' + icon(open ? 'chevron-up' : 'chevron-down', 16) + '</button>' +
    (open ? '<ul class="aps-person-contact">' + (card.phones.length ? line('phone', 'Phone', card.phones.join(', ')) : '<li class="is-empty">' + icon('phone', 17) + '<span>No phone number yet</span></li>') + (card.email ? line('mail', 'Email', card.email) : '') + '</ul>' : '');
}

/** options: {rpc(name,args), workspaceId(), signedIn(), avatarUrl(path,userId), prepareStyle(), failed()} */
export function installPersonCards(options, doc = document) {
  const cache = new Map();
  let shown = null, timer = 0, leaving = 0, installing = null;
  const find = (node) => {
    const target = node?.closest?.('[data-person-id]');
    return target && UUID.test(target.dataset.personId) && options.signedIn() && options.workspaceId() ? target : null;
  };
  function close(focus = false) {
    clearTimeout(timer);clearTimeout(leaving);
    if (!shown) return;
    const {panel, trigger} = shown, inside = panel.contains(doc.activeElement);
    shown = null;panel.remove();trigger.removeAttribute('aria-expanded');
    if ((focus || inside) && trigger.isConnected) trigger.focus?.({preventScroll: true});
  }
  function place() {
    if (!shown) return;
    const at = shown.trigger.getBoundingClientRect(), {panel} = shown, view = doc.defaultView, width = panel.offsetWidth, height = panel.offsetHeight;
    const below = at.bottom + 8 + height <= view.innerHeight - 8 || at.top < height + 16;
    panel.style.left = Math.max(8, Math.min(at.left, view.innerWidth - width - 8)) + 'px';
    panel.style.top = Math.max(8, below ? Math.min(at.bottom + 8, view.innerHeight - height - 8) : at.top - height - 8) + 'px';
  }
  async function read(userId) {
    const workspaceId = options.workspaceId(), key = workspaceId + '|' + userId, known = cache.get(key);
    if (known && Date.now() - known.at < 60000) return known.card;
    const card = parsePersonCard(await options.rpc('apsyntra_person_card_v1', {p_workspace_id: workspaceId, p_user_id: userId}), workspaceId, userId);
    if (!card) throw new Error('This card could not be verified.');
    cache.set(key, {card, at: Date.now()});
    if (cache.size > 200) cache.delete(cache.keys().next().value);
    return card;
  }
  async function open(trigger, focus = false) {
    clearTimeout(leaving);
    if (shown?.trigger === trigger) {if (focus) shown.panel.querySelector('button')?.focus();return;}
    close();
    const userId = trigger.dataset.personId, workspaceId = options.workspaceId(), request = {};
    installing = request;
    let card;
    try {[card] = await Promise.all([read(userId), options.prepareStyle?.()]);}
    catch (err) {
      // A mentioned team, or someone who left: plain text from now on.
      if (/not in this workspace/.test(String(err?.message))) for (const name of ['data-person-id', 'tabindex', 'role', 'aria-haspopup']) trigger.removeAttribute(name);
      return;
    }
    if (installing !== request || !trigger.isConnected || options.workspaceId() !== workspaceId || !options.signedIn()) return;
    const panel = doc.createElement('div');
    panel.className = 'aps-person-card';panel.dataset.apsDarkSkip = '';panel.setAttribute('role', 'dialog');panel.setAttribute('aria-label', 'Contact card of ' + card.name);
    // Inside an open panel the card belongs to it, so its focus handling and layering stay right.
    (trigger.closest('.board-updates-backdrop,.aps-teams-overlay,dialog[open]') || doc.body).append(panel);
    shown = {panel, trigger, card, open: false, photo: ''};
    trigger.setAttribute('aria-expanded', 'true');
    paint();
    if (focus) panel.querySelector('button')?.focus();
    if (card.avatarPath) try {
      const url = await options.avatarUrl(card.avatarPath, userId);
      if (shown?.panel === panel && url) {shown.photo = url;photo();}
    } catch {/* Initials stay. */}
  }
  function photo() {
    if (!shown?.photo) return;
    const image = doc.createElement('img');image.alt = '';image.src = shown.photo;
    image.addEventListener('error', () => image.remove());
    shown.panel.querySelector('.aps-person-photo').append(image);
  }
  function paint() {shown.panel.innerHTML = renderPersonCard(shown.card, {open: shown.open});photo();place();}
  const later = () => {clearTimeout(timer);clearTimeout(leaving);installing = null;leaving = setTimeout(() => close(), 220);};
  doc.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    if (shown?.panel.contains(event.target)) {clearTimeout(leaving);return;}
    const trigger = find(event.target);
    if (!trigger) return;
    clearTimeout(leaving);
    if (shown?.trigger === trigger) return;
    clearTimeout(timer);timer = setTimeout(() => void open(trigger), 260);
  });
  doc.addEventListener('pointerout', (event) => {
    if (event.pointerType === 'touch') return;
    const from = shown?.panel.contains(event.target) || find(event.target), to = event.relatedTarget;
    if (from && !(shown?.panel.contains(to) || to && find(to) && find(to) === find(event.target))) later();
  });
  doc.addEventListener('click', (event) => {
    if (shown?.panel.contains(event.target)) {
      const copy = event.target.closest('[data-person-copy]');
      if (event.target.closest('[data-person-more]')) {shown.open = !shown.open;paint();shown.panel.querySelector('[data-person-more]').focus();}
      else if (copy) void doc.defaultView.navigator.clipboard.writeText(copy.dataset.personCopy).then(() => {copy.textContent = 'Copied';setTimeout(() => {if (copy.isConnected) copy.textContent = 'Copy';}, 1600);}).catch(() => options.failed?.('This could not be copied. Select the text instead.'));
      return;
    }
    const trigger = find(event.target);
    if (trigger) void open(trigger);else if (shown) close();
  });
  doc.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && shown) {event.preventDefault();event.stopImmediatePropagation();close(true);return;}
    if ((event.key === 'Enter' || event.key === ' ') && event.target === find(event.target) && !/^(?:A|BUTTON|INPUT)$/.test(event.target.tagName)) {event.preventDefault();void open(event.target, true);}
  }, true);
  doc.addEventListener('scroll', (event) => {if (shown && !shown.panel.contains(event.target)) close();}, true);
  doc.defaultView.addEventListener('hashchange', () => close());
  return {close, forget: () => cache.clear()};
}
