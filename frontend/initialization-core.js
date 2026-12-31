/**
 * APSYNTRA startup splash: presentation-only startup controller.
 * Never controls session, RBAC, routes or network readiness.
 * The browser paints the logo splash immediately; motion is CSS-only.
 */
const PHASES=Object.freeze({
 startup:'Preparing frontend…',
 authentication:'Restoring signed session…',
 authorization:'Verifying workspace access…',
 workspace:'Opening authorized workspace…'
});
let currentPhase='startup';
let finished=false;
let removePending=null;
export function initializationPhaseLabel(phase){
 return PHASES[phase]||PHASES.startup;
}
export function setInitializationPhase(phase){
 if(finished||typeof document==='undefined')return;
 const node=document.getElementById('apsyntra-init');
 if(!node)return;
 currentPhase=Object.hasOwn(PHASES,phase)?phase:'startup';
 node.dataset.phase=currentPhase;
 const label=node.querySelector('#apsyntra-init-phase');
 if(label&&label.textContent!==PHASES[currentPhase])label.textContent=PHASES[currentPhase];
}
export function startInitialization(){
 if(finished||typeof document==='undefined')return;
 const overlay=document.getElementById('apsyntra-init');
 if(!overlay)return;
 setInitializationPhase('startup');
 // The splash is the one-line A with CSS-only motion: nothing to download,
 // nothing to await. Reduced motion keeps the finished A still (handled in CSS).
 overlay.dataset.graphics=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'reduced':'logo';
}
export function finishInitialization(){
 if(finished)return;
 finished=true;
 if(typeof document==='undefined')return;
 const overlay=document.getElementById('apsyntra-init');
 if(!overlay)return;
 overlay.setAttribute('aria-hidden','true');
 overlay.classList.add('aps-init-exiting');
 // A finished loading UI must not intercept newly ready app interactions.
 overlay.inert=true;
 const remove=()=>{
  overlay.removeEventListener('transitionend',onEnd);
  if(removePending!==null)window.clearTimeout(removePending);
  removePending=null;
  overlay.remove();
 };
 const onEnd=event=>{if(event.target===overlay)remove();};
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||
    document.hidden){remove();return;}
 overlay.addEventListener('transitionend',onEnd);
 removePending=window.setTimeout(remove,280);
}
