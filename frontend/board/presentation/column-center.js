/** Revision 147: the Column Center, following the reference boards.
 *
 * Opened from "More columns" in the add-column picker. A category list on
 * the left, a search field, and tiles with "Add to board". Only types this
 * board can store are addable; every other tile reads "Coming soon" so the
 * layout matches the reference while the backend for those types is built.
 */
import {icon, esc} from './essential-popup.js';

const NEW = 'new';
/** [id, label, description, icon, paint, type-to-create or null] */
const T = (id, label, description, glyph, paint, type = null) => ({id, label, description, glyph, paint, type});

export const COLUMN_CENTER_CATEGORIES = Object.freeze([
  {id: 'featured', label: 'Featured', featured: true, items: [
    T('button', 'Button', 'Perform actions on items by clicking a button.', 'mouse-pointer-click', '#579bfc'),
    T('numbers', 'Numbers', 'Add revenue, costs, time estimations and more.', 'hash', '#fdab3d', 'number'),
    T('people', 'People', 'Assign people to improve team work.', 'user-round', '#579bfc', 'people')]},
  {id: 'essentials', label: 'Essentials', items: [
    T('status', 'Status', 'Get an instant overview of where things stand.', 'align-left', '#00c875', 'status'),
    T('priority', 'Priority', 'Prioritize tasks and focus on what is most important.', 'flag', '#fdab3d', 'priority_preset'),
    T('label', 'Label', 'Categorize and tag items with custom labels.', 'tag', '#a25ddc'),
    T('people', 'People', 'Assign people to improve team work.', 'user-round', '#579bfc', 'people'),
    T('doc', 'Doc', 'Document your work and increase collaboration.', 'file-text', '#579bfc'),
    T('numbers', 'Numbers', 'Add revenue, costs, time estimations and more.', 'hash', '#fdab3d', 'number'),
    T('timeline', 'Timeline', "Visualize your item's duration, with a start and end date.", 'align-left', '#a25ddc', 'timeline'),
    T('date', 'Date', 'Add dates like deadlines to ensure you never drop the ball.', 'calendar', '#a25ddc', 'date'),
    T('text', 'Text', 'Add textual information such as addresses, names or keywords.', 'type', '#fdab3d', 'text'),
    T('long_text', 'Long text', 'Add large amounts of text without changing column width.', 'file-text', '#fdab3d', 'long_text'),
    T('connect', 'Connect boards', 'Connect data from other boards.', 'git-merge', '#e2445c'),
    T('mirror', 'Mirror', 'Show and edit columns data from connected boards.', 'layers', '#e2445c'),
    T('accounts', 'Accounts', 'Connect data from all your accounts.', 'store', '#4eccc6'),
    T('contacts', 'Contacts', 'Connect data from all your contacts.', 'users-round', '#4eccc6')]},
  {id: 'super', label: 'Super useful', items: [
    T('checkbox', 'Checkbox', "Check off items and see what's done at a glance.", 'square-check', '#fdab3d', 'checkbox'),
    T('link', 'Link', 'Simply hyperlink to any website.', 'link', '#579bfc', 'url'),
    T('world_clock', 'World clock', 'Keep track of the time anywhere in the world.', 'globe', '#00c875'),
    T('item_id', 'Item ID', 'Show a unique ID for each item.', 'hash', '#579bfc'),
    T('phone', 'Phone', 'Call your contacts directly from your board.', 'phone', '#579bfc', 'phone'),
    T('location', 'Location', 'Place multiple locations on a geographic map.', 'map-pin', '#e2445c'),
    T('files', 'Files', 'Add files and docs to your item.', 'file', '#4eccc6', 'files'),
    T('email', 'Email', 'Email team members and clients directly from your board.', 'mail', '#fdab3d', 'email')]},
  {id: 'ai', label: 'AI-powered', badge: NEW, items: [
    T('translate', 'Translate', 'Use AI to automatically translate a selected column.', 'sparkles', '#9cd326'),
    T('summarize', 'Summarize', 'Automatically get a summarized version of your chosen input.', 'sparkles', '#9cd326'),
    T('assign_labels', 'Assign labels', 'Use AI to automatically assign the relevant label to each item.', 'sparkles', '#9cd326'),
    T('prioritize', 'Prioritize with AI', 'Use AI to prioritize items.', 'sparkles', '#9cd326'),
    T('summarize_updates', 'Summarize updates', 'Automatically summarize the updates thread of each item.', 'sparkles', '#9cd326'),
    T('assign_people', 'Assign people', 'Use AI to automatically assign people to items.', 'sparkles', '#9cd326'),
    T('custom_prompt', 'Custom AI prompt', 'Use AI to write any text by the items properties.', 'bot', '#9cd326'),
    T('sentiment', 'Sentiment detection', 'Auto detect items sentiment using AI.', 'sparkles', '#9cd326')]},
  {id: 'team', label: 'Team Power-Up', items: [
    T('tags', 'Tags', 'Add tags to categorize items across multiple boards.', 'tag', '#579bfc'),
    T('vote', 'Vote', 'Vote on an item, pick a new feature or a favorite lunch place.', 'vote', '#00c875'),
    T('rating', 'Rating', 'Rate or rank anything visually.', 'star', '#fdab3d', 'rating'),
    T('creation_log', 'Creation log', "Add the item's creator and creation date automatically.", 'history', '#784bd1'),
    T('last_updated', 'Last updated', 'Add the person that last updated the item and the date.', 'clock', '#e2445c'),
    T('auto_number', 'Auto number', 'Number items according to their order in the group or board.', 'hash', '#fdab3d'),
    T('progress', 'Progress tracking', 'Show progress by combining status columns in a battery.', 'gauge', '#784bd1')]},
  {id: 'board', label: 'Board Power-Up', items: [
    T('button', 'Button', 'Perform actions on items by clicking a button.', 'mouse-pointer-click', '#784bd1'),
    T('dependency', 'Dependency', 'Set up dependencies between items in the board.', 'git-merge', '#784bd1'),
    T('dropdown', 'Dropdown', 'Create a dropdown list of options.', 'circle-chevron-down', '#00c875', 'dropdown'),
    T('week', 'Week', 'Select the week on which each item should be completed.', 'calendar-days', '#fdab3d'),
    T('formula', 'Formula', 'Use functions to manipulate data across multiple columns.', 'sigma', '#784bd1'),
    T('country', 'Country', 'Choose a country.', 'globe', '#00c875'),
    T('color', 'Color picker', 'Manage a design system using a color palette.', 'palette', '#579bfc'),
    T('time_tracking', 'Time tracking', 'Easily track time spent on each item, group and board.', 'timer', '#fdab3d'),
    T('hour', 'Hour', 'Add times to manage and schedule tasks, shifts and more.', 'clock', '#fdab3d')]},
  {id: 'combos', label: 'Combos', combos: true, items: [
    T('combo_date_status', 'Date + Status', 'Use the Date column to see urgent and overdue items.', 'calendar', '#a25ddc'),
    T('combo_timeline_status', 'Timeline + Status', 'Use the Timeline column to see each status over time.', 'align-left', '#a25ddc'),
    T('combo_timeline_numeric', 'Timeline + Numeric', 'Use the Timeline and Numbers columns to plan effort.', 'hash', '#fdab3d')]},
  {id: 'marketplace', label: 'Marketplace apps', marketplace: true, items: []}
]);

function tile(entry, available) {
  const ready = !!entry.type && available.has(entry.type);
  const words = (entry.label + ' ' + entry.description).toLowerCase();
  return '<article class="mb147-cc-tile" data-cc-search="' + esc(words) + '"' + (ready ? '' : ' data-cc-soon') + '>' +
    '<span class="mb147-cc-icon" data-mb140-paint="' + esc(entry.paint) + '" aria-hidden="true">' + icon(entry.glyph, 18) + '</span>' +
    '<span class="mb147-cc-info"><strong>' + esc(entry.label) + '</strong><small>' + esc(entry.description) + '</small></span>' +
    (ready
      ? '<button type="button" class="mb147-cc-add" data-cc-add="' + esc(entry.type) + '" aria-label="Add ' + esc(entry.label) +
          ' column to board">Add to board</button>'
      : '<button type="button" class="mb147-cc-add" disabled aria-label="' + esc(entry.label) + ' is coming soon">Coming soon</button>') +
    '</article>';
}

function featuredCard(entry, available) {
  const ready = !!entry.type && available.has(entry.type);
  return '<article class="mb147-cc-feature" data-cc-search="' + esc((entry.label + ' ' + entry.description).toLowerCase()) + '">' +
    '<span class="mb147-cc-feature-art" data-mb140-paint="' + esc(entry.paint) + '" aria-hidden="true">' + icon(entry.glyph, 40) + '</span>' +
    '<strong>' + esc(entry.label) + '</strong><small>' + esc(entry.description) + '</small>' +
    (ready
      ? '<button type="button" class="mb147-cc-add" data-cc-add="' + esc(entry.type) + '" aria-label="Add ' + esc(entry.label) + ' column to board">Add to board</button>'
      : '<button type="button" class="mb147-cc-add" disabled aria-label="' + esc(entry.label) + ' is coming soon">Coming soon</button>') +
    '</article>';
}

export function renderColumnCenter({available = new Set()} = {}) {
  const nav = COLUMN_CENTER_CATEGORIES.map((c, i) =>
    '<li><button type="button" data-cc-nav="' + c.id + '"' + (i === 0 ? ' aria-current="true"' : '') + '>' + esc(c.label) +
      (c.badge === NEW ? '<span class="mb147-cc-badge">New</span>' : '') + '</button></li>').join('');
  const sections = COLUMN_CENTER_CATEGORIES.map(c => {
    let body;
    if (c.featured) body = '<div class="mb147-cc-features">' + c.items.map(e => featuredCard(e, available)).join('') + '</div>';
    else if (c.marketplace) body = '<p class="mb147-cc-empty">Marketplace apps are not available for APSYNTRA boards yet.</p>';
    else body = '<div class="mb147-cc-grid' + (c.combos ? ' is-combos' : '') + '">' + c.items.map(e => tile(e, available)).join('') + '</div>';
    return '<section class="mb147-cc-section" data-cc-section="' + c.id + '" aria-labelledby="mb147-cc-' + c.id + '">' +
      '<h3 id="mb147-cc-' + c.id + '">' + esc(c.label) + '</h3>' + body + '</section>';
  }).join('');
  return '<div class="mb147-cc-head"><h2 id="mb147-cc-title">Column Center</h2>' +
      '<label class="mb147-cc-search">' + icon('search', 16) +
        '<input type="text" role="searchbox" data-cc-query placeholder="Search" aria-label="Search columns" autocomplete="off"></label>' +
      '<button type="button" class="mb147-cc-close" data-cc-close aria-label="Close Column Center">' + icon('x', 20) + '</button></div>' +
    '<div class="mb147-cc-body"><nav class="mb147-cc-nav" aria-label="Column categories"><h4>Categories</h4><ul>' + nav + '</ul></nav>' +
      '<div class="mb147-cc-main" data-cc-main>' + sections +
        '<p class="mb147-cc-none" data-cc-none hidden>No columns match this search.</p></div></div>';
}

/** Opens the Column Center over the page. onAdd(type) creates the column. */
export function openColumnCenter(doc, {available, onAdd, returnFocus} = {}) {
  doc.querySelector('.mb147-cc-backdrop')?.remove();
  const backdrop = doc.createElement('div');
  backdrop.className = 'mb147-cc-backdrop';
  const dialog = doc.createElement('section');
  dialog.className = 'mb147-column-center';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'mb147-cc-title');
  dialog.innerHTML = renderColumnCenter({available});
  backdrop.append(dialog);
  (doc.querySelector('#app') || doc.body).append(backdrop);
  const main = dialog.querySelector('[data-cc-main]');
  const close = () => {
    backdrop.remove();
    doc.removeEventListener('keydown', keys, true);
    if (returnFocus?.isConnected) returnFocus.focus({preventScroll: true});
  };
  const keys = event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button:not([disabled]),input')].filter(n => !n.closest('[hidden]'));
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  doc.addEventListener('keydown', keys, true);
  backdrop.addEventListener('pointerdown', event => { if (event.target === backdrop) close(); });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if ('ccClose' in button.dataset) { close(); return; }
    if (button.dataset.ccNav) {
      for (const node of dialog.querySelectorAll('[data-cc-nav]')) node.toggleAttribute('aria-current', node === button);
      const target = dialog.querySelector('[data-cc-section="' + button.dataset.ccNav + '"]');
      if (target) main.scrollTo({top: target.offsetTop - main.offsetTop, behavior: 'smooth'});
      return;
    }
    if (button.dataset.ccAdd) {
      const type = button.dataset.ccAdd;
      close();
      onAdd?.(type);
    }
  });
  dialog.querySelector('[data-cc-query]').addEventListener('input', event => {
    const words = event.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const section of dialog.querySelectorAll('[data-cc-section]')) {
      let visible = 0;
      for (const card of section.querySelectorAll('[data-cc-search]')) {
        card.hidden = !words.every(w => card.dataset.ccSearch.includes(w));
        if (!card.hidden) visible++;
      }
      const marketplace = section.dataset.ccSection === 'marketplace';
      section.hidden = words.length ? visible === 0 : false;
      if (marketplace && words.length) section.hidden = true;
      shown += visible;
    }
    dialog.querySelector('[data-cc-none]').hidden = !words.length || shown > 0;
  });
  dialog.querySelector('[data-cc-query]').focus({preventScroll: true});
  return {close, dialog};
}
