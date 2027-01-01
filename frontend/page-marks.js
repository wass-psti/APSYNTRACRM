/**
 * CP-PERF-THEME-01 — page state as plain classes on the outer containers.
 *
 * Do not write `:has()` on #app, .shell, .main, .main-content, .aps-board-shell,
 * .tt-native or a board table: with one such rule anywhere, the browser re-styles
 * the whole page after every tick box, menu or new input (350ms on a 200-row
 * board, over a second on a phone). Add a mark here and select on it instead.
 * `:has()` on small things (a cell, a field, a dialog) stays fine.
 */
const BOARD_APPS=['aps-time-tracker-shell','aps-fund-tracker-shell','aps-tradelink-shell','aps-fueltrack-shell'];
const mark=(node,name,on)=>{if(node&&node.classList.contains(name)!==Boolean(on))node.classList.toggle(name,Boolean(on));};
const attr=(node,name,value)=>{if(!node||(node.getAttribute(name)??'')===(value||''))return;if(value)node.setAttribute(name,value);else node.removeAttribute(name);};
const child=(node,selector)=>node?.querySelector(':scope > '+selector)||null;

/** Brings every mark up to date. Cheap: unchanged marks are not written. */
export function syncPageMarks(app=document.getElementById('app')){
 if(!app)return;
 const shell=app.matches('.shell')?app:child(app,'.shell'),main=child(shell,'.main')||app.querySelector('.main'),content=child(main,'.main-content'),sidebar=child(shell,'.aps-sidebar');
 const is=name=>main?.classList.contains(name)===true;
 mark(app,'on-boards',is('aps-boards-shell')||is('aps-board-shell')&&!BOARD_APPS.some(is));
 mark(app,'column-menu-open',is('aps-board-reference-design')&&app.querySelector('.board-header-context-menu')&&main.querySelector('.board-column-anchor-open'));
 mark(app,'teams-subdialog-open',app.getElementsByClassName('teams-subdialog-backdrop').length>0);
 mark(shell,'has-settings',is('aps-settings-shell'));
 mark(shell,'has-rail',child(shell,'.aps-monday-rail'));
 mark(shell,'has-sidebar-resize',child(shell,'.aps-sidebar-resize:not([hidden])'));
 // The app whose pages the sidebar currently lists; its own tab bar then hides.
 const open=sidebar&&!sidebar.classList.contains('aps-sidebar-searching')?
  sidebar.querySelector('[data-sidebar-app-group].is-current-app [aria-expanded="true"]')?.closest('[data-sidebar-app-group].is-current-app'):null;
 attr(shell,'data-open-app',open?.dataset.sidebarAppGroup);
 attr(shell,'data-open-app-listed',sidebar?.hasAttribute('data-apps-folded')?'':open?.dataset.sidebarAppGroup);
 mark(main,'mb-board-live',is('aps-board-shell')&&main.querySelector('.board-draggable-tabs'));
 mark(main,'hosts-fueltrans',child(content,'#fueltrans-native-host'));
 mark(main,'hosts-evaluation',main?.querySelector('#employee-evaluation-native-host .ee-app'));
 mark(content,'is-app-loading',content?.getElementsByClassName('apx-loader').length>0);
 const tt=main?.querySelector('.tt-native'),view=tt?.querySelector('.tt-application'),log=view?.dataset.ttView==='log'&&view.querySelector('[data-tt-log-reference]');
 mark(main,'tt-log-reference-open',is('aps-time-tracker-shell')&&tt?.querySelector('.tt-log[data-tt-log-reference]'));
 mark(tt,'tt-employees-open',view?.dataset.ttView==='employees');
 mark(view,'has-log-reference',log);
}

/** Keeps the marks current for changes made outside the main render, before they are painted. */
export function startPageMarks(app=document.getElementById('app')){
 if(!app||typeof MutationObserver==='undefined')return ()=>{};
 let watched=[];
 const outer=new MutationObserver(()=>update());
 const update=()=>{
  syncPageMarks(app);
  const now=[app.querySelector('.main'),app.querySelector('.aps-sidebar')].filter(Boolean);
  if(now.length===watched.length&&now.every((node,i)=>node===watched[i]))return;
  watched=now;outer.disconnect();for(const node of now)outer.observe(node,{attributes:true,attributeFilter:['class']});
 };
 const inner=new MutationObserver(records=>{
  // Edits inside a table body never change a page mark.
  if(records.some(({target})=>!target.closest?.('tbody')))update();
 });
 inner.observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded','hidden','data-tt-view','data-apps-folded']});
 update();
 return ()=>{inner.disconnect();outer.disconnect();};
}
