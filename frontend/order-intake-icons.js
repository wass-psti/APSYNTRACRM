/** Lucide 0.456.0 — https://github.com/lucide-icons/lucide/tree/0.456.0/icons
 * ISC License
 * 
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
 * 
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 * Static, decorative SVG only. No remote runtime requests or dynamic SVG input.
 */
import {lucideMarkup} from './lucide-icons.js';

export const ORDER_INTAKE_ICON_NAMES=Object.freeze([
 'layout-dashboard','clipboard-list','zap','bell','refresh-cw','plus','file-text',
 'chevron-right','check','download','wallet','receipt','activity','truck',
 'triangle-alert','columns-3','search','archive','pencil','ellipsis-vertical','x',
 'arrow-right','filter','sliders-horizontal','square-check','list-checks',
 'rotate-ccw','chevron-left','chevrons-down','users'
]);
const ORDER_INTAKE_ICON_NAME_SET=new Set(ORDER_INTAKE_ICON_NAMES);
export function oiIcon(name,size=18,menu=false){
 if(!ORDER_INTAKE_ICON_NAME_SET.has(name))return '';
 const markup=lucideMarkup(name);
 if(!markup)return '';
 const dimension=[14,16,18,20,22,24,26,28].includes(size)?size:18;
 const ellipsis=name==='ellipsis-vertical';
 // Existing global action-menu enhancement recognizes these classes, preventing duplicate icons.
 return '<svg class="oi-icon'+(menu?' aps-action-icon':'')+(ellipsis?' aps-ellipsis-icon':'')+'" data-oi-icon="'+name+'" width="'+dimension+'" height="'+dimension+'" viewBox="0 0 24 24" fill="'+(ellipsis?'currentColor':'none')+'" stroke="'+(ellipsis?'none':'currentColor')+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +markup+'</svg>';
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
