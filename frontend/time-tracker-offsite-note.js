/** Work-location note rule; identity must come from the verified signed account. */
const HOME_LOCATION='Offsite (Home)';
/** The one work location whose note is a work plan rather than a place. */
export const TT_HOME_LOCATION=HOME_LOCATION;
const HOME_NOTE_EXEMPT_EMAILS=new Set([
 'asenagan@watchdogautomation.com.ph',
 'mvasquez@watchdogautomation.com.ph'
]);
// These IDs belong to the two existing exempt auth.users accounts. Only a
// user ID from the server-verified TimeTracker snapshot may be passed here.
const HOME_NOTE_EXEMPT_USER_IDS=new Set([
 'df04e803-faed-4ee1-bf9b-4e32884e90a4',
 '5655922e-bb42-45e4-bf8b-348a0bf77f3a'
]);
export function isTimeTrackerHomeNoteRequired(location,verifiedEmail,verifiedUserId){
 if(location!==HOME_LOCATION)return false;
 const email=typeof verifiedEmail==='string'?verifiedEmail.trim().toLowerCase():'';
 // An explicitly verified email is authoritative. The ID fallback applies
 // only if the verified profile omitted its optional email field.
 if(email)return !HOME_NOTE_EXEMPT_EMAILS.has(email);
 const userId=typeof verifiedUserId==='string'?verifiedUserId.trim().toLowerCase():'';
 return !HOME_NOTE_EXEMPT_USER_IDS.has(userId);
}

/**
 * Volatile, signed-scope work-plan draft. Never persists a draft in browser
 * storage or sends one to the attendance server before a Clock In request.
 * One draft at a time prevents a shared-OJT intern from seeing another's text.
 */
export function createTimeTrackerWorkNoteDraft(){
 let draft=null;
 const key=scope=>{
  if(!scope||!['userId','workspaceId','boardId'].every(field=>
   typeof scope[field]==='string'&&scope[field].length>0))return null;
  const internId=scope.internId??'';
  if(typeof internId!=='string')return null;
  return JSON.stringify([scope.userId,scope.workspaceId,scope.boardId,internId]);
 };
 return Object.freeze({
  read(scope){
   const k=key(scope);
   return k&&draft?.key===k?draft.text:'';
  },
  write(scope,text){
   const k=key(scope);
   if(!k)return;
   draft={key:k,text:String(text??'').slice(0,500)};
  },
  clear(scope=null){
   if(scope===null||key(scope)===draft?.key)draft=null;
  }
 });
}

/** CP-TT-FIELD-LOCATION-01: a field work location must name the place.
 *
 * Decided 2026-12-23 with the product owner. An employee who clocks in for
 * field work states where they will actually be ("Shangri-La Mactan, Cebu").
 * The GPS fix is NOT required to match that place: people type it before
 * travelling. Where a site is pinned in Geofence the existing radius check
 * still applies, unchanged by this rule.
 *
 * The place is stored in the same signed `workNote` the Offsite (Home) work
 * plan uses, so it needs no new column and HR's existing note correction
 * applies to it. Only the label, placeholder and validation text differ.
 */
export const TT_FIELD_LOCATIONS=Object.freeze([
 'Local Field Works','Out of Town Assignment','International Field Assignments'
]);

const FIELD_LABEL='Specific Field Works Location';
const FIELD_PLACEHOLDER='Where exactly will you be working? e.g. Shangri-La Mactan, Cebu';
const PLAN_LABEL='Work Plan';
const PLAN_PLACEHOLDER='Describe your offsite work plan';

/** Is this location one that must name the place of work? */
export function isTimeTrackerFieldLocation(location){
 return TT_FIELD_LOCATIONS.includes(location);
}

/**
 * The single rule every clock-in path shares: whether the note field is shown,
 * whether it is required, and how it is labelled for this work location.
 *
 * `verifiedEmail` / `verifiedUserId` must come from the server-verified
 * TimeTracker snapshot; they exempt two accounts from the Home work plan only.
 * Field locations have no exemptions.
 */
export function timeTrackerWorkNoteRule(location,verifiedEmail,verifiedUserId){
 if(isTimeTrackerFieldLocation(location))return Object.freeze({
  kind:'field-location',visible:true,required:true,
  label:FIELD_LABEL,placeholder:FIELD_PLACEHOLDER,
  message:FIELD_LABEL+' is required for '+location+'.'
 });
 if(location===HOME_LOCATION){
  const required=isTimeTrackerHomeNoteRequired(location,verifiedEmail,verifiedUserId);
  return Object.freeze({
   kind:'work-plan',visible:required,required,
   label:PLAN_LABEL,placeholder:PLAN_PLACEHOLDER,
   message:PLAN_LABEL+' is required for Offsite (Home).'
  });
 }
 return Object.freeze({
  kind:null,visible:false,required:false,
  label:PLAN_LABEL,placeholder:PLAN_PLACEHOLDER,message:''
 });
}

/** True when this clock-in may not proceed without a note. */
export function isTimeTrackerWorkNoteRequired(location,verifiedEmail,verifiedUserId){
 return timeTrackerWorkNoteRule(location,verifiedEmail,verifiedUserId).required;
}

/** Column heading / detail label for a stored note, by the record's location. */
export function timeTrackerWorkNoteLabel(location){
 return isTimeTrackerFieldLocation(location)?FIELD_LABEL:PLAN_LABEL;
}
