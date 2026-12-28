import {createActivityController} from './activity-controller.js?v=cp-global-refresh-02g';
import {createActivityRepository} from './activity-repository.js?v=cp-global-refresh-02g-worktracer';
import {mountDailyDepartmentActivity} from './activity-screen.js?v=cp-crm-app-sidebar-01h-cp-form-dismissal-01a-cp-global-refresh-02g';

// Same self-hosted Montserrat SemiBold file TimeTracker uses for its centred title (CSP font-src 'self').
function loadTitleFont(doc) {
  try {
    if(!doc?.fonts||typeof FontFace==='undefined')return;
    if([...doc.fonts].some(face=>face.family.replace(/["']/g,'')==='Montserrat'))return;
    const url=new URL('../../assets/fonts/Montserrat-SemiBold.woff2',import.meta.url).href;
    const face=new FontFace('Montserrat','url("'+url+'")',{weight:'600',style:'normal',display:'swap'});
    doc.fonts.add(face);
    face.load().catch(()=>doc.fonts.delete(face));
  } catch {/* the title falls back to the system font */}
}

export function mountActivityRuntime(container,{auth,api,workspaceId,userId,storage,loadOrganization,initialView,onViewChange}){
  const draftStorage=storage??window.localStorage;
  const repository=createActivityRepository({auth,api,workspaceId,storage:draftStorage,loadOrganization});
  const controller=createActivityController({repository,workspaceId,userId,draftStorage});
  // Load scoped styles only on the native route; no new startup request.
  const doc=container.ownerDocument;
  loadTitleFont(doc);
  const href=new URL('./activity-screen.css?v=cp-dda-ui-08-20261204',import.meta.url).href;
  if(!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link=>link.href===href)){
    const link=doc.createElement('link');
    link.rel='stylesheet';link.href=href;doc.head.append(link);
  }
  return mountDailyDepartmentActivity(container,controller,{initialView,onViewChange});
}
