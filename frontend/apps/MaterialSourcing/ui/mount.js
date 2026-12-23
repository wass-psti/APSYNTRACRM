import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {createReactHostAdapter} from '../../../react/host/create-react-host-adapter.js';
import {createCrmReactHostAdapter} from '../../../react/host/mount-crm-react-host.ts';
import {createCrmRuntime} from '../../../react/platform/crm-runtime.ts';
import {MaterialRegistry} from './MaterialRegistry.js';

const mountCrm=createCrmReactHostAdapter({mountHost:createReactHostAdapter({createElement,createRoot,flushSync})});
export function mountMaterialRegistryHost(container,{model,filters,auth,api,userId,workspaceId}){
 const runtime=createCrmRuntime({auth,api,workspace:{userId,workspaceId}});
 return mountCrm(container,MaterialRegistry,runtime,{model,filters});
}
