import {createElement as h,useLayoutEffect,useRef} from 'react';

// Existing signed controllers own the text inside these leaves. React owns
// their element identity and placement, but never reconciles their children.
export function ControllerText({as='span',initial='—',...attributes}){
 const element=useRef(null);
 useLayoutEffect(()=>{if(element.current)element.current.textContent=initial;},[initial]);
 return h(as,{...attributes,ref:element,'data-ms-controller-text':''});
}
