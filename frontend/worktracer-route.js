import {DDA_APPLICATION} from './dda-release.js';

export const WORKTRACER_VIEWS=Object.freeze([
 Object.freeze({id:'activities',path:'',label:'Tasks',icon:'tasks'}),
 Object.freeze({id:'insights',path:'insights',label:'Team Insights',icon:'insights'}),
 Object.freeze({id:'organization',path:'employee-setup',label:'Employee Setup',short:'Setup',icon:'settings'})
]);

export function workTracerHref(view){
 const section=WORKTRACER_VIEWS.find(item=>item.id===view);
 return section?.path?DDA_APPLICATION.route+'/'+section.path:DDA_APPLICATION.route;
}

export function parseWorkTracerView(hash){
 const path=String(hash||'').split('?')[0];
 return WORKTRACER_VIEWS.find(item=>workTracerHref(item.id)===path)?.id??null;
}
