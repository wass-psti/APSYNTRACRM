/** CP-PAGES-VIS01: lightweight presentation-only SVG icons and one-shot motion.
import {lucideSvgMarkup} from './lucide-icons.js?v=cp-crm-icon-01b';
 * No graphics context, network access, API calls, telemetry or continuous frame loops.
 */
const iconNames=Object.freeze({
 shield:'shield',
 database:'database',
 checks:'checks',
 arrows:'arrows',
 lock:'lock',
 warning:'triangle-alert',
 play:'play',
 check:'check',
 layers:'layers',
 external:'external'
});
export function pagesAcceptanceIcon(kind){
 return lucideSvgMarkup(iconNames[kind]||'shield',{
  className:'pages-icon',size:20,strokeWidth:1.75
 });
}
/** Accessible markup uses visible text; icons are decorative. */
export function pagesAcceptanceIcon(kind){
 return '<svg class="pages-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" '+
  'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" '+
  'stroke-linejoin="round" aria-hidden="true" focusable="false">'+
  (Object.hasOwn(paths,kind)?paths[kind]:paths.shield)+'</svg>';
}
/** Minimal-motion presentation hook retained for existing shell imports.
 * Route content appears at its final position without stagger or overshoot.
 */
export function mountPagesAcceptanceMotion(){}
export function stopPagesAcceptanceMotion(){}
