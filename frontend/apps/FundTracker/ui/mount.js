import './styles.css';
import {FundTrackerApprovalCards} from './components/FundTrackerApprovalCards.tsx';
import {FundTrackerVoucherNavigation} from './components/FundTrackerVoucherNavigation.tsx';
import {FundTrackerDetailNavigation} from './components/FundTrackerDetailNavigation.tsx';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {createReactHostAdapter} from '../../../react/host/create-react-host-adapter.js';
import {createCrmReactHostAdapter} from '../../../react/host/mount-crm-react-host.ts';
import {createCrmRuntime} from '../../../react/platform/crm-runtime.ts';
import {FundTrackerApp} from './FundTrackerApp.js';

import {FundTrackerWizardProgress} from './components/FundTrackerWizardProgress.tsx';

export function mountFundTrackerWizardProgress(container,props){
 return createReactHostAdapter({createElement,createRoot,flushSync})(container,FundTrackerWizardProgress,props);
}

const mountCrm=createCrmReactHostAdapter({mountHost:createReactHostAdapter({createElement,createRoot,flushSync})});
export function mountFundTrackerHost(container,{result,model,busy,detailBusy,searchQuery,auth,api,userId,workspaceId}){
 const runtime=createCrmRuntime({auth,api,workspace:{userId,workspaceId}});
 return mountCrm(container,FundTrackerApp,runtime,{result,model,busy,detailBusy,searchQuery});
}

export {zipFRTAttachmentFiles} from './attachment-zip.js';

export function mountFundTrackerDetailNavigation(container){
 const panel=container.closest('[data-frt-detail-root]');
 const body=panel?.querySelector('.frt-reference-detail-body');
 const navigate=section=>{
  const target=body?.querySelector('[data-frt-detail-section="'+section+'"]');
  if(!target||!body)return;
  body.scrollTop+=target.getBoundingClientRect().top-body.getBoundingClientRect().top-8;
  const heading=target.querySelector('h3');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 };
 return createReactHostAdapter({createElement,createRoot,flushSync})(container,FundTrackerDetailNavigation,{navigate});
}

export function mountFundTrackerVoucherNavigation(container){
 const document=container.closest('[data-frt-voucher-document]');
 const panel=container.closest('.frt-collab-panel');
 const navigate=section=>{
  const target=document?.querySelector('[data-frt-voucher-section="'+section+'"]');
  if(!target||!panel)return;
  const header=panel.querySelector('.modal-head');
  panel.scrollTop+=target.getBoundingClientRect().top-panel.getBoundingClientRect().top-(header?.offsetHeight||0)-12;
  const heading=target.querySelector('h1,h3');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 };
 return createReactHostAdapter({createElement,createRoot,flushSync})(container,FundTrackerVoucherNavigation,{navigate});
}

export function mountFundTrackerApprovalCards(container,props){
 return createReactHostAdapter({createElement,createRoot,flushSync})(container,FundTrackerApprovalCards,props);
}
