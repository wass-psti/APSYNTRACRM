import {validateRecoverySnapshot} from './draft-recovery-state.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
/** Presentation labels for the local snapshot badge. Not a server document classification. */
const TYPE_LABELS=Object.freeze({esi:'Electronic SI',quotation:'Quotation',packing:'Packing List',
 delivery:'Delivery Receipt',payment:'Payment AR',po:'PO to Suppliers'});
const DAY=86400000;
/** Relative wording for the snapshot timestamp; the absolute time stays visible beside it. */
function relativeAge(updatedAt,now=Date.now()){
 const elapsed=now-updatedAt;
 if(!Number.isFinite(elapsed)||elapsed<0)return '';
 if(elapsed<60000)return 'Just now';
 if(elapsed<3600000)return Math.floor(elapsed/60000)+' min ago';
 if(elapsed<DAY)return Math.floor(elapsed/3600000)+' hr ago';
 if(elapsed<7*DAY)return Math.floor(elapsed/DAY)+' d ago';
 return '';
}
function card(row){
 const type=row.documentType;
 const title=row.fields.customerName||'Untitled document';
 const number=row.fields.documentNumber||'';
 const age=relativeAge(row.updatedAt);
 const absolute=new Date(row.updatedAt).toLocaleString();
 return '<li class="tl-draft-recovery-card"'+(type?' data-tl-recovery-type="'+escape(type)+'"':'')+'>'+
  '<div class="tl-draft-recovery-identity">'+
   (type?'<span class="tl-draft-recovery-badge">'+escape(TYPE_LABELS[type]||type)+'</span>':'')+
   '<strong class="tl-draft-recovery-title">'+escape(title)+'</strong>'+
   (number?'<span class="tl-draft-recovery-number">'+escape(number)+'</span>':'')+
  '</div>'+
  '<p class="tl-draft-recovery-meta">'+
   '<time datetime="'+escape(new Date(row.updatedAt).toISOString())+'" title="'+escape(absolute)+'">'+
    escape(age||absolute)+'</time>'+
   '<span aria-hidden="true">·</span>'+
   '<span>'+row.lines.length+(row.lines.length===1?' item row':' item rows')+'</span>'+
  '</p>'+
  '<div class="tl-draft-recovery-actions">'+
   '<button type="button" class="tl-draft-recovery-resume" data-action="tradelink-recovery-resume" data-id="'+
    escape(row.instanceId)+'">'+(row.pendingSave?'Resume Save':'Resume Document')+'</button>'+
   (row.pendingSave?'<span class="tl-draft-recovery-note">Original Save requires reconciliation.</span>':
    '<button type="button" class="tl-draft-recovery-discard" data-action="tradelink-recovery-remove" data-id="'+
     escape(row.instanceId)+'">Discard</button>')+
  '</div></li>';
}
export function renderRecoveryChoices(rows){
 const valid=rows.filter(row=>{try{validateRecoverySnapshot(row);return true;}catch{return false;}});
 if(!valid.length)return '';
 // Newest input first so the document the user left most recently is the first choice.
 const ordered=[...valid].sort((a,b)=>b.updatedAt-a.updatedAt);
 return '<section aria-label="Unfinished documents" class="tl-draft-panel tl-draft-recovery">'+
 '<header class="tl-draft-recovery-header"><h3>Unfinished documents on this device</h3>'+
 '<span class="tl-draft-recovery-count">'+ordered.length+' saved locally</span></header>'+
 '<p class="tl-draft-recovery-boundary">Resume a document or continue creating a new one. '+
 'These inputs have not been verified as official saved documents.</p>'+
 '<ul class="tl-draft-recovery-list">'+ordered.map(card).join('')+'</ul></section>';
}
