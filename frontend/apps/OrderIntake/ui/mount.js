import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {createReactHostAdapter} from '../../../react/host/create-react-host-adapter.js';
import {createCrmReactHostAdapter} from '../../../react/host/mount-crm-react-host.ts';
import {createCrmRuntime} from '../../../react/platform/crm-runtime.ts';
import {OrderIntakeApp} from './OrderIntakeApp.js';
import {OrderDiscussion} from './components/OrderDiscussion.tsx';
const mountCrm=createCrmReactHostAdapter({mountHost:createReactHostAdapter({createElement,createRoot,flushSync})});
export function mountOrderIntakeHost(container,{route,model,auth,api,userId,workspaceId}){
 const runtime=createCrmRuntime({auth,api,workspace:{userId,workspaceId}});
 return mountCrm(container,OrderIntakeApp,runtime,{route,model});
}

export function mountOrderIntakeDiscussionHost(container,props){
 const root=createRoot(container);
 const update=model=>root.render(createElement(OrderDiscussion,{...props,model}));
 update(props.model);
 return {update,dispose:()=>root.unmount()};
}
