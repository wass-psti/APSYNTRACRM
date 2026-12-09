// Native RPC adapter. The signed backend contract is installed in production.
// The React host remains in demo mode until the separate activation gate opens.
import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from '../../workspace-identity.js';

const actions=new Set(['create','edit','reply','hide-reply','update','transfer','request-close','close','request-reopen','reopen','pin']);
const announcementActions=new Set(['create','edit','publish','archive','restore','pin']);
const onboardingActions=new Set(['template-create','template-update','template-archive','step-create','step-update','step-archive','assign','complete','reopen-step','cancel-assignment']);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function requireValue(condition,message){if(!condition)throw new Error(message);}

export function createIntracomRepository({auth,api,workspaceId}={}){
  const userId=auth?.userId;
  requireValue(auth?.isSignedIn&&isWorkspaceId(userId)&&workspaceId===WORK_MANAGEMENT_WORKSPACE_ID&&typeof api?.rpc==='function',
    'INTRACOM requires the existing signed Work Management session.');
  function checkSession(){
    requireValue(auth.isSignedIn&&auth.userId===userId,'INTRACOM session changed.');
  }
  async function request(name,args,contract){
    checkSession();
    const value=await api.rpc(name,{p_workspace_id:workspaceId,...args});
    checkSession();
    requireValue(object(value)&&value.contract===contract&&value.workspaceId===workspaceId,
      'INTRACOM server returned an unexpected contract.');
    return value;
  }
  return {
    async loadDirectory(){
      const value=await request('intracom_directory_v1',{},'intracom-directory-v1');
      requireValue(value.actor?.id===userId&&Array.isArray(value.departments)&&Array.isArray(value.people)&&
        typeof value.officeAvailable==='boolean','Invalid INTRACOM directory response.');
      return value;
    },
    async listThreads(filter={}, {limit=50,cursor=null}={}){
      requireValue(object(filter)&&Number.isInteger(limit)&&limit>=1&&limit<=100&&
        (cursor===null||object(cursor)),'Invalid discussion filter or page size.');
      const value=await request('intracom_list_v1',{p_filter:filter,p_limit:limit,p_cursor:cursor},'intracom-list-v1');
      requireValue(Array.isArray(value.items)&&(value.nextCursor===null||object(value.nextCursor)),
        'Invalid INTRACOM discussion list.');
      return value;
    },
    async loadThread(threadId){
      requireValue(isWorkspaceId(threadId),'Invalid discussion identifier.');
      const value=await request('intracom_detail_v1',{p_thread_id:threadId},'intracom-detail-v1');
      requireValue(value.thread?.id===threadId&&Number.isSafeInteger(value.thread.version)&&value.thread.version>0&&
        Array.isArray(value.replies)&&Array.isArray(value.events)&&Array.isArray(value.resolutions),
        'Invalid INTRACOM discussion detail.');
      return value;
    },
    async submit(command){
      requireValue(object(command)&&actions.has(command.action)&&isWorkspaceId(command.requestId)&&object(command.record),
        'Invalid INTRACOM command.');
      const creating=command.action==='create';
      requireValue(creating ? command.threadId==null&&command.expectedVersion==null :
        isWorkspaceId(command.threadId)&&Number.isSafeInteger(command.expectedVersion)&&command.expectedVersion>=1,
        'Invalid INTRACOM thread version.');
      // Caller retains the same requestId on ambiguous transport failures.
      // Never generate a fresh ID or silently retry a stale version here.
      const value=await request('intracom_submit_v1',{
        p_request_id:command.requestId,p_thread_id:command.threadId??null,
        p_expected_version:command.expectedVersion??null,p_action:command.action,p_record:command.record
      },'intracom-command-v1');
      requireValue(value.requestId===command.requestId&&isWorkspaceId(value.threadId)&&
        (creating||value.threadId===command.threadId)&&value.version===(creating?1:command.expectedVersion+1)&&
        typeof value.replayed==='boolean','INTRACOM server did not acknowledge this command.');
      return value;
    },
    async loadReceipt(requestId){
      requireValue(isWorkspaceId(requestId),'Invalid command receipt identifier.');
      const value=await request('intracom_receipt_v1',{p_request_id:requestId},'intracom-command-receipt-v1');
      requireValue(value.requestId===requestId&&typeof value.found==='boolean',
        'Invalid INTRACOM command receipt response.');
      if(value.found){
        requireValue(object(value.response)&&value.response.contract==='intracom-command-v1'&&
          value.response.workspaceId===workspaceId&&value.response.requestId===requestId&&
          isWorkspaceId(value.response.threadId)&&value.response.replayed===true,
          'Invalid recovered INTRACOM command acknowledgement.');
      }else{
        requireValue(value.response===null,'Invalid missing INTRACOM command receipt response.');
      }
      return value;
    },
    async loadAnnouncements({status='all',limit=50,offset=0}={}){
      requireValue(['all','draft','published','archived'].includes(status)&&
        Number.isInteger(limit)&&limit>=1&&limit<=100&&Number.isInteger(offset)&&offset>=0&&offset<=10000,
        'Invalid announcement filter or page size.');
      const value=await request('intracom_announcements_v1',{
        p_status:status,p_limit:limit,p_offset:offset
      },'intracom-announcements-v1');
      requireValue(Array.isArray(value.items)&&Number.isSafeInteger(value.total)&&value.total>=0,
        'Invalid INTRACOM announcement list.');
      for(const item of value.items){
        requireValue(isWorkspaceId(item.id)&&Number.isSafeInteger(item.version)&&item.version>0&&
          typeof item.title==='string'&&typeof item.body==='string'&&
          ['draft','published','archived'].includes(item.status),
          'Invalid INTRACOM announcement record.');
      }
      return value;
    },
    async submitAnnouncement({announcementId=null,expectedVersion=null,action,record={}}={}){
      requireValue(announcementActions.has(action)&&object(record),'Invalid announcement command.');
      const creating=action==='create';
      requireValue(creating ? announcementId===null&&expectedVersion===null :
        isWorkspaceId(announcementId)&&Number.isSafeInteger(expectedVersion)&&expectedVersion>=1,
        'Invalid announcement version.');
      const value=await request('intracom_announcement_submit_v1',{
        p_announcement_id:announcementId,p_expected_version:expectedVersion,
        p_action:action,p_record:record
      },'intracom-announcement-command-v1');
      requireValue(isWorkspaceId(value.announcementId)&&Number.isSafeInteger(value.version)&&value.version>0&&
        ['draft','published','archived'].includes(value.status)&&typeof value.replayed==='boolean',
        'INTRACOM server did not acknowledge the announcement command.');
      return value;
    },
    async loadAnnouncementHistory(announcementId,{limit=50}={}){
      requireValue(isWorkspaceId(announcementId)&&Number.isInteger(limit)&&limit>=1&&limit<=100,
        'Invalid announcement history request.');
      const value=await request('intracom_announcement_history_v1',{
        p_announcement_id:announcementId,p_limit:limit
      },'intracom-announcement-history-v1');
      requireValue(value.announcementId===announcementId&&Array.isArray(value.items),
        'Invalid INTRACOM announcement history.');
      for(const event of value.items){
        requireValue(Number.isSafeInteger(event.version)&&event.version>0&&
          ['create','edit','publish','archive','restore','pin'].includes(event.action),
          'Invalid INTRACOM announcement history event.');
      }
      return value;
    },
    async markAnnouncementRead(announcementId,{acknowledge=false}={}){
      requireValue(isWorkspaceId(announcementId)&&typeof acknowledge==='boolean',
        'Invalid announcement read acknowledgement.');
      const value=await request('intracom_announcement_read_v1',{
        p_announcement_id:announcementId,p_acknowledge:acknowledge
      },'intracom-announcement-read-v1');
      requireValue(value.announcementId===announcementId&&typeof value.readAt==='string'&&
        (value.acknowledgedAt===null||typeof value.acknowledgedAt==='string'),
        'Invalid announcement read response.');
      return value;
    },
    async loadOnboarding(){
      const value=await request('intracom_onboarding_v1',{},'intracom-onboarding-v1');
      requireValue(Array.isArray(value.templates)&&Array.isArray(value.steps)&&Array.isArray(value.assignments),
        'Invalid INTRACOM onboarding response.');
      return value;
    },
    async submitOnboarding(action,record={}){
      requireValue(onboardingActions.has(action)&&object(record),'Invalid onboarding command.');
      const value=await request('intracom_onboarding_submit_v1',{
        p_action:action,p_record:record
      },'intracom-onboarding-command-v1');
      requireValue(object(value.result),'INTRACOM server did not acknowledge the onboarding command.');
      return value;
    },
    async loadToolbox({departmentId=null,ownerId=null}={}){
      const value=await request('intracom_toolbox_v1',{p_department_id:departmentId,p_owner_id:ownerId},'intracom-toolbox-v1');
      requireValue(object(value.counts)&&['Open','In Progress','Waiting for Input','Closed'].every(
        key=>Number.isSafeInteger(value.counts[key])&&value.counts[key]>=0),'Invalid INTRACOM toolbox counts.');
      return value;
    },
    async loadParticipation({start,end,departmentId=null,company=null,office=null}={}){
      requireValue(/^\d{4}-\d{2}-\d{2}$/.test(start??'')&&/^\d{4}-\d{2}-\d{2}$/.test(end??'')&&start<=end,
        'Select a valid reporting date range.');
      const value=await request('intracom_participation_v1',{p_start:start,p_end:end,
        p_department_id:departmentId,p_company:company,p_office:office},'intracom-participation-v1');
      requireValue(Array.isArray(value.people)&&Array.isArray(value.departments)&&Array.isArray(value.weekly)&&
        Number.isSafeInteger(value.contributors)&&value.contributors>=0,'Invalid INTRACOM participation response.');
      return value;
    }
  };
}
