/** Group-only Archive and Trash view; no permanent deletion controls. */
export function openTeamGroupRecoveryDialog({doc, current, load, restore, status}) {
 const dialog=doc.createElement('dialog');
 dialog.className='mb-ah-dialog';
 dialog.setAttribute('aria-labelledby','team-group-recovery-heading');
 dialog.innerHTML='<button type="button" class="mb-ah-close" aria-label="Close group recovery">Close</button>'+
  '<h2 id="team-group-recovery-heading">Group recovery</h2>'+
  '<div class="mb-ah-tabs" aria-label="Group recovery views">'+
  '<button type="button" data-group-recovery-tab="archive">Archive</button>'+
  '<button type="button" data-group-recovery-tab="trash">Trash</button></div>'+
  '<p role="status" aria-live="polite"></p><ul aria-label="Recoverable groups"></ul>';
 const list=dialog.querySelector('ul'), message=dialog.querySelector('[role="status"]');
 const tabs=[...dialog.querySelectorAll('[data-group-recovery-tab]')];
 const opener=doc.activeElement;
 let tab='archive', generation=0, restoring=false;
 function close(){if(dialog.open)dialog.close();}
 function currentRequest(request){return request===generation&&dialog.open&&current();}
 function setStatus(text){message.textContent=text;}
 function render(rows,filter){
  list.replaceChildren();
  setStatus(rows.length?'':'No groups in this view.');
  for(const row of rows){
   const item=doc.createElement('li'), label=doc.createElement('span');
   label.textContent=row.title+' ('+row.item_count+(row.item_count===1?' item)':' items)');
   item.append(label);
   if(row.can_restore){
    const action=doc.createElement('button');
    action.type='button';
    action.textContent=status(row)==='receipt'?'Recheck restore':'Restore';
    action.disabled=status(row)==='uncertain';
    if(action.disabled)action.title='The last restore outcome is uncertain. Review the board before making changes.';
    action.addEventListener('click',async()=>{
     if(restoring||!dialog.open||!current())return;
     if(status(row)!=='receipt'&&!doc.defaultView.confirm('Restore this group to the board?'))return;
     const request=++generation;
     restoring=true;
     for(const button of [...tabs,...list.querySelectorAll('button')])button.disabled=true;
     setStatus('Verifying restoration…');
     try{
      const result=await restore(row,filter);
      if(currentRequest(request)){
       render(result.verifiedHistory,filter);
       setStatus('Group restored.');
      }
     }catch(error){
      if(currentRequest(request)){
       render(rows,filter);
       setStatus(error?.code==='GROUP_RESTORE_SYNC_PENDING'
        ?'Restore was accepted. Use Recheck restore to verify it without submitting again.'
        :'Could not verify the restore. Review the board and try a fresh history read.');
      }
     }finally{
      restoring=false;
      if(currentRequest(request))for(const button of tabs)button.disabled=false;
     }
    });
    item.append(' ',action);
   }
   list.append(item);
  }
 }
 async function show(next){
  if(restoring||!dialog.open||!current())return;
  tab=next;
  const request=++generation,now=new Date();
  const filter={tab,year:now.getFullYear(),month:now.getMonth()+1};
  for(const button of tabs)button.setAttribute('aria-pressed',String(button.dataset.groupRecoveryTab===tab));
  list.replaceChildren();
  setStatus('Loading…');
  try{const rows=await load(filter);if(currentRequest(request))render(rows,filter);}
  catch{if(currentRequest(request))setStatus('Could not load group history. Select the view to retry.');}
 }
 for(const button of tabs)button.addEventListener('click',()=>void show(button.dataset.groupRecoveryTab));
 dialog.querySelector('.mb-ah-close').addEventListener('click',close);
 dialog.addEventListener('close',()=>{
  generation++;
  dialog.remove();
  if(opener?.isConnected)opener.focus();
 },{once:true});
 doc.body.append(dialog);
 dialog.showModal();
 void show(tab);
 return {close,closeIfInactive:()=>{if(!current())close();}};
}
