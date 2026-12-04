/**
 * CP-PAGES-VIS01: shared Lucide icons and one-shot motion.
 * No graphics context, network access, API calls, telemetry or continuous frame loops.
 */
import {lucideIconMarkup} from './lucide-icon-system.js?v=cp-crm-icon-01';
/** Accessible markup uses visible text; icons are decorative. */
export function pagesAcceptanceIcon(kind){
 return lucideIconMarkup(kind,{className:'pages-icon',size:20,strokeWidth:1.75,fallback:'shield'});
}
/** Minimal-motion presentation hook retained for existing shell imports.
 * Route content appears at its final position without stagger or overshoot.
 */
export function mountPagesAcceptanceMotion(){}
export function stopPagesAcceptanceMotion(){}
