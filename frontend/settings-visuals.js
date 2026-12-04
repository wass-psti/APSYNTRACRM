/** CP-SETTINGS-VIS01 — settings-only SVG decoration and interruptible entrance motion.
 * No changes to identity, token access, verification requests or backend state.
 */
import {lucideSvgMarkup} from './lucide-icons.js?v=cp-crm-icon-01b';
const iconNames=Object.freeze({
 shield:'shield-check',
 user:'user',
 lock:'lock',
 email:'email',
 check:'check',
 building:'building',
 fingerprint:'fingerprint',
 copy:'copy',
 logout:'logout',
 activity:'activity'
});
export function settingsIcon(kind){
 return lucideSvgMarkup(iconNames[kind]||'shield',{
  className:'settings-icon',size:20,strokeWidth:1.75
 });
}
/** Minimal-motion presentation hook retained for existing shell imports.
 * Route content appears at its final position without stagger or overshoot.
 */
export function mountSettingsMotion(){}
export function stopSettingsMotion(){}
