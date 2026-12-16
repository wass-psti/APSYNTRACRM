import {loadFRTRequestDetailReadOnly} from './frt-finance-workflow.js';
import {executeFRTDomainAction} from './frt-board-domain-actions.js';

export async function runFRTBulkApproval({auth,api,workspaceId,companyCode,role,allowedRequestIds,requestIds,requestCompanies=null,action,remarks='',reference='',isCurrent=()=>true}={}){
 if(!['approve','transfer'].includes(action)||!Array.isArray(requestIds)||!requestIds.length||
    new Set(requestIds).size!==requestIds.length||!Array.isArray(allowedRequestIds)||
    requestIds.some(id=>!allowedRequestIds.includes(id))||typeof remarks!=='string'||remarks.length>500||
    typeof reference!=='string'||reference.length>120)throw Error('Invalid bulk approval selection.');
 if(requestCompanies&&requestIds.some(id=>typeof requestCompanies.get(id)!=='string'))throw Error('Missing originating company.');
 const outcomes=[];
 let stopped=false;
 for(const requestId of requestIds){
  if(stopped||!isCurrent()){stopped=true;outcomes.push({requestId,status:'NOT_ATTEMPTED'});continue;}
  try{
   const origin=requestCompanies?requestCompanies.get(requestId):companyCode;
   const existingDetail=await loadFRTRequestDetailReadOnly({auth,api,workspaceId,companyCode:origin,allowedRequestIds,requestId,expectedRole:role});
   if(!isCurrent()){stopped=true;outcomes.push({requestId,status:'NOT_ATTEMPTED'});continue;}
   if(existingDetail.status!=='PASS'){stopped=true;outcomes.push({requestId,status:'UNAVAILABLE'});continue;}
   if(!existingDetail.detail.workflow.some(item=>item.code===action&&item.candidate===true)){
    outcomes.push({requestId,status:'INELIGIBLE'});continue;
   }
   await executeFRTDomainAction({auth,api,workspaceId,companyCode:origin,role,allowedRequestIds,requestId,existingDetail,action,remarks,reference});
   outcomes.push({requestId,status:'ACKNOWLEDGED'});
  }catch(error){
   stopped=true;
   outcomes.push({requestId,status:error?.schemaOutcomeUncertain?'UNCERTAIN':'FAILED'});
  }
 }
 return outcomes;
}

// Refresh is a read operation, never a retry or a replacement for financial results.
export async function refreshFRTBulkResults(refresh,isAvailable){
 try{await refresh();return isAvailable()===true;}catch{return false;}
}
