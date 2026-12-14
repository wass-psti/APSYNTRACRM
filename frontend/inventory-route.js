export const INVENTORY_SECTION='inventory';
export const INVENTORY_ROUTE='#/inventory';

export const INVENTORY_VIEWS=Object.freeze(/** @type {const} */ ([
 {id:'dashboard',label:'Dashboard'},
 {id:'items',label:'Inventory'},
 {id:'locations',label:'Locations'},
 {id:'references',label:'Reference directories'},
 {id:'movements',label:'Stock Movements'},
 {id:'transfers',label:'Transfers'},
 {id:'requisitions',label:'Requisitions'},
 {id:'purchasing',label:'Purchasing'},
 {id:'reports',label:'Reports'}
]));

export function inventoryHref(view){
 return view!=='dashboard'&&INVENTORY_VIEWS.some(item=>item.id===view)?INVENTORY_ROUTE+'/'+view:INVENTORY_ROUTE;
}

export function parseInventoryView(hash){
 return INVENTORY_VIEWS.find(item=>inventoryHref(item.id)===hash)?.id??null;
}
