/**
 * CP-ROLE-VIS01 — shared Lucide role-configuration icons and one-shot motion.
 * No external dependencies, backend writes, rendering loops, or telemetry.
 */
import {lucideIconMarkup} from './lucide-icon-system.js?v=cp-crm-icon-01';
/** @param {string} kind */
export function roleConfigurationIcon(kind){
 return lucideIconMarkup(kind,{className:'role-icon',size:20,strokeWidth:1.8,fallback:'shield'});
}
/** Minimal-motion presentation hook retained for existing shell imports.
 * Route content appears at its final position without stagger or overshoot.
 */
export function mountRoleConfigurationMotion(){}
export function stopRoleConfigurationMotion(){}
