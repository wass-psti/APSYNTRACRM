// INTRACOM v1.4 frontend prototype. No network or identity API.
export const DEPARTMENTS = Object.freeze([
  'Management', 'Sales & Marketing', 'Engineering & Technical Services', 'IT',
  'HR & Administration', 'Finance & Accounting', 'Procurement & Logistics'
]);
export const HR = 'HR & Administration';
export const TYPES = Object.freeze(['Topic', 'Issue', 'Request', 'Decision']);
export const PRIORITIES = Object.freeze(['Low', 'Normal', 'High']);
export const STATUSES = Object.freeze(['Open', 'In Progress', 'Waiting for Input', 'Closed']);
export const OUTCOMES = Object.freeze(['Resolved', 'Decision Recorded', 'Discussion Completed', 'Duplicate', 'Withdrawn']);
export const QUALIFYING = Object.freeze(OUTCOMES.slice(0, 3));
export const PEOPLE = Object.freeze([
  {id:'demo-1',name:'Demo Sales',department:DEPARTMENTS[1],company:'Watchdog Automation Sales & Services',office:'Cebu'},
  {id:'demo-2',name:'Demo Engineer',department:DEPARTMENTS[2],company:'PLC Systems Technik, Inc.',office:'Manila'},
  {id:'demo-3',name:'Demo IT',department:'IT',company:'Watchdog Automation OPC',office:'Cebu'},
  {id:'demo-4',name:'Demo HR',department:HR,company:'Watchdog Automation OPC',office:'Cebu'}
]);
export const dateInManila = (value = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'
}).format(new Date(value));
const clean = value => String(value ?? '').trim();
const requireField = (condition, message) => { if (!condition) throw new Error(message); };
const person = id => PEOPLE.find(user => user.id === id);
const dateValue = value => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const dateTime = value => new Date(value).toISOString();
const groupVisible = thread => thread.department !== HR;
const sameAudience = (a,b) => groupVisible(a) === groupVisible(b);
const nextEvent = (thread, kind, actor, at, detail = '') => ({
  id:thread.id + ':' + (thread.history.length + 1),kind,actor,at,detail
});
function activity(thread, kind, actor, at, detail, changes = {}) {
  return {...thread,...changes,readBy:[actor],lastActivity:at,history:[...thread.history,nextEvent(thread,kind,actor,at,detail)]};
}
export function makeThread(input, {id, actor, now = new Date()} = {}) {
  const at = dateTime(now);
  requireField(id && person(actor), 'Select a synthetic author.');
  requireField(DEPARTMENTS.includes(input.department), 'Choose an owning workspace.');
  requireField(TYPES.includes(input.type), 'Choose a thread type.');
  requireField(clean(input.title) && clean(input.body), 'Title and description are required.');
  requireField(PRIORITIES.includes(input.priority || 'Normal'), 'Choose a priority.');
  requireField(!input.owner || person(input.owner), 'Choose a synthetic owner.');
  requireField(dateValue(input.targetDate), 'Enter a valid target date.');
  const base = {id,reference:'IC-' + id,department:input.department,publicationDepartment:input.department,
    type:input.type,title:clean(input.title),body:clean(input.body),priority:input.priority || 'Normal',
    tags:clean(input.tags).split(',').map(clean).filter(Boolean),related:clean(input.related),attachment:clean(input.attachment),mentions:[...new Set((Array.isArray(input.mentions)?input.mentions:[input.mentions]).filter(id=>person(id)))],revisions:[],status:'Open',author:actor,owner:input.owner || '',
    targetDate:input.targetDate || '',nextAction:clean(input.nextAction),waitingOn:'',waitingFor:'',waitingSince:'',
    createdAt:at,lastActivity:at,replies:[],history:[],resolutions:[],followers:[...new Set([actor,input.owner].filter(Boolean))],
    muted:[],readBy:[],pinned:false};
  return activity(base,'Published',actor,at,'Thread published.');
}
export function addReply(thread, input, actor, now = new Date()) {
  requireField(thread.status !== 'Closed','Closed threads are read-only.');
  requireField(person(actor) && clean(input.body),'Reply text is required.');
  requireField(!input.quote || thread.replies.some(reply => reply.id === input.quote && !reply.hidden),'Choose an existing visible reply.');
  const at = dateTime(now);
  const reply = {id:thread.id + ':reply:' + (thread.replies.length + 1),author:actor,body:clean(input.body),
    quote:input.quote || '',at,hidden:false,attachment:clean(input.attachment),mentions:[...new Set((Array.isArray(input.mentions)?input.mentions:[input.mentions]).filter(id=>person(id)))],publicationDepartment:thread.department};
  return activity(thread,'Reply',actor,at,reply.id,{replies:[...thread.replies,reply]});
}
export function changeThread(thread, input, {actor, now = new Date(), threads = []} = {}) {
  requireField(person(actor),'Select a synthetic actor.');
  const at = dateTime(now);
  if (input.action === 'pin') {
    return activity(thread,thread.pinned?'Unpinned':'Pinned',actor,at,'Demo workspace pin changed.',{pinned:!thread.pinned});
  }
  if (input.action === 'request-reopen') {
    requireField(thread.status === 'Closed' && clean(input.reason),'A closed thread and reopening reason are required.');
    return activity(thread,'Reopening requested',actor,at,clean(input.reason));
  }
  if (input.action === 'reopen') {
    requireField(thread.status === 'Closed','Only closed threads can reopen.');
    requireField(clean(input.reason),'A reopening reason is required.');
    requireField(!input.owner || person(input.owner),'Choose a synthetic owner.');
    requireField(dateValue(input.targetDate),'Enter a valid target date.');
    return activity(thread,'Reopened',actor,at,clean(input.reason),{status:'Open',owner:input.owner ?? thread.owner,
      targetDate:input.targetDate ?? thread.targetDate,waitingOn:'',waitingFor:'',waitingSince:''});
  }
  requireField(thread.status !== 'Closed','Closed threads are read-only.');
  if (input.action === 'request-close') {
    requireField(OUTCOMES.includes(input.outcome) && clean(input.summary),'Choose a proposed outcome and summary.');
    return activity(thread,'Closure requested',actor,at,input.outcome+': '+clean(input.summary));
  }
  if (input.action === 'edit') {
    requireField(clean(input.body),'Description is required.');
    return activity(thread,'Edited',actor,at,'Description revised.',{body:clean(input.body),revisions:[...thread.revisions,{body:thread.body,actor,at}]});
  }
  if (input.action === 'hide-reply') {
    requireField(clean(input.reason) && thread.replies.some(r=>r.id===input.reply && !r.hidden),'Choose a visible reply and enter a moderation reason.');
    return activity(thread,'Reply hidden',actor,at,clean(input.reason),{replies:thread.replies.map(r=>r.id===input.reply?{...r,hidden:true,hiddenBy:actor,hiddenAt:at,hiddenReason:clean(input.reason)}:r)});
  }
  if (input.action === 'close') {
    requireField(OUTCOMES.includes(input.outcome) && clean(input.summary),'Choose an outcome and enter a resolution summary.');
    if (input.outcome === 'Duplicate') requireField(threads.some(other => other.id === input.duplicate && other.id !== thread.id && sameAudience(thread,other)),'Choose a different canonical thread in the same audience.');
    const qualifying = QUALIFYING.includes(input.outcome);
    const credited = qualifying ? input.credited || thread.owner : '';
    requireField(!qualifying || person(credited),'Choose the employee credited with the outcome.');
    requireField(!qualifying || credited === thread.owner || clean(input.overrideReason),'Explain the attribution override.');
    const resolution = {id:thread.id + ':closure:' + (thread.resolutions.length + 1),outcome:input.outcome,
      summary:clean(input.summary),duplicate:input.outcome === 'Duplicate' ? input.duplicate : '',
      credited,overrideReason:clean(input.overrideReason),closer:actor,at};
    return activity(thread,'Closed',actor,at,resolution.summary,{status:'Closed',resolutions:[...thread.resolutions,resolution]});
  }
  if (input.action === 'transfer') {
    requireField(DEPARTMENTS.includes(input.department) && sameAudience(thread,{department:input.department}),'Choose a destination in the same demo audience.');
    requireField(!input.owner || person(input.owner)?.department === input.department,'Choose a destination owner or leave unassigned.');
    return activity(thread,'Transferred',actor,at,thread.department + ' → ' + input.department,
      {department:input.department,owner:input.owner || '',status:'Open',waitingOn:'',waitingFor:'',waitingSince:'',
        followers:[...new Set([...thread.followers,input.owner].filter(Boolean))]});
  }
  requireField(input.action === 'update','Choose a workflow action.');
  const status = input.status ?? thread.status, owner = input.owner ?? thread.owner;
  const priority = input.priority ?? thread.priority;
  requireField(PRIORITIES.includes(priority),'Choose a priority.');
  requireField(STATUSES.slice(0,3).includes(status),'Choose an active status.');
  requireField(!owner || person(owner),'Choose a synthetic owner.');
  requireField(status !== 'In Progress' || thread.type !== 'Issue' || owner,'Assign an owner before starting an issue.');
  requireField(dateValue(input.targetDate),'Enter a valid target date.');
  const waitingOn = clean(input.waitingOn ?? thread.waitingOn), waitingFor = clean(input.waitingFor ?? thread.waitingFor);
  requireField(status !== 'Waiting for Input' || waitingOn && waitingFor,'Waiting for Input requires a person/team and input description.');
  return activity(thread,'Updated',actor,at,status,{status,owner,priority,targetDate:input.targetDate ?? thread.targetDate,
    nextAction:clean(input.nextAction ?? thread.nextAction),waitingOn:status === 'Waiting for Input' ? waitingOn : '',
    waitingFor:status === 'Waiting for Input' ? waitingFor : '',
    waitingSince:status === 'Waiting for Input' ? thread.waitingSince || at : '',
    followers:[...new Set([...thread.followers,owner].filter(Boolean))]});
}
export function findThreads(threads, filters = {}) {
  const query = clean(filters.query).toLowerCase();
  const result = threads.filter(thread => {
    if (filters.groupOnly && !groupVisible(thread)) return false;
    for (const key of ['department','type','priority','status','owner']) if (filters[key] && thread[key] !== filters[key]) return false;
    if (filters.start && dateInManila(thread.createdAt) < filters.start || filters.end && dateInManila(thread.createdAt) > filters.end) return false;
    const searchable = [thread.reference,thread.title,thread.body,...thread.tags,...thread.replies.filter(r=>!r.hidden).map(r=>r.body),
      ...thread.resolutions.map(r=>r.summary)].join(' ').toLowerCase();
    return !query || searchable.includes(query);
  });
  return result.sort((a,b) => {
    if (filters.sort === 'relevance' && query) {
      const rank = t => t.reference.toLowerCase() === query ? 3 : t.title.toLowerCase().includes(query) ? 2 : 1;
      if (rank(a) !== rank(b)) return rank(b) - rank(a);
    }
    return b.lastActivity.localeCompare(a.lastActivity) || a.id.localeCompare(b.id);
  });
}
// Capture once for the demo morning snapshot. Live views use current threads.
export function captureToolbox(threads, now = new Date()) {
  return {asOf:dateTime(now),rows:structuredClone(threads.filter(groupVisible))};
}
export function toolboxQueues(snapshot, {department='',owner=''} = {}) {
  const rows = snapshot.rows.filter(t => (!department || t.department === department) && (!owner || t.owner === owner));
  const day = dateInManila(snapshot.asOf);
  const dueRank=t=>!t.targetDate?0:t.targetDate<day?2:t.targetDate===day?1:0;
  const closedAt=t=>t.resolutions.at(-1)?.at||t.lastActivity;
  function compare(status,a,b){
    if(status==='Closed')return closedAt(b).localeCompare(closedAt(a)) || a.id.localeCompare(b.id);
    if(status==='Open')return Number(b.priority==='High')-Number(a.priority==='High') || Number(!b.owner)-Number(!a.owner) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
    if(status==='Waiting for Input')return a.waitingSince.localeCompare(b.waitingSince) || a.id.localeCompare(b.id);
    return dueRank(b)-dueRank(a) || b.lastActivity.localeCompare(a.lastActivity) || a.id.localeCompare(b.id);
  }
  return Object.fromEntries(STATUSES.map(status => [status,rows.filter(t=>t.status===status).sort((a,b)=>compare(status,a,b))]));
}
export function participation(threads,{start='',end='',department='',company='',office=''}={}) {
  const scores = new Map();
  const seen = new Set();
  function count(id,author,at,workspace,kind) {
    const user = person(author),day = dateInManila(at);
    if (!user || seen.has(id) || workspace === HR || department && workspace !== department ||
      start && day < start || end && day > end || company && user.company !== company || office && user.office !== office) return;
    seen.add(id);
    const row = scores.get(author) || {id:author,name:user.name,department:user.department,threads:0,replies:0,total:0};
    row[kind]++;row.total++;scores.set(author,row);
  }
  for (const t of threads.filter(groupVisible)) {
    count(t.id,t.author,t.createdAt,t.publicationDepartment,'threads');
    for (const r of t.replies.filter(r=>!r.hidden)) count(r.id,r.author,r.at,r.publicationDepartment,'replies');
  }
  return [...scores.values()].sort((a,b)=>b.total-a.total || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
export function recognition(threads,month,{finalizedThreadIds=[]}={}) {
  const start = month+'-01';
  const next = new Date(start+'T00:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);next.setUTCDate(0);
  const end = next.toISOString().slice(0,10);
  const rows = participation(threads,{start,end}).map(row=>({...row,closures:0,points:row.total,evidence:[]}));
  for (const t of threads.filter(groupVisible)) {
    if (finalizedThreadIds.includes(t.id)) continue;
    const cutoffEvents = t.history.filter(event=>dateInManila(event.at)<=end);
    const lifecycle = cutoffEvents.filter(event=>['Closed','Reopened'].includes(event.kind)).at(-1);
    if (lifecycle?.kind !== 'Closed') continue;
    const closure = t.resolutions.filter(r=>dateInManila(r.at)<=end).at(-1);
    if (!closure || dateInManila(closure.at).slice(0,7)!==month || !QUALIFYING.includes(closure.outcome)) continue;
    const row=rows.find(r=>r.id===closure.credited);
    if (row) {row.closures++;row.points+=5;row.evidence.push(t.id);}
  }
  const eligible=rows.filter(r=>r.total>0 && r.closures>0).sort((a,b)=>b.points-a.points || b.closures-a.closures || b.total-a.total || a.id.localeCompare(b.id));
  const tied=(a,b)=>a.points===b.points && a.closures===b.closures && a.total===b.total;
  return eligible.map(row=>({...row,tied:eligible.some(other=>other.id!==row.id && tied(row,other))}));
}
