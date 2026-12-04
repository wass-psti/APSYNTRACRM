/** CP-ROLE-VIS01 — lightweight static SVGs and one-shot view motion.
 * No external dependencies, backend writes, rendering loops, or telemetry.
 */
import {lucideSvgMarkup} from './lucide-icons.js?v=cp-crm-icon-01b';
const iconNames=Object.freeze({
 roles:'users',
 users:'users',
 boards:'grid',
 proposals:'proposals',
 refresh:'refresh',
 shield:'shield-check',
 lock:'lock'
});
export function roleConfigurationIcon(kind){
 return lucideSvgMarkup(iconNames[kind]||'shield',{
  className:'role-icon',size:20,strokeWidth:1.8
 });
}
/** Minimal-motion presentation hook retained for existing shell imports.
 * Route content appears at its final position without stagger or overshoot.
 */
export function mountRoleConfigurationMotion(){}
export function stopRoleConfigurationMotion(){}
