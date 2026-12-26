/** Central TimeTracker presentation-only Philippine clock formatting.
 * Persisted instants, arithmetic, audit values, and RPC contracts remain unchanged.
 */
const ZONE='Asia/Manila';
const clockMinutes=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hour12:true});
const clockSeconds=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
const fullDate=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,month:'short',day:'numeric',year:'numeric'});
const shortDate=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,month:'short',day:'numeric'});
const valid=value=>value instanceof Date?Number.isFinite(value.getTime()):
  (typeof value==='string'||typeof value==='number')&&Number.isFinite(new Date(value).getTime());
export function formatTimeTrackerClock(value,{seconds=false}={}){
  if(!valid(value))return '—';
  return (seconds?clockSeconds:clockMinutes).format(new Date(value));
}
export function formatTimeTrackerDateTime(value,{seconds=false}={}){
  if(!valid(value))return '—';
  const date=fullDate.format(new Date(value));
  return date+', '+formatTimeTrackerClock(value,{seconds});
}
export function formatTimeTrackerShortDateTime(value){
  if(!valid(value))return '—';
  const date=shortDate.format(new Date(value));
  return date+', '+formatTimeTrackerClock(value);
}
/** CP-TT-LOG-EDIT-01: with {seconds:true} the caller accepts and always
 * receives HH:MM:SS, so a correction can be made to the exact second.
 * Without it the behaviour is unchanged: minute precision only. */
export function parseTimeTrackerClockInput(value,{seconds=false}={}){
  const text=String(value??'').trim();
  const pattern=seconds
    ?/^(0?[1-9]|1[0-2]):([0-5]\d)(?::([0-5]\d))?\s*(AM|PM)$/i
    :/^(0?[1-9]|1[0-2]):([0-5]\d)()\s*(AM|PM)$/i;
  const m=pattern.exec(text);
  if(m){
    const hour=(Number(m[1])%12)+(m[4].toUpperCase()==='PM'?12:0);
    const base=String(hour).padStart(2,'0')+':'+m[2];
    return seconds?base+':'+(m[3]||'00'):base;
  }
  const machine=seconds
    ?/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(text)
    :/^([01]\d|2[0-3]):([0-5]\d)$/.exec(text);
  if(machine)return seconds?machine[1]+':'+machine[2]+':'+(machine[3]||'00'):text;
  throw Error(seconds?'Enter a valid time, such as 07:30:45 PM.':'Enter a valid time, such as 07:30 PM.');
}
/** Renders whatever precision it is given: HH:MM or HH:MM:SS. */
export function formatTimeTrackerWallClock(value){
  const seconds=/^\d{1,2}:\d{2}:\d{2}$/.test(String(value??'').trim());
  try {
    const machine=parseTimeTrackerClockInput(value,{seconds});
    const hour=Number(machine.slice(0,2));
    return String(hour%12||12).padStart(2,'0')+machine.slice(2)+(hour<12?' AM':' PM');
  }catch{return '—';}
}
export function formatTimeTrackerAdminWallDateTime(value){
  const m=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(value??''));
  if(!m)return '';
  const clock=m[2]+':'+m[3]+(m[4]?':'+m[4]:'');
  return m[1]+' '+formatTimeTrackerWallClock(clock);
}
export function parseTimeTrackerAdminWallDateTime(value,{seconds=false}={}){
  const text=String(value??'').trim();
  const m=/^(\d{4}-\d{2}-\d{2})\s+(.+)$/.exec(text);
  if(!m)throw Error(seconds
    ?'Enter a Philippine date and 12-hour time, e.g. 2026-11-20 07:30:45 PM.'
    :'Enter a Philippine date and 12-hour time, e.g. 2026-11-20 07:30 PM.');
  return m[1]+'T'+parseTimeTrackerClockInput(m[2],{seconds});
}
