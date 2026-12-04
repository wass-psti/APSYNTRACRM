/**
 * Order Intake adapter for the APSYNTRA CRM shared Lucide 0.456.0 registry.
 * Keeps the existing data-oi-icon and action-menu integration contracts.
 */
import {lucideIconMarkup,ORDER_INTAKE_ICON_NAMES} from './lucide-icon-system.js?v=cp-crm-icon-01';
export {ORDER_INTAKE_ICON_NAMES};
const knownIcons=new Set(ORDER_INTAKE_ICON_NAMES);
export function oiIcon(name,size=18,menu=false){
 if(!knownIcons.has(name))return '';
 const ellipsis=name==='ellipsis-vertical'||name==='ellipsis-horizontal';
 const classes=['oi-icon',menu?'aps-action-icon':'',ellipsis?'aps-ellipsis-icon':''].filter(Boolean).join(' ');
 return lucideIconMarkup(name,{className:classes,size,strokeWidth:2,filled:ellipsis,fallback:'file-text'})
  .replace('<svg ','<svg data-oi-icon="'+name+'" ');
}
const actionIcons=Object.freeze({'select-page':'square-check','select-all':'list-checks','clear-selection':'x','bulk-status':'activity','bulk-details':'pencil','bulk-archive':'archive','bulk-restore':'rotate-ccw','export':'download','prev-page':'chevron-left','next-page':'chevron-right','status':'activity','archive':'archive','restore':'rotate-ccw'});
export const oiActionIcon=action=>oiIcon(Object.hasOwn(actionIcons,action)?actionIcons[action]:'file-text');
export function oiSubmitIcon(label){
 if(label==='Generate PDF')return oiIcon('download');
 if(label==='Archive order')return oiIcon('archive');
 if(label==='Restore order')return oiIcon('rotate-ccw');
 if(label==='Create order')return oiIcon('plus');
 if(label==='Close')return oiIcon('x');
 return oiIcon('check');
}
