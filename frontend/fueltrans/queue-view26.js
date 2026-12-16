// CP-FT-UI-26: reference (Monday.com) Ticket Queue, My Claimed Tickets and ticket view.
// Query shaping and presentation projections only. Supabase RLS stays authoritative.
import {STATUS,CLIENTS,statusOf,priorityOf,titleOf} from './ticket-domain.js';
import {buildQueueFiltersQuery} from './queue-filters15.js';
import {projectTicketTimers} from './timer-domain.js';
import {CLIENT_LOGOS} from './create-ticket-view.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ACTIVE_STATUSES=Object.freeze(STATUS.filter(status=>status!=='Resolved'));
export const QUEUE_TABS=Object.freeze(['active','resolved']);
export const CLAIMED_TABS=Object.freeze(['active','completed']);
/** Roles that can claim tickets (canClaim) and therefore see My Claimed Tickets. */
export const CLAIMING_ROLES=Object.freeze(['admin','global_l1_support','local_l2_support']);

export function canViewClaimed(member){
 return member?.enabled===true&&member?.status==='active'&&CLAIMING_ROLES.includes(member?.role);
}

/** Fresh, independent filter state for one list view. */
export function defaultListFilters(){
 return {tab:'active',search:'',client:'all',priority:'all',system:'all',from:'',to:'',archived:false,page:0,claim:{scope:'all',engineerId:''}};
}

const quotedList=list=>`in.(${list.map(value=>`"${value}"`).join(',')})`;

/** Active = every non-resolved workflow status; Resolved/Completed = Resolved. */
export function applyStatusTab(query,tab){
 const q=new URLSearchParams(query);
 if(tab==='resolved'||tab==='completed')q.set('status','eq.Resolved');
 else if(tab==='active')q.set('status',quotedList(ACTIVE_STATUSES));
 else throw Error('Unknown ticket tab.');
 return q.toString();
}

/** Restrict a ticket query to tickets the user holds as L1 or L2, keeping any keyword search. */
export function restrictToClaimant(query,userId){
 if(!UUID.test(String(userId||'')))throw Error('Verified user required.');
 const q=new URLSearchParams(query);
 const mine=`assigned_l1.eq.${userId},assigned_l2.eq.${userId}`;
 const search=q.get('or');
 if(search){q.delete('or');q.set('and',`(or(${mine}),or${search})`);}
 else q.set('or',`(${mine})`);
 return q.toString();
}

/** Count-only variant of a list query: same filters, one id, no payload transfer. */
export function countQuery(query){
 const q=new URLSearchParams(query);
 q.set('select','id');q.set('limit','1');q.set('offset','0');
 return q.toString();
}

/** Build the page query for a list view (Ticket Queue or My Claimed Tickets). */
export function buildListQuery({kind,filters,member,userId,limit=25}){
 if(!['queue','claimed'].includes(kind))throw Error('Unknown ticket list.');
 const tab=filters.tab;
 if(!(kind==='queue'?QUEUE_TABS:CLAIMED_TABS).includes(tab))throw Error('Unknown ticket tab.');
 let q=buildQueueFiltersQuery({workspaceId:member.workspace_id,member,status:'all',search:filters.search,
  archived:kind==='queue'&&filters.archived===true,page:filters.page,limit,client:filters.client,
  priority:filters.priority,system:filters.system,from:filters.from,to:filters.to,sort:'recent'});
 q=applyStatusTab(q,tab);
 if(kind==='claimed'){
  q=restrictToClaimant(q,userId);
  // A resolved ticket stays credited to its engineer after an administrator archives it.
  if(tab==='completed'){const p=new URLSearchParams(q);p.delete('archived');q=p.toString();}
 }
 return q;
}

/** Active-queue badge query: same client scope rules as the queue, no other filters. */
export function buildActiveBadgeQuery(member){
 const q=buildQueueFiltersQuery({workspaceId:member.workspace_id,member,status:'all',page:0,limit:1});
 return countQuery(applyStatusTab(q,'active'));
}

export function badgeTone(count){return Number(count)>0?'alert':'idle';}

export function clientLogo(client){
 const code=String(client||'').toUpperCase();
 return CLIENTS.includes(code)?{code,src:CLIENT_LOGOS[code]}:{code:code||'—',src:null};
}

export function shortDate(value){
 const date=new Date(value);
 return Number.isFinite(date.getTime())?date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
}
export function longDateTime(value){
 const date=new Date(value);
 return Number.isFinite(date.getTime())?date.toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'—';
}
export function relativeAge(value,now=Date.now()){
 const time=new Date(value).getTime();
 if(!Number.isFinite(time))return '';
 const seconds=Math.max(0,Math.floor((now-time)/1000));
 if(seconds<60)return 'just now';
 const minutes=Math.floor(seconds/60);if(minutes<60)return `${minutes}m ago`;
 const hours=Math.floor(minutes/60);if(hours<24)return `${hours}h ago`;
 return `${Math.floor(hours/24)}d ago`;
}

function personName(value){
 if(!value)return null;
 if(typeof value==='string')return UUID.test(value)?null:value;
 return value.name||value.email||null;
}

/** Card + ticket-view projection. Timer values are presentation-only. */
export function ticketViewModel(ticket,now=Date.now()){
 const payload=ticket?.payload&&typeof ticket.payload==='object'?ticket.payload:{};
 const status=statusOf(ticket);
 const priority=priorityOf(ticket);
 const timers=projectTicketTimers(ticket,now);
 const unassigned=!ticket?.assigned_l1&&!ticket?.assigned_l2;
 const responseWaiting=timers.response.status==='not_started'&&status!=='Resolved';
 return {
  id:String(ticket?.id||''),
  number:String(ticket?.ticket_number||payload.ticketId||ticket?.id||'—'),
  title:titleOf(ticket),
  summary:String(payload.issueDetails||payload.description||'').replace(/\s+/g,' ').trim(),
  description:String(payload.issueDetails||payload.description||''),
  client:clientLogo(ticket?.client_code||payload.client),
  station:String(payload.stationName||payload.stationId||'Not specified'),
  stationId:String(payload.stationId||''),
  impact:String(payload.impactLevel||'Not recorded'),
  system:String(payload.systemType||'—'),
  category:String(payload.category||''),
  status,
  statusClass:status.toLowerCase().replace(/[^a-z0-9]/g,'-'),
  priority,
  priorityClass:priority.toLowerCase().replace(/[^a-z0-9]/g,'-'),
  created:shortDate(ticket?.created_at),
  createdLong:longDateTime(ticket?.created_at),
  handover:payload.handoverFlag===true,
  unassigned,
  responseWaiting,
  responseLabel:responseWaiting?(unassigned?'Waiting for claim':'Waiting for acceptance'):timers.response.status==='running'?'Active response segment':'Last response segment',
  ageRunning:timers.age.status==='running',
  assignedL1:ticket?.assigned_l1?(personName(payload.assignedL1)||'Assigned engineer'):null,
  assignedL2:ticket?.assigned_l2?(personName(payload.assignedL2)||'Assigned engineer'):null,
  reportedBy:personName(payload.reportedBy)||'—',
  remoteAccess:remoteAccessOf(payload)
 };
}

/** AnyDesk details are shown only when the ticket record already carries them. */
export function remoteAccessOf(payload){
 const source=payload?.remoteAccess&&typeof payload.remoteAccess==='object'?payload.remoteAccess:payload||{};
 const pos=String(source.posAnydeskId||source.posAnyDeskId||'').trim();
 const bos=String(source.bosAnydeskId||source.bosAnyDeskId||'').trim();
 const password=String(source.anydeskPassword||source.anyDeskPassword||'').trim();
 return pos||bos||password?{pos,bos,password}:null;
}

/** Group digits like "176 373 6202" for AnyDesk IDs; other values are left alone. */
export function groupDigits(value){
 const text=String(value||'');
 return /^\d{7,12}$/.test(text)?text.replace(/^(\d{3})(\d{3})(\d+)$/,'$1 $2 $3'):text;
}

/** Timeline: newest first, with work-update text merged into its activity entry. */
export function activityTimeline(payload){
 const activity=Array.isArray(payload?.activity)?payload.activity:[];
 const updates=Array.isArray(payload?.updates)?payload.updates:[];
 const used=new Set();
 const items=activity.map((entry,index)=>{
  let message=String(entry?.message||'');
  if(entry?.type==='comment_added'){
   const match=updates.findIndex((update,i)=>!used.has(i)&&update?.timestamp===entry.timestamp);
   if(match>=0){used.add(match);message=String(updates[match].message||message);}
  }
  return {index,type:String(entry?.type||'activity'),title:String(entry?.title||entry?.type||'Activity'),
   message,actor:personName(entry?.actor)||'—',timestamp:entry?.timestamp||null};
 });
 updates.forEach((update,i)=>{
  if(used.has(i))return;
  items.push({index:items.length,type:'comment_added',title:'Message added',message:String(update?.message||''),
   actor:personName(update?.author)||'—',timestamp:update?.timestamp||null});
 });
 const time=item=>{const t=new Date(item.timestamp).getTime();return Number.isFinite(t)?t:0;};
 const ordered=items.sort((a,b)=>time(a)-time(b)||a.index-b.index);
 return ordered.map((item,i)=>({...item,origin:i===0,latest:i===ordered.length-1})).reverse();
}
