import {lucideMarkup} from '../../lucide-icons.js';

const fields = Object.freeze({
  person: ['user', 'Person'],
  filter: ['filter', 'Filter'],
  sort: ['arrow-up-down', 'Sort'],
  hide: ['eye', 'Hide'],
  group: ['columns-3', 'Group by']
});

export function teamBoardIcon(name) {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + lucideMarkup(name) + '</svg>';
}

/** Render the team's toolbar slots without changing the attached filters. */
export function teamBoardToolbarLabel(kind) {
  if (!Object.hasOwn(fields, kind)) return '';
  const [glyph, label] = fields[kind];
  return '<span class="board-tool-summary-inner"><span class="board-tool-icon">' +
    boardToolbarIcon(kind) + '</span><span>' + label + '</span>' + (kind==='filter'?teamBoardIcon('chevron-down'):'') + '</span>';
}

export function teamBoardNewItemLabel() {
  return '<span class="board-tool-summary-inner"><span class="board-tool-icon">' +
    teamBoardIcon('plus') + '</span><span>New board name</span></span>';
}

/** The row's chat icon: a bubble with a plus while there are no updates, and a blue
 * bubble with a count badge once there are. The button's `has-updates` class picks
 * one, so a new count never replaces the button. */
export function teamBoardRowDetailIcon() {
  const bubble = 'M20.5 11.2a8.3 8.3 0 0 1-8.4 8.2 8.7 8.7 0 0 1-3.5-.7L4 20l1.4-4.2a8 8 0 0 1-1.7-4.6A8.3 8.3 0 0 1 12.1 3a8.3 8.3 0 0 1 8.4 8.2Z';
  const svg = (name, width, extra) => '<svg class="' + name + '" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + width +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + bubble + '"/>' + extra + '</svg>';
  return svg('bu-row-empty', '1.4', '<path d="M12.1 8.2v6M9.1 11.2h6"/>') + svg('bu-row-filled', '1.8', '');
}
export const rowUpdatesTip = count => !count || count === '0' ? 'Write a new update' : count + (count === '1' ? ' update' : ' updates');
/** Checklist progress of an item's updates, beside its name: a check inside a ring
 * that fills as items are checked, then a solid green check when all are. */
export function teamBoardChecklistRing(progress) {
  const total = progress?.total || 0, done = progress?.done || 0;
  if (!total) return '';
  const check = color => '<path d="m6.9 10.2 2.1 2.1 4.1-4.4" stroke="' + color + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
  const open = '<svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden="true">';
  if (done === total) return open + '<circle cx="10" cy="10" r="9" fill="currentColor"/>' + check('#fff') + '</svg>';
  const length = 2 * Math.PI * 8, filled = length * done / total;
  return open + '<circle class="bu-ring-track" cx="10" cy="10" r="8" stroke-width="1.4"/>' +
    (done ? '<circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.6" stroke-dasharray="' + filled.toFixed(2) + ' ' + length.toFixed(2) + '" transform="rotate(-90 10 10)"/>' : '') +
    '<g class="bu-ring-check">' + check('currentColor') + '</g></svg>';
}

/** Existing signed item, group and import actions; no new write routes. */
export function teamBoardNewItemControl({disabled=false}={}) {
 return '<div class="board-toolbar-split board-toolbar-primary-split">'+
  '<button type="button" class="primary board-toolbar-primary-main" data-action="new-item"'+
  (disabled?' disabled title="Switch to Saved board groups to add items"':'')+'><span>New board name</span></button>'+
  (disabled?'':'<details class="board-tool-menu board-new-menu"><summary class="board-toolbar-primary-caret" aria-label="New board name options">'+
  teamBoardIcon('chevron-down')+'</summary><div class="board-tool-menu-panel">'+
  '<button type="button" data-action="new-group">'+teamBoardIcon('plus')+'<span>New group of items</span></button>'+
  '<button type="button" data-action="board-import">'+teamBoardIcon('upload')+'<span>Import items</span></button></div></details>')+'</div>';
}
 const boardToolbarIcon=(kind)=>({
  plus:'<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 4.25v11.5M4.25 10h11.5"/></svg>',
  chevron:'<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5.75 7.5 4.25 4.25 4.25-4.25"/></svg>',
  search:'<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.4" cy="8.4" r="6"/><path d="m12.8 12.8 4.3 4.3"/></svg>',
  person:'<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><circle cx="10" cy="7.2" r="2.6"/><path d="M4.8 15.8a5.8 5.8 0 0 1 10.4 0"/></svg>',
  filter:'<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h16l-6 7v5l-4 2v-7z"/></svg>',
  sort:'<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V3m-3 3 3-3 3 3m5-3v14m-3-3 3 3 3-3"/></svg>',
  hide:'<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1.75 10s2.9-5 8.25-5 8.25 5 8.25 5-2.9 5-8.25 5-8.25-5-8.25-5Z"/><circle cx="10" cy="10" r="2.4"/></svg>',
  group:'<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3.5" width="16" height="13" rx="1"/><path d="M6 4v12"/><rect x="9" y="7" width="5.5" height="6" rx=".4" fill="currentColor" stroke="none"/></svg>',
  more:'<svg viewBox="0 0 20 20" width="15" height="15" fill="currentColor" aria-hidden="true"><circle cx="4.2" cy="10" r="1.35"/><circle cx="10" cy="10" r="1.35"/><circle cx="15.8" cy="10" r="1.35"/></svg>'
 }[kind]||'');
