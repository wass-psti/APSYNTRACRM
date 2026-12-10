// Native RPC adapter for the production signed INTRACOM repository contract.
import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from '../../workspace-identity.js';
import {uploadIntracomAttachmentObject,downloadIntracomAttachmentObject,intracomAttachmentPath} from './attachments.js';

const actions=new Set(['create','edit','reply','hide-reply','update','transfer','request-close','close','request-reopen','reopen','pin','follow','unfollow','mark-read','mark-unread']);
const personalActions=new Set(['follow','unfollow','mark-read','mark-unread']);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function requireValue(condition,message){if(!condition)throw new Error(message);}
function parseAttachment(value,threadId,workspaceId){
  requireValue(object(value)&&isWorkspaceId(value.id)&&value.threadId===threadId&&
    isWorkspaceId(value.uploadedBy)&&typeof value.fileName==='string'&&
    value.fileName.length>0&&value.fileName.length<=250&&
    typeof value.contentType==='string'&&/^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(value.contentType)&&
    Number.isSafeInteger(value.sizeBytes)&&value.sizeBytes>=1&&value.sizeBytes<=20*1024*1024&&
    typeof value.sha256==='string'&&/^[0-9a-f]{64}$/.test(value.sha256)&&
    typeof value.createdAt==='string'&&Number.isFinite(Date.parse(value.createdAt)),
    'Invalid INTRACOM attachment metadata.');
  const expected=intracomAttachmentPath(workspaceId,threadId,value.uploadedBy,value.id);
  requireValue(value.objectPath===expected,'INTRACOM attachment storage path does not match its metadata.');
  return value;
}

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
    async listAttachments(threadId){
      requireValue(isWorkspaceId(threadId),'Invalid discussion identifier.');
      const value=await request('intracom_attachment_list_v1',{p_thread_id:threadId},'intracom-attachment-list-v1');
      requireValue(value.threadId===threadId&&Array.isArray(value.attachments),
        'Invalid INTRACOM attachment list.');
      return value.attachments.map(item=>parseAttachment(item,threadId,workspaceId));
    },
    async uploadAttachment(threadId,attachmentId,file,onProgress){
      requireValue(isWorkspaceId(threadId)&&isWorkspaceId(attachmentId),
        'Invalid INTRACOM attachment identifier.');
      const uploaded=await uploadIntracomAttachmentObject(
        auth,workspaceId,threadId,attachmentId,file,onProgress
      );
      checkSession();
      const value=await request('intracom_attachment_register_v1',{
        p_thread_id:threadId,
        p_attachment_id:attachmentId,
        p_file_name:uploaded.fileName,
        p_content_type:uploaded.contentType,
        p_size_bytes:uploaded.sizeBytes,
        p_sha256:uploaded.sha256,
        p_object_path:uploaded.objectPath
      },'intracom-attachment-register-v1');
      requireValue(object(value.attachment),
        'INTRACOM did not confirm the uploaded attachment.');
      return parseAttachment(value.attachment,threadId,workspaceId);
    },
    async downloadAttachment(value){
      requireValue(object(value)&&isWorkspaceId(value.threadId),
        'Invalid INTRACOM attachment.');
      const attachment=parseAttachment(value,value.threadId,workspaceId);
      checkSession();
      return downloadIntracomAttachmentObject(auth,workspaceId,attachment);
    },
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
      requireValue(Array.isArray(value.items)&&value.items.every(item=>{
        if(!object(item))return false;
        const hasPersonalState=['isFollowing','isUnread','unreadCount','lastReadVersion'].some(key=>key in item);
        return !hasPersonalState||(typeof item.isFollowing==='boolean'&&typeof item.isUnread==='boolean'&&
          Number.isSafeInteger(item.unreadCount)&&item.unreadCount>=0&&
          Number.isSafeInteger(item.lastReadVersion)&&item.lastReadVersion>=0);
      })&&(value.nextCursor===null||object(value.nextCursor)),
        'Invalid INTRACOM discussion list.');
      return value;
    },
    async loadNotifications({kind='all',limit=50,cursor=null}={}) {
      const kinds=new Set(['all','unread','mention','assignment','reply','lifecycle']);
      const validCursor=cursor===null||(object(cursor)&&Object.keys(cursor).length===2&&
        isWorkspaceId(cursor.id)&&typeof cursor.createdAt==='string'&&Number.isFinite(Date.parse(cursor.createdAt)));
      requireValue(kinds.has(kind)&&Number.isInteger(limit)&&limit>=1&&limit<=50&&validCursor,
        'Invalid INTRACOM notification filter, cursor or page size.');
      const value=await request('intracom_list_v1',{
        p_filter:{notificationInbox:true,notificationKind:kind},
        p_limit:limit,p_cursor:cursor
      },'intracom-list-v1');
      if(value.notifications===undefined){
        return {...value,notifications:[],unreadCount:0,totalCount:0,hasMore:false,nextCursor:null};
      }
      const validNextCursor=value.nextCursor===null||(object(value.nextCursor)&&
        Object.keys(value.nextCursor).length===2&&isWorkspaceId(value.nextCursor.id)&&
        typeof value.nextCursor.createdAt==='string'&&Number.isFinite(Date.parse(value.nextCursor.createdAt)));
      requireValue(Array.isArray(value.notifications)&&
        Number.isSafeInteger(value.unreadCount)&&value.unreadCount>=0&&
        Number.isSafeInteger(value.totalCount)&&value.totalCount>=0&&
        typeof value.hasMore==='boolean'&&validNextCursor&&
        value.hasMore===(value.nextCursor!==null)&&
        value.notifications.every(item=>object(item)&&isWorkspaceId(item.id)&&
          ['mention','assignment','reply','lifecycle'].includes(item.kind)&&
          typeof item.eventKind==='string'&&isWorkspaceId(item.threadId)&&
          typeof item.threadReference==='string'&&typeof item.threadTitle==='string'&&
          typeof item.departmentId==='string'&&Number.isSafeInteger(item.eventVersion)&&item.eventVersion>0&&
          isWorkspaceId(item.actorId)&&object(item.actor)&&
          (item.replyId===null||isWorkspaceId(item.replyId))&&typeof item.createdAt==='string'&&
          (item.readAt===null||typeof item.readAt==='string')&&typeof item.isUnread==='boolean'),
        'Invalid INTRACOM notification inbox response.');
      return value;
    },
    async loadThread(threadId){
      requireValue(isWorkspaceId(threadId),'Invalid discussion identifier.');
      const value=await request('intracom_detail_v1',{p_thread_id:threadId},'intracom-detail-v1');
      requireValue(value.thread?.id===threadId&&Number.isSafeInteger(value.thread.version)&&value.thread.version>0&&
        Array.isArray(value.replies)&&Array.isArray(value.events)&&Array.isArray(value.resolutions)&&
        (value.personalState===undefined||(object(value.personalState)&&
          typeof value.personalState.isFollowing==='boolean'&&typeof value.personalState.isUnread==='boolean'&&
          Number.isSafeInteger(value.personalState.unreadCount)&&value.personalState.unreadCount>=0&&
          Number.isSafeInteger(value.personalState.lastReadVersion)&&value.personalState.lastReadVersion>=0)),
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
      if(personalActions.has(command.action)){
        const emptyRecord=Object.keys(command.record).length===0;
        const notificationRecord=['mark-read','mark-unread'].includes(command.action)&&
          Object.keys(command.record).length===1&&isWorkspaceId(command.record.notificationId);
        requireValue(emptyRecord||notificationRecord,
          'Personal thread-state commands do not accept arbitrary record payloads; only an empty record or a notification ID is allowed.');
      }
      // Caller retains the same requestId on ambiguous transport failures.
      // Never generate a fresh ID or silently retry a stale version here.
      const value=await request('intracom_submit_v1',{
        p_request_id:command.requestId,p_thread_id:command.threadId??null,
        p_expected_version:command.expectedVersion??null,p_action:command.action,p_record:command.record
      },'intracom-command-v1');
      requireValue(value.requestId===command.requestId&&isWorkspaceId(value.threadId)&&
        (creating||value.threadId===command.threadId)&&value.version===(creating?1:
          personalActions.has(command.action)?command.expectedVersion:command.expectedVersion+1)&&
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
