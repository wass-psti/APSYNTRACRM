/** R143E5: source-owned finite palettes; never interpolate arbitrary CSS. */
import {configuredStatus,statusColorClass} from '../inline/inline-items.js';
import {STATUS_COLOR_ALIASES} from './status-colors.js';
export const STATUS_PALETTE=[['#037f4c','Grass green'],['#9cd326','Bright green'],['#cab641','Saladish'],['#ffcb00','Egg yolk'],['#ff642e','Orange'],['#ffadad','Peach'],['#ff7575','Sunset'],['#bb3354','Berry'],['#e50073','Lipstick'],['#ff5ac4','Bubblegum'],['#ff99e7','Light pink'],['#a25ddc','Purple'],['#784bd1','Dark purple'],['#7e3b8a','Plum'],['#401694','Deep purple'],['#5559df','Indigo'],['#225091','Navy'],['#579bfc','Sky blue'],['#4ecdc4','Turquoise'],['#66ccff','Light blue'],['#75b7cb','Steel blue'],['#a1b1c3','Blue gray'],['#808080','Gray'],['#333333','Charcoal'],['#805344','Brown'],['#e484b7','Rose'],['#c1a88a','Tan'],['#9de1ed','Ice'],['#d49b8e','Dusty rose'],['#2166c5','Royal blue'],['#195b62','Teal'],['#bda8f5','Lavender'],['#a9bce7','Periwinkle'],['#a6a1bf','Muted purple'],['#594343','Dark brown']];
export const DEFAULT_STATUS_ID='mb107_default';
export function statusPaint(color){const hex=String(color||'').toLowerCase();return STATUS_PALETTE.some(x=>x[0]===hex)||['#00c875','#fdab3d','#e2445c','#c4c4c4'].includes(hex)?hex:STATUS_COLOR_ALIASES[hex]||'#c4c4c4';}
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
 '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));
export function renderTeamBoardStatus(value,config={}) {
 const status=configuredStatus(value,config);
 // Only the built-in blank entry is empty. A column's own default label ("Done", or the first
 // label of an imported sheet) is a real status and shows its name.
 const blank=value==null||value===''||value===DEFAULT_STATUS_ID;
 return '<span class="board-configured-status '+statusColorClass(status.color)+'" data-mb107-paint="'+
  (blank?'#c4c4c4':statusPaint(status.color))+'"'+(blank?' aria-label="Empty status"':'')+'>'+
  (blank?'':escape(status.label))+'</span>';
}
