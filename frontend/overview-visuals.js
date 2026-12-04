/**
 * CP-OVERVIEW-VIS01: presentation-only icons and interruptible one-shot motion.
 * No credentials, tracking, timers, data mutation, CSSOM injection or GPU loops.
 *
 * @typedef {'refresh'|'plus'|'grid'|'items'|'pulse'|'shield'|'arrow'|'check'|'lock'} OverviewIcon
 */
import {lucideSvgMarkup,lucideSemanticIconName} from './lucide-icons.js?v=cp-crm-icon-01b';

const paths=Object.freeze({
 refresh:'refresh',
 plus:'add',
 grid:'overview',
 items:'task-traceability',
 pulse:'activity',
 shield:'security',
 arrow:'open',
 check:'check',
 lock:'lock'
});
/* Filled dark-theme counterparts; leave existing outline artwork for light mode. */
const solidPaths = Object.freeze({
  grid: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  items:
    '<rect x="8" y="5" width="13" height="2.5" rx="1.25"/><rect x="8" y="11" width="13" height="2.5" rx="1.25"/><rect x="8" y="17" width="13" height="2.5" rx="1.25"/><circle cx="4.5" cy="6.2" r="1.6"/><circle cx="4.5" cy="12.2" r="1.6"/><circle cx="4.5" cy="18.2" r="1.6"/>',
  pulse:
    '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3.3 2.8 7.1 1.5-2.5h3v2.2h-1.9l-3 5.3-2.7-7.1-1.6 3.5H4.9v-2.2h3.8L12 5.3Z" fill-rule="evenodd"/>',
  shield:
    '<path d="M12 1.8 21 5v7.1c0 6.2-5.5 9.6-9 10.3-3.5-.7-9-4.1-9-10.3V5l9-3.2Zm4.5 7.7-1.5-1.4-4.3 4.6-1.8-1.8-1.4 1.5 3.3 3.2 5.7-6.1Z" fill-rule="evenodd"/>',
  lock: '<path d="M8 9V7a4 4 0 0 1 8 0v2h1.5A2.5 2.5 0 0 1 20 11.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19.5v-8A2.5 2.5 0 0 1 6.5 9H8Zm2.3 0h3.4V7a1.7 1.7 0 0 0-3.4 0v2Z" fill-rule="evenodd"/>',
  check:
    '<path d="m9.5 17.7-5.2-5.1 1.8-1.8 3.4 3.4 8.3-8.3 1.8 1.8-10.1 10Z"/>',
  plus: '<path d="M10.7 4h2.6v6.7H20v2.6h-6.7V20h-2.6v-6.7H4v-2.6h6.7V4Z"/>',
  refresh:
    '<path d="M20.5 4v7h-7l2.6-2.6A6 6 0 0 0 5.9 10l-2.3-1A8.5 8.5 0 0 1 18 6.5L20.5 4ZM3.5 20v-7h7l-2.6 2.6A6 6 0 0 0 18.1 14l2.3 1A8.5 8.5 0 0 1 6 17.5L3.5 20Z"/>',
  arrow:
    '<path d="M4 11h11.9l-4.1-4.1 1.7-1.7L20.5 12l-7 6.8-1.7-1.7 4.1-4.1H4v-2Z"/>',
});

/** @param {OverviewIcon} icon */
export function overviewIcon(icon){
 const semantic=Object.hasOwn(paths,icon)?paths[icon]:'overview';
 const canonical=lucideSemanticIconName(semantic)||'layout-dashboard';
 const solid=Object.hasOwn(solidPaths,icon)?solidPaths[icon]:solidPaths.grid;
 return lucideSvgMarkup(canonical,{
  className:'overview-svg-icon',
  size:19,
  strokeWidth:1.8,
  solidMarkup:solid
 });
}
/** Intentional minimal-motion policy: route content is placed immediately.
 * Retain public hooks for existing shell imports; no entrance animation work.
 */
export function mountOverviewMotion(){}
export function stopOverviewMotion(){}
