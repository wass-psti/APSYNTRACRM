/**
 * CP-OVERVIEW-VIS01: shared Lucide presentation icons and interruptible one-shot motion.
 * No credentials, tracking, timers, CSSOM injection, data mutation or GPU loops.
 */
import {lucideIconMarkup} from './lucide-icon-system.js?v=cp-crm-icon-01';
/** @param {string} icon */
export function overviewIcon(icon){
 return lucideIconMarkup(icon,{className:'overview-svg-icon',size:19,strokeWidth:1.8,themeVariants:true,fallback:'grid'});
}
/** Intentional minimal-motion policy: route content is placed immediately.
 * Retain public hooks for existing shell imports; no entrance animation work.
 */
export function mountOverviewMotion(){}
export function stopOverviewMotion(){}
