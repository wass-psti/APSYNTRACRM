/**
 * CP-CRM-LANDING-01: where the CRM opens.
 *
 * A phone browser restores its last tab with the old address, so people were
 * returned to whichever app they used last. On a phone, coming back now opens
 * Home. These keep their place: refreshing the page, a link someone opens
 * (any address other than the page they left), and an app-icon shortcut.
 * After an expired session, signing in also opens Home, on every device.
 */
export const LAST_PLACE_KEY='apsyntra.last-place.v1';
export const PHONE_QUERY='(max-width: 810px)';
const MINUTE=60000;
/** Closed and opened again: the tab was away for at least this long. */
export const REOPENED_MS=MINUTE;
/** Refreshed, or put to sleep by the phone: only a real break counts. */
export const BREAK_MS=30*MINUTE;
const home=hash=>!hash||hash==='#'||hash==='#/'||hash==='#/overview';

export function readLastPlace(storage){
 try{
  const value=JSON.parse(storage?.getItem(LAST_PLACE_KEY)||'null');
  return typeof value?.hash==='string'&&Number.isFinite(value.at)?value:null;
 }catch{return null;}
}
export function rememberPlace(storage,hash,now=Date.now()){
 try{storage?.setItem(LAST_PLACE_KEY,JSON.stringify({hash:String(hash||''),at:now}));}
 catch{/* Without storage the CRM opens the address it is given. */}
}
/** True when a page that is loading now should open Home instead of `hash`. */
export function shouldOpenHome({hash,last,now=Date.now(),phone=false,navigation='navigate',discarded=false,shortcut=false}={}){
 if(!phone||shortcut||home(hash)||!last||last.hash!==hash)return false;
 const away=now-last.at;
 return away>=(navigation==='reload'||discarded?BREAK_MS:REOPENED_MS);
}
/** True when `hash` is simply where the person was, not a link they followed. */
export const isLastPlace=(storage,hash)=>readLastPlace(storage)?.hash===hash;

/**
 * Keeps the last place up to date and, on a phone, returns to Home when the
 * CRM is opened again after a break while its page was still in memory.
 * `canLeave` says whether leaving would lose unfinished work.
 */
export function watchLanding({win=window,storage,active,canLeave,goHome}){
 const doc=win.document;let hiddenAt=null;
 const note=()=>{if(active())rememberPlace(storage,win.location.hash);};
 const hide=()=>{hiddenAt??=Date.now();note();};
 const show=()=>{
  const away=hiddenAt===null?0:Date.now()-hiddenAt;hiddenAt=null;
  if(away>=BREAK_MS&&active()&&win.matchMedia(PHONE_QUERY).matches&&!home(win.location.hash)&&canLeave())goHome();
 };
 doc.addEventListener('visibilitychange',()=>doc.visibilityState==='hidden'?hide():show());
 win.addEventListener('pagehide',hide);
 win.addEventListener('pageshow',event=>{if(event.persisted)show();});
 win.addEventListener('hashchange',note);
 return note;
}
