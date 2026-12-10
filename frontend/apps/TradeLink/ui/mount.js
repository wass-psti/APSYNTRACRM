import {mountCrmReactHost} from '../../../react/host/mount-crm-react-host.ts';
import {TradeLinkRevisionHistory} from './TradeLinkRevisionHistory.js';

export {TradeLinkRevisionHistory};

export function mountTradeLinkReactHost(container,runtime,props={}){
 return mountCrmReactHost(container,TradeLinkRevisionHistory,runtime,props);
}
