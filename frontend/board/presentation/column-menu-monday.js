/** Revision 145: the column header menu laid out as monday.com's.
 *
 *   Settings            >   (customize, description, validation, width)
 *   Sort                >   ascending / descending (this view)
 *   ─────
 *   Duplicate column    >   Column only / Column and cell values
 *   Add column to the right >  column types
 *   Change column type  >   column types (only while the column is empty)
 *   ─────
 *   Rename
 *   Hide column
 *   Delete
 *
 * Every leaf is an ordinary [data-action] button, so the app's existing
 * dispatcher, permission checks and signed writes handle it. Flyouts are
 * manual top-layer popovers so the scrolling board cannot clip them.
 */
import {lucideMarkup} from '../../lucide-icons.js';
import {groupSubmenuPosition} from './group-menu.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const svg = (name, extra = '') => {
  const markup = name==='panel-left'?'<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M9 4v16"/>':name==='chevrons-down-up'?'<path d="m7 4 5 5 5-5m-10 16 5-5 5 5"/>':name==='chevrons-up-down'?'<path d="m7 10 5-5 5 5m-10 4 5 5 5-5"/>':name==='required-column'?'<rect x="3" y="3" width="14" height="18" rx="2"/><path d="M8 3v18m9-8v8m-4-6 8 4m-8 0 8-4"/>':name==='required-off'?'<rect x="3" y="3" width="14" height="18" rx="2"/><path d="M8 3v18m9-8v8m-4-6 8 4m-8 0 8-4M2 22 22 2"/>':lucideMarkup(name);
  return markup ? '<svg class="aps-action-icon mb145-menu-icon' + (extra ? ' ' + extra : '') +
    '" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + markup + '</svg>' : '';
};

export const COLUMN_TYPE_TILES = {
  status: ['#00c875', 'align-left'], dropdown: ['#00c875', 'circle-chevron-down'], text: ['#fdab3d', 'type'],
  date: ['#a25ddc', 'calendar'], people: ['#579bfc', 'user-round'], number: ['#fdab3d', 'hash'],
  timeline: ['#a25ddc', 'align-left'], checkbox: ['#fdab3d', 'square-check'], long_text: ['#fdab3d', 'file-text'],
  email: ['#579bfc', 'at-sign'], url: ['#e2445c', 'link'], phone: ['#579bfc', 'phone'], rating: ['#fdab3d', 'star'],
  percentage: ['#fdab3d', 'hash']
};

const tile = type => {
  const [paint, glyph] = COLUMN_TYPE_TILES[type] || ['#c4c4c4', 'columns-3'];
  const markup = lucideMarkup(glyph);
  return '<span class="mb144-type-tile mb145-type-tile aps-action-icon" data-mb140-paint="' + paint + '" aria-hidden="true">' +
    (markup ? '<svg class="mb144-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + markup + '</svg>' : '') +
    '</span>';
};

/**
 * @param {object} o
 * @param {string} o.key           column key (col:<id>, record, status, ...)
 * @param {string} o.name          column name, for labels
 * @param {string} [o.type]        current data type
 * @param {Array<{type:string,label:string}>} [o.types]  creatable types in picker order
 * @param {object} o.can           which entries are allowed
 * @param {Array<[string,string]>} [o.settings]  [action, label] rows for Settings
 * @param {number} [o.storedValues] stored cell count, for Change column type
 */
/** Revision 148 adds Filter, Collapse/Expand and Group by, in the reference order. */
export function renderColumnMenu({key, name, type = '', types = [], can = {}, settings = [], storedValues = 0, duplicateBlocked=false, duplicateTip='', statusConversion=null,ordinary=false}) {
  const k = esc(key);
  const leaf = (action, label, glyph, extra = '') =>
    '<button type="button" role="menuitem" data-action="' + action + '" data-key="' + k + '"' + extra + '>' +
    svg(glyph) + '<span>' + esc(label) + '</span></button>';
  const parent = (panel, label, glyph, enabled = true, tip = '') =>
    '<button type="button" role="menuitem" class="mb145-has-sub" data-mb145-sub="' + panel + '"' +
    (enabled ? ' aria-haspopup="menu" aria-expanded="false"' : ' disabled aria-disabled="true"') +
    (tip ? ' title="' + esc(tip) + '"' : '') + '>' + svg(glyph) + '<span>' + esc(label) + '</span>' +
    svg('chevron-right', 'mb145-menu-arrow') + '</button>';
  const typeOption = (action, entry, current = false, disabled = false, tip = '') =>
    '<button type="button" role="menuitem" class="mb145-sub-option" data-action="' + action + '" data-key="' + k +
    '" data-type="' + esc(entry.type) + '"' + (current ? ' aria-current="true"' : '') +
    (disabled ? ' disabled aria-disabled="true"' : '') + (tip ? ' title="' + esc(tip) + '"' : '') + '>' +
    tile(entry.type) + '<span>' + esc(entry.label) + '</span></button>';
  const panel = (id, title, body) =>
    '<section class="mb145-column-submenu" data-mb145-panel="' + id + '" role="menu" aria-label="' + esc(title) +
    '" hidden>' + body + '</section>';

  const changeBlocked = storedValues > 0&&!statusConversion;
  const changeTip = changeBlocked
    ? 'Clear this column\u2019s ' + storedValues + ' stored value' + (storedValues === 1 ? '' : 's') +
      ' to change its type'
    : '';

  const rows = [];
  if (settings.length) rows.push(parent('settings', 'Settings', 'settings'));
  if (can.filter) rows.push(leaf('board-column-filter', 'Filter', 'filter'));
  if (can.sort) rows.push(parent('sort', 'Sort', 'arrow-up-down'));
  if (can.collapse) rows.push(can.collapsed
    ? leaf('board-column-collapse', 'Expand', 'chevrons-up-down', ' data-collapse="expand"')
    : leaf('board-column-collapse', 'Collapse', 'chevrons-down-up', ' data-collapse="collapse"'));
  if (can.groupBy||ordinary) rows.push(leaf('board-column-group-by', 'Group by', 'panel-left',can.groupBy?'':' disabled aria-disabled="true"'));
  const middle = [];
  if (can.duplicate) middle.push(parent('duplicate', 'Duplicate column', 'copy'));
  if (can.addRight && types.length) middle.push(parent('add-right', 'Add column to the right', 'plus'));
  if (can.changeType && types.length) middle.push(parent('change-type', 'Change column type', 'repeat', true));
  if (rows.length && middle.length) rows.push('<hr>');
  rows.push(...middle);
  const tail = [];
  if (can.rename) tail.push(leaf('board-column-rename', 'Rename', 'pencil'));
  if (can.hide) tail.push(leaf('board-column-hide', 'Hide column', 'eye-off'));
  if (can.delete) tail.push(leaf('board-column-delete-custom', 'Delete', 'trash-2', ' class="mb145-danger"'));
  if ((rows.length) && tail.length) rows.push('<hr>');
  rows.push(...tail);

  const panels = [];
  if (settings.length) {
    panels.push(panel('settings', 'Settings for ' + name, settings.map(([action, label, glyph, disabled=false, tip='']) =>
      action==='divider'?'<hr>':action==='column-status-notifications'&&ordinary&&!disabled?
       parent('notifications',label,glyph):
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="' + action + '" data-key="' + k +
      '"'+(disabled?' disabled aria-disabled="true"':'')+(tip&&disabled?' title="'+esc(tip)+'"':'')+'>'+svg(glyph||'settings')+'<span>' + esc(label) + '</span></button>').join('')));
    if(ordinary&&settings.some(r=>r[0]==='column-status-notifications'&&!r[3])){
      const providers=[['gmail','Send an email via Gmail','mail'],['outlook','Send an email via Outlook','mail'],['slack','Notify a Slack channel','messages-square'],['teams','Notify a Teams channel','users'],['catalog','Explore all integrations','puzzle']];
      panels.push(panel('notifications','When a status changes','<p class="mb145-sub-title">When a status changes:</p>'+providers.map(([provider,label,glyph],i)=>(i===4?'<hr>':'')+leaf('column-status-notifications',label,glyph,' data-provider="'+provider+'"')).join('')));
    }
  }
  if (can.sort) {
    panels.push(panel('sort', 'Sort by ' + name,
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-sort" ' +
        'data-key="' + k + '" data-direction="asc"><span>Sort ascending</span></button>' +
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-sort" ' +
        'data-key="' + k + '" data-direction="desc"><span>Sort descending</span></button>'));
  }
  if (can.duplicate) {
    panels.push(panel('duplicate', 'Duplicate ' + name,
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-duplicate" ' +
        'data-key="' + k + '" data-mode="column"'+(duplicateBlocked?' disabled aria-disabled="true" title="'+esc(duplicateTip)+'"':'')+'><span>Column only</span></button>' +
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-duplicate" ' +
        'data-key="' + k + '" data-mode="values"'+(duplicateBlocked?' disabled aria-disabled="true" title="'+esc(duplicateTip)+'"':'')+'><span>Column and cell values</span></button>'));
  }
  if (can.addRight && types.length) {
    panels.push(panel('add-right', 'Add a column to the right of ' + name,
      types.map(entry => typeOption('board-column-add-right-type', entry)).join('')));
  }
  if (can.changeType && types.length) {
    panels.push(panel('change-type', 'Change ' + name + ' column type',
      '<p class="mb145-sub-title">Change ' + esc(name) + ' column to</p>' +
      (changeBlocked ? '<p class="mb145-sub-note">' + esc(changeTip) + '.</p>' : '') +
      types.filter(entry=>!statusConversion||statusConversion.includes(entry.type)).map(entry => typeOption('board-column-change-type', entry, entry.type === type,
        changeBlocked || entry.type === type, entry.type === type ? 'Current type' : changeTip)).join('')));
  }
  return rows.join('') + panels.join('');
}

/** Shows a flyout next to its parent row on hover, click or ArrowRight. */
export function installColumnSubmenus(menu) {
  const doc = menu.ownerDocument;
  const win = doc.defaultView;
  const abort = new AbortController();
  const signal = abort.signal;
  const panels = [...menu.querySelectorAll('[data-mb145-panel]')];
  let chain=[];
  const hideFrom = depth => {
    for(const {panel,button} of chain.splice(depth)){
      try { if(panel.matches(':popover-open'))panel.hidePopover(); }catch{}
      panel.hidden=true;panel.removeAttribute('popover');button.setAttribute('aria-expanded','false');
    }
  };
  const hide=()=>hideFrom(0);
  const hostDepth=button=>{const host=button.closest('[data-mb145-panel]');return host?chain.findIndex(x=>x.panel===host)+1:0;};
  const place=()=>{
    for(const {panel,button} of chain){
      const host=button.closest('[data-mb145-panel]')||menu;
      const pos=groupSubmenuPosition(host.getBoundingClientRect(),button.getBoundingClientRect(),{width:panel.offsetWidth,height:panel.offsetHeight},{width:win.innerWidth,height:win.innerHeight});
      panel.style.setProperty('left',pos.left+'px');panel.style.setProperty('top',pos.top+'px');
    }
  };
  const show=(key,button,{focus=false}={})=>{
    const panel=panels.find(x=>x.dataset.mb145Panel===key);
    if(!panel||!button||button.disabled)return;
    const depth=hostDepth(button);
    if(chain[depth]?.panel===panel){if(focus)panel.querySelector('button:not(:disabled)')?.focus({preventScroll:true});return;}
    hideFrom(depth);chain.push({panel,button});panel.hidden=false;panel.setAttribute('popover','manual');
    try{panel.showPopover();}catch{hideFrom(depth);return;}
    button.setAttribute('aria-expanded','true');place();
    if(focus)panel.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  };
  menu.addEventListener('pointerover',event=>{
    const button=event.target.closest('button');if(!button||button.contains(event.relatedTarget))return;
    if(button.dataset.mb145Sub)show(button.dataset.mb145Sub,button);else hideFrom(hostDepth(button));
  },{signal});
  menu.addEventListener('click',event=>{
    const button=event.target.closest('[data-mb145-sub]');if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();show(button.dataset.mb145Sub,button,{focus:event.detail===0});
  },{capture:true,signal});
  menu.addEventListener('keydown',event=>{
    const parent=event.target.closest('[data-mb145-sub]');
    if(parent&&['ArrowRight','Enter',' '].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();show(parent.dataset.mb145Sub,parent,{focus:true});return;}
    const panel=event.target.closest('[data-mb145-panel]');if(!panel)return;
    const depth=chain.findIndex(x=>x.panel===panel);
    if(['ArrowLeft','Escape'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();const button=chain[depth]?.button;hideFrom(depth);button?.focus();return;}
    if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();const opts=[...panel.querySelectorAll('button:not(:disabled)')];let i=opts.indexOf(doc.activeElement);opts[(i+(event.key==='ArrowDown'?1:-1)+opts.length)%opts.length]?.focus();}
  },{capture:true,signal});
  doc.addEventListener('scroll', place, {capture: true, signal});
  win.addEventListener('resize', place, {signal});
  return () => {
    hide();
    abort.abort();
  };
}
