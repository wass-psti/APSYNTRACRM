import {formatTimeTrackerShortDateTime} from './time-tracker-time-format.js';
/** Restricted attendance GPS fixes; never read raw shared state. */
import {manilaDay} from './time-tracker-overview.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const TT_GPS_VIEWS=Object.freeze(['map','geofence','trail','accuracy','trends']);
export function timeTrackerGpsWindow(now=new Date(),days=7){
 const today=manilaDay(now);
 return {from:new Date(Date.parse(today+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10),to:today};
}
export function validateTimeTrackerGps(payload,{userId,workspaceId,boardId}){
 if(!uuid.test(userId)||!uuid.test(workspaceId)||!uuid.test(boardId)||
  payload?.scope!=='AUTHORIZED_WORKSPACE_GPS'||payload.actorId!==userId||
  payload.workspaceId!==workspaceId||payload.boardId!==boardId||
  !Array.isArray(payload.events)||payload.events.length>500)
  throw Error('Signed GPS scope mismatch');
 const events=payload.events.map(p=>{
  if(!uuid.test(p.userId||'')||!['in','out'].includes(p.kind)||
   !Number.isFinite(Date.parse(p.timestamp))||
   !Number.isFinite(p.latitude)||Math.abs(p.latitude)>90||
   !Number.isFinite(p.longitude)||Math.abs(p.longitude)>180||
   !Number.isFinite(p.accuracyM)||p.accuracyM<0||p.accuracyM>100000||
   manilaDay(p.timestamp)<payload.from||manilaDay(p.timestamp)>payload.to)
    throw Error('Invalid signed GPS point');
  return Object.freeze({userId:p.userId,recordId:String(p.recordId||'').slice(0,150),
   name:String(p.name||'Member').slice(0,100),kind:p.kind,timestamp:p.timestamp,
   latitude:p.latitude,longitude:p.longitude,accuracyM:p.accuracyM,
   department:String(p.department||'').slice(0,80),
   location:String(p.location||'').slice(0,100),
   source:p.source==='Browser GPS'?'Browser GPS':'Reported GPS'});
 });
 return Object.freeze({events:Object.freeze(events),from:payload.from,to:payload.to,
  truncated:payload.truncated===true,actorId:userId,workspaceId,boardId});
}
export function gpsDistance(a,b){
 const r=Math.PI/180,dlat=(a.latitude-b.latitude)*r,dlon=(a.longitude-b.longitude)*r;
 const h=Math.sin(dlat/2)**2+Math.cos(a.latitude*r)*Math.cos(b.latitude*r)*Math.sin(dlon/2)**2;
 return Math.round(12742000*Math.asin(Math.min(1,Math.sqrt(h))));
}
export function summarizeGps(data,options={}){
 const points=data?.events||[],latest=new Map(),byDay=new Map();
 for(const p of [...points].sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp))){
  if(p.kind==='in'&&!latest.has(p.userId))latest.set(p.userId,p);
  const day=manilaDay(p.timestamp),rows=byDay.get(day)||[];rows.push(p);byDay.set(day,rows);
 }
 const selected=points.filter(p=>options.userId&&p.userId===options.userId)
  .sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp));
 const reference=points.find(p=>p.recordId+':'+p.kind===options.referenceId)||null;
 const radius=Math.max(100,Math.min(50000,Number(options.radius)||10000));
 const distances=reference?[...latest.values()].map(p=>({point:p,metres:gpsDistance(reference,p)})):[];
 const average=points.length?Math.round(points.reduce((n,p)=>n+p.accuracyM,0)/points.length):null;
 const trend=[...byDay].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,rows])=>({
  day,count:rows.length,accuracy:Math.round(rows.reduce((n,p)=>n+p.accuracyM,0)/rows.length)
 }));
 return {points,latest:[...latest.values()],selected,reference,radius,distances,average,trend,
  poor:points.filter(p=>p.accuracyM>200).length};
}
import {mapFrame} from './time-tracker-map.js';
const human=p=>formatTimeTrackerShortDateTime(p.timestamp);
const metric=(name,value)=>'<div class="tt-gps-kpi"><span>'+esc(name)+'</span><strong>'+esc(value)+'</strong></div>';
// CP-SHELL-04 indicator colours: green good, amber fair, red poor GPS accuracy.
const accuracyLevel=metres=>!Number.isFinite(metres)?'none':metres<=50?'good':metres<=150?'fair':'poor';
const list=points=>{
 if(!points.length)return '<p class="tt-gps-empty-list">No signed attendance locations match these filters.</p>';
 return '<ul class="tt-gps-records">'+points.map(p=>
  '<li data-kind="'+(p.kind==='in'?'in':'out')+'"><span class="tt-gps-record-pin is-'+(p.kind==='in'?'in':'out')+'" aria-hidden="true"></span>'+
  '<div class="tt-gps-record-person"><strong>'+esc(p.name)+'</strong>'+
  '<small>'+esc(p.department)+' · '+esc(p.location)+'</small></div>'+
  '<div class="tt-gps-record-fix"><span>'+esc(p.kind==='in'?'Clock in':'Clock out')+
  ' · '+esc(human(p))+'</span><small>'+
  p.latitude.toFixed(6)+', '+p.longitude.toFixed(6)+
  ' · <span class="tt-gps-accuracy is-'+accuracyLevel(p.accuracyM)+'">±'+Math.round(p.accuracyM)+' m</span></small></div>'+
  '<a class="tt-gps-record-link" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" '+
  'title="Opens OpenStreetMap and shares only this selected point with that service" '+
  'href="https://www.openstreetmap.org/?mlat='+p.latitude+'&mlon='+p.longitude+
  '#map=17/'+p.latitude+'/'+p.longitude+'">Open map ↗</a></li>'
 ).join('')+'</ul>';
};

/** Zoomable, north-up plot of authorized event coordinates, without an external map service. */
export function plotGps(points,{zoom=1,theme='map'}={}){
 if(!points.length)return '<div class="tt-gps-map-empty"><strong>No recorded fixes yet</strong>'+
  '<span>Choose a date range and load authorized clock-in or clock-out evidence.</span></div>';
 const validZoom=Number.isFinite(Number(zoom))?Math.max(1,Math.min(4,Number(zoom))):1;
 const dark=theme==='dark';
 const xs=points.map(p=>p.longitude),ys=points.map(p=>p.latitude);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const dx=Math.max(.002,(maxX-minX)*1.3),dy=Math.max(.002,(maxY-minY)*1.3);
 const position=p=>({
  x:Math.max(42,Math.min(758,400+680*(p.longitude-(minX+maxX)/2)/dx)),
  y:Math.max(45,Math.min(335,186-300*(p.latitude-(minY+maxY)/2)/dy))
 });
 const dots=points.map(p=>{
  const xy=position(p),label=p.name+' · '+human(p)+' · '+p.kind;
  return '<g><circle cx="'+xy.x.toFixed(2)+'" cy="'+xy.y.toFixed(2)+
   '" r="'+(p.kind==='in'?11:9)+'" fill="'+(p.kind==='in'?'#16976b':'#3b6fd8')+
   '" stroke="#ffffff" stroke-width="3"/><circle cx="'+xy.x.toFixed(2)+
   '" cy="'+xy.y.toFixed(2)+'" r="2.8" fill="#fff"/>'+
   '<title>'+esc(label)+'</title></g>';
 }).join('');
 const background=dark?'#25313a':'#eaf0e7';
 const grid=dark?'#48575e':'#c9d8d0';
 const contour=dark?'#455f65':'#c4d9d0';
 const roads=dark?'#75838a':'#fff';
 return '<svg class="tt-gps-map-svg" viewBox="0 0 800 390" preserveAspectRatio="xMidYMid meet" '+
  'role="img" aria-label="Recorded GPS coordinate plot, north-up, not satellite imagery">'+
  '<defs><clipPath id="tt-gps-plot-clip"><rect width="800" height="390"/></clipPath></defs>'+
  '<g clip-path="url(#tt-gps-plot-clip)"><rect width="800" height="390" fill="'+background+'"/>'+
  '<g transform="translate(400 195) scale('+validZoom+') translate(-400 -195)">'+
  '<path d="M-20 120 Q180 -40 420 80 T850 60 M-40 275 Q180 100 440 250 T850 190 M-20 350 Q200 205 370 360 T830 305" fill="none" stroke="'+contour+'" stroke-width="54" opacity=".5"/>'+
  '<path d="M-30 145 L180 174 L365 85 L535 205 L845 130 M35 400 L255 285 L460 320 L650 160 L805 -20" fill="none" stroke="'+roads+'" stroke-width="9" opacity=".68"/>'+
  '<path d="M-30 145 L180 174 L365 85 L535 205 L845 130 M35 400 L255 285 L460 320 L650 160 L805 -20" fill="none" stroke="'+grid+'" stroke-width="1.5"/>'+
  '<path d="M0 98H800 M0 196H800 M0 294H800 M160 0V390 M320 0V390 M480 0V390 M640 0V390" fill="none" stroke="'+grid+'" stroke-width="1" stroke-dasharray="4 7"/>'+
  dots+'</g></g></svg>';
}
const mapView=(points,s,data,filters,loading,mapEnabled=false)=>{
 const zoom=Number.isFinite(Number(filters.zoom))?
  Math.max(1,Math.min(4,Number(filters.zoom))):1;
 const theme=filters.theme==='dark'?'dark':'map';
 const records=data?.events||[];
 const inCount=records.filter(p=>p.kind==='in').length;
 const outCount=records.filter(p=>p.kind==='out').length;
 return '<div class="tt-gps-map-shell tt-gps-theme-'+theme+'">'+
  '<div class="tt-gps-map-canvas">'+mapFrame({
   hasPoints:points.length>0,enabled:mapEnabled,scope:'hub',loading})+'</div>'+
  '<div class="tt-gps-map-stats" aria-label="Recorded attendance GPS statistics">'+
  metric('RECORDED',records.length)+metric('CLOCK IN',inCount)+metric('CLOCK OUT',outCount)+
  '<button type="button" class="tt-gps-refresh" data-action="tt-gps-load" '+
  (loading?'disabled ':'')+'title="Refresh signed attendance fixes" aria-label="Refresh signed GPS evidence">↻</button></div>'+
  '<div class="tt-gps-map-modes" role="group" aria-label="Map appearance">'+
  '<button type="button" data-action="tt-gps-theme" data-theme="map" aria-pressed="'+(theme==='map')+
  '" class="'+(theme==='map'?'is-active':'')+'">▧ <span>Map</span></button>'+
  '<button type="button" data-action="tt-gps-theme" data-theme="dark" aria-pressed="'+(theme==='dark')+
  '" class="'+(theme==='dark'?'is-active':'')+'">◐ <span>Dark</span></button>'+
  '<button type="button" disabled aria-disabled="true" '+
  'title="Satellite imagery requires an approved provider; no employee locations are sent to external tiles">◎ <span>Satellite</span></button></div>'+
  (mapEnabled?'':(
   '<div class="tt-gps-map-zoom" role="group" aria-label="Schematic zoom controls">'+
   '<button type="button" data-action="tt-gps-zoom" data-direction="in" aria-label="Zoom in"'+
   (zoom>=4?' disabled':'')+'>+</button>'+
   '<button type="button" data-action="tt-gps-zoom" data-direction="out" aria-label="Zoom out"'+
   (zoom<=1?' disabled':'')+'>−</button></div>'))+
  '<div class="tt-gps-map-footer"><span>'+
   (mapEnabled?'Leaflet / OpenStreetMap · Recorded fixes only':
    'Enable the street map to display geographic locations')+
   '</span></div></div>';
};
const panel=(title,subtitle,body)=>'<div class="tt-gps-panel"><div class="tt-gps-panel-head"><div>'+
 '<h4>'+esc(title)+'</h4><p>'+esc(subtitle)+'</p></div></div>'+body+'</div>';
const bars=items=>'<div class="tt-gps-bars">'+items.map(([label,count,max,suffix=''])=>
 '<div class="tt-gps-bar"><span>'+esc(label)+'</span><progress max="'+
 Math.max(1,max)+'" value="'+Math.max(0,count)+'"></progress><strong>'+
 esc(suffix||count)+'</strong></div>').join('')+'</div>';
const GEOFENCE_WORK_LOCATIONS=Object.freeze(['Office-Base Duty','Local Field Works']);
const GEOFENCE_EXEMPT_LOCATIONS=Object.freeze(
 ['Offsite (Home)','Out of Town Assignment','International Field Assignments']);
const geofenceKindLabel=kind=>kind==='office'?'Office':'Field works';
const geofenceCoord=value=>Number.isFinite(Number(value))?Number(value).toFixed(6):'—';
const geofenceKindOf=workLocation=>workLocation==='Office-Base Duty'?'office':'field';

/** CP-TT-GEOFENCE-SCOPE-01. How a working location is enforced is a property of
 * the location, not of the site, and the two rules are genuinely different:
 *
 *   Office-Base Duty  — universal. Checked for every employee against any
 *                       enabled office site, or the one office they are pinned to.
 *   Local Field Works — assignment-driven. Checked only for an employee pinned to
 *                       a field site; everybody else is not checked at all.
 *
 * Reading "Enforced" on a site row alone cannot tell those apart, which is what
 * this scope vocabulary exists to say out loud, in the table and in the form. */
const GEOFENCE_SCOPES=Object.freeze({
 universal:{label:'Universal',
  hint:'Applies to every employee, pinned or not.'},
 assigned:{label:'Assignment required',
  hint:'Applies only to employees pinned to this site. Everyone else is not checked.'},
 exempt:{label:'Never checked',
  hint:'Clock-in from anywhere; the geofence does not look at these.'}
});
export const geofenceScopeOfWorkLocation=workLocation=>
 workLocation==='Office-Base Duty'?'universal'
 :workLocation==='Local Field Works'?'assigned':'exempt';
const geofenceScopeOfKind=kind=>kind==='office'?'universal':'assigned';
const geofenceBadge=(scope,extra='')=>'<span class="tt-gps-fence-badge is-'+esc(scope)+
 '">'+esc(GEOFENCE_SCOPES[scope]?.label||scope)+(extra?' · '+esc(extra):'')+'</span>';

/** The legend that answers "does this take effect by itself?" before anyone
 * reads a single table row. */
function geofenceScopeLegend(sites,assignments){
 const enabled=sites.filter(x=>x.enabled);
 const offices=enabled.filter(x=>x.kind==='office').length;
 const fields=enabled.filter(x=>x.kind==='field').length;
 const pinned=new Map();
 for(const a of assignments)pinned.set(a.workLocation,(pinned.get(a.workLocation)||0)+1);
 const fieldPins=pinned.get('Local Field Works')||0;
 const officePins=pinned.get('Office-Base Duty')||0;
 const card=(scope,title,body,status,tone)=>
  '<li class="tt-gps-fence-scope is-'+esc(scope)+'">'+
   '<div class="tt-gps-fence-scope-head"><strong>'+esc(title)+'</strong>'+
    geofenceBadge(scope)+'</div>'+
   '<p>'+esc(body)+'</p>'+
   '<p class="tt-gps-fence-scope-status is-'+esc(tone)+'">'+esc(status)+'</p></li>';
 return '<div class="tt-gps-fence-section" aria-labelledby="tt-fence-scope-title">'+
  '<h4 id="tt-fence-scope-title">How each working location is enforced</h4>'+
  '<p class="tt-gps-fence-section-note">A site being <strong>Enforced</strong> does not mean '+
   'everybody is checked against it. The working location decides who the check applies to.</p>'+
  '<ul class="tt-gps-fence-scopes">'+
  card('universal','Office-Base Duty',
   'Every employee is checked. Any enforced office site is accepted, unless the employee is '+
   'pinned to one office — then only that one.',
   offices
    ?offices+' office site'+(offices===1?'':'s')+' enforced'+
     (officePins?' · '+officePins+' employee'+(officePins===1?'':'s')+' pinned to one office':
      ' · nobody pinned, so any of them is accepted')
    :'No enforced office site — Office-Base Duty is not checked for anyone',
   offices?'on':'off')+
  card('assigned','Local Field Works',
   'Only an employee pinned to a field site is checked, and only against that site. '+
   'An employee with no pin can clock in from anywhere.',
   fieldPins
    ?fieldPins+' employee'+(fieldPins===1?'':'s')+' pinned · everyone else is not checked'
    :(fields?'No employee pinned yet — not in effect for anyone':
      'No enforced field site and nobody pinned — not in effect for anyone'),
   fieldPins?'on':'off')+
  card('exempt',GEOFENCE_EXEMPT_LOCATIONS.join(' · '),
   'These working locations are outside the geofence by design.',
   'Never checked, whatever is configured here','off')+
  '</ul></div>';
}

/** CP-TT-GEOFENCE-01 configuration. Latitude first, then longitude, in every
 * form and every table row, matching how the coordinates are written down. */
function geofenceSitesTable(sites,busy){
 if(!sites.length)return '<p class="tt-gps-empty-list">No sites yet. '+
  'Add one below to start enforcing a clock-in radius.</p>';
 const head=['Site','Type','Applies to','Latitude','Longitude','Radius','Pinned','Status',''];
 return '<div class="tt-gps-fence-table" role="table" aria-label="Geofence sites">'+
  '<div class="tt-gps-fence-row tt-gps-fence-head" role="row">'+
  head.map(h=>'<span role="columnheader">'+esc(h)+'</span>').join('')+'</div>'+
  sites.map(site=>{
   const scope=geofenceScopeOfKind(site.kind);
   const pins=Number(site.assignedCount||0);
   // An enforced field site with nobody pinned to it changes nothing: say so on the row
   // rather than leaving "Enforced" to imply a restriction that is not in effect.
   const idle=site.enabled&&scope==='assigned'&&pins===0;
   return '<div class="tt-gps-fence-row'+(idle?' is-idle':'')+'" role="row">'+
   '<span role="cell" data-label="Site"><strong>'+esc(site.name)+'</strong></span>'+
   '<span role="cell" data-label="Type">'+esc(geofenceKindLabel(site.kind))+'</span>'+
   '<span role="cell" data-label="Applies to">'+
    geofenceBadge(scope,scope==='universal'?'all employees':'pinned only')+
    (idle?'<small class="tt-gps-fence-idle">Nobody pinned — not in effect</small>':'')+
    '</span>'+
   '<span role="cell" data-label="Latitude" class="tt-gps-fence-coord">'+esc(geofenceCoord(site.latitude))+'</span>'+
   '<span role="cell" data-label="Longitude" class="tt-gps-fence-coord">'+esc(geofenceCoord(site.longitude))+'</span>'+
   '<span role="cell" data-label="Radius">'+esc(String(site.radiusM))+' m</span>'+
   '<span role="cell" data-label="Pinned">'+esc(String(pins))+'</span>'+
   '<span role="cell" data-label="Status"><span class="tt-gps-fence-state is-'+
    (site.enabled?'on':'off')+'">'+(site.enabled?'Enforced':'Off')+'</span></span>'+
   '<span role="cell" class="tt-gps-fence-actions">'+
    '<button type="button" class="tt-gps-fence-btn" data-action="tt-fence-edit" data-site="'+esc(site.id)+'"'+
     (busy?' disabled':'')+' aria-label="Edit '+esc(site.name)+'">Edit</button>'+
    '<button type="button" class="tt-gps-fence-btn is-danger" data-action="tt-fence-delete" data-site="'+esc(site.id)+'"'+
     (busy?' disabled':'')+' aria-label="Delete '+esc(site.name)+'">Delete</button></span>'+
   '</div>';
  }).join('')+'</div>';
}

function geofenceSiteForm(draft,busy){
 const editing=!!draft.id;
 const value=(key,fallback='')=>draft[key]===undefined||draft[key]===null?fallback:String(draft[key]);
 const kind=value('kind','office');
 return '<form id="tt-fence-site-form" class="tt-gps-fence-form" aria-label="Geofence site">'+
  '<div class="tt-gps-fence-form-head"><h4>'+(editing?'Edit site':'Add a site')+'</h4>'+
   '<p>'+(kind==='office'
    ?'An office site applies to every employee on Office-Base Duty.'
    :'A field site applies only to the employees you pin to it below.')+'</p></div>'+
  '<div class="tt-gps-fence-grid">'+
  '<label for="tt-fence-name">Site name<input id="tt-fence-name" name="name" type="text" '+
   'maxlength="80" required value="'+esc(value('name'))+'" placeholder="Cebu Office"></label>'+
  '<label for="tt-fence-kind">Type<select id="tt-fence-kind" name="kind">'+
   [['office','Office — applies to all employees'],
    ['field','Field works — applies to pinned employees only']].map(([k,label])=>
    '<option value="'+k+'"'+(kind===k?' selected':'')+'>'+label+'</option>').join('')+
   '</select></label>'+
  '<label for="tt-fence-lat">Latitude<input id="tt-fence-lat" name="latitude" type="number" '+
   'step="any" min="-90" max="90" required value="'+esc(value('latitude'))+'" '+
   'placeholder="10.305414412858022"></label>'+
  '<label for="tt-fence-lon">Longitude<input id="tt-fence-lon" name="longitude" type="number" '+
   'step="any" min="-180" max="180" required value="'+esc(value('longitude'))+'" '+
   'placeholder="123.9544408512163"></label>'+
  '<label for="tt-fence-radius">Radius (metres)<input id="tt-fence-radius" name="radius" '+
   'type="number" min="50" max="50000" step="10" required value="'+esc(value('radiusM','400'))+'">'+
   '<small>400 m absorbs normal GPS drift indoors.</small></label>'+
  '<label class="tt-gps-fence-check" for="tt-fence-enabled">'+
   '<input id="tt-fence-enabled" name="enabled" type="checkbox"'+
   (value('enabled','true')==='false'?'':' checked')+'> <span>Enforce this site'+
   '<small>Unchecked keeps the coordinates but stops checking against them.</small></span></label>'+
  '</div>'+
  '<div class="tt-gps-fence-form-actions">'+
   '<button type="submit" class="tt-gps-fence-btn is-primary"'+(busy?' disabled':'')+'>'+
    (editing?'Save site':'Add site')+'</button>'+
   (editing?'<button type="button" class="tt-gps-fence-btn" data-action="tt-fence-cancel"'+
    (busy?' disabled':'')+'>Cancel</button>':'')+'</div></form>';
}

function geofenceAssignForm(geofence,draft,directory,busy){
 const sites=(geofence.sites||[]).filter(x=>x.enabled);
 const location=GEOFENCE_WORK_LOCATIONS.includes(draft.workLocation)
  ?draft.workLocation:GEOFENCE_WORK_LOCATIONS[0];
 const scope=geofenceScopeOfWorkLocation(location);
 const kind=geofenceKindOf(location);
 const choices=sites.filter(x=>x.kind===kind);
 const people=Array.isArray(directory)?directory:[];
 const assignments=Array.isArray(geofence.assignments)?geofence.assignments:[];
 const current=draft.userId
  ?assignments.find(a=>a.userId===draft.userId&&a.workLocation===location):null;
 const clearLabel=scope==='universal'
  ?'No pin — any enforced office site is accepted'
  :'No pin — this employee is not checked at all';
 return '<form id="tt-fence-assign-form" class="tt-gps-fence-form" '+
  'aria-label="Assign a site to an employee">'+
  '<div class="tt-gps-fence-form-head"><h4>Pin an employee to a site</h4>'+
   '<p>Pinning narrows Office-Base Duty to one office. For Local Field Works it is what '+
   'switches the check on at all.</p></div>'+
  '<div class="tt-gps-fence-grid">'+
  '<label for="tt-fence-user">Employee<select id="tt-fence-user" name="userId" required>'+
   '<option value="">Choose an employee</option>'+
   people.map(u=>'<option value="'+esc(u.id)+'"'+(draft.userId===u.id?' selected':'')+'>'+
    esc(u.display_name||u.email||'Workforce member')+'</option>').join('')+
   '</select></label>'+
  '<label for="tt-fence-location">Working location<select id="tt-fence-location" name="workLocation">'+
   GEOFENCE_WORK_LOCATIONS.map(x=>'<option value="'+esc(x)+'"'+
    (location===x?' selected':'')+'>'+esc(x)+'</option>').join('')+
   '</select></label>'+
  '<label for="tt-fence-site">Site<select id="tt-fence-site" name="siteId">'+
   '<option value="">'+esc(clearLabel)+'</option>'+
   choices.map(x=>'<option value="'+esc(x.id)+'"'+(draft.siteId===x.id?' selected':'')+'>'+
    esc(x.name)+' — within '+esc(String(x.radiusM))+' m</option>').join('')+
   '</select></label>'+
  '</div>'+
  '<p class="tt-gps-fence-scope-hint is-'+esc(scope)+'" role="status">'+
   geofenceBadge(scope)+'<span>'+esc(location)+' — '+
   esc(GEOFENCE_SCOPES[scope].hint)+'</span></p>'+
  (current?'<p class="tt-gps-fence-current">Currently pinned to <strong>'+
   esc(current.siteName)+'</strong>. Saving replaces it.</p>':'')+
  '<div class="tt-gps-fence-form-actions">'+
   '<button type="submit" class="tt-gps-fence-btn is-primary"'+(busy?' disabled':'')+
    '>Save pin</button></div>'+
  (choices.length?'':'<p class="tt-gps-note">Add an enforced '+esc(geofenceKindLabel(kind))+
   ' site first.</p>')+'</form>';
}

function geofenceAssignmentList(assignments,busy){
 if(!assignments.length)return '<div class="tt-gps-fence-section">'+
  '<h4>Pinned employees</h4><p class="tt-gps-empty-list">Nobody is pinned to a specific site. '+
  'Office staff may clock in at any enforced office; Local Field Works is not checked '+
  'for anyone until an employee is pinned to a field site.</p></div>';
 return '<div class="tt-gps-fence-section"><h4>Pinned employees <span class="tt-gps-fence-count">'+
  esc(String(assignments.length))+'</span></h4>'+
  '<ul class="tt-gps-fence-assignments">'+assignments.map(a=>{
   const scope=geofenceScopeOfWorkLocation(a.workLocation);
   return '<li>'+
    '<div class="tt-gps-fence-assignment-main"><strong>'+esc(a.name)+'</strong>'+
     '<span>'+esc(a.workLocation)+' → '+esc(a.siteName)+'</span></div>'+
    geofenceBadge(scope)+
    '<span class="tt-gps-fence-actions">'+
     '<button type="button" class="tt-gps-fence-btn" data-action="tt-fence-assign-edit" '+
      'data-user="'+esc(a.userId||'')+'" data-location="'+esc(a.workLocation)+'" '+
      'data-site="'+esc(a.siteId||'')+'"'+(busy?' disabled':'')+
      ' aria-label="Change the pin for '+esc(a.name)+'">Change</button>'+
     '<button type="button" class="tt-gps-fence-btn is-danger" data-action="tt-fence-assign-clear" '+
      'data-user="'+esc(a.userId||'')+'" data-location="'+esc(a.workLocation)+'" '+
      'data-name="'+esc(a.name)+'"'+(busy?' disabled':'')+
      ' aria-label="Remove the pin for '+esc(a.name)+'">Remove</button></span>'+
    '</li>';
  }).join('')+'</ul></div>';
}

function geofencePanel({geofence,draft,assignDraft,busy,error,success,directory}){
 if(!geofence)return '<p class="tt-gps-note">Loading the enforced geofence…</p>';
 const sites=Array.isArray(geofence.sites)?geofence.sites:[];
 const assignments=Array.isArray(geofence.assignments)?geofence.assignments:[];
 const enforced=geofence.enforced===true;
 const mine=Array.isArray(geofence.myAssignments)?geofence.myAssignments:[];
 const banner='<p class="tt-gps-note'+(enforced?' is-enforced':'')+'">'+
  (enforced
   ?'<strong>Clock-in is enforced.</strong> An employee choosing Office-Base Duty or Local Field '+
    'Works must be inside the radius of an approved site, or the clock-in is refused.'
   :'<strong>No site is enforced yet.</strong> Clock-in is accepted from anywhere until at '+
    'least one site below is enforced.')+'</p>';
 const own=mine.length
  ?'<div class="tt-gps-fence-mine"><h4>Your assigned sites</h4>'+
   '<ul class="tt-gps-fence-assignments">'+mine.map(a=>'<li>'+
    '<div class="tt-gps-fence-assignment-main"><strong>'+esc(a.workLocation)+
    '</strong><span>'+esc(a.siteName)+' · within '+esc(String(a.radiusM))+' m of '+
    esc(geofenceCoord(a.latitude))+', '+esc(geofenceCoord(a.longitude))+'</span></div>'+
    geofenceBadge(geofenceScopeOfWorkLocation(a.workLocation))+'</li>').join('')+
   '</ul></div>'
  :'';
 if(geofence.canManage!==true){
  return banner+geofenceScopeLegend(sites,[])+own+
   (sites.length?'<div class="tt-gps-fence-mine"><h4>Approved sites</h4>'+
    '<ul class="tt-gps-fence-assignments">'+sites.filter(x=>x.enabled).map(x=>
     '<li><div class="tt-gps-fence-assignment-main"><strong>'+esc(x.name)+'</strong>'+
     '<span>'+esc(geofenceKindLabel(x.kind))+' · within '+esc(String(x.radiusM))+' m</span></div>'+
     geofenceBadge(geofenceScopeOfKind(x.kind))+'</li>').join('')+'</ul></div>':'');
 }
 return banner+
  (error?'<p class="tt-gps-error" role="alert">'+esc(error)+'</p>':'')+
  (success?'<p class="tt-gps-success" role="status">'+esc(success)+'</p>':'')+
  '<div class="tt-gps-fence-admin">'+
   geofenceScopeLegend(sites,assignments)+
   '<div class="tt-gps-fence-section"><h4>Approved sites</h4>'+
    geofenceSitesTable(sites,busy)+'</div>'+
   geofenceSiteForm(draft||{},busy)+
   geofenceAssignForm(geofence,assignDraft||{},directory,busy)+
   geofenceAssignmentList(assignments,busy)+
  '</div>'+own;
}

export function renderTimeTrackerGps({
 data=null,eligible=false,view='map',filters={},loading=false,error='',now=new Date(),mapEnabled=false,
 geofence=null,geofenceDraft={},geofenceAssignDraft={},geofenceBusy=false,geofenceError='',
 geofenceSuccess='',directory=[]
}={}){
 if(!eligible)return '<section class="tt-gps"><p class="tt-gps-restricted">Privileged GPS authorization required.</p></section>';
 const tab=TT_GPS_VIEWS.includes(view)?view:'map',s=summarizeGps(data,filters);
 const days=timeTrackerGpsWindow(now),users=[...new Map(s.points.map(p=>[p.userId,p.name])).entries()];
 const dataStatus=loading?'Checking signed records…':
  data?'Signed attendance evidence loaded':'Awaiting signed attendance evidence';
 const controls='<div class="tt-gps-controls" aria-label="GPS attendance filters">'+
  '<label for="tt-gps-from">From<input id="tt-gps-from" type="date" value="'+
  esc(filters.from||days.from)+'"></label>'+
  '<label for="tt-gps-to">To<input id="tt-gps-to" type="date" value="'+
  esc(filters.to||days.to)+'"></label>'+
  '<label for="tt-gps-user">Employee<select id="tt-gps-user">'+
  '<option value="">All authorized members</option>'+
  users.map(([id,name])=>'<option value="'+esc(id)+'"'+
  (filters.userId===id?' selected':'')+'>'+esc(name)+'</option>').join('')+
  '</select></label><button type="button" class="tt-gps-load" data-action="tt-gps-load"'+
  (loading?' disabled':'')+'>↻ &nbsp; Load signed evidence</button></div>';
 const legend='<div class="tt-gps-legend"><span><i class="tt-gps-legend-in"></i>Clock in</span>'+
  '<span><i class="tt-gps-legend-out"></i>Clock out</span>'+
  '<span class="tt-gps-legend-accuracy"><b class="tt-gps-accuracy is-good">±50 m or better</b>'+
  '<b class="tt-gps-accuracy is-fair">51–150 m</b><b class="tt-gps-accuracy is-poor">over 150 m</b></span>'+
  '<span>Positions shown only at recorded attendance events</span></div>';
 let content='';
 if(tab==='map')content=mapView(s.points,s,data,filters,loading,mapEnabled)+legend+
  panel('Recorded attendance locations',
   'Signed clock-in and clock-out fixes in the selected date range.',list(s.points));
 if(tab==='geofence'){
  content=geofencePanel({geofence,draft:geofenceDraft,assignDraft:geofenceAssignDraft,
    busy:geofenceBusy,error:geofenceError,success:geofenceSuccess,directory})+
   '<p class="tt-gps-note">The comparison below is ad-hoc measurement against a recorded fix. '+
   'It does not change the enforced rules above.</p>'+
   '<div class="tt-gps-compare-controls"><label for="tt-gps-reference">Reference location<select id="tt-gps-reference">'+
   '<option value="">Choose a recorded fix</option>'+
   s.latest.map(p=>'<option value="'+esc(p.recordId+':'+p.kind)+'"'+
   (filters.referenceId===p.recordId+':'+p.kind?' selected':'')+'>'+esc(p.name)+'</option>').join('')+
   '</select></label><label for="tt-gps-radius">Radius (metres)<input id="tt-gps-radius" type="number" min="100" max="50000" value="'+
   s.radius+'"></label><button type="button" data-action="tt-gps-compare">Compare distances</button></div>'+
   '<div class="tt-gps-kpis">'+metric('INSIDE RADIUS',s.reference?s.distances.filter(x=>x.metres<=s.radius).length:'—')+
   metric('OUTSIDE RADIUS',s.reference?s.distances.filter(x=>x.metres>s.radius).length:'—')+'</div>'+
   mapView(s.latest,s,data,filters,loading,mapEnabled)+legend+
   panel('Distance comparison','Approximate distance between recorded clock-in positions.',list(s.distances.map(x=>x.point)));
 }
 if(tab==='trail')content='<p class="tt-gps-note">The trail contains only clock-in/out fixes, not continuous movement.</p>'+
  mapView(s.selected,s,data,filters,loading,mapEnabled)+legend+
  panel('Attendance event trail','Select a member above to show their recorded event sequence.',
   filters.userId?list(s.selected):'<p class="tt-gps-empty-list">Select an employee to view attendance fixes.</p>');
 if(tab==='accuracy'){
  const bins=[['≤20m',0,20],['20–100m',20,100],['100–500m',100,500],['>500m',500,100001]];
  content='<div class="tt-gps-kpis">'+metric('AVERAGE UNCERTAINTY',s.average===null?'—':'±'+s.average+'m')+
   metric('POOR (>200m)',s.poor)+metric('RECORDED FIXES',s.points.length)+'</div>'+
   panel('GPS accuracy distribution','Measured browser-reported uncertainty at attendance time.',
    bars(bins.map(([label,lo,hi])=>[label,s.points.filter(p=>p.accuracyM>lo&&p.accuracyM<=hi).length,s.points.length])))+
   panel('Fix details','All authorized recorded coordinates for this range.',list(s.points));
 }
 if(tab==='trends')content='<div class="tt-gps-kpis">'+metric('RECORDED EVENTS',s.points.length)+
  metric('DAYS',s.trend.length)+metric('AVERAGE UNCERTAINTY',s.average===null?'—':'±'+s.average+'m')+'</div>'+
  panel('Daily GPS evidence','Average reported location uncertainty by attendance date.',
   bars(s.trend.map(p=>[p.day,p.accuracy,Math.max(1,...s.trend.map(x=>x.accuracy)),'±'+p.accuracy+'m'])))+
  panel('Signed recorded fixes','All authorized clock-in/out events in the selected window.',list(s.points));
 const signed=!!data;
 const clockIns=signed?s.points.filter(p=>p.kind==='in').length:null;
 const members=signed?new Set(s.points.map(p=>p.userId)).size:null;
 const accuracy=signed&&s.average!==null?'±'+s.average+' m':'—';
 const total=signed?s.points.length:'—';
 // CP-SHELL-04: same structure as the other TimeTracker pages: the shell's centred
 // Montserrat page title, a short description, white KPI cards and purple accents.
 const card=(label,value,caption,tone='')=>'<div class="tt-gps-stat'+(tone?' is-'+tone:'')+'">'+
  '<span class="tt-gps-stat-label">'+esc(label)+'</span><strong>'+esc(value===null?'—':value)+
  '</strong><small>'+esc(caption)+'</small></div>';
 const level=signed&&s.average!==null?accuracyLevel(s.average):'none';
 return '<section class="tt-gps tt-gps-command" aria-label="Restricted GPS and Location Hub">'+
  '<header class="tt-gps-heading tt-gps-intro" aria-label="Authorized GPS evidence overview">'+
   '<p>GPS &amp; Location Hub · locations come only from recorded clock-in and clock-out events.</p>'+
   '<div class="tt-gps-status is-'+(loading?'loading':signed?'ready':'waiting')+'" role="status">'+
    '<span class="tt-gps-status-dot" aria-hidden="true"></span><span>'+esc(dataStatus)+'</span></div></header>'+
  '<div class="tt-gps-stats" aria-label="Authorized GPS evidence snapshot">'+
   card('Recorded fixes',total,'Clock-in and clock-out GPS events')+
   card('Clock-ins',clockIns,'Sessions started with a location','in')+
   card('Members',members,'People with recorded locations')+
   card('Avg. uncertainty',accuracy,{good:'Good accuracy',fair:'Fair accuracy',poor:'Poor accuracy'}[level]||'No fixes yet',level==='none'?'':level)+
  '</div>'+
  '<div class="tt-gps-tabs" role="tablist" aria-label="GPS detail views">'+
  [['map','⌖','Live Map'],['geofence','⬡','Geofence'],['trail','⇢','Trail'],
   ['accuracy','⌁','Accuracy'],['trends','↗','Trends']].map(([key,glyph,title])=>
   '<button type="button" role="tab" data-action="tt-gps-view" data-view="'+key+
   '" aria-selected="'+(tab===key)+'" class="tt-gps-tab'+(tab===key?' is-current':'')+'">'+
   '<span aria-hidden="true">'+glyph+'</span>'+title+'</button>').join('')+'</div>'+
  (error?'<p class="tt-gps-error" role="alert">'+esc(error)+'</p>':'')+
  controls+(loading?'<p class="tt-gps-loading" role="status">Checking signed GPS records…</p>':'')+
  content+
  '<p class="tt-gps-note tt-gps-privacy">Every TimeTracker member of this workspace can read these recorded clock-in and clock-out positions, their own and their co-workers&#39;. '+
  'This street map shows recorded event coordinates, not continuous tracking or satellite imagery. The public tile service receives requests for the approximate displayed area after signed GPS authorization.</p>'+
  '</section>';
}
