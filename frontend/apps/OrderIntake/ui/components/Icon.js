import {createElement as h} from 'react';
import {lucideNodes} from '../../../../lucide-icons.js?v=cp-crm-icon-01d-20261204';
export function Icon({name,size=18,menu=false}){
 const ellipsis=name==='ellipsis-vertical';
 return h('svg',{className:'oi-icon'+(menu?' aps-action-icon':'')+(ellipsis?' aps-ellipsis-icon':''),
  'data-oi-icon':name,width:size,height:size,viewBox:'0 0 24 24',
  fill:ellipsis?'currentColor':'none',stroke:ellipsis?'none':'currentColor',
  strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round',
  'aria-hidden':'true',focusable:'false'},
  lucideNodes(name).map(([tag,attributes],index)=>h(tag,{...attributes,key:index})));
}
