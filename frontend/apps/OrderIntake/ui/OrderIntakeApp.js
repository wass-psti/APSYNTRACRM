import {createElement as h,useLayoutEffect} from 'react';
import {OrderDashboard} from './components/OrderDashboard.js';
import {OrderTable} from './components/OrderTable.js';
export function OrderIntakeApp({route,model,onReady}){
 useLayoutEffect(()=>{onReady();},[onReady]);
 if(route.section==='dashboard')return h(OrderDashboard,{route,model});
 return h(OrderTable,{rows:model.visibleRows,route,selection:model.selected,disabled:!model.ready});
}
