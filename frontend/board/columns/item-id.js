/** Rev114 logical Item ID type; number storage remains compatible with signed board readers. */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ITEM_ID_DEFAULT=Object.freeze({mode:'number',prefix:'',zeros:2,copy:'id'});
export const isItemId=col=>col?.data_type==='number'&&col?.system_key==null&&col?.config?.item_id_v1===true;
export const itemIdCandidate=col=>col?.data_type==='number'&&col?.system_key==null&&!isItemId(col)&&/^item id(?:\s*\(auto generated\))?$/i.test(String(col.name||'').trim());
export function normalizeItemIdSettings(input={}){
 const mode=input.mode,prefix=String(input.prefix??''),zeros=Number(input.zeros),copy=input.copy;
 if(!['number','custom'].includes(mode)||!['id','url'].includes(copy)||!Number.isInteger(zeros)||zeros<0||zeros>12||!/^[A-Za-z0-9$_+*()]{0,8}$/.test(prefix)||(mode==='custom'&&!prefix))throw Error('Enter a valid prefix (1–8 characters) and leading zeros (0–12).');
 return {mode,prefix,zeros,copy};
}
export function itemIdSettings(col){try{return normalizeItemIdSettings(col?.config?.item_id_settings);}catch{return {...ITEM_ID_DEFAULT};}}
export function formatItemId(value,settings=ITEM_ID_DEFAULT,ordinal=null){
 if(!Number.isSafeInteger(value)||value<1)return '';
 if(settings.mode!=='custom')return String(value);
 if(!Number.isSafeInteger(ordinal)||ordinal<1)return '';
 return settings.prefix+'-'+String(ordinal).padStart(settings.zeros+1,'0');
}
export function itemIdCell(detail,itemId,col){const row=(detail?.values||[]).find(v=>v.item_id===itemId&&v.column_id===col.id);return formatItemId(row?.value,itemIdSettings(col),row?.item_id_sequence);}
export function itemIdHref(boardId,itemId,base){const url=new URL(base);url.hash=`/boards/${boardId}/items?item=${encodeURIComponent(itemId)}`;return url.href;}
export async function saveItemId(api,detail,{action,columnId=null,name=null,settings=ITEM_ID_DEFAULT}={}){
 const cfg=normalizeItemIdSettings(settings);const board=detail.board;
 let result;try{result=await api.rpc('wm_board_item_id_configure',{p_board_id:board.id,p_expected_updated_at:board.updated_at,p_action:action,p_column_id:columnId,p_name:name,p_settings:cfg},{retryUnauthorized:false});}catch(err){if(err?.code==='PGRST202'||err?.status===404)throw Error('Item ID database migration is not active. Contact your administrator.');if(!Number.isInteger(Number(err?.status))||Number(err.status)>=500)throw Error('Item ID save outcome uncertain. Refresh and inspect the column before retrying.');throw err;}
 if(result?.board_id!==board.id||result?.action!==action||typeof result?.column_id!=='string'||(columnId&&result.column_id!==columnId)||typeof result.updated_at!=='string')throw Error('Item ID save outcome uncertain. Refresh and inspect the column before retrying.');
 return result;
}
const info='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 7v4m0-7v1"/></svg>';
export function renderItemIdSettings(name,settings=ITEM_ID_DEFAULT,{adopt=false}={}){
 return `<form class="mb114-id-form" data-aps-input-native data-aps-search-native><h3>${esc(name)} column settings</h3>${adopt?'<p class="mb114-adoption">Activate Item ID for this numeric column. Existing positive unique integer IDs will be preserved. Empty cells receive new IDs. Review before applying.</p>':''}<label>Choose how to display item ID</label><div class="mb114-modes" role="group" aria-label="Display mode"><button type="button" data-id-mode="number">ID number</button><button type="button" data-id-mode="custom">Custom key</button></div><p class="mb114-preview" data-id-preview></p><div data-id-custom hidden><label for="mb114-prefix">Prefix <span tabindex="0" class="mb114-info" data-id-tip="Prefix can be up to 8 characters including letters, numbers, and special characters: $_+*(). Please avoid including personal data as part of the prefix.">${info}</span></label><input id="mb114-prefix" name="prefix" maxlength="8" placeholder="For example: TSK" value="${esc(settings.prefix)}"><p class="mb114-preview" data-id-custom-preview></p><label for="mb114-zeros">Leading zeros <span tabindex="0" class="mb114-info" data-id-tip="Set leading zeros to define the minimum length of the ID. The ID expands automatically if the limit is exceeded.">${info}</span></label><input id="mb114-zeros" type="number" name="zeros" min="0" max="12" step="1" value="${settings.zeros}"></div><fieldset><legend>Choose what to copy when you click the cell?</legend><label data-id-tip="Preview: Item link"><input type="radio" name="copy" value="url"><span data-id-url-label>Item URL</span></label><label data-id-tip="Preview: 123456789"><input type="radio" name="copy" value="id"><span data-id-copy-label>ID number</span></label></fieldset><p role="alert" class="mb114-error" hidden></p><footer><button type="submit" class="mb114-apply">Apply setting</button></footer></form>`;
}
export function openItemIdSettings(doc,trigger,{name,settings=ITEM_ID_DEFAULT,adopt=false,authorized=()=>false,onSave,previewUrl=''}={}){
 if(!authorized()||!trigger?.isConnected)return null;
 doc.querySelector('.mb114-id-panel')?.mb114Close?.();const win=doc.defaultView,p=doc.createElement('section');p.className='mb114-id-panel';p.setAttribute('role','dialog');p.setAttribute('aria-label',name+' column settings');p.setAttribute('popover','manual');p.innerHTML=renderItemIdSettings(name,settings,{adopt});doc.body.append(p);try{p.showPopover();}catch{p.removeAttribute('popover');}
 const f=p.querySelector('form'),$=s=>f.querySelector(s),abort=new AbortController(),signal=abort.signal;let mode=settings.mode,busy=false,tip=null;
 const close=()=>{abort.abort();tip?.remove();p.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});};
 p.mb114Close=close;
 function place(){const a=trigger.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;p.style.left=Math.max(8,Math.min(a.right,win.innerWidth-w-8))+'px';p.style.top=Math.max(8,Math.min(a.top,win.innerHeight-h-8))+'px';}
 function draft(){return {mode,prefix:mode==='number'?'':f.elements.prefix.value,zeros:mode==='number'?2:f.elements.zeros.value===''?NaN:Number(f.elements.zeros.value),copy:f.elements.copy.value};}
 function update(){for(const b of f.querySelectorAll('[data-id-mode]'))b.setAttribute('aria-pressed',String(b.dataset.idMode===mode));$('[data-id-custom]').hidden=mode!=='custom';$('[data-id-preview]').hidden=mode==='custom';$('[data-id-preview]').textContent='Preview: 123456789';const s=draft(),preview={mode:'custom',prefix:s.prefix||'TSK',zeros:Number.isInteger(s.zeros)&&s.zeros>=0&&s.zeros<=12?s.zeros:2,copy:'id'};const key=formatItemId(123456789,preview,1);$('[data-id-custom-preview]').textContent='Preview: '+key+', '+formatItemId(123456790,preview,2);$('[data-id-url-label]').textContent=mode==='custom'?'Friendly URL':'Item URL';$('[data-id-copy-label]').textContent=mode==='custom'?'Custom key':'ID number';$('[data-id-url-label]').parentElement.dataset.idTip='Preview: '+(previewUrl||'Link to this item');$('[data-id-copy-label]').parentElement.dataset.idTip='Preview: '+(mode==='custom'?key:'123456789');try{normalizeItemIdSettings(s);$('.mb114-apply').disabled=busy;}catch{$('.mb114-apply').disabled=true;}place();}
 f.elements.copy.value=settings.copy;update();p.addEventListener('click',e=>{const b=e.target.closest('[data-id-mode]');if(b&&!busy){mode=b.dataset.idMode;update();}},{signal});f.addEventListener('input',update,{signal});
 f.addEventListener('submit',async e=>{e.preventDefault();if(busy||!authorized())return;busy=true;update();$('.mb114-error').hidden=true;try{await onSave(normalizeItemIdSettings(draft()));close();}catch(err){if(p.isConnected){$('.mb114-error').textContent=err?.message||'Unable to save Item ID settings.';$('.mb114-error').hidden=false;}}finally{busy=false;if(p.isConnected)update();}},{signal});
 function showTip(t){tip?.remove();tip=null;if(!t)return;tip=doc.createElement('div');tip.className='mb114-id-tooltip';tip.textContent=t.dataset.idTip;tip.setAttribute('role','tooltip');p.append(tip);const r=t.getBoundingClientRect(),b=p.getBoundingClientRect();tip.style.left=Math.max(0,Math.min(r.left-b.left,win.innerWidth-b.left-tip.offsetWidth-8))+'px';tip.style.top=Math.max(-b.top+8,r.top-b.top-tip.offsetHeight-7)+'px';}
 p.addEventListener('pointerover',e=>{const t=e.target.closest('[data-id-tip]');if(t&&!t.contains(e.relatedTarget))showTip(t);},{signal});p.addEventListener('pointerout',e=>{const t=e.target.closest('[data-id-tip]');if(t&&!t.contains(e.relatedTarget))showTip(null);},{signal});p.addEventListener('focusin',e=>showTip(e.target.closest('[data-id-tip]')),{signal});p.addEventListener('focusout',()=>showTip(null),{signal});
 doc.addEventListener('pointerdown',e=>{if(!busy&&!p.contains(e.target))close();},{capture:true,signal});doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!busy){e.preventDefault();e.stopPropagation();close();}},{capture:true,signal});win.addEventListener('resize',place,{signal});win.addEventListener('hashchange',close,{signal});p.querySelector('[data-id-mode]').focus({preventScroll:true});return p;
}

/** Bounded, exact-board ordinal projection, never infer from row ordering. */
export async function readItemIdOrdinals(api,boardId,items,columns){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const ids=[...new Set(items)],allowed=new Set(columns);
 if(!uuid.test(boardId)||ids.some(id=>!uuid.test(id))||[...allowed].some(id=>!uuid.test(id)))throw Error('Invalid Item ID scope.');
 const result=new Map();
 for(let i=0;i<Math.max(1,ids.length);i+=200){
  const batch=ids.slice(i,i+200),set=new Set(batch);
  const rows=await api.rpc('wm_board_item_id_read',{p_board_id:boardId,p_item_ids:batch},{freshRead:true});
  if(!Array.isArray(rows)||rows.length>batch.length*allowed.size)throw Error('Invalid Item ID response.');
  for(const row of rows){
   const key=row?.item_id+'|'+row?.column_id;
   if(!set.has(row?.item_id)||!allowed.has(row?.column_id)||!Number.isSafeInteger(row.ordinal)||row.ordinal<1||result.has(key))throw Error('Invalid Item ID ordinal.');
   result.set(key,row.ordinal);
  }
 }
 return result;
}
