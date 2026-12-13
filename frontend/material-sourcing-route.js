/** The native Material Sourcing views, separate from registry actions and details. */
export const MATERIAL_SOURCING_ROUTE='#/material-sourcing';
export const MATERIAL_SOURCING_NAV=Object.freeze([
 ['list','All items'],
 ['add','Add Material']
].map(Object.freeze));

export function materialSourcingView(hash){
 const path=String(hash||'').split('?')[0];
 if(path===MATERIAL_SOURCING_ROUTE)return 'list';
 if(path===MATERIAL_SOURCING_ROUTE+'/add')return 'add';
 return null;
}

export function materialSourcingHref(view,currentHash=''){
 const current=String(currentHash);
 const query=materialSourcingView(current)&&current.includes('?')?current.slice(current.indexOf('?')):'';
 return MATERIAL_SOURCING_ROUTE+(view==='add'?'/add':'')+query;
}
