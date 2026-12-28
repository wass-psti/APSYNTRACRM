import {classifyAuthFailure} from './auth/failure-classification.js';

/**
 * CP-CRM-CONN-01: bounded recovery for the two *read-only* signed startup
 * stages. Never wrap route handlers, writes, sign-in, refresh-token exchange
 * or any mutation. Existing server permissions remain authoritative.
 */
export function transientStartupFailure(error,operation='startup'){
 if(Number(error?.retryAttempts)>0)return false;
 const failure=classifyAuthFailure(error,{operation});
 return failure.retryable===true;
}
export async function startupVerifiedRead(read,{
 operation='startup',canContinue=()=>true,
 wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
 retryDelayMs=350,onRetry=()=>{}
}={}){
 if(typeof read!=='function'||typeof canContinue!=='function')
  throw new TypeError('Invalid startup verification inputs.');
 if(!canContinue())throw new Error('Startup session changed.');
 for(let attempt=0;attempt<2;attempt++){
  try{
   const result=await read();
   if(!canContinue())throw new Error('Startup session changed.');
   return result;
  }catch(error){
   const failure=classifyAuthFailure(error,{operation});
   if(attempt!==0||!transientStartupFailure(error,operation)||!canContinue())throw error;
   // Respect a server-supplied Retry-After value, while retaining the
   // existing minimum delay and the single-retry ceiling.
   const retryDelay=failure.retryAfterMs===null?retryDelayMs:
    Math.max(retryDelayMs,failure.retryAfterMs);
   onRetry();
   await wait(retryDelay);
   if(!canContinue())throw new Error('Startup session changed.');
  }
 }
 throw new Error('Startup read exhausted.'); // unreachable
}
/**
 * Produce a compact, user-shareable startup diagnostic without exposing
 * credentials, personal identifiers, request URLs, or full stack traces.
 */
export function startupFailureDiagnostic(error,stage='startup'){
 const safeStage=['authentication','workspace','route'].includes(stage)?stage:'startup';
 const safeToken=value=>String(value??'').replace(/[^A-Za-z0-9_.-]/g,'').slice(0,80);
 const rawMessage=typeof error?.message==='string'?error.message:'';
 const message=rawMessage
  .replace(/Bearer\\s+[^\\s,;]+/gi,'Bearer [redacted]')
  .replace(/eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}(?:\\.[A-Za-z0-9_-]{8,})?/g,'[redacted token]')
  .replace(/\\b[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}\\b/g,'[redacted email]')
  .replace(/([?&](?:access_token|refresh_token|token|apikey|api_key|code)=)[^&#\\s]+/gi,'$1[redacted]')
  .replace(/https?:\\/\\/[^\\s)]+/gi,'[redacted URL]')
  .replace(/[\\r\\n\\t]+/g,' ')
  .replace(/\\s{2,}/g,' ').trim().slice(0,180);
 const stack=typeof error?.stack==='string'?error.stack:'';
 const location=stack.match(/\\/([^/\\s()?#]+\\.js)(?:\\?[^:\\s)]*)?:(\\d+)(?::\\d+)?/);
 const name=safeToken(error?.name)||'Error';
 const code=safeToken(error?.code);
 const status=Number.isInteger(error?.status)?String(error.status):'';
 return [
  'stage='+safeStage,
  name,
  message,
  location?location[1]+':'+location[2]:'',
  code?'code='+code:'',
  status?'status='+status:''
 ].filter(Boolean).join(' | ').slice(0,420);
}

export function startupFailureDescription(error,stage='authentication'){
 if(error?.code==='SIGNED_CONTEXT_INVALIDATED'||error?.code==='WORKSPACE_REFRESH_SUPERSEDED')
  return 'A newer workspace check replaced this one. Retry the connection to load the current signed workspace.';
 if(error?.code==='WORKSPACE_CONTEXT_CHANGED')
  return 'The active workspace changed while loading. Retry the connection to verify the current workspace.';
 if(error?.code==='SIGNED_CONTEXT_IDENTITY_CHANGED'||error?.code==='SIGNED_CONTEXT_SESSION_CHANGED')
  return 'Your sign-in changed while loading. Retry the connection to verify the current signed session.';
 if(error?.status===403)
  return 'The signed account has no verified access to the requested workspace. Contact your administrator if your membership should be active.';
 const operation=stage==='workspace'?'workspace-context':
  stage==='authentication'?'session-read':'startup';
 const failure=classifyAuthFailure(error,{operation});
 const stageLabel=stage==='workspace'?'Workspace verification':
  stage==='route'?'Authorized page loading':'Session verification';
 const condition=failure.category==='AUTH_REQUEST_TIMEOUT'?'took too long':
  failure.category==='NETWORK_UNAVAILABLE'?'lost its network connection':
  failure.category==='AUTH_RATE_LIMITED'?'was rate limited':
  failure.category==='AUTH_SERVICE_UNAVAILABLE'?'is temporarily unavailable':
  failure.category==='AUTH_RESPONSE_INVALID'?'returned an invalid server response':
  failure.category==='AUTH_STORAGE_UNAVAILABLE'?'could not access browser session storage':
  failure.category==='REQUEST_CANCELLED'?'was cancelled':
  failure.category==='WORKSPACE_CONTEXT_UNAVAILABLE'?'could not restore the existing workspace context':
  'encountered an unexpected client error';
 return stageLabel+' '+condition+'. Your existing signed session is preserved where valid. Retry the connection; no changes will be submitted automatically.';
}
