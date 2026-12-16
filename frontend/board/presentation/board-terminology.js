const TERMS_LEFT=['Items','Employees','Leads','Creatives','Tasks'];
const TERMS_RIGHT=['Budgets','Campaigns','Projects','Clients'];
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]));
const svgClose=`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
const ALL_PRESETS=[...TERMS_LEFT,...TERMS_RIGHT];
const hosts=new WeakMap();
export function configureBoardTerminology(doc,host){if(host)hosts.set(doc,host);else hosts.delete(doc);}
export function closeInvalidBoardTerminology(doc){const root=doc.querySelector('.mb-board-term');if(root&&root.termAuthorized&&!root.termAuthorized())root.remove();}
function stateForTerm(term){
 const match=ALL_PRESETS.find(x=>x===term);
 return match?{mode:'preset',selected:match,custom:''}:{mode:'custom',selected:'',custom:String(term||'').trim()};
}
function radio(label,selected){
 return `<label class="mb-board-term-choice"><input type="radio" name="mb-board-term-choice" value="${esc(label)}" ${selected?'checked':''}><span class="mb-board-term-choice__control" aria-hidden="true"></span><span class="mb-board-term-choice__label">${esc(label)}</span></label>`;
}
function renderDialog(term){
 const state=stateForTerm(term);
 return `<div class="mb-board-term" data-current-term="${esc(term)}"><div class="mb-board-term__backdrop" data-mb-board-term-close></div><section class="mb-board-term__dialog" role="dialog" aria-modal="true" aria-labelledby="mb-board-term-title"><button type="button" class="mb-board-term__close" aria-label="Close" data-mb-board-term-close>${svgClose}</button><h2 id="mb-board-term-title">Change item terminology</h2><p class="mb-board-term__subtitle">Choose another word instead of \"item\" that's relevant to your work.</p><div class="mb-board-term__grid"><div class="mb-board-term__col">${TERMS_LEFT.map(x=>radio(x,state.mode==='preset'&&state.selected===x)).join('')}</div><div class="mb-board-term__col">${TERMS_RIGHT.map(x=>radio(x,state.mode==='preset'&&state.selected===x)).join('')}<label class="mb-board-term-choice mb-board-term-choice--custom"><input type="radio" name="mb-board-term-choice" value="__custom__" ${state.mode==='custom'?'checked':''}><span class="mb-board-term-choice__control" aria-hidden="true"></span><input type="text" class="mb-board-term__input" aria-label="Custom item terminology" value="${esc(state.custom||'Activities')}" maxlength="80" spellcheck="false"></label></div></div><p class="mb-board-term__error" role="alert" hidden></p><footer class="mb-board-term__footer"><button type="button" class="mb-board-term__cancel" data-mb-board-term-close>Cancel</button><button type="button" class="mb-board-term__apply" data-mb-board-term-apply disabled>Change</button></footer></section></div>`;
}
function selectedTerm(root){
 const checked=root.querySelector('input[name="mb-board-term-choice"]:checked');
 if(!checked)return '';
 if(checked.value==='__custom__')return root.querySelector('.mb-board-term__input')?.value?.trim()||'';
 return checked.value;
}
function sync(root){
 const current=root.dataset.currentTerm||'Items';
 const term=selectedTerm(root);
 const custom=root.querySelector('input[value="__custom__"]');
 const text=root.querySelector('.mb-board-term__input');
 if(custom?.checked&&text)text.removeAttribute('readonly');
 const apply=root.querySelector('[data-mb-board-term-apply]');
 if(apply)apply.disabled=!term||term===current;
}
export function openBoardTerminology(doc=globalThis.document){
 const host=hosts.get(doc);
 if(!doc?.body||!host?.authorized()||typeof host.save!=='function')return null;
 doc.querySelector('.mb-board-term')?.remove();
 const modal=doc.createElement('div');modal.innerHTML=renderDialog(host.value);const root=modal.firstElementChild;
 root.termAuthorized=host.authorized;doc.body.append(root);sync(root);
 const input=root.querySelector('.mb-board-term__input'),apply=root.querySelector('[data-mb-board-term-apply]');
 let busy=false;
 const close=()=>{if(!busy){root.remove();doc.querySelector('.mb-board-options-trigger')?.focus();}};
 const submit=async()=>{
  if(busy||apply.disabled||!host.authorized())return;
  const term=selectedTerm(root);if(!term||term.length>80)return;
  busy=true;const controls=[...root.querySelectorAll('button,input')];for(const c of controls)c.disabled=true;
  const error=root.querySelector('.mb-board-term__error');error.hidden=true;
  try{await host.save(term);if(root.isConnected)root.remove();}
  catch{if(root.isConnected){error.textContent='The change could not be verified. Reopen this dialog after refreshing the board.';error.hidden=false;}}
  finally{busy=false;if(root.isConnected){for(const c of controls)c.disabled=false;sync(root);}}
 };
 root.addEventListener('click',event=>{if(event.target.closest('[data-mb-board-term-close]'))close();else if(event.target.closest('[data-mb-board-term-apply]'))void submit();});
 root.addEventListener('change',event=>{if(event.target.matches('input[name="mb-board-term-choice"]'))sync(root);});
 input?.addEventListener('focus',()=>{const radio=root.querySelector('input[value="__custom__"]');if(radio&&!radio.checked){radio.checked=true;sync(root);}});
 input?.addEventListener('input',()=>{const radio=root.querySelector('input[value="__custom__"]');if(radio&&!radio.checked)radio.checked=true;sync(root);});
 root.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();close();}if(event.key==='Enter'&&event.target===input){event.preventDefault();void submit();}});
 // Keep the initial state unmodified; keyboard focus goes to close, not custom input.
 root.querySelector('.mb-board-term__close')?.focus();return root;
}
