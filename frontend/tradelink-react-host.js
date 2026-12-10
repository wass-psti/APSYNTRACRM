const loadTradeLinkReactBundle=()=>import(
 './apps/TradeLink/ui/generated/tradelink-react-host.js?v=cp-tl-use-time-01-react-01-20261210'
);

export function createTradeLinkReactHostSync({
 load=loadTradeLinkReactBundle,
 mount=(module,root,runtime,props)=>module.mountTradeLinkReactHost(root,runtime,props)
}={}){
 let active=null;

 function setVisibility(root,fallback,ready){
  if(root)root.hidden=!ready;
  if(fallback)fallback.hidden=ready;
 }

 function dispose(){
  const current=active;
  active=null;
  if(!current)return;
  try{
   current.mounted?.dispose?.();
  }catch{}
  setVisibility(current.root,current.fallback,false);
  if(current.container?.dataset)current.container.dataset.tradelinkReactState='fallback';
 }

 function sync({
  container=null,
  auth=null,
  api=null,
  userId='',
  workspaceId='',
  props={}
 }={}){
  const root=container?.querySelector?.('[data-tradelink-react-root]')??null;
  const fallback=container?.querySelector?.('[data-tradelink-react-fallback]')??null;
  const documentId=String(props.documentId??'');
  const revisions=Array.isArray(props.revisions)?props.revisions:[];

  if(!container?.isConnected||!root||!fallback||!auth?.isSignedIn||
   !userId||auth.userId!==userId||!workspaceId||!documentId||revisions.length===0){
   dispose();
   setVisibility(root,fallback,false);
   return Promise.resolve(false);
  }

  if(active&&active.container===container&&active.root===root&&
   active.userId===userId&&active.workspaceId===workspaceId&&
   active.documentId===documentId){
   active.props=props;
   active.mounted?.update?.(props);
   return active.ready;
  }

  dispose();
  const current={
   container,root,fallback,userId,workspaceId,documentId,
   props,mounted:null,ready:null
  };
  active=current;
  setVisibility(root,fallback,false);
  container.dataset.tradelinkReactState='loading';

  current.ready=Promise.resolve()
   .then(()=>load())
   .then(module=>{
    if(active!==current||!container.isConnected)return false;
    const runtime={auth,api,workspace:{userId,workspaceId}};
    const mounted=mount(module,root,runtime,current.props);
    current.mounted=mounted;
    return Promise.resolve(mounted?.ready??true).then(ready=>{
     if(active!==current||!container.isConnected)return false;
     if(ready===false){
      container.dataset.tradelinkReactState='fallback';
      setVisibility(root,fallback,false);
      return false;
     }
     container.dataset.tradelinkReactState='ready';
     setVisibility(root,fallback,true);
     return true;
    });
   })
   .catch(()=>{
    if(active===current){
     container.dataset.tradelinkReactState='fallback';
     setVisibility(root,fallback,false);
    }
    return false;
   });

  return current.ready;
 }

 sync.dispose=dispose;
 return sync;
}

const syncTradeLinkHost=createTradeLinkReactHostSync();

export function syncTradeLinkReactHost(args){
 return syncTradeLinkHost(args);
}
