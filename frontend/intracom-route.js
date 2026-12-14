export const INTRACOM_SECTION='intracom';
export const INTRACOM_ROUTE='#/intracom';
export const INTRACOM_HOST_MARKUP='<div id="intracom-native-host"></div>';

export const INTRACOM_VIEWS=Object.freeze([
 Object.freeze({id:'feed',label:'Discussion Feed'}),
 Object.freeze({id:'notifications',label:'Notification Inbox'}),
 Object.freeze({id:'toolbox',label:'Daily Toolbox'}),
 Object.freeze({id:'departments',label:'Department Workspaces'}),
 Object.freeze({id:'reports',label:'Management Reports'})
]);

export function intracomHref(view){
 return view!=='feed'&&INTRACOM_VIEWS.some(item=>item.id===view)?INTRACOM_ROUTE+'/'+view:INTRACOM_ROUTE;
}

export function parseIntracomView(hash){
 // Query-bearing notification links belong to the existing thread handler.
 return INTRACOM_VIEWS.find(item=>intracomHref(item.id)===hash)?.id??null;
}
