import {createElement as h,Fragment,useLayoutEffect} from 'react';
import {FundTrackerOverview} from './components/FundTrackerOverview.js';
import {FundTrackerRegistry} from './components/FundTrackerRegistry.js';

// A presentation-only island. The signed controller owns reads, actions and filters.
export function FundTrackerApp({result,model,busy,detailBusy,searchQuery,onReady}){
 useLayoutEffect(()=>{onReady();},[onReady]);
 return h(Fragment,null,h(FundTrackerOverview,{result,model,busy}),
  h(FundTrackerRegistry,{result,model,detailBusy,searchQuery}));
}
