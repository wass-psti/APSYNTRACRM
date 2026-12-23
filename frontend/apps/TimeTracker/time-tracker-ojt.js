/** Shared OJT login: one existing GoTrue actor, dropdown-selected TimeTracker subidentities.
 * Selecting a name attributes attendance; it does not create another Auth account.
 * The signed PostgreSQL RPCs independently validate the shared account and intern roster.
 */
import {timeTrackerWorkNoteRule} from '../../time-tracker-offsite-note.js';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Existing verified company login: ojt@watchdogautomation.com.ph.
 * TimeTracker application role remains Employee; department is OJT.
 */
export const TIMETRACKER_SHARED_OJT_USER_ID='d613280d-907b-418f-b872-c0f6dd53e580';
export function isEligibleTimeTrackerSharedOjtAccount(member){
 return member?.id===TIMETRACKER_SHARED_OJT_USER_ID &&
  member?.role==='Employee' &&
  typeof member?.department==='string' &&
  member.department.trim().toLocaleLowerCase()==='ojt';
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const fail=m=>{throw Error(m)};
const validTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
/** Read-only server-derived policy. No fallback to the shared login's policy. */
export function projectOjtShiftPolicy(raw){
 if(!raw||!['standard','extended','flexible'].includes(raw.rule)||
  !validTime(raw.shiftCreditStart)||!validTime(raw.regularShiftEnd)||!validTime(raw.scheduledCutoff)||
  Date.parse(raw.shiftCreditStart)>Date.parse(raw.regularShiftEnd)||
  Date.parse(raw.regularShiftEnd)>Date.parse(raw.scheduledCutoff)||
  !Number.isInteger(raw.requestedOtMinutes)||raw.requestedOtMinutes<0||raw.requestedOtMinutes>1200||
  !Number.isInteger(raw.paidOtMinutes)||raw.paidOtMinutes<0||raw.paidOtMinutes>raw.requestedOtMinutes||
  !Number.isSafeInteger(raw.scheduledRegularMs)||raw.scheduledRegularMs<0||
  raw.scheduledOtMs!==raw.paidOtMinutes*60000||
  raw.scheduledTotalMs!==raw.scheduledRegularMs+raw.scheduledOtMs)return null;
 const hasFinal=raw.policyVersion!=null||raw.creditedRegularMs!=null||raw.creditedOtMs!=null||raw.creditedTotalMs!=null;
 if(hasFinal&&(raw.policyVersion!=='CP-TT-UNIFIED-OJT-POLICY-01'||
  !Number.isSafeInteger(raw.creditedRegularMs)||raw.creditedRegularMs<0||raw.creditedRegularMs>raw.scheduledRegularMs||
  !Number.isSafeInteger(raw.creditedOtMs)||raw.creditedOtMs<0||raw.creditedOtMs>raw.scheduledOtMs||
  !Number.isSafeInteger(raw.creditedTotalMs)||raw.creditedTotalMs!==raw.creditedRegularMs+raw.creditedOtMs))return null;
 return Object.freeze({rule:raw.rule,shiftCreditStart:raw.shiftCreditStart,regularShiftEnd:raw.regularShiftEnd,
  scheduledCutoff:raw.scheduledCutoff,requestedOtMinutes:raw.requestedOtMinutes,paidOtMinutes:raw.paidOtMinutes,
  scheduledRegularMs:raw.scheduledRegularMs,scheduledOtMs:raw.scheduledOtMs,scheduledTotalMs:raw.scheduledTotalMs,
  ...(hasFinal?{policyVersion:raw.policyVersion,creditedRegularMs:raw.creditedRegularMs,creditedOtMs:raw.creditedOtMs,creditedTotalMs:raw.creditedTotalMs}:{})});
}
/** Project only signed display metadata; never retain private audit payloads. */
export function projectOjtAttendanceMetadata(raw){
 if(!raw||typeof raw!=='object')return {};
 const text=(v,max)=>typeof v==='string'?v.slice(0,max):'';
 const m=raw.manualEntry;
 const manualEntry=m&&text(m.addedByName,100)&&validTime(m.addedAt)?
  Object.freeze({addedByName:text(m.addedByName,100),addedByRole:text(m.addedByRole,80),reason:text(m.reason,500),addedAt:m.addedAt}):null;
 const noteHistory=Object.freeze((Array.isArray(raw.noteHistory)?raw.noteHistory:[]).slice(-20)
  .filter(h=>h&&validTime(h.changedAt)&&text(h.changedByName,100))
  .map(h=>Object.freeze({previous:text(h.previous,500),note:text(h.note,500),changedByName:text(h.changedByName,100),
   changedByRole:text(h.changedByRole,80),changedAt:h.changedAt})));
 return {...(manualEntry?{manualEntry}:{}),noteHistory,
  ...(Number.isSafeInteger(raw.revision)&&raw.revision>=1?{revision:raw.revision,noteCorrectionAvailable:true}:{})};
}
/** Same arrival classification as regular employees; signed intern rules take priority.
 * Legacy rows retain the prior Standard arrival convention, not today's roster rule. */
export function timeTrackerOjtArrival(clockIn,policy){
 const t=Date.parse(clockIn);
 if(!Number.isFinite(t))return {classification:'Unknown',lateMinutes:0};
 const pht=new Date(t+8*3600000),minute=pht.getUTCHours()*60+pht.getUTCMinutes();
 if(policy?.rule==='flexible')return {classification:'Flexible',lateMinutes:0};
 const cutoff=policy?.rule==='extended'?600:480;
 return {classification:minute>cutoff?'Late':'On time',lateMinutes:Math.max(0,minute-cutoff)};
}
const same=(r,s)=>r?.actorId===s.userId&&r?.workspaceId===s.workspaceId&&
 r?.boardId===s.boardId;
const scoped=a=>a&&uuid.test(a.userId||'')&&uuid.test(a.workspaceId||'')&&uuid.test(a.boardId||'');
const safeName=n=>typeof n==='string'&&n.trim().length>=2&&n.trim().length<=100;
const sharedModes=['PERSONAL','SHARED_LOGIN','SHARED_DISABLED'];
export function ojtClosureLabel(method){
 switch(method){
  case 'nine_credited_hours': return 'Automatic – Nine credited hours';
  case 'approved_overtime': return 'Automatic – Approved overtime';
  case 'intern': return 'Manual – Intern';
  case 'administrator': return 'Manual – Administrator';
  default: return 'Unknown – Historical record without sufficient provenance';
 }
}
export function projectOjtRoster(raw,scope){
 if(!scoped(scope)||raw?.contract!=='tt-ojt-roster-1'||!same(raw,scope)||
  !sharedModes.includes(raw.mode)||!Array.isArray(raw.interns)||raw.interns.length>300)
  fail('Verified OJT roster unavailable');
 const seen=new Set(),names=new Set();
 const interns=raw.interns.map(i=>{
  if(!uuid.test(i?.id||'')||!safeName(i.name)||seen.has(i.id)||
    names.has(i.name.trim().toLocaleLowerCase()))fail('Invalid signed OJT roster');
  seen.add(i.id);names.add(i.name.trim().toLocaleLowerCase());
  return Object.freeze({id:i.id,name:i.name.trim()});
 });
 if(raw.mode!=='SHARED_LOGIN'&&interns.length)fail('Inactive OJT roster cannot expose identities');
 return Object.freeze({mode:raw.mode,interns:Object.freeze(interns)});
}
export function projectOjtAdmin(raw,scope){
 if(!scoped(scope)||raw?.contract!=='tt-ojt-admin-1'||!same(raw,scope)||
   !Array.isArray(raw.groups)||raw.groups.length>150)fail('Verified OJT admin roster unavailable');
 const groups=new Set();
 return Object.freeze({groups:Object.freeze(raw.groups.map(g=>{
  if(!uuid.test(g?.userId||'')||groups.has(g.userId)||typeof g.enabled!=='boolean'||
    !Array.isArray(g.interns)||g.interns.length>300)fail('Invalid OJT admin group');
  groups.add(g.userId);
  const seen=new Set();
  const interns=g.interns.map(i=>{
   if(!uuid.test(i?.id||'')||!safeName(i.name)||typeof i.active!=='boolean'||
    seen.has(i.id))fail('Invalid OJT admin identity');
   seen.add(i.id);return Object.freeze({id:i.id,name:i.name,active:i.active});
  });
  return Object.freeze({userId:g.userId,enabled:g.enabled,interns:Object.freeze(interns)});
 }))});
}
export function projectOjtAttendance(raw,scope,internId){
 if(!scoped(scope)||!uuid.test(internId||'')||raw?.contract!=='tt-ojt-attendance-1'||
  !same(raw,scope)||raw?.internId!==internId||!safeName(raw.name)||
  !Array.isArray(raw.records)||raw.records.length>50)
  fail('Verified intern attendance unavailable');
 const seen=new Set(),records=raw.records.map(x=>{
  if(!uuid.test(x?.id||'')||seen.has(x.id)||!validTime(x.clockIn)||
    (x.clockOut!==null&&!validTime(x.clockOut))||
    (x.clockOut!==null&&Date.parse(x.clockOut)<Date.parse(x.clockIn))||
    typeof x.location!=='string'||x.location.length>100||
    (x.workNote!==null&&typeof x.workNote!=='string'))
   fail('Invalid intern attendance record');
  seen.add(x.id);
  return Object.freeze({id:x.id,clockIn:x.clockIn,clockOut:x.clockOut,closureMethod:x.closureMethod,scheduledCutoff:x.scheduledCutoff,
   ...(x.shiftPolicy!=null?{shiftPolicy:projectOjtShiftPolicy(x.shiftPolicy)}:{}),
   ...projectOjtAttendanceMetadata(x.attendanceMetadata),location:x.location,workNote:x.workNote||'',status:x.clockOut?'Completed':'Active'});
 });
 if(records.filter(x=>x.status==='Active').length>1)
  fail('Conflicting OJT sessions require administrator review');
 return Object.freeze({internId,name:raw.name,records:Object.freeze(records),
  active:records.find(x=>x.status==='Active')||null});
}
/** Reconcile the intern-specific Clock with the signed OJT rows used by Log.
 * The shared-read response is already actor/workspace/board scoped. Filter by
 * immutable intern UUID only; never attribute attendance by display name.
 */
export function reconcileOjtAttendanceSnapshot(personal,sharedRead,internId){
 if(!uuid.test(internId||'')||personal?.internId!==internId||
   !Array.isArray(personal.records))fail('Verified intern attendance scope mismatch');
 if(!sharedRead||sharedRead.internId!==internId||
   !Array.isArray(sharedRead.internAttendance))
  fail('Signed shared OJT attendance snapshot unavailable');
 const records=sharedRead.internAttendance.filter(row=>row?.internId===internId).map(row=>{
  if(!uuid.test(row?.id||'')||!safeName(row.name)||!validTime(row.clockIn)||
    (row.clockOut!==null&&!validTime(row.clockOut))||
    (row.clockOut!==null&&Date.parse(row.clockOut)<Date.parse(row.clockIn))||
    typeof row.location!=='string'||row.location.length>100||
    (row.workNote!==null&&typeof row.workNote!=='string'))
   fail('Invalid signed intern Clock record');
  return Object.freeze({id:row.id,name:row.name,clockIn:row.clockIn,
   clockOut:row.clockOut,closureMethod:row.closureMethod,scheduledCutoff:row.scheduledCutoff,location:row.location,workNote:row.workNote||'',
   ...(row.shiftPolicy!=null?{shiftPolicy:projectOjtShiftPolicy(row.shiftPolicy)}:{}),
   ...projectOjtAttendanceMetadata(row.attendanceMetadata||row),status:row.clockOut?'Completed':'Active'});
 });
 records.sort((a,b)=>Date.parse(b.clockIn)-Date.parse(a.clockIn));
 const limited=records.slice(0,50);
 if(limited.filter(row=>row.status==='Active').length>1)
  fail('Conflicting OJT sessions require administrator review');
 return Object.freeze({...personal,records:Object.freeze(limited),
  active:limited.find(row=>row.status==='Active')||null,sharedRead});
}
/** Reject asynchronous Clock reads after identity, route, workspace or tab changes. */
export function isCurrentOjtClockRead({
 selectedAtRead,currentSelected,selectedId,currentSelectedId,currentIdentityId,
 sessionAtRead,currentSessionId,scope,currentScope,routeAtRead,currentRoute,runAtRead,currentRun,view
}={}){
 return !!selectedAtRead&&selectedAtRead===currentSelected&&uuid.test(selectedId||'')&&
  selectedId===currentSelectedId&&selectedId===currentIdentityId&&
  typeof sessionAtRead==='string'&&sessionAtRead===currentSessionId&&
  scoped(scope)&&scoped(currentScope)&&scope.userId===currentScope.userId&&
  scope.workspaceId===currentScope.workspaceId&&scope.boardId===currentScope.boardId&&
  routeAtRead===currentRoute&&runAtRead===currentRun&&view==='clock';
}

export function projectOjtAdminAttendance(raw,scope){
 if(!scoped(scope)||raw?.contract!=='tt-ojt-admin-attendance-1'||!same(raw,scope)||
   !Array.isArray(raw.records)||raw.records.length>100)fail('Signed intern report unavailable');
 const ids=new Set();
 return Object.freeze({records:Object.freeze(raw.records.map(x=>{
  if(!uuid.test(x?.id||'')||!uuid.test(x?.internId||'')||ids.has(x.id)||
    !safeName(x.name)||!validTime(x.clockIn)||
    (x.clockOut!==null&&!validTime(x.clockOut))||
     (x.clockOut!==null&&Date.parse(x.clockOut)<Date.parse(x.clockIn)))
    fail('Invalid OJT admin attendance row');
  ids.add(x.id);
  return Object.freeze({id:x.id,internId:x.internId,name:x.name,
   clockIn:x.clockIn,clockOut:x.clockOut,...(x.closureMethod?{closureMethod:x.closureMethod}:{}),
   ...(x.shiftPolicy!=null?{shiftPolicy:projectOjtShiftPolicy(x.shiftPolicy)}:{}),location:String(x.location||''),
    workNote:typeof x.workNote==='string'?x.workNote.slice(0,500):'',
    ...projectOjtAttendanceMetadata(x.attendanceMetadata),revision:Number.isSafeInteger(x.revision)&&x.revision>=1?x.revision:null});
 }))});
}
export class TimeTrackerOjtClient{
 constructor({auth,api}){this.auth=auth;this.api=api;}
 async identity(scope){
  if(!scoped(scope))fail('Signed OJT workspace and board required');
  const [u,ctx]=await Promise.all([this.auth.getVerifiedUser(),this.api.context()]);
  if(!this.auth.isSignedIn||u?.id!==scope.userId||
    ctx?.user_id!==scope.userId||ctx?.workspace_id!==scope.workspaceId||
    ctx?.profile?.status!=='active')fail('OJT session or workspace changed');
 }
 async perform(scope,method,args,project){
  await this.identity(scope);
  const response=await this.api.rpc(method,{p_board_id:scope.boardId,...args},
    {retryUnauthorized:false});
  await this.identity(scope);
  return project?project(response):response;
 }
 roster(s){return this.perform(s,'timetracker_ojt_roster',{},v=>projectOjtRoster(v,s));}
 admin(s){return this.perform(s,'timetracker_ojt_admin_snapshot',{},v=>projectOjtAdmin(v,s));}
 adminAttendance(s){
  return this.perform(s,'timetracker_ojt_admin_attendance',{},
   v=>projectOjtAdminAttendance(v,s));
 }
 async mutateAdminRecord(s,{recordId,action,patch={},reason='',expectedRevision}={}){
  if(!uuid.test(recordId||'')||
    !['correct-time','edit','delete'].includes(action)||
    !Number.isSafeInteger(expectedRevision)||expectedRevision<1||
    !patch||typeof patch!=='object'||Array.isArray(patch))
   fail('Select a current signed intern attendance record');
  return this.perform(s,'timetracker_ojt_admin_mutate',{
   p_record_id:recordId,p_action:action,p_patch:patch,
   p_reason:String(reason||'').trim().slice(0,500),
   p_expected_revision:expectedRevision
  },v=>{
   if(v?.contract!=='tt-ojt-admin-mutate-1'||v.mode!=='COMMITTED'||
     !same(v,s)||v.actorId!==s.userId||v.recordId!==recordId||
     v.action!==action||v.revision!==expectedRevision+1||
     !validTime(v.committedAt))
    fail('Signed OJT administrative mutation receipt unverified');
   return Object.freeze(v);
  });
 }
 async lateRules(s){
  return this.perform(s,'timetracker_ojt_late_rules',{},v=>{
   if(v?.contract!=='tt-ojt-late-rules-1'||!same(v,s)||!Array.isArray(v.interns)||v.interns.length>1000||
    v.interns.some(i=>!uuid.test(i?.id||'')||!safeName(i.name)||!['standard','extended','flexible'].includes(i.rule)))
    fail('Signed OJT rules unavailable');
   return v.interns.map(i=>Object.freeze({id:i.id,name:i.name,rule:i.rule}));
  });
 }
 async setLateRule(s,{internId,expectedRule,rule,reason}){
  if(!uuid.test(internId||'')||![expectedRule,rule].every(v=>['standard','extended','flexible'].includes(v))||
   !String(reason||'').trim()||String(reason).length>500)fail('Invalid OJT late rule or reason');
  return this.perform(s,'timetracker_ojt_late_rule_set',{p_intern_id:internId,p_expected_rule:expectedRule,p_rule:rule,p_reason:reason},v=>{
   if(v?.contract!=='tt-ojt-late-rule-1'||!same(v,s)||v.internId!==internId||v.rule!==rule)fail('Unverified OJT rule receipt');
   return v;
  });
 }
 async correctNote(s,{recordId,revision,note,reason}){
  if(!uuid.test(recordId||'')||!Number.isSafeInteger(revision)||revision<1||
   !String(note||'').trim()||String(note).length>500||!String(reason||'').trim()||String(reason).length>500)fail('Invalid offsite note correction');
  return this.perform(s,'timetracker_ojt_note_correct',{p_record_id:recordId,p_expected_revision:revision,p_note:note,p_reason:reason},v=>{
   if(v?.contract!=='tt-ojt-note-correct-1'||!same(v,s)||v.recordId!==recordId||v.revision!==revision+1)fail('Unverified note correction receipt');
   return v;
  });
 }
 async setGroup(s,userId,enabled){
  if(!uuid.test(userId||'')||typeof enabled!=='boolean')fail('OJT account required');
  return this.perform(s,'timetracker_ojt_group_set',
   {p_shared_user_id:userId,p_enabled:enabled},
   v=>{if(v?.contract!=='tt-ojt-admin-write-1'||v.workspaceId!==s.workspaceId||
       v.boardId!==s.boardId||v.userId!==userId||v.enabled!==enabled)fail('OJT group write unverified');return v});
 }
 async setIntern(s,{userId,id=null,name,active=true}={}){
  name=String(name??'').trim();
  if(!uuid.test(userId||'')||(id!==null&&!uuid.test(id))||!safeName(name)||
    typeof active!=='boolean')fail('A valid intern name and status are required');
  return this.perform(s,'timetracker_ojt_intern_set',
   {p_shared_user_id:userId,p_intern_id:id,p_name:name,p_active:active},
   v=>{if(v?.contract!=='tt-ojt-admin-write-1'||v.workspaceId!==s.workspaceId||
      v.boardId!==s.boardId||!uuid.test(v.internId||'')||v.active!==active)fail('OJT identity write unverified');return v});
 }
 snapshot(s,internId){
  if(!uuid.test(internId||''))fail('Select an active intern');
  return this.perform(s,'timetracker_ojt_snapshot',
   {p_intern_id:internId},v=>projectOjtAttendance(v,s,internId));
 }
 async commit(s,internId,{action,recordId=null,location,geo,workNote=''}={}){
  if(!uuid.test(internId||'')||!['clock-in','clock-out'].includes(action)||
    (recordId!==null&&!uuid.test(recordId))||!geo||geo.status!=='captured')
   fail('Select an intern and provide a fresh GPS fix');
  return this.perform(s,'timetracker_ojt_commit',
   {p_intern_id:internId,p_action:action,p_record_id:recordId,
    p_location:location,p_geo:geo,p_work_note:String(workNote||'').trim()},
   v=>{
    if(v?.contract!=='tt-ojt-commit-1'||v.mode!=='COMMITTED'||
       !same(v,s)||v.internId!==internId||v.action!==action||
       !uuid.test(v.recordId||'')||!validTime(v.committedAt))
     fail('OJT attendance receipt could not be verified');
    return Object.freeze(v);
   });
 }
}
const stamp=x=>x?new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',
 month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(x)):'—';
const locationOptions=['Office-Base Duty','Offsite (Home)','Local Field Works',
 'Out of Town Assignment','International Field Assignments'];
export function renderTimeTrackerOjtClock({
 roster=null,selected=null,attendance=null,busy=false,error='',success='',workPlanDraft='',
 locationSelection='Office-Base Duty',geoProgress=''
}={}){
 const disabled=busy?' disabled':'';
 let html='<section class="tt-ojt" aria-label="Individual OJT attendance">'+
  '<div class="tt-ojt-header"><div><p>TIME TRACKER / OJT</p>'+
  '<h3>Intern attendance</h3><span>Use the existing company login and select your name.</span></div>';
 if(selected&&!attendance?.active)html+='<button type="button" class="secondary" data-action="tt-ojt-leave"'+disabled+
  '>Switch intern</button>';
 html+='</div>';
 // CP-TT-FIELD-LOCATION-01: the note rule is shared with the signed clock screen.
 const noteRule=timeTrackerWorkNoteRule(locationSelection);
 const planError=!!noteRule.message&&error===noteRule.message;
 if(error&&!planError)html+='<p class="tt-ojt-error" role="alert">'+esc(error)+'</p>';
 if(success)html+='<p class="tt-ojt-success" role="status">'+esc(success)+'</p>';
 if(roster?.mode==='SHARED_DISABLED')
  return html+'<p role="status">This shared OJT login is disabled or no longer eligible. Contact a TimeTracker administrator.</p></section>';
 if(roster?.mode==='SERVICE_UNAVAILABLE')
  return html+'<p role="alert">The signed OJT attendance service is unavailable. Standard attendance remains disabled for this shared account.</p></section>';
 if(roster?.mode==='SETUP_REQUIRED')
  return html+'<p role="status">The shared OJT roster has not been enabled yet. Ask a TimeTracker administrator to enable the existing company login and add intern names.</p></section>';
 if(!selected){
  html+='<div class="tt-ojt-session"><h4>Choose your name to continue</h4>'+
   '<label for="tt-ojt-intern-select">Intern name</label>'+
   '<select id="tt-ojt-intern-select"'+disabled+' required>'+
    '<option value="">Choose an intern</option>'+
    (roster?.interns||[]).map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+'</option>').join('')+
   '</select>'+
   ((roster?.interns||[]).length?
    '<p>Select your name. Your attendance history will load automatically; GPS is requested only when you start or end a session.</p>':
    '<p>No active interns are registered yet. Ask the TimeTracker administrator to add your name.</p>')+
   '</div>';
  return html+'</section>';
 }
 const active=attendance?.active||null;
 const activeNoteRule=timeTrackerWorkNoteRule(active?.location);
 html+='<div class="tt-ojt-selected"><span class="tt-ojt-avatar">'+
   esc(selected.name[0]?.toUpperCase()||'O')+'</span><div><strong>'+
   esc(selected.name)+'</strong><small>Selected intern</small></div></div>'+
   '<div class="tt-ojt-session"><strong>'+ (active?'Active session':'Ready to start')+
   '</strong><p>'+(active?'Clocked in '+esc(stamp(active.clockIn))+
    ' · '+esc(active.location):'GPS is requested only when starting or ending a session.')+'</p>'+
   (active?'':'<label for="tt-ojt-location">Work Location</label>')+
   (active?'<p class="tt-ojt-current-location">Work Location: '+esc(active.location)+'</p>':
    '<select id="tt-ojt-location"'+disabled+'>'+
     locationOptions.map(v=>'<option value="'+esc(v)+'"'+
       (v===locationSelection?' selected':'')+'>'+esc(v)+'</option>').join('')+
     '</select>')+
   (active?(activeNoteRule.visible?'<div class="tt-ojt-work-plan"><strong>'+esc(activeNoteRule.label)+'</strong><p>'+esc(active.workNote||'')+'</p></div>':''):
    '<div id="tt-ojt-note-wrap"'+(noteRule.visible?'':' hidden')+' data-tt-note-kind="'+esc(noteRule.kind||'')+'"><label for="tt-ojt-note"><span id="tt-ojt-note-label">'+esc(noteRule.label)+'</span> (required)</label>'+
    '<textarea id="tt-ojt-note"'+(noteRule.required?' required':'')+' maxlength="500" rows="'+(noteRule.kind==='field-location'?'2':'3')+'" aria-describedby="tt-ojt-work-plan-validation" placeholder="'+esc(noteRule.placeholder)+'">'+esc(workPlanDraft)+'</textarea><p id="tt-ojt-work-plan-validation" class="tt-work-plan-validation" role="alert"'+(planError?'':' hidden')+'>'+esc(noteRule.message)+'</p></div>')+
   (busy&&geoProgress?'<p class="tt-ojt-geo-progress" role="status" aria-live="polite">'+
     esc(geoProgress)+'</p>':'')+
   '<button type="button" class="tt-ojt-clock-button" data-action="tt-ojt-clock"'+disabled+'>'+
     (busy?(geoProgress?'Locating…':'Saving…'):active?'End Session':'Start Session')+'</button></div>';
 html+='<div class="tt-ojt-history"><h4>My attendance</h4>'+
  '<table><thead><tr><th>Clock in</th><th>Clock out</th><th>Location</th></tr></thead><tbody>'+
  (attendance?.records?.length?
    attendance.records.map(x=>'<tr><td>'+esc(stamp(x.clockIn))+'</td><td>'+
     esc(stamp(x.clockOut))+'</td><td>'+esc(x.location)+'</td></tr>').join(''):
    '<tr><td colspan="3">No attendance records yet.</td></tr>')+
  '</tbody></table></div></section>';
 return html;
}
export function renderTimeTrackerOjtAdmin({admin=null,attendance=null,employees=[],search='',busy=false}={}){
 if(!admin)return '<section class="tt-ojt-admin"><h4>OJT Interns</h4>'+
  '<p>Intern roster management is unavailable until the signed OJT service is deployed.</p></section>';
 const users=employees.filter(isEligibleTimeTrackerSharedOjtAccount);
 const configured=new Set(admin.groups.map(x=>x.userId));
 const q=String(search||'').trim().toLocaleLowerCase();
 const disabled=busy?' disabled':'';
 const matchAttrs=name=>' data-tt-employee-search-row data-search-text="'+esc(name.toLocaleLowerCase())+'"'+(!name.toLocaleLowerCase().includes(q)?' hidden':'');
 const edit='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 5H5v14h14v-7M13 11l6-6 2 2-6 6-4 1z"/></svg>';
 return '<section class="tt-ojt-admin" aria-label="OJT intern roster management">'+
  '<div class="tt-ojt-admin-head"><h4>OJT Interns</h4>'+
   '<p>Interns pick their name from a shared login before clocking in.</p>'+
   '<button type="button" data-action="tt-ojt-late-rules"'+disabled+'>Manage intern late rules</button></div>'+
  '<div class="tt-ojt-unconfigured">'+
   users.filter(x=>!configured.has(x.id)).map(x=>
    '<div><strong>'+esc(x.name)+'</strong>'+
    '<button type="button" data-action="tt-ojt-group-enable" data-ojt-user="'+esc(x.id)+
    '"'+disabled+'>Enable OJT login</button></div>').join('')+'</div>'+
  admin.groups.map(g=>{
   const user=users.find(x=>x.id===g.userId);
   return '<article class="tt-ojt-admin-group"><header><div><strong>'+
    esc(user?.name||'OJT account')+'</strong><small class="tt-ojt-login-status'+(g.enabled?' is-enabled':'')+'">'+
    (g.enabled?'Shared login enabled':'Shared login disabled')+'</small></div>'+
    '<button type="button" data-action="tt-ojt-group-toggle" data-ojt-user="'+
    esc(g.userId)+'" data-ojt-enabled="'+String(!g.enabled)+'"'+disabled+'>'+
    (g.enabled?'Disable OJT login':'Enable OJT login')+'</button></header>'+
    '<div class="tt-ojt-admin-people">'+
     g.interns.map(i=>'<div'+matchAttrs(i.name)+'><span class="tt-ojt-avatar" aria-hidden="true">'+esc(i.name[0]?.toUpperCase()||'O')+
      '</span><strong>'+esc(i.name)+'</strong>'+(!i.active?'<small>Inactive</small>':'')+
      '<button type="button" class="tt-employee-icon" data-action="tt-ojt-intern-edit" data-ojt-user="'+
      esc(g.userId)+'" data-ojt-id="'+esc(i.id)+'" aria-label="'+esc('Edit '+i.name)+'" title="'+esc('Edit '+i.name)+'"'+disabled+'>'+edit+'</button></div>').join('')+
    '</div><button type="button" class="tt-ojt-add" data-action="tt-ojt-intern-add" data-ojt-user="'+
    esc(g.userId)+'"'+disabled+'>+ Add intern</button></article>';
  }).join('')+
  // Intern attendance is reviewed in the Log page, not duplicated here.
  '</section>';
}
