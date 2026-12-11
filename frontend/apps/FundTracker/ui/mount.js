import './styles.css';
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
