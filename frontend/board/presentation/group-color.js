/** Revision 142: validated stored accent, with a draft in the inline editor. */
export const GROUP_COLORS=Object.freeze([
 ['#037f4c','Grass green'],['#00c875','Green Shadow'],['#9cd326','Bright green'],['#cab641','Saladish'],['#ffcb00','Egg yolk'],
 ['#784bd1','Dark purple'],['#a25ddc','Purple'],['#0086c0','Blue'],['#66ccff','Light blue'],['#bb3354','Berry'],
 ['#e2445c','Red'],['#ff007f','Lipstick'],['#ff5ac4','Bubblegum'],['#ff642e','Orange'],['#fdab3d','Working orange'],
 ['#805344','Brown'],['#c4c4c4','Light gray'],['#757575','Gray']
].map(Object.freeze));
export const isGroupColor=color=>GROUP_COLORS.some(([hex])=>hex===color);
export function normalizeGroupAccent(color){return typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?color.toLowerCase():null;}
export function groupColorAttribute(color){const hex=normalizeGroupAccent(color);return hex?` data-mb125-color="${hex}"`:'';}
// CSSOM individual property writes, not a style attribute in HTML (CSP forbids those).
export function applyGroupAccent(element,color){const hex=normalizeGroupAccent(color);if(!element||!hex)return; element.style.setProperty('--mb-group-current',hex,'important');element.style.setProperty('--mb123-tone',hex,'important');}
export function applyStoredGroupAccents(root){for(const element of root.querySelectorAll('[data-mb125-color]'))applyGroupAccent(element,element.dataset.mb125Color);}
export function renderGroupColorPicker(color,busy=false){
 return '<span class="mb125-group-color-wrap"><button type="button" class="mb124-group-color mb125-color-trigger" data-mb125-trigger aria-label="Change group color" aria-expanded="false"'+(busy?' disabled':'')+'></button><span class="mb125-group-palette" role="group" aria-label="Group colors" hidden>'+GROUP_COLORS.map(([hex,name])=>`<button type="button" data-mb125-pick="${hex}" aria-label="${name}" aria-pressed="${color===hex}" data-aps-board-tip="${name}" data-aps-board-tip-side="top"></button>`).join('')+'</span></span>';
}
/** Keep popup and focus inside the rename form; do not submit or discard its draft. */
export function installGroupColorPicker(root,{canChoose,onChoose}){
 const doc=root.ownerDocument;
 const close=(wrap,focus=false)=>{if(!wrap)return;const trigger=wrap.querySelector('[data-mb125-trigger]'),panel=wrap.querySelector('.mb125-group-palette');if(focus)trigger?.focus({preventScroll:true});panel.hidden=true;trigger.setAttribute('aria-expanded','false');};
 const openWrap=()=>root.querySelector('.mb125-group-color-wrap:has([aria-expanded="true"])');
 const click=event=>{const target=event.target.closest?.('[data-mb125-trigger],[data-mb125-pick]');if(!target||!root.contains(target))return;const wrap=target.closest('.mb125-group-color-wrap'),form=wrap.closest('[data-mb124-inline-rename]');event.preventDefault();event.stopPropagation();if(!form||!canChoose(form))return;
  const trigger=wrap.querySelector('[data-mb125-trigger]'),panel=wrap.querySelector('.mb125-group-palette');
  if(target===trigger){if(!panel.hidden){close(wrap);return;}close(openWrap());panel.hidden=false;trigger.setAttribute('aria-expanded','true');const box=trigger.getBoundingClientRect(),view=doc.defaultView;panel.classList.toggle('mb125-palette-up',box.bottom+panel.offsetHeight+8>view.innerHeight&&box.top>=panel.offsetHeight+8);panel.classList.toggle('mb125-palette-right',box.left+panel.offsetWidth>view.innerWidth-8);return;}
  const hex=target.dataset.mb125Pick;if(!isGroupColor(hex))return;onChoose(form,hex);for(const b of panel.querySelectorAll('[data-mb125-pick]'))b.setAttribute('aria-pressed',String(b.dataset.mb125Pick===hex));form.elements.namedItem('title')?.focus({preventScroll:true});close(wrap);
 };
 const outside=event=>{const wrap=openWrap();if(wrap&&!wrap.contains(event.target))close(wrap);};
 const key=event=>{const wrap=openWrap();if(!wrap||event.key!=='Escape')return;event.preventDefault();event.stopImmediatePropagation();close(wrap,true);};
 root.addEventListener('click',click,true);doc.addEventListener('pointerdown',outside,true);root.addEventListener('keydown',key,true);
 return ()=>{root.removeEventListener('click',click,true);doc.removeEventListener('pointerdown',outside,true);root.removeEventListener('keydown',key,true);};
}
