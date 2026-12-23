/**
 * CP-CRM-DROPDOWN-02A — Board toolbar menus use the shared multi-instance
 * foreground lifecycle. No toolbar-specific exclusivity or outside listeners.
 */
import {installForegroundDetailsMenus} from '../../dropdown-experience.js?v=cp-crm-dropdown-02a2-20261205';

export const BOARD_TOOLBAR_POPOVER_SELECTOR=
 '.aps-board-shell .board-customize-toolbar > details:is(.board-tool-menu,.board-column-menu):not(.mb90-filter,.mb80-group-menu,.mb81-overflow,.mb77-hide):not(:has(.mb71-sort-panel)), '+
 '.aps-board-reference-design .board-customize-toolbar > .board-toolbar-primary-split > details.board-new-menu';

function toolbarMenus(root){
 return [...root.querySelectorAll(BOARD_TOOLBAR_POPOVER_SELECTOR)];
}

/** Explicit utility retained for callers that intentionally reset the toolbar. */
export function closeBoardToolbarPopovers(root,except=null){
 for(const menu of toolbarMenus(root))
  if(menu!==except&&menu.open)menu.open=false;
}

export function installBoardToolbarPopoverBehavior(root){
 if(!root?.querySelectorAll)return ()=>{};
 return installForegroundDetailsMenus(root,{
  selector:BOARD_TOOLBAR_POPOVER_SELECTOR
 });
}
