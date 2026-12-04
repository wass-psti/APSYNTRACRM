/**
 * CP-FOUNDATION-VIS01 — presentation-only foundation icon and motion helpers.
 * No permissions, backend calls, timers, CSSOM injection, telemetry or GPU loop.
 *
 * @typedef {'refresh'|'grid'|'missing'|'warning'|'layers'|'shield'|'check'|'database'|'play'} FoundationIcon
 */
import {lucideSvgMarkup} from './lucide-icons.js?v=cp-crm-icon-01b';
const iconNames=Object.freeze({
 refresh:'refresh',
 grid:'grid',
 missing:'missing',
 warning:'triangle-alert',
 layers:'layers',
 shield:'shield-check',
 check:'check',
 database:'database',
 play:'play'
});
export function foundationIcon(kind){
 return lucideSvgMarkup(iconNames[kind]||'grid',{
  className:'foundation-svg-icon',size:20,strokeWidth:1.8
 });
}
/** Intentional minimal-motion policy: route content is placed immediately.
 * Retain public hooks for existing shell imports; no entrance animation work.
 */
export function mountFoundationMotion(){}
export function stopFoundationMotion(){}
