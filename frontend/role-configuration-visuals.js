import {lucideMarkup} from './lucide-icons.js?v=cp-chatroom-01a-20261207';

const icons={
 roles:'user',users:'users',boards:'columns-3',proposals:'clipboard-list',
 refresh:'refresh-cw',shield:'shield-check',lock:'shield-check',history:'clock',
 workspace:'building-2',matrix:'sliders-horizontal',apps:'layout-dashboard',
 search:'search',plus:'plus'
};
export function roleConfigurationIcon(kind){
 const name=Object.hasOwn(icons,kind)?icons[kind]:icons.shield;
 return '<svg class="role-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" '+
  'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" '+
  'aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
}

// Keep filters local to the current signed snapshot. A section change or
// refresh replaces the controls and releases the previous event handlers.
let listeners;
export function stopRoleConfigurationMotion(){
 listeners?.abort();
 listeners=null;
}
export function mountRoleConfigurationMotion(root,view){
 stopRoleConfigurationMotion();
 if(view!=='role-configuration')return;
 const bar=root?.querySelector?.('.rc-controls');
 if(!bar)return;
 const input=bar.querySelector('input'),select=bar.querySelector('select');
 const reset=bar.querySelector('button'),output=bar.querySelector('output');
 const table=bar.nextElementSibling.querySelector('table');
 const rows=[...table.querySelectorAll('tr[data-searchable]')];
 const matrix=input.id==='filter-role-permission-modules';
 function filter(){
  const query=input.value.trim().toLowerCase();
  const group=select.value;
  let count=0;
  for(const row of rows){
   const match=(!group||matrix||row.dataset.group===group)&&row.dataset.searchable.includes(query);
   row.hidden=!match;
   if(match)count++;
  }
  reset.disabled=!input.value&&!group;
  output.textContent=count||!rows.length?count+' shown':'No matches';
 }
 function changeGroup(){
  if(matrix){
   for(const row of table.rows){
    for(const cell of row.cells){
     cell.hidden=cell.cellIndex>0&&select.selectedIndex>0&&cell.cellIndex!==select.selectedIndex;
    }
   }
   table.classList.toggle('rc-focused',select.selectedIndex>0);
  }
  filter();
 }
 listeners=new AbortController();
 const options={signal:listeners.signal};
 input.addEventListener('input',filter,options);
 select.addEventListener('change',changeGroup,options);
 reset.addEventListener('click',()=>{
  input.value='';
  select.selectedIndex=0;
  changeGroup();
  input.focus();
 },options);
}
