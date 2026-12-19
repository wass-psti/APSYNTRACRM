import {lucideMarkup} from '../../lucide-icons.js';

const fields = Object.freeze({
  person: ['users', 'Person'],
  filter: ['filter', 'Filter'],
  sort: ['list', 'Sort'],
  group: ['columns-3', 'Group by']
});

function icon(name) {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + lucideMarkup(name) + '</svg>';
}

/** Render the team's toolbar slots without changing the attached filters. */
export function teamBoardToolbarLabel(kind) {
  if (!Object.hasOwn(fields, kind)) return '';
  const [glyph, label] = fields[kind];
  return '<span class="board-tool-summary-inner"><span class="board-tool-icon">' +
    icon(glyph) + '</span><span>' + label + '</span></span>';
}

export function teamBoardNewItemLabel() {
  return '<span class="board-tool-summary-inner"><span class="board-tool-icon">' +
    icon('plus') + '</span><span>New item</span></span>';
}

export function teamBoardRowDetailIcon() {
  return icon('columns-3');
}
