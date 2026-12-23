const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const icons={
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 down:'<path d="m7 10 5 5 5-5"/>',
 remove:'<path d="m7 7 10 10M17 7 7 17"/>',
 info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 10v5m0-8h.01"/>',
 text:'<text x="5.5" y="16" font-size="11.5" font-family="Arial, Helvetica, sans-serif" font-weight="600" fill="currentColor" stroke="none">Tt</text>',
 subitems:'<path d="M5 6.5h4v4H5zM8 8.5h8M8 12.5h11M5 14.5h4v4H5zM8 16.5h8"/>',
 clock:'<circle cx="12" cy="12" r="7"/><path d="M12 8v4l2.5 2.5"/>',
 formula:'<text x="6.2" y="16.2" font-size="13.5" font-family="Georgia, Times New Roman, serif" font-style="italic" fill="currentColor" stroke="none">fx</text>'
};
const icon=(name,size=16)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const tooltipText='Choose any column to scan for duplicates. We recommend choosing a column with a unique value such as Email, Phone Number, etc.';
const unsupportedText='Column type is not supported at the moment';
// Revision 66: use the supplied reference crop without redrawing or resampling it.
const mergeArtUrl=new URL('./duplicates-merge-reference.webp',import.meta.url).href;
const sampleArt=`<img class="mb-dup-art" src="${esc(mergeArtUrl)}" width="699" height="107" alt="" aria-hidden="true" draggable="false">`;
const options=[
 {value:'name',label:'Name',glyph:'text',supported:true},
 {value:'subitems',label:'Subitems',glyph:'subitems',supported:false},
 {value:'start',label:'Start',glyph:'clock',supported:false},
 {value:'end',label:'End',glyph:'clock',supported:false},
 {value:'working-hours',label:'Working hours',glyph:'formula',supported:false},
];
function render(){
 return `<div class="mb-dup-root"><div class="mb-dup-backdrop" data-dup-close></div><section class="mb-dup-panel" role="dialog" aria-modal="true" aria-labelledby="mb-dup-title"><button type="button" class="mb-dup-close" aria-label="Close" data-dup-close>${icon('close',22)}</button><h2 id="mb-dup-title">Find and merge duplicate items</h2><p class="mb-dup-subtitle">Choose a column to scan for duplicates, then choose which items to merge. You'll still be able to find your old items in your archive.</p><div class="mb-dup-row"><label class="mb-dup-label" for="mb-dup-select-button">Search for duplicates in</label><div class="mb-dup-select-wrap"><button id="mb-dup-select-button" type="button" class="mb-dup-select" aria-haspopup="listbox" aria-expanded="false" data-has-value="false"><span class="mb-dup-select-label">Column name</span><span class="mb-dup-select-actions"><i class="mb-dup-select-chevron">${icon('down',14)}</i></span></button><button type="button" class="mb-dup-select-clear" data-dup-clear aria-label="Clear selected column" hidden>${icon('remove',14)}</button><div class="mb-dup-menu" role="listbox" aria-label="Column name" hidden>${options.map(o=>`<button type="button" role="option" class="mb-dup-option${o.supported?'':' is-disabled'}" data-dup-option="${o.value}" aria-disabled="${o.supported?'false':'true'}" aria-selected="false">${icon(o.glyph,16)}<span>${esc(o.label)}</span></button>`).join('')}</div></div><button type="button" class="mb-dup-info" aria-label="About duplicate search" data-dup-tip="${esc(tooltipText)}">${icon('info',18)}</button></div><div class="mb-dup-art-wrap">${sampleArt}</div><div class="mb-dup-footer"><button type="button" class="mb-dup-search" disabled>Search</button></div><div class="mb-dup-tooltip" role="tooltip" hidden></div></section></div>`;
}
export function openBoardManageDuplicates(doc=globalThis.document){
 if(!doc?.body)return null;
 doc.querySelector('.mb-dup-root')?.remove();
 const host=doc.createElement('div');host.innerHTML=render();const root=host.firstElementChild;doc.body.append(root);
 const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
 let selected=''; let tipTarget=null;
 const tooltip=$('.mb-dup-tooltip');
 function setSelection(value){selected=value; const opt=options.find(o=>o.value===value); $('.mb-dup-select-label').textContent=opt?.label||'Column name'; $('.mb-dup-search').disabled=!opt?.supported; $('.mb-dup-select').dataset.hasValue=opt?'true':'false'; $('.mb-dup-select-clear').hidden=!opt; $$('.mb-dup-option').forEach(b=>{const chosen=b.dataset.dupOption===value;b.classList.toggle('is-selected',chosen);b.setAttribute('aria-selected',String(chosen));});}
 function close(){root.remove();}
 function closeMenu(){const b=$('.mb-dup-select'); b.setAttribute('aria-expanded','false'); $('.mb-dup-menu').hidden=true; hideTip();}
 function openMenu(){const b=$('.mb-dup-select'); b.setAttribute('aria-expanded','true'); $('.mb-dup-menu').hidden=false;}
 function showTip(target,text){if(!target||!text)return; tipTarget=target; tooltip.textContent=text; tooltip.hidden=false; const tr=target.getBoundingClientRect(); const rr=root.querySelector('.mb-dup-panel').getBoundingClientRect(); const side=target.classList.contains('mb-dup-info')?'below':'left'; let x=0,y=0; if(side==='below'){x=tr.left-rr.left+tr.width/2-tooltip.offsetWidth/2; y=tr.bottom-rr.top+10; tooltip.dataset.side='below'; tooltip.style.setProperty('--dup-arrow',Math.max(10,Math.min(tooltip.offsetWidth-10,tr.left-rr.left+tr.width/2-x))+'px');} else {x=tr.left-rr.left-tooltip.offsetWidth-10; y=tr.top-rr.top+tr.height/2-tooltip.offsetHeight/2; tooltip.dataset.side='left'; tooltip.style.setProperty('--dup-arrow',Math.max(10,Math.min(tooltip.offsetHeight-10,tr.top-rr.top+tr.height/2-y))+'px');}
 x=Math.max(10,Math.min(x,rr.width-tooltip.offsetWidth-10)); y=Math.max(10,Math.min(y,rr.height-tooltip.offsetHeight-10)); tooltip.style.left=x+'px'; tooltip.style.top=y+'px';}
 function hideTip(){tooltip.hidden=true; tipTarget=null;}
 root.addEventListener('click',e=>{const btn=e.target.closest('button'); if(!btn)return; if(btn.hasAttribute('data-dup-close')){close();return;} const clearTarget=e.target.closest('[data-dup-clear]'); if(clearTarget){e.stopPropagation(); setSelection(''); closeMenu(); hideTip(); $('.mb-dup-select').focus(); return;} if(btn.classList.contains('mb-dup-select')){const expanded=btn.getAttribute('aria-expanded')==='true'; expanded?closeMenu():openMenu();return;} const option=btn.closest('.mb-dup-option'); if(option){if(option.classList.contains('is-disabled')){showTip(option,unsupportedText);return;} setSelection(option.dataset.dupOption); closeMenu(); return;} if(btn.classList.contains('mb-dup-search')){/* presentation only for now */ return;} if(!root.querySelector('.mb-dup-panel').contains(e.target))close();});
 root.addEventListener('pointerover',e=>{const t=e.target.closest('[data-dup-tip], .mb-dup-option.is-disabled'); if(!t)return; showTip(t,t.dataset.dupTip||unsupportedText);});
 root.addEventListener('pointerout',e=>{const t=e.target.closest('[data-dup-tip], .mb-dup-option.is-disabled'); if(t&&!t.contains(e.relatedTarget))hideTip();});
 root.addEventListener('focusin',e=>{const t=e.target.closest('[data-dup-tip], .mb-dup-option.is-disabled'); if(t)showTip(t,t.dataset.dupTip||unsupportedText);});
 root.addEventListener('focusout',e=>{const t=e.target.closest('[data-dup-tip], .mb-dup-option.is-disabled'); if(t)hideTip();});
 root.addEventListener('keydown',e=>{if(e.key==='Escape'){ if($('.mb-dup-select').getAttribute('aria-expanded')==='true'){closeMenu();} else close(); }});
 doc.defaultView?.requestAnimationFrame(()=>$('.mb-dup-close')?.focus());
 return root;
}
