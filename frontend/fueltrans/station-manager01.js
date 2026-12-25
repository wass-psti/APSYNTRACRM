// CP-FT-STATIONS-01: Station Manager, rebuilt from the original FuelTrans portal.
// An administrator-maintained station registry: AnyDesk access, a deployment
// tracker (51 details in 8 categories by default) and the BIR Permit to Use.
// Nothing is seeded. Data comes only from the fueltrans_station_*_v1 functions;
// AnyDesk passwords are never part of the registry payload and are revealed
// one station at a time through the audited secret function.

export const STATION_NETWORKS=Object.freeze(['UNIOIL','ARAMCO','PETRON','REPHIL']);
export const STATION_DOCUMENT_MAX_BYTES=1572864;
const DOCUMENT_TYPES=new Set(['application/pdf','image/png','image/jpeg','image/webp']);
// CP-FT-UI-28: Decal and PTU (Permit To Use) papers may also be Word documents or a Canva link.
export const WORD_TYPES=Object.freeze(['application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
export const DECAL_PTU_KINDS=Object.freeze(['decal','ptu']);
const STATION_DOCUMENT_KINDS=Object.freeze(['deployment','permit',...DECAL_PTU_KINDS]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITE_ID=/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/;
const ANYDESK_ID=/^[0-9 ]{6,20}$|^[A-Za-z0-9@._-]{3,80}$/;
const KEY=/^[a-z][a-z0-9_]{0,63}$/;

const field=(key,label,wide=false)=>Object.freeze({key,label,wide});
export const DEFAULT_DEPLOYMENT_VARIABLES=Object.freeze([
 {key:'core_hardware',label:'Core Hardware',fields:[field('no_of_slaves','No. of Slaves'),field('master','Master'),field('slave_smps','Slave SMPS'),field('fcc','FCC'),field('no_of_dispenser_model','No. of Dispenser/Model'),field('no_of_tanks','No. of Tanks'),field('fcc_power_supply','FCC Power Supply')]},
 {key:'site_details',label:'Site Details',fields:[field('station_type','Station Type'),field('region','Region'),field('map_coordinates','Map Coordinates')]},
 {key:'fcc_dispenser',label:'FCC / Dispenser',fields:[field('no_of_pumps','No. of Pumps'),field('no_of_sdu','No. of SDU'),field('pump_brand','Pump Brand'),field('protocol','Protocol'),field('ft_fcc_supported','FT FCC Supported?'),field('no_of_cashier_booth','No. of Cashier Booth'),field('products_sold','Products Sold at the Site',true),field('orpak_pos_product_code','ORPAK POS Product Code',true),field('orpak_product_description','ORPAK Product Description',true),field('product_color','Product Color',true)]},
 {key:'pos_receipt_business',label:'POS Receipt / Business',fields:[field('business_name','Business Name'),field('registered_tin_no','Registered TIN No.'),field('address_bir_2303','Address (from BIR 2303)',true)]},
 {key:'site_contact',label:'Site Contact',fields:[field('pincode','Pincode (Zip Code)'),field('dealer_name','Dealer Name'),field('phone_no','Phone No.'),field('mobile_no','Mobile No.'),field('email','Email')]},
 {key:'lubes_discounts_promos',label:'Lubes / Discounts & Promos',fields:[field('lubes_product_name','Lubes Product Name'),field('lubes_product_code','Product Code'),field('lubes_packaging_size','Packaging Size'),field('loyalty_discount','Loyalty Discount (Y/N)',true),field('loyalty_discount_details','Loyalty Discount Details',true),field('sr_discount','S&R Discount (Y/N)',true),field('sr_discount_details','S&R Discount Details',true)]},
 {key:'operational_user_creation',label:'Operational / User Creation',fields:[field('no_of_shift','No. of Shift'),field('no_of_cashier','No. of Cashier at the Site'),field('cashier_details','Cashier Details for User Creation',true),field('dealer_details','Dealer Details for User Creation',true),field('no_of_manager','No. of Manager at Site',true),field('manager_details','Manager Details for User Creation',true)]},
 {key:'hardware_allocation',label:'Hardware Allocation',fields:[field('sdu_serial','SDU Serial'),field('sdu_qty','SDU Qty'),field('fcc_serial','FCC Serial'),field('fcc_qty','FCC Qty'),field('master_serial','Master Serial'),field('master_qty','Master Qty'),field('power_adaptor_5v_serial','Power Adaptor 5V Serial'),field('power_adaptor_5v_qty','Power Adaptor 5V Qty'),field('fcc_power_adaptor_12v_serial','FCC Power Adaptor 12V 220 Serial'),field('fcc_power_adaptor_12v_qty','FCC Power Adaptor 12V 220 Qty')]}
].map(c=>Object.freeze({...c,fields:Object.freeze(c.fields)})));

/** Workspace variables when valid, otherwise the built-in catalogue. */
export function normalizeDeploymentVariables(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>30)return DEFAULT_DEPLOYMENT_VARIABLES;
 const seen=new Set(),out=[];
 for(const c of raw){
  if(!c||!KEY.test(String(c.key))||typeof c.label!=='string'||!c.label.trim()||!Array.isArray(c.fields))return DEFAULT_DEPLOYMENT_VARIABLES;
  const fields=[];
  for(const f of c.fields){
   if(!f||!KEY.test(String(f.key))||typeof f.label!=='string'||!f.label.trim()||seen.has(f.key))return DEFAULT_DEPLOYMENT_VARIABLES;
   seen.add(f.key);fields.push(field(f.key,f.label.trim().slice(0,80),f.wide===true));
  }
  out.push(Object.freeze({key:c.key,label:c.label.trim().slice(0,80),fields:Object.freeze(fields)}));
 }
 return Object.freeze(out);
}
export function variableKey(label,taken){
 let base=String(label).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48)||'detail';
 if(!/^[a-z]/.test(base))base='d_'+base;
 let key=base,n=2;while(taken.has(key))key=`${base}_${n++}`;
 taken.add(key);return key;
}
export function deploymentProgress(station,variables){
 const values=station?.deployment||{};
 const categories=variables.map(c=>({key:c.key,label:c.label,total:c.fields.length,recorded:c.fields.filter(f=>String(values[f.key]??'').trim()).length}));
 return {categories,total:categories.reduce((n,c)=>n+c.total,0),recorded:categories.reduce((n,c)=>n+c.recorded,0)};
}

function parseDocument(d){
 if(!d||!UUID.test(String(d.id))||!STATION_DOCUMENT_KINDS.includes(d.kind)||typeof d.name!=='string')throw Error('Invalid station document.');
 return Object.freeze({id:d.id,kind:d.kind,name:d.name,mime:d.mime??null,sizeBytes:Number.isSafeInteger(d.sizeBytes)?d.sizeBytes:null,isLink:d.isLink===true,createdAt:d.createdAt??null});
}
export function parseStation(s,workspaceId){
 if(!s||!UUID.test(String(s.id))||s.workspaceId!==workspaceId||!STATION_NETWORKS.includes(s.network)||!SITE_ID.test(String(s.siteId))||typeof s.name!=='string')throw Error('Invalid station record.');
 const deployment={};
 if(s.deployment&&typeof s.deployment==='object'&&!Array.isArray(s.deployment))for(const [k,v] of Object.entries(s.deployment))if(KEY.test(k)&&typeof v==='string')deployment[k]=v;
 return Object.freeze({id:s.id,network:s.network,siteId:s.siteId,name:s.name,anydeskPos:s.anydeskPos??'',anydeskBos:s.anydeskBos??'',
  hasPassword:s.hasPassword===true,deployment:Object.freeze(deployment),hasPtu:s.hasPtu===true,revision:Number(s.revision)||0,updatedAt:s.updatedAt??null,
  documents:Object.freeze((Array.isArray(s.documents)?s.documents:[]).map(parseDocument))});
}
export function parseStationRegistry(result,workspaceId){
 if(!result||result.contract!=='fueltrans-stations-v1'||result.workspaceId!==workspaceId||!Array.isArray(result.stations))throw Error('The station registry returned an unexpected response.');
 if(JSON.stringify(result).includes('"password"'))throw Error('The station registry returned a password in a list response.');
 return {canEdit:result.canEdit===true,canRevealSecrets:result.canRevealSecrets===true,variables:normalizeDeploymentVariables(result.variables),
  variablesRevision:Number(result.variablesRevision)||0,stations:result.stations.map(s=>parseStation(s,workspaceId))};
}
/** True when the server has no Station Manager functions yet (migration not applied). */
export function isRegistryMissing(error){
 return error?.code==='PGRST202'||(Number(error?.status)===404&&/could not find the function|schema cache/i.test(String(error?.message||'')));
}
export function unavailableRegistry(){
 return {canEdit:false,canRevealSecrets:false,variables:DEFAULT_DEPLOYMENT_VARIABLES,variablesRevision:0,stations:[],unavailable:true};
}
export function stationTitle(s){return `${s.network} ${s.name}`.trim();}
export function filterStations(stations,{network='all',search=''}={}){
 const q=String(search).trim().toLowerCase(),digits=q.replace(/\s+/g,'');
 return stations.filter(s=>(network==='all'||s.network===network)&&(!q||
  s.siteId.toLowerCase().includes(q)||stationTitle(s).toLowerCase().includes(q)||
  (digits&&(s.anydeskPos.replace(/\s+/g,'').includes(digits)||s.anydeskBos.replace(/\s+/g,'').includes(digits)))));
}
export function validateStationHeader({siteId,network,name}){
 const errors=[];
 if(!SITE_ID.test(String(siteId||'').trim()))errors.push('Station ID is required: letters, numbers, spaces, hyphens or underscores (max 40).');
 if(!STATION_NETWORKS.includes(network))errors.push('Choose the company (UNIOIL, ARAMCO, PETRON or REPHIL).');
 const n=String(name||'').trim();if(!n||n.length>160)errors.push('Station name is required (max 160 characters).');
 return errors;
}
export function validateAnyDesk({anydeskPos,anydeskBos,anydeskPassword}){
 const errors=[];
 for(const [label,v] of [['POS AnyDesk ID',anydeskPos],['BOS AnyDesk ID',anydeskBos]])if(String(v||'').trim()&&!ANYDESK_ID.test(String(v).trim()))errors.push(`${label} must be an AnyDesk number or alias.`);
 if(anydeskPassword!==undefined&&String(anydeskPassword).length>200)errors.push('Password is too long (max 200 characters).');
 return errors;
}
export function validateDocumentLink(link){
 const value=String(link||'').trim();
 let url;try{url=new URL(value);}catch{return 'Paste a full https:// link to the PDF or image.';}
 if(url.protocol!=='https:'||value.length>2000||/[\s<>"]/.test(value))return 'Only https:// links are accepted.';
 return '';
}
export function validateDocumentFile(file,kind=''){
 const word=DECAL_PTU_KINDS.includes(kind);
 if(!file)return word?'Choose a PDF or Word document.':'Choose a PDF or image.';
 // Some browsers report .docx with an empty type; trust the extension only for Word.
 const type=file.type||(word&&/\.docx$/i.test(file.name||'')?WORD_TYPES[1]:word&&/\.doc$/i.test(file.name||'')?WORD_TYPES[0]:'');
 if(!(DOCUMENT_TYPES.has(type)||(word&&WORD_TYPES.includes(type))))return word?'Only PDF, Word (.doc/.docx) or image files can be stored. For Canva, paste the share link.':'Only PDF, PNG, JPEG or WebP files can be stored.';
 if(file.size>STATION_DOCUMENT_MAX_BYTES)return 'Files must be 1.5 MB or smaller. For larger files, paste a link instead.';
 return '';
}
export function anydeskHref(id){const v=String(id||'').replace(/\s+/g,'');return ANYDESK_ID.test(v)?`anydesk:${encodeURIComponent(v)}`:'';}

/* ---------- Markup ---------- */
const SVG={
 shield:'<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/>',
 sync:'<path d="M20 11a8 8 0 0 0-14.7-4.4L4 8m0-5v5h5M4 13a8 8 0 0 0 14.7 4.4L20 16m0 5v-5h-5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 sliders:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
 open:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
 eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 eyeOff:'<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.3 4.2M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
 chevron:'<path d="m9 6 6 6-6 6"/>',
 back:'<path d="M19 12H5m6-6-6 6 6 6"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
 save:'<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h8M8 21v-7h8v7"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
 scan:'<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8"/>',
 monitor:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 server:'<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/>',
 key:'<circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M17 6l3 3"/>',
 cpu:'<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
 doc:'<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
 block:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
 upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 20h16"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 check:'<path d="m5 12 5 5 9-10"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>'
};
const ic=(name,cls='')=>`<svg class="sm-ic${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true">${SVG[name]}</svg>`;

function networkChip(network,h){return `<span class="sm-net sm-net-${h(network.toLowerCase())}"><i aria-hidden="true"></i>${h(network)}</span>`;}
function idCell(id,label,h,{copyAction='sm-copy',value=id}={}){
 if(!id)return '<span class="sm-empty">—</span>';
 const href=anydeskHref(id);
 return `<span class="sm-id"><code>${h(id)}</code><button type="button" class="sm-icon-btn" data-sm="${copyAction}" data-value="${h(value)}" aria-label="Copy ${h(label)}" title="Copy">${ic('copy')}</button>${href?`<a class="sm-icon-btn" href="${h(href)}" aria-label="Open ${h(label)} in AnyDesk" title="Open in AnyDesk">${ic('open')}</a>`:''}</span>`;
}
function passwordCell(station,registry,ui,h){
 if(!station.hasPassword)return '<span class="sm-empty">—</span>';
 if(!registry.canRevealSecrets)return '<span class="sm-muted-text">Restricted</span>';
 const shown=ui.revealed?.id===station.id;
 return `<span class="sm-id"><code class="sm-secret${shown?' is-shown':''}">${shown?h(ui.revealed.password):'•••••••••'}</code><button type="button" class="sm-icon-btn" data-sm="reveal" data-id="${h(station.id)}" aria-label="${shown?'Hide':'Show'} password for ${h(stationTitle(station))}" aria-pressed="${shown}" title="${shown?'Hide':'Show'}">${ic(shown?'eyeOff':'eye')}</button><button type="button" class="sm-icon-btn" data-sm="copy-secret" data-id="${h(station.id)}" aria-label="Copy password for ${h(stationTitle(station))}" title="Copy">${ic('copy')}</button></span>`;
}

export function renderStationList(registry,ui,{h}){
 const counts=Object.fromEntries(STATION_NETWORKS.map(n=>[n,registry.stations.filter(s=>s.network===n).length]));
 const rows=filterStations(registry.stations,ui);
 const variables=registry.variables;
 const breakdown=STATION_NETWORKS.filter(n=>counts[n]).map(n=>`${counts[n]} ${n}`).join(' · ')||'No stations yet';
 const chips=[['all','All networks',registry.stations.length],...STATION_NETWORKS.map(n=>[n,n,counts[n]])].map(([key,label,count])=>
  `<button type="button" class="sm-chip${ui.network===key?' is-active':''}${key==='all'?'':' sm-chip-'+key.toLowerCase()}" data-sm="network" data-network="${h(key)}" aria-pressed="${ui.network===key}">${key==='all'?'':'<i aria-hidden="true"></i>'}${h(label)}<span>${count}</span></button>`).join('');
 const body=rows.map(s=>{
  const p=deploymentProgress(s,variables);
  return `<tr class="sm-row sm-row-${h(s.network.toLowerCase())}" data-sm="open" data-id="${h(s.id)}" tabindex="0" aria-label="Open ${h(stationTitle(s))}">
   <td><span class="sm-site">${h(s.siteId)}</span></td>
   <td><strong class="sm-station-name">${h(stationTitle(s))}</strong><small>${h(s.network)}</small></td>
   <td>${idCell(s.anydeskPos,'POS AnyDesk ID',h)}</td>
   <td>${idCell(s.anydeskBos,'BOS AnyDesk ID',h)}</td>
   <td>${passwordCell(s,registry,ui,h)}</td>
   <td><span class="sm-deploy"><small>${p.recorded?`${p.recorded} of ${p.total} details`:'Not recorded'}</small><span>${ic('cpu')}${p.recorded}/${p.total} recorded</span></span></td>
   <td class="sm-chev">${ic('chevron')}</td>
  </tr>`;}).join('');
 const empty=registry.stations.length
  ?'<div class="sm-empty-state" role="status"><strong>No stations match.</strong><span>Try another Site ID, station name or network.</span></div>'
  :`<div class="sm-empty-state" role="status"><strong>No stations recorded yet.</strong><span>${registry.unavailable?'Stations can be added once the registry is installed.':registry.canEdit?'Use Add Station to record the first station.':'An administrator has not added any stations yet.'}</span></div>`;
 return `<div class="sm-page">
  <section class="sm-hero">
   <div class="sm-hero-main">
    <p class="sm-badge">${ic('shield')}L1 / L2 / CALL CENTER &amp; ADMIN CONFIDENTIAL <button id="refresh" type="button" class="sm-sync" aria-label="Sync station registry">${ic('sync')}Sync</button></p>
    <h1>Station <strong>Manager</strong></h1>
    <p class="sm-lead">AnyDesk remote access and deployed hardware for every UNIOIL, ARAMCO, PETRON and REPHIL station. Select a station to view its full details.</p>
    ${registry.canEdit?`<div class="sm-hero-actions"><button type="button" class="sm-btn sm-btn-primary" data-sm="new">${ic('plus')}Add Station</button><button type="button" class="sm-btn" data-sm="variables">${ic('sliders')}Manage Deployment Variables</button></div>`:''}
   </div>
   <dl class="sm-hero-stats">
    <div><dt>Total stations</dt><dd>${registry.stations.length}</dd></div>
    <div class="sm-hero-networks"><dt class="sm-dots" aria-hidden="true">${STATION_NETWORKS.map(n=>`<i class="sm-dot-${n.toLowerCase()}"></i>`).join('')}</dt><dd>${h(breakdown)}</dd></div>
   </dl>
  </section>
  ${registry.unavailable?`<div class="sm-unavailable" role="status">${ic('block')}<div><strong>The station registry isn't installed on the server yet.</strong><p>The Station Manager database update (<code>20261205093000_cp_ft_stations_01_station_manager.sql</code>) still needs to be applied to this Supabase project. Once an administrator applies it, select Sync to load the registry and start adding stations.</p></div></div>`:''}
  ${ui.editing==='new'?renderNewStationForm(ui,h):''}
  ${ui.editing==='variables'?renderVariablesEditor(registry,ui,h):''}
  <label class="sm-search">${ic('search')}<span class="sm-sr">Search stations</span><input id="sm-search" name="sm-search" type="search" autocomplete="off" maxlength="80" placeholder="Search by Site ID (e.g. 1010B, 2061) or Station name..." value="${h(ui.search)}"></label>
  <div class="sm-chips" role="group" aria-label="Filter by network">${chips}</div>
  <div class="sm-table-wrap">
   <table class="sm-table">
    <thead><tr><th scope="col">Site ID</th><th scope="col">Station</th><th scope="col">AnyDesk — POS</th><th scope="col">AnyDesk — BOS</th><th scope="col">Password</th><th scope="col">Deployment</th><th scope="col"><span class="sm-sr">Open</span></th></tr></thead>
    <tbody>${body}</tbody>
   </table>
   ${rows.length?'':empty}
  </div>
 </div>`;
}

/** Required header fields still empty in a draft, in form order. */
export function missingStationFields(d={}){
 const out=[];
 if(!String(d.siteId||'').trim())out.push('Station ID');
 if(!String(d.network||'').trim())out.push('Company');
 if(!String(d.name||'').trim())out.push('Station Name');
 return out;
}

// CP-FT-STATION-MODAL-38: Add Station is a popup over the list, as in the
// original. Form name, field ids and names are unchanged, so the existing
// submit, validation and save handlers apply as before.
function renderNewStationForm(ui,h){
 const d=ui.draft||{};
 const missing=missingStationFields(d);
 return `<div class="sm-modal-backdrop" data-sm-modal="new">
 <div class="sm-modal" role="dialog" aria-modal="true" aria-labelledby="sm-new-title" aria-describedby="sm-new-lead">
 <form class="sm-new" data-sm-form="new" novalidate>
  <div class="sm-modal-head"><div><h2 id="sm-new-title">Add Station</h2><p id="sm-new-lead">Register a new station and its AnyDesk credentials.</p></div>
   <button type="button" class="sm-modal-close" data-sm="cancel" aria-label="Close">${ic('x')}</button></div>
  <div class="sm-modal-grid">
   <label><span>Station ID <b aria-hidden="true">*</b></span><input id="sm-new-site" name="siteId" required maxlength="40" autocomplete="off" value="${h(d.siteId||'')}" placeholder="e.g. 4007"></label>
   <label><span>Company <b aria-hidden="true">*</b></span><select id="sm-new-network" name="network" required><option value="">Select company...</option>${STATION_NETWORKS.map(n=>`<option ${d.network===n?'selected':''}>${n}</option>`).join('')}</select></label>
   <label class="sm-span-2"><span>Station Name <b aria-hidden="true">*</b></span><input id="sm-new-name" name="name" required maxlength="160" autocomplete="off" value="${h(d.name||'')}" placeholder="e.g. BASAK LAPU LAPU"></label>
   <label><span>AnyDesk ID — POS</span><input id="sm-new-pos" name="anydeskPos" maxlength="80" autocomplete="off" value="${h(d.anydeskPos||'')}"></label>
   <label><span>AnyDesk ID — BOS</span><input id="sm-new-bos" name="anydeskBos" maxlength="80" autocomplete="off" value="${h(d.anydeskBos||'')}"></label>
   <label class="sm-span-2"><span>Password</span><input id="sm-new-password" name="anydeskPassword" type="password" maxlength="200" autocomplete="new-password"></label>
  </div>
  <p class="sm-modal-note">AnyDesk credentials are optional — you can add or update them later with Edit.</p>
  <p class="sm-modal-missing" data-sm-missing aria-live="polite" ${missing.length?'':'hidden'}>Required: ${h(missing.join(', '))}</p>
  ${ui.error?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
  <div class="sm-modal-actions"><button type="button" class="sm-btn" data-sm="cancel">Cancel</button><button type="submit" class="sm-btn sm-btn-primary" ${missing.length?'aria-disabled="true"':''}>Add station</button></div>
 </form>
 </div></div>`;
}

function renderVariablesEditor(registry,ui,h){
 const vars=ui.variablesDraft||registry.variables;
 return `<form class="sm-card sm-variables" data-sm-form="variables" novalidate>
  <div class="sm-card-head"><div><h2>Deployment variables</h2><p>Rename, add or remove the details tracked for every station. Removing a detail hides it; recorded values stay stored.</p></div>
   <div class="sm-head-actions"><button type="button" class="sm-btn" data-sm="cancel">Cancel</button><button type="submit" class="sm-btn sm-btn-primary">${ic('save')}Save</button></div></div>
  <div class="sm-var-grid">${vars.map((c,ci)=>`<fieldset class="sm-var-cat"><legend><input id="sm-var-cat-${ci}" name="cat-${ci}" maxlength="80" value="${h(c.label)}" aria-label="Category name"></legend>
   ${c.fields.map((f,fi)=>`<div class="sm-var-field"><input id="sm-var-${ci}-${fi}" name="field-${ci}-${fi}" maxlength="80" value="${h(f.label)}" aria-label="Detail name in ${h(c.label)}"><button type="button" class="sm-icon-btn" data-sm="var-remove" data-cat="${ci}" data-field="${fi}" aria-label="Remove ${h(f.label)}" title="Remove">${ic('x')}</button></div>`).join('')}
   <button type="button" class="sm-link-btn" data-sm="var-add" data-cat="${ci}">${ic('plus')}Add detail</button></fieldset>`).join('')}</div>
  ${ui.error?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
 </form>`;
}

export function documentMime(file,kind){
 if(file?.type)return file.type;
 if(DECAL_PTU_KINDS.includes(kind)&&/\.docx$/i.test(file?.name||''))return WORD_TYPES[1];
 if(DECAL_PTU_KINDS.includes(kind)&&/\.doc$/i.test(file?.name||''))return WORD_TYPES[0];
 return '';
}
const EDIT_PART={permit:'permit',deployment:'deployment',decal:'decals',ptu:'decals'};
function documentList(docs,kind,registry,ui,h){
 const list=docs.filter(d=>d.kind===kind);
 return list.length?`<ul class="sm-docs">${list.map(d=>`<li>${ic(d.isLink?'link':'doc')}<button type="button" class="sm-link-btn" data-sm="doc-open" data-id="${h(d.id)}">${h(d.name)}</button>${d.sizeBytes?`<small>${Math.max(1,Math.round(d.sizeBytes/1024))} KB</small>`:''}${registry.canEdit&&ui.editing===EDIT_PART[kind]?`<button type="button" class="sm-icon-btn sm-danger-icon" data-sm="doc-remove" data-id="${h(d.id)}" aria-label="Remove ${h(d.name)}" title="Remove">${ic('trash')}</button>`:''}</li>`).join('')}</ul>`:'<p class="sm-muted-text">No documents stored yet.</p>';
}
function documentUploader(kind,label,h){
 const word=DECAL_PTU_KINDS.includes(kind);
 const accept=word?'application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp':'application/pdf,image/png,image/jpeg,image/webp';
 return `<div class="sm-uploader" data-kind="${kind}">
  <label class="sm-btn sm-upload-btn">${ic('upload')}${h(label)}<input id="sm-upload-${kind}" name="sm-upload-${kind}" type="file" accept="${accept}" data-sm-upload="${kind}" class="sm-sr"></label>
  <div class="sm-link-row"><input id="sm-link-${kind}" name="sm-link-${kind}" type="url" inputmode="url" maxlength="2000" placeholder="${word?'...or paste a Canva, Google Drive or PDF link':'...or paste a PDF / image link'}" aria-label="Document link"><button type="button" class="sm-icon-btn" data-sm="doc-link" data-kind="${kind}" aria-label="Add link" title="Add link">${ic('link')}</button></div>
  <p class="sm-hint">${word?'PDF or Word files up to 1.5 MB. Canva designs and larger files: paste the share link.':'PDFs up to 1.5 MB or images. Larger files: paste a link.'}</p>
 </div>`;
}

export function renderStationDetail(registry,ui,{h}){
 const s=registry.stations.find(x=>x.id===ui.id);
 if(!s)return `<div class="sm-page sm-detail"><button type="button" class="sm-back" data-sm="list">${ic('back')}All stations</button><div class="sm-empty-state" role="status"><strong>This station is no longer in the registry.</strong></div></div>`;
 const p=deploymentProgress(s,registry.variables),editing=ui.editing,busy=Boolean(editing);
 const permitDocs=s.documents.filter(d=>d.kind==='permit').length,softDocs=s.documents.filter(d=>d.kind==='deployment').length;
 const decalDocs=s.documents.filter(d=>d.kind==='decal').length,ptuDocs=s.documents.filter(d=>d.kind==='ptu').length;
 const tabs=[['anydesk','AnyDesk Access','monitor'],['deployment','Deployment Tracker','cpu'],['permit','Permit to Use','doc'],['decals','Decals & PTU','doc']];
 const header=editing==='header'
  ?`<form class="sm-card sm-header sm-header-edit" data-sm-form="header" novalidate>
    <p class="sm-badge">${ic('shield')}TECHNICAL TEAMS CONFIDENTIAL</p>
    <div class="sm-form-grid sm-form-header">
     <label><span>Station ID *</span><input id="sm-edit-site" name="siteId" required maxlength="40" autocomplete="off" value="${h(s.siteId)}"></label>
     <label><span>Company *</span><select id="sm-edit-network" name="network" required>${STATION_NETWORKS.map(n=>`<option ${s.network===n?'selected':''}>${n}</option>`).join('')}</select></label>
     <label class="sm-span-2"><span>Station name *</span><input id="sm-edit-name" name="name" required maxlength="160" autocomplete="off" value="${h(s.name)}"></label>
    </div>
    ${ui.error?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
    <div class="sm-form-actions"><button type="button" class="sm-btn" data-sm="cancel">Cancel</button><button type="submit" class="sm-btn sm-btn-primary">${ic('save')}Save</button></div>
   </form>`
  :`<section class="sm-card sm-header">
    <p class="sm-badge">${ic('shield')}TECHNICAL TEAMS CONFIDENTIAL</p>
    <div class="sm-header-row">
     <div><h1>${h(stationTitle(s))}</h1><p class="sm-sub">${networkChip(s.network,h)}<span>· SITE</span><code>${h(s.siteId)}</code></p></div>
     <div class="sm-header-actions">
      <span class="sm-pill${s.hasPtu?' is-ok':''}">${ic(s.hasPtu?'check':'block')}${s.hasPtu?'Permit on file':'No permit'}</span>
      <span class="sm-pill">${ic('cpu')}${p.recorded}/${p.total} recorded</span>
      ${registry.canEdit?`<button type="button" class="sm-btn sm-btn-outline" disabled title="Smart Scan is not connected in APSYNTRA yet">${ic('scan')}Smart Scan</button>
      <button type="button" class="sm-btn sm-btn-primary" data-sm="edit" data-part="header" ${busy?'disabled':''}>${ic('edit')}Edit Station</button>`:''}
     </div>
    </div>
   </section>`;
 let panel='';
 if(ui.tab==='deployment'){
  const cat=registry.variables.find(c=>c.key===ui.category)||registry.variables[0];
  const values=ui.deploymentDraft||s.deployment;
  const grid=cat.fields.map(f=>editing==='deployment'
   ?`<label class="sm-field${f.wide?' is-wide':''}"><span>${h(f.label)}</span>${f.wide?`<textarea id="sm-dep-${h(f.key)}" name="${h(f.key)}" rows="2" maxlength="4000">${h(values[f.key]||'')}</textarea>`:`<input id="sm-dep-${h(f.key)}" name="${h(f.key)}" maxlength="4000" autocomplete="off" value="${h(values[f.key]||'')}">`}</label>`
   :`<div class="sm-field${f.wide?' is-wide':''}"><span>${h(f.label)}</span><p>${values[f.key]?h(values[f.key]):'—'}</p></div>`).join('');
  panel=`<form class="sm-card sm-panel" data-sm-form="deployment" novalidate>
   <div class="sm-card-head"><div><h2>Deployment Tracker</h2><p>${p.recorded} of ${p.total} details recorded</p></div>
    <div class="sm-head-actions">${editing==='deployment'
     ?`<button type="button" class="sm-btn" data-sm="cancel">Cancel</button><button type="submit" class="sm-btn sm-btn-primary">${ic('save')}Save</button>`
     :registry.canEdit?`<button type="button" class="sm-btn sm-btn-ghost" data-sm="variables" ${busy?'disabled':''}>${ic('sliders')}Variables</button><button type="button" class="sm-btn" data-sm="edit" data-part="deployment" ${busy?'disabled':''}>${ic('edit')}Edit</button>`:''}</div></div>
   <div class="sm-tracker">
    <nav class="sm-cats" aria-label="Deployment categories">${p.categories.map(c=>`<button type="button" class="sm-cat${c.key===cat.key?' is-active':''}" data-sm="category" data-key="${h(c.key)}" aria-current="${c.key===cat.key?'true':'false'}"><span>${h(c.label)}</span><small>${c.recorded}/${c.total}</small></button>`).join('')}</nav>
    <div class="sm-fields" role="group" aria-label="${h(cat.label)}">${grid||'<p class="sm-muted-text">No details are defined for this category.</p>'}</div>
   </div>
   ${ui.error&&editing==='deployment'?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
   <div class="sm-softcopies"><h3>Deployment profile soft copies (${softDocs})</h3>${documentList(s.documents,'deployment',registry,ui,h)}${editing==='deployment'?documentUploader('deployment','Upload soft copy (PDF or image)',h):''}</div>
  </form>`;
 }else if(ui.tab==='decals'){
  // Documents save as soon as they are added; "Manage files" only reveals upload/remove.
  const section=(kind,title,count,blurb)=>`<div class="sm-decal-block"><h3>${h(title)} (${count})</h3><p class="sm-muted-text">${h(blurb)}</p>${documentList(s.documents,kind,registry,ui,h)}${editing==='decals'?documentUploader(kind,kind==='decal'?'Upload Decal (PDF or Word)':'Upload PTU (PDF or Word)',h):''}</div>`;
  panel=`<section class="sm-card sm-panel" data-sm-panel="decals">
   <div class="sm-card-head"><div><h2>Decals &amp; PTU</h2><p>Station decal artwork and Permit To Use papers: Canva links, PDF or Word files</p></div>
    <div class="sm-head-actions">${editing==='decals'?`<button type="button" class="sm-btn sm-btn-primary" data-sm="cancel">${ic('check')}Done</button>`:registry.canEdit?`<button type="button" class="sm-btn" data-sm="edit" data-part="decals" ${busy?'disabled':''}>${ic('edit')}Manage files</button>`:''}</div></div>
   <div class="sm-decals">${section('decal','Decal',decalDocs,'Decal layout or artwork for this station.')}${section('ptu','PTU (Permit To Use)',ptuDocs,'Permit To Use document for this station.')}</div>
   ${ui.error&&editing==='decals'?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
  </section>`;
 }else if(ui.tab==='permit'){
  panel=`<form class="sm-card sm-panel" data-sm-form="permit" novalidate>
   <div class="sm-card-head"><div><h2>Permit to Use Sales Machine</h2><p>BIR permit details and documents</p></div>
    <div class="sm-head-actions">${editing==='permit'?`<button type="button" class="sm-btn" data-sm="cancel">Cancel</button><button type="submit" class="sm-btn sm-btn-primary">${ic('save')}Save</button>`:registry.canEdit?`<button type="button" class="sm-btn" data-sm="edit" data-part="permit" ${busy?'disabled':''}>${ic('edit')}Edit</button>`:''}</div></div>
   <div class="sm-permit">
    <div class="sm-permit-main"><span class="sm-pill${s.hasPtu?' is-ok':''}">${ic(s.hasPtu?'check':'block')}${s.hasPtu?'Permit recorded':'No permit recorded'}</span>
     ${editing==='permit'?`<label class="sm-check"><input id="sm-has-ptu" name="hasPtu" type="checkbox" ${s.hasPtu?'checked':''}>Station has a Permit to Use (PTU)</label>`:''}</div>
    <div class="sm-permit-docs"><h3>Permit documents (${permitDocs})</h3>${documentList(s.documents,'permit',registry,ui,h)}${editing==='permit'?documentUploader('permit','Upload permit (PDF or image)',h):''}</div>
   </div>
   ${ui.error&&editing==='permit'?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
  </form>`;
 }else{
  panel=editing==='anydesk'
   ?`<form class="sm-card sm-panel" data-sm-form="anydesk" novalidate>
     <div class="sm-card-head"><div><h2>AnyDesk Access</h2><p>Remote access credentials</p></div><div class="sm-head-actions"><button type="button" class="sm-btn" data-sm="cancel">Cancel</button><button type="submit" class="sm-btn sm-btn-primary">${ic('save')}Save</button></div></div>
     <div class="sm-form-grid sm-form-anydesk">
      <label><span>POS AnyDesk ID</span><input id="sm-ad-pos" name="anydeskPos" maxlength="80" autocomplete="off" value="${h(s.anydeskPos)}"></label>
      <label><span>BOS AnyDesk ID</span><input id="sm-ad-bos" name="anydeskBos" maxlength="80" autocomplete="off" value="${h(s.anydeskBos)}"></label>
      <label><span>Password</span><input id="sm-ad-password" name="anydeskPassword" type="password" maxlength="200" autocomplete="new-password" placeholder="${s.hasPassword?'Unchanged — type to replace':''}"></label>
     </div>
     ${s.hasPassword?'<label class="sm-check sm-clear-password"><input id="sm-ad-clear" name="clearPassword" type="checkbox">Remove the stored password</label>':''}
     ${ui.error?`<p class="sm-error" role="alert">${h(ui.error)}</p>`:''}
     <div class="sm-danger-zone"><button type="button" class="sm-btn sm-btn-danger" data-sm="remove-station">${ic('trash')}Remove station</button></div>
    </form>`
   :`<section class="sm-card sm-panel">
     <div class="sm-card-head"><div><h2>AnyDesk Access</h2><p>Remote access credentials</p></div><div class="sm-head-actions">${registry.canEdit?`<button type="button" class="sm-btn" data-sm="edit" data-part="anydesk" ${busy?'disabled':''}>${ic('edit')}Edit</button>`:''}</div></div>
     <div class="sm-access">
      <div><span class="sm-access-label">${ic('monitor')}POS AnyDesk ID</span>${idCell(s.anydeskPos,'POS AnyDesk ID',h)}</div>
      <div><span class="sm-access-label">${ic('server')}BOS AnyDesk ID</span>${idCell(s.anydeskBos,'BOS AnyDesk ID',h)}</div>
      <div><span class="sm-access-label">${ic('key')}Password</span>${passwordCell(s,registry,ui,h)}</div>
     </div>
    </section>`;
 }
 return `<div class="sm-page sm-detail">
  <button type="button" class="sm-back" data-sm="list">${ic('back')}All stations</button>
  ${header}
  <div class="sm-tabs" role="tablist" aria-label="Station sections">${tabs.map(([key,label,icn])=>`<button type="button" role="tab" class="sm-tab${ui.tab===key?' is-active':''}" aria-selected="${ui.tab===key}" data-sm="tab" data-tab="${key}" ${busy&&ui.tab!==key?'disabled':''}>${ic(icn)}${label}</button>`).join('')}</div>
  ${editing==='variables'?renderVariablesEditor(registry,ui,h):''}
  ${panel}
 </div>`;
}

export function renderStationManager(registry,ui,deps){
 return ui.view==='detail'?renderStationDetail(registry,ui,deps):renderStationList(registry,ui,deps);
}

/** Reads the variables editor back into a catalogue, keeping existing keys. */
export function readVariablesForm(container,draft){
 const taken=new Set(draft.flatMap(c=>c.fields.map(f=>f.key)));
 const catKeys=new Set(draft.map(c=>c.key));
 return draft.map((c,ci)=>({
  key:c.key||variableKey(c.label,catKeys),
  label:String(container.querySelector(`[name="cat-${ci}"]`)?.value??c.label).trim(),
  fields:c.fields.map((f,fi)=>{
   const label=String(container.querySelector(`[name="field-${ci}-${fi}"]`)?.value??f.label).trim();
   return {key:f.key||variableKey(label,taken),label,wide:f.wide===true};
  })
 }));
}
export function validateVariables(vars){
 if(!vars.length)return 'Keep at least one category.';
 for(const c of vars){if(!c.label)return 'Every category needs a name.';for(const f of c.fields)if(!f.label)return `Every detail in ${c.label} needs a name.`;}
 return '';
}

/**
 * CP-FT-STATION-SAVE-37: fold one saved station into the registry.
 *
 * fueltrans_station_save_v1 returns the row exactly as fueltrans_station_list_v1
 * would (both use private.fueltrans_station_json), so after a save the client no
 * longer needs a second authorization preflight plus a full-list download. The
 * record is server-authoritative: parsed and validated like a list entry,
 * replaced by id or inserted, and kept in the server's order (network, then
 * upper-cased site id). Returns a new registry; the input is not mutated.
 */
export function mergeStationIntoRegistry(registry, saved, workspaceId) {
 if (!registry || !Array.isArray(registry.stations)) throw Error('No station registry to update.');
 const station = parseStation(saved, workspaceId);
 const stations = registry.stations.filter(s => s.id !== station.id);
 stations.push(station);
 const key = s => [s.network, s.siteId.toUpperCase()];
 stations.sort((a, b) => {
  const [an, as] = key(a), [bn, bs] = key(b);
  return an < bn ? -1 : an > bn ? 1 : as < bs ? -1 : as > bs ? 1 : 0;
 });
 return {...registry, stations};
}
