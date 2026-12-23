/**
 * Short-lived, in-memory reuse of an already verified Fund Tracker board context.
 * It avoids a duplicate context read when opening a record from the same loaded board.
 */
const CACHE_TTL_MS=30_000;
const hasText=value=>typeof value==='string'&&value.length>0;

export function createFRTNativeContextCache(context,scope,now=Date.now()){
 if(!context||!scope||!hasText(scope.userId)||!hasText(scope.accessToken)||
    !hasText(scope.workspaceId)||!Number.isFinite(now)||
    context.moduleId!=='fund-released-tracker'||context.userId!==scope.userId||
    context.workspaceId!==scope.workspaceId||!hasText(context.board?.id)||
    context.detail?.board?.workspace_id!==scope.workspaceId)return null;
 return {context,userId:scope.userId,accessToken:scope.accessToken,
  workspaceId:scope.workspaceId,boardId:context.board.id,expiresAt:now+CACHE_TTL_MS};
}

export function reuseFRTNativeContext(cache,current,now=Date.now()){
 if(!cache||!current||!Number.isFinite(now)||!Number.isFinite(cache.expiresAt)||
    cache.expiresAt<=now||current.isSignedIn!==true||!hasText(current.userId)||
    !hasText(current.accessToken)||!hasText(current.workspaceId)||
    current.contextUserId!==current.userId)return null;
 if(current.view!=='board'||current.tab!=='finance'||current.frtStandalone!==true||
    current.financeStatus!=='PASS')return null;
 if(cache.userId!==current.userId||cache.accessToken!==current.accessToken||
    cache.workspaceId!==current.workspaceId||cache.boardId!==current.boardId)return null;
 if(current.board?.id!==current.boardId||current.board?.workspace_id!==current.workspaceId)return null;
 const context=cache.context;
 if(context?.moduleId!=='fund-released-tracker'||context.userId!==current.userId||
    context.workspaceId!==current.workspaceId||context.board?.id!==current.boardId||
    context.detail?.board?.workspace_id!==current.workspaceId)return null;
 return context;
}
