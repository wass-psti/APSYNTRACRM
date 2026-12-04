/** CP-PAGES-VIS01: lightweight presentation-only SVG icons and one-shot motion.
 * No graphics context, network access, API calls, telemetry or continuous frame loops.
 */
import {lucideSvgMarkup} from './lucide-icons.js?v=cp-crm-icon-01b';
const iconNames=Object.freeze({
 shield:'shield-check',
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
/** Minimal-motion presentation hook retained for existing shell imports.
 * Route content appears at its final position without stagger or overshoot.
 */
export function mountPagesAcceptanceMotion(){}
export function stopPagesAcceptanceMotion(){}
