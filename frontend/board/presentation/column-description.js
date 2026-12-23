/** Revision 117 — compact, signed column-description editor. */
export const DESCRIPTION_LIMIT=500;
export function normalizeColumnDescription(value){
 const text=String(value??'').trim();
 if(Array.from(text).length>DESCRIPTION_LIMIT)throw Error('Column description must be 500 characters or fewer.');
 return text;
}
export async function columnDescriptionRequest(api,detail,columnId,action='read',description=null){
 const board=detail?.board;
 if(!board?.id||!board.updated_at||!columnId||!['read','save'].includes(action))throw Error('Invalid column description context.');
 const text=action==='save'?normalizeColumnDescription(description):null;
 let result;
 try{result=await api.rpc('wm_board_column_description',{p_board_id:board.id,p_column_id:columnId,p_expected_updated_at:board.updated_at,p_action:action,p_description:text},{retryUnauthorized:false});}
 catch(err){if(err?.code==='PGRST202'||err?.status===404)throw Error('Column description database support is not installed. Contact your administrator.');if(action==='save'&&(!Number.isInteger(Number(err?.status))||Number(err.status)>=500))throw Error('Save outcome is uncertain. Close and refresh before retrying.');throw err;}
 if(result?.board_id!==board.id||result?.column_id!==columnId||result?.action!==action||typeof result.description!=='string'||typeof result.updated_at!=='string'||(action==='save'&&result.description!==text))throw Error(action==='save'?'Save outcome is uncertain. Close and refresh before retrying.':'Unable to verify column description.');
 return result;
}
export function renderColumnDescription(){return `<form class="mb117-description-form" data-aps-input-native><textarea rows="1" maxlength="500" aria-label="Column description" placeholder="Briefly describe this column"></textarea><p class="mb117-description-error" role="status" aria-live="polite" hidden></p><footer><button type="button" data-desc-cancel>Cancel</button><button type="submit" data-desc-save disabled>Save</button></footer></form>`;}
export function closeColumnDescription(doc){doc.querySelector('.mb117-description')?.mb117Close?.(false);}
export function openColumnDescription(doc,trigger,{authorized=()=>false,onRead,onSave}={}){
 if(!authorized()||!trigger?.isConnected)return null;
 closeColumnDescription(doc);
 const win=doc.defaultView,p=doc.createElement('section'),abort=new AbortController(),signal=abort.signal;
 p.className='mb117-description';p.setAttribute('role','dialog');p.tabIndex=-1;p.setAttribute('aria-label','Column description');p.setAttribute('popover','manual');p.innerHTML=renderColumnDescription();doc.body.append(p);try{p.showPopover();}catch{p.removeAttribute('popover');}
 const form=p.querySelector('form'),field=form.querySelector('textarea'),save=form.querySelector('[data-desc-save]'),cancel=form.querySelector('[data-desc-cancel]'),message=form.querySelector('[role=status]');
 let loaded=false,busy=false,uncertain=false,edited=false;
 function close(focus=true){abort.abort();p.remove();if(focus&&trigger.isConnected)trigger.focus({preventScroll:true});}p.mb117Close=close;p.mb119Authorized=authorized;
 function place(){if(!trigger.isConnected){close(false);return;}const r=trigger.getBoundingClientRect();p.style.left=Math.max(8,Math.min(r.right,win.innerWidth-p.offsetWidth-8))+'px';p.style.top=Math.max(8,Math.min(r.top-3,win.innerHeight-p.offsetHeight-8))+'px';}
 function status(text=''){message.textContent=text;message.hidden=!text;place();}
 function update(){field.disabled=busy;cancel.disabled=busy;save.disabled=!loaded||busy||uncertain||!authorized();}
 form.addEventListener('input',()=>{edited=true;if(loaded&&!uncertain)status();update();},{signal});cancel.addEventListener('click',()=>close(),{signal});
 form.addEventListener('submit',async e=>{e.preventDefault();if(save.disabled||busy||!authorized())return;busy=true;update();status();try{await onSave(normalizeColumnDescription(field.value));if(p.isConnected)close();}catch(err){if(p.isConnected){uncertain=/outcome is uncertain/i.test(err?.message||'');status(err?.message||'Unable to save column description.');}}finally{busy=false;if(p.isConnected)update();}},{signal});
 doc.addEventListener('pointerdown',e=>{if(!busy&&!p.contains(e.target))close(false);},{capture:true,signal});doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!busy){e.preventDefault();e.stopPropagation();close();}},{capture:true,signal});win.addEventListener('resize',place,{signal});win.addEventListener('hashchange',()=>close(false),{signal});
 place();status('Loading description…');field.focus({preventScroll:true});
 Promise.resolve().then(onRead).then(result=>{if(!p.isConnected)return;if(typeof result?.description!=='string')throw Error('Unable to verify column description.');if(!authorized()||!trigger.isConnected){close(false);return;}const original=normalizeColumnDescription(result.description);if(!edited)field.value=original;loaded=true;status();update();}).catch(err=>{if(p.isConnected){if(!authorized()){close(false);return;}status((err?.message||'Unable to load column description.')+' You can type a draft, but saving requires a verified read. Close and reopen to retry.');update();}});
 return p;
}

/** Read-only batch projection for visible ordinary-board headers. No local persistence. */
export async function readColumnDescriptions(api,detail){
 const board=detail?.board;
 const allowed=new Set((detail?.columns||[]).filter(c=>c?.id&&c.visible!==false&&!c.system_key&&!c.required).map(c=>c.id));
 if(!board?.id||!board.updated_at||!allowed.size)return {};
 const result=await api.rpc('wm_board_column_descriptions_read',{p_board_id:board.id,p_expected_updated_at:board.updated_at});
 if(result?.board_id!==board.id||!Array.isArray(result.descriptions)||result.descriptions.length>allowed.size)throw Error('Invalid column descriptions response.');
 const entries=[],seen=new Set();
 for(const row of result.descriptions){
  if(!allowed.has(row?.column_id)||seen.has(row.column_id)||typeof row.description!=='string'||!row.description.trim()||Array.from(row.description).length>DESCRIPTION_LIMIT)throw Error('Invalid column description entry.');
  seen.add(row.column_id);entries.push([row.column_id,row.description]);
 }
 return Object.fromEntries(entries);
}
const escapeDescription=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderColumnDescriptionIndicator(description){
 if(typeof description!=='string'||!description.trim()||Array.from(description).length>DESCRIPTION_LIMIT)return '';
 const text=escapeDescription(description);
 return '<button type="button" class="mb118-column-info" draggable="false" aria-label="Show column information: '+text+'" data-aps-board-tip="'+text+'" data-aps-board-tip-side="top"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.8"/><path d="M8 7.2v3.5"/><circle cx="8" cy="4.8" r=".65" fill="currentColor" stroke="none"/></svg></button>';
}
