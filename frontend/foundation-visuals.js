/**
 * CP-FOUNDATION-VIS01 — shared Lucide foundation icons and motion helpers.
 * No permissions, backend calls, timers, CSSOM injection, telemetry or GPU loop.
 */
import {lucideIconMarkup} from './lucide-icon-system.js?v=cp-crm-icon-01';
/** @param {string} kind */
export function foundationIcon(kind){
 return lucideIconMarkup(kind,{className:'foundation-svg-icon',size:20,strokeWidth:1.8,fallback:'grid'});
}
/** Intentional minimal-motion policy: route content is placed immediately.
 * Retain public hooks for existing shell imports; no entrance animation work.
 */
export function mountFoundationMotion(){}
export function stopFoundationMotion(){}
