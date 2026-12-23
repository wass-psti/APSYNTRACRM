/** Defer native providers and their application dependencies until search is used.
 * Module code is shared; each registry belongs to the current signed scope. */
export function createLazyNativeSearchProvider({loadModule,createRegistry,isCurrent}){
 let modulePromise=null,registry=null,registryScope=null;
 function prepare(){
  if(!modulePromise){
   const pending=Promise.resolve().then(loadModule);
   modulePromise=pending;
   pending.catch(()=>{if(modulePromise===pending)modulePromise=null;});
  }
  return modulePromise;
 }
 async function search(query,scope){
  if(!scope||!isCurrent(scope))throw new Error('Signed native search scope changed.');
  const module=await prepare();
  if(!isCurrent(scope))throw new Error('Signed native search scope changed.');
  if(!registry||registryScope.userId!==scope.userId||registryScope.workspaceId!==scope.workspaceId){
   registry=createRegistry(module);
   registryScope={userId:scope.userId,workspaceId:scope.workspaceId};
  }
  const result=await registry.search(query,scope);
  if(!isCurrent(scope))throw new Error('Signed native search scope changed.');
  return result;
 }
 return Object.freeze({prepare,search});
}
