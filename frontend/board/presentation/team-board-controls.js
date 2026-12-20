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
    teamBoardIcon(glyph) + '</span><span>' + label + '</span>' + (kind==='filter'?teamBoardIcon('chevron-down'):'') + '</span>';
}

export function teamBoardNewItemLabel() {
  return '<span class="board-tool-summary-inner"><span class="board-tool-icon">' +
    teamBoardIcon('plus') + '</span><span>New item</span></span>';
}

export function teamBoardRowDetailIcon() {
  return teamBoardIcon('message-circle');
}

/** Existing signed item, group and import actions; no new write routes. */
export function teamBoardNewItemControl({disabled=false}={}) {
 return '<div class="board-toolbar-split board-toolbar-primary-split">'+
  '<button type="button" class="primary board-toolbar-primary-main" data-action="new-item"'+
  (disabled?' disabled title="Switch to Saved board groups to add items"':'')+'><span>New item</span></button>'+
  (disabled?'':'<details class="board-tool-menu board-new-menu"><summary class="board-toolbar-primary-caret" aria-label="New item options">'+
  teamBoardIcon('chevron-down')+'</summary><div class="board-tool-menu-panel">'+
  '<button type="button" data-action="new-group">'+teamBoardIcon('plus')+'<span>New group of items</span></button>'+
  '<button type="button" data-action="board-import">'+teamBoardIcon('upload')+'<span>Import items</span></button></div></details>')+'</div>';
}
