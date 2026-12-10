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
  try{current.mounted?.dispose?.();}catch{}
  setVisibility(current.root,current.fallback,false);
  if(current.container?.dataset)current.container.dataset.tradelinkReactState='fallback';
 }

 function sync({container=null,auth=null,api=null,userId='',workspaceId='',props={}}={}){
  const root=container?.querySelector?.('[data-tradelink-react-root]')??null;
  const fallback=container?.querySelector?.('[data-tradelink-react-fallback]')??null;
  const documentId=String(props.documentId??'');
  const revisions=Array.isArray(props.revisions)?props.revisions:[];

  const valid=container?.isConnected===true&&root&&fallback&&
   auth?.isSignedIn===true&&typeof userId==='string'&&userId.length>0&&
   auth.userId===userId&&api&&typeof api==='object'&&
   typeof workspaceId==='string'&&workspaceId.length>0&&
   documentId.length>0&&revisions.length>0;
  if(!valid){
   dispose();
   setVisibility(root,fallback,false);
   return Promise.resolve(false);
  }

  if(active?.container===container&&active.root===root&&active.userId===userId&&
   active.workspaceId===workspaceId&&active.documentId===documentId){
   active.props=props;
   if(!active.mounted)return active.ready;
   try{
    active.mounted.update?.(props);
    return active.ready;
   }catch{
    const failed=active;
    active=null;
    try{failed.mounted?.dispose?.();}catch{}
    setVisibility(root,fallback,false);
    container.dataset.tradelinkReactState='fallback';
    return Promise.resolve(false);
   }
  }

  dispose();
  const current={container,root,fallback,userId,workspaceId,documentId,props,mounted:null,ready:null};
  active=current;
  setVisibility(root,fallback,false);
  container.dataset.tradelinkReactState='loading';

  current.ready=Promise.resolve()
   .then(()=>load())
   .then(module=>{
    if(active!==current||container.isConnected!==true)return false;
    const runtime={auth,api,workspace:{userId,workspaceId}};
    const mounted=mount(module,root,runtime,current.props);
    current.mounted=mounted;
    return Promise.resolve(mounted?.ready??true).then(ready=>{
     if(active!==current||container.isConnected!==true){
      try{mounted?.dispose?.();}catch{}
      return false;
     }
     if(ready===false){
      active=null;
      try{mounted?.dispose?.();}catch{}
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
     active=null;
     try{current.mounted?.dispose?.();}catch{}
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
