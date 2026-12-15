// Keep React islands mounted only if all native markup outside the island is unchanged.
const registrySelectors=['[data-frt-react-host]','[data-oi-react-host]','.ms-native-sourcing'];
const mountedSelectors=['[data-frt-react-root]','[data-oi-react-root]','[data-ms-react-root]'];
export function canRetainRegistryPresentation(container,nextMarkup,previousMarkup){
 if(!container||typeof nextMarkup!=='string'||typeof previousMarkup!=='string')return false;
 const doc=container.ownerDocument;
 const previous=doc.createElement('template'),next=doc.createElement('template');
 previous.innerHTML=previousMarkup;next.innerHTML=nextMarkup;
 for(let i=0;i<registrySelectors.length;i++){
  const selector=registrySelectors[i];
  const live=container.querySelector(selector);
  const before=previous.content.querySelector(selector),after=next.content.querySelector(selector);
  if(!live?.matches(mountedSelectors[i])||!before||!after)continue;
  // Host attributes are part of the native contract; only React-owned children differ.
  before.replaceChildren();after.replaceChildren();
  if(previous.innerHTML===next.innerHTML)return true;
 }
 return false;
}
