/** Track presentation-only route/overlay flags without document-wide relational
 * CSS selectors. Markers never authorize an operation or change application data.
 */
const appScopes=[
 ['data-aps-style-frt-detail','.frt-reference-detail','body'],
 ['data-aps-style-fueltrans','#fueltrans-native-host','body'],
 ['data-aps-style-tt-log','.tt-log[data-tt-log-reference]','html'],
 ['data-aps-style-board-reference','.aps-board-reference-design','body']
];
const overlayScopes=[
 ['data-aps-style-oi-editor','.modal-backdrop[data-oi-editor]'],
 ['data-aps-style-board-activity','.mb-activity-backdrop'],
 ['data-aps-style-board-column-picker','.mb101-backdrop'],
 ['data-aps-style-board-row-menu','.mb129-backdrop'],
 ['data-aps-style-board-updates-side','.board-updates-backdrop:not(.bu-expanded)']
];
const appSelectors=appScopes.map(([,selector])=>selector).join(',');
const appMarkerClasses=new Set(['frt-reference-detail','tt-log','aps-board-reference-design']);
const liveScopes=new WeakMap();
function subtreeHasMarker(node,selector){
 return node?.nodeType===1&&(node.matches(selector)||!!node.querySelector(selector));
}
export function startPresentationScopes(doc=globalThis.document){
 if(!doc?.body||!doc.defaultView?.MutationObserver)return ()=>{};
 if(liveScopes.has(doc))return liveScopes.get(doc);
 const root=doc.getElementById('app'),body=doc.body,html=doc.documentElement;
 if(!root)return ()=>{};
 const set=(node,name,value)=>{if(node.hasAttribute(name)!==value)node.toggleAttribute(name,value);};
 function syncApp(){
  for(const [name,selector,target] of appScopes)
   set(target==='html'?html:body,name,!!root.querySelector(selector));
 }
 function syncOverlays(){
  const children=[...body.children];
  for(const [name,selector] of overlayScopes)
   set(body,name,children.some(node=>node.matches(selector)));
 }
 const Observer=doc.defaultView.MutationObserver;
 // Observe only the app's relevant marker identity/structure. A keystroke in
 // a text input or rich editor cannot recalculate route flags for the shell.
 const appObserver=new Observer(records=>{
  const changed=records.some(record=>{
   if(record.type==='attributes'){
    if(record.target.matches(appSelectors))return true;
    if(record.attributeName==='id')return record.oldValue==='fueltrans-native-host';
    if(record.attributeName==='data-tt-log-reference')return record.target.classList.contains('tt-log');
    return (record.oldValue||'').split(/\s+/).some(name=>appMarkerClasses.has(name));
   }
   return [...record.addedNodes,...record.removedNodes].some(node=>subtreeHasMarker(node,appSelectors));
  });
  if(changed)syncApp();
 });
 appObserver.observe(root,{childList:true,subtree:true,attributes:true,attributeOldValue:true,
  attributeFilter:['class','id','data-tt-log-reference']});
 // Overlay flags are determined only from direct body children. Their class
 // and data changes, not the entire editor subtree, can change these flags.
 const overlayObserver=new Observer(syncOverlays);
 function observeOverlays(){
  overlayObserver.disconnect();
  for(const node of body.children){
   if(node!==root)overlayObserver.observe(node,{attributes:true,attributeFilter:['class','data-oi-editor']});
  }
  syncOverlays();
 }
 const bodyObserver=new Observer(observeOverlays);
 bodyObserver.observe(body,{childList:true});
 syncApp();observeOverlays();
 const dispose=()=>{
  appObserver.disconnect();overlayObserver.disconnect();bodyObserver.disconnect();
  for(const [name,,target] of appScopes)(target==='html'?html:body).removeAttribute(name);
  for(const [name] of overlayScopes)body.removeAttribute(name);
  liveScopes.delete(doc);
 };
 liveScopes.set(doc,dispose);
 return dispose;
}
