// Reconcile compatible native text changes without detaching a mounted SolidJS island.
// Structural or attribute changes deliberately use the existing native render path.
const registrySelectors=['[data-frt-solid-host]','[data-oi-react-host]','.ms-native-sourcing'];
const mountedSelectors=['[data-frt-solid-root]','[data-oi-react-root]','[data-ms-react-root]'];
function sameAttributes(a,b){
 return a.attributes.length===b.attributes.length&&Array.from(a.attributes).every(attr=>b.getAttribute(attr.name)===attr.value);
}
export function reconcileRegistryPresentation(container,nextMarkup,previousMarkup){
 if(!container||typeof nextMarkup!=='string'||typeof previousMarkup!=='string')return false;
 const doc=container.ownerDocument;
 const previous=doc.createElement('template'),next=doc.createElement('template');
 previous.innerHTML=previousMarkup;next.innerHTML=nextMarkup;
 for(let i=0;i<registrySelectors.length;i++){
  const selector=registrySelectors[i];
  const live=container.querySelector(selector);
  const before=previous.content.querySelector(selector),after=next.content.querySelector(selector);
  if(!live?.matches(mountedSelectors[i])||!before||!after||!sameAttributes(before,after))continue;
  const patches=[];
  let found=false;
  function plan(oldNode,newNode,current){
   if(!current||oldNode.nodeType!==newNode.nodeType||current.nodeType!==oldNode.nodeType)return false;
   if(oldNode===before||newNode===after){
    found=oldNode===before&&newNode===after&&current===live;
    return found;
   }
   if(oldNode.nodeType===3){
    if(oldNode.data===newNode.data)return true;
    if(current.parentElement?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return false;
    if(current.data!==oldNode.data&&current.data!==newNode.data)return false;
    if(current.data!==newNode.data)patches.push([current,newNode.data]);
    return true;
   }
   if(oldNode.nodeType===8)return oldNode.data===newNode.data;
   if(oldNode.nodeType===1){
    if(oldNode.tagName!==newNode.tagName||current.tagName!==oldNode.tagName||!sameAttributes(oldNode,newNode))return false;
    // Native hydration can add attributes, but cannot change the expected identity.
    if(!Array.from(oldNode.attributes).every(attr=>current.getAttribute(attr.name)===attr.value))return false;
   }
   if(oldNode.childNodes.length!==newNode.childNodes.length||current.childNodes.length!==oldNode.childNodes.length)return false;
   for(let j=0;j<oldNode.childNodes.length;j++){
    if(!plan(oldNode.childNodes[j],newNode.childNodes[j],current.childNodes[j]))return false;
   }
   return true;
  }
  // Fast path: unchanged native markup, even if native widgets have hydrated.
  before.replaceChildren();after.replaceChildren();
  if(previous.innerHTML===next.innerHTML)return true;
  const oldChildren=previous.content.childNodes,newChildren=next.content.childNodes;
  const compatible=oldChildren.length===newChildren.length&&oldChildren.length===container.childNodes.length&&
   Array.from(oldChildren).every((node,index)=>plan(node,newChildren[index],container.childNodes[index]));
  if(compatible&&found){
   for(const [node,value] of patches)node.data=value;
   return true;
  }
  return false;
 }
 return false;
}
