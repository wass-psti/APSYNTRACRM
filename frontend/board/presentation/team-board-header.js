/** The team title panel uses existing signed board metadata and no mutations. */
import {publicBoardDescription} from '../foundation/public-copy.js';
import {lucideMarkup} from '../../lucide-icons.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));

function chevron() {
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + lucideMarkup('chevron-down') + '</svg>';
}

export function renderTeamBoardHeader(board) {
  const title = escape(board.name || 'Untitled board');
  const description = escape(publicBoardDescription(board)) || 'No description';
  return '<div class="mb-title-info"><h1 class="mb-title-heading">' +
    '<button class="mb-title-trigger" type="button" popovertarget="team-board-info" ' +
    'aria-haspopup="dialog" aria-controls="team-board-info" aria-label="Board information: ' +
    title + '"><span>' + title + '</span>' + chevron() + '</button></h1>' +
    '<p>' + description + '</p>' +
    '<section id="team-board-info" class="mb-board-info" popover="auto" role="dialog" ' +
    'aria-labelledby="team-board-info-title"><div class="mb-info-top">' +
    '<h2 id="team-board-info-title" class="mb-info-title-static">' + title + '</h2>' +
    '<button type="button" popovertarget="team-board-info" popovertargetaction="hide" ' +
    'aria-label="Close board information">Close</button></div>' +
    '<p class="mb-info-description">' + description + '</p></section></div>';
}

/** The discussion surface is still a LOCAL PREVIEW: opening it composes and
 * renders drafts in the browser only. It does not publish, send or persist
 * anything, and the drawer states that inline. No live inbox is advertised.
 * The button is handled by installBoardHeaderQuickActions in
 * ../collaboration/people.js via data-aps-board-local="discussion".
 */
export function renderTeamBoardQuickActions(actorName,initials) {
 return '<div class="aps-board-quick-actions" role="group" aria-label="Board quick actions">'+
  '<button type="button" class="aps-board-quick-action" data-aps-board-local="discussion" data-aps-board-tip="Add to board discussion" aria-label="Add to board discussion">'+
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">'+lucideMarkup('message-circle')+'</svg>'+
  '<span class="aps-board-quick-dot" aria-hidden="true"></span></button>'+
  '<button type="button" class="aps-board-quick-action aps-board-activity-avatar" data-action="board-activity" data-aps-board-tip="View activity log" aria-label="View activity log for '+escape(actorName)+'">'+
  '<span class="aps-board-self-avatar r143e5-activity-initials" aria-hidden="true">'+escape(initials)+'</span></button></div>';
}
