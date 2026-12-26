import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Signed R142 update surface for an ordinary board's existing item drawer.
 * A write is never retried after an uncertain receipt. Reopening is a new read.
 */
import {loadRevision142Updates,postRevision142Update} from './revision142-updates.js';

export async function mountTeamItemUpdates(host,{api,boardId,itemId,userId,current,canEdit}){
 const doc=host.ownerDocument;
 const active=()=>host.isConnected&&current();
 if(!active())return;
 const section=doc.createElement('section');
 section.className='board-item-notes board-collaboration';
 const heading=doc.createElement('h3');heading.textContent='Item updates';
 const feedback=doc.createElement('p');feedback.setAttribute('role','status');feedback.textContent='Loading signed updates…';
 const rows=doc.createElement('ul');
 section.append(heading,feedback,rows);host.append(section);
 let snapshot;
 try{snapshot=await loadRevision142Updates(api,boardId,itemId);}
 catch{if(active())feedback.textContent='Signed updates could not be loaded.';return;}
 if(!active())return;
 if(snapshot.status!=='VERIFIED_READ'){feedback.textContent='Signed updates are not available for this board.';return;}
 const renderRows=()=>{
  rows.replaceChildren();
  for(const row of snapshot.updates){
   const li=doc.createElement('li'),body=doc.createElement('p'),time=doc.createElement('small');
   body.textContent=row.body;
   time.textContent=new Date(row.createdAt).toLocaleString('en-PH');
   li.append(body,time);rows.append(li);
  }
 };
 feedback.textContent=snapshot.hasMore?'Showing latest 50 updates.':snapshot.updates.length?'':'No updates yet.';
 renderRows();
 if(!snapshot.canPost||!canEdit())return;
 const form=doc.createElement('form');
 const label=doc.createElement('label');label.textContent='Write an update';
 const field=doc.createElement('textarea');field.name='body';field.required=true;field.maxLength=BOARD_UPDATE_TEXT_LIMIT*2;
 label.append(field);
 const post=doc.createElement('button');post.type='submit';post.className='primary';post.textContent='Post update';post.disabled=true;
 form.append(label,post);section.append(form);
 let busy=false,uncertain=false;
 const sync=()=>{post.disabled=busy||uncertain||!active()||!canEdit()||(!field.value.trim()||Array.from(field.value.trim()).length>BOARD_UPDATE_TEXT_LIMIT);field.readOnly=busy||uncertain;};
 field.addEventListener('input',sync);
 form.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();
  if(busy||uncertain||!active()||!canEdit()||(!field.value.trim()||Array.from(field.value.trim()).length>BOARD_UPDATE_TEXT_LIMIT))return;
  busy=true;sync();
  try{
   if(await api.allowed(boardId,'edit')!==true||!active()||!canEdit()){if(active())feedback.textContent='Board edit access is no longer available.';return;}
   const receipt=await postRevision142Update(api,boardId,itemId,field.value);
   if(!active())return;
   if(receipt.authorId!==userId)throw Error('Unexpected update author');
   snapshot={...snapshot,updates:[receipt,...snapshot.updates.filter(row=>row.id!==receipt.id)].slice(0,50)};
   field.value='';renderRows();feedback.textContent='Update posted.';
  }catch{if(active()){uncertain=true;feedback.textContent='Update not confirmed. Reopen this item and review the signed updates before trying again.';}}
  finally{busy=false;if(active())sync();}
 });
}
