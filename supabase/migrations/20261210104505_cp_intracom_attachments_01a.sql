-- CP-INTRACOM-ATTACHMENTS-01A: persistent discussion attachments and verified private Storage.
BEGIN;

CREATE TABLE intracom.attachment (
  workspace_id uuid NOT NULL,
  thread_id uuid NOT NULL,
  id uuid NOT NULL,
  uploader_id uuid NOT NULL,
  uploader_snapshot jsonb NOT NULL,
  file_name text NOT NULL CHECK (
    char_length(file_name) BETWEEN 1 AND 250
    AND file_name NOT IN ('.','..')
    AND position('/' IN file_name)=0
    AND position(chr(92) IN file_name)=0
    AND file_name !~ '[[:cntrl:]]'
  ),
  content_type text NOT NULL CHECK (
    char_length(content_type) BETWEEN 1 AND 200
    AND content_type ~ '^[a-z0-9.+_-]+/[a-z0-9.+_-]+$'
  ),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 0 AND 20971520),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  object_path text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,thread_id,id),
  FOREIGN KEY (workspace_id,thread_id)
    REFERENCES intracom.thread(workspace_id,id) ON DELETE CASCADE
);

CREATE INDEX intracom_attachment_thread_created_idx
  ON intracom.attachment(workspace_id,thread_id,created_at,id);

ALTER TABLE intracom.attachment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE intracom.attachment FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE intracom.attachment IS
  'Persistent metadata for immutable INTRACOM discussion files stored in the private intracom-attachments bucket.';

INSERT INTO storage.buckets(id,name,public,file_size_limit)
VALUES ('intracom-attachments','intracom-attachments',false,20971520)
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=EXCLUDED.file_size_limit;

CREATE OR REPLACE FUNCTION public.intracom_attachment_storage_allowed(p_path text,p_operation text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  parts text[] := string_to_array(p_path,'/');
  w uuid;
  t uuid;
  owner_id uuid;
  attachment_id uuid;
  actor uuid;
  thread_row intracom.thread%rowtype;
BEGIN
  IF cardinality(parts) IS DISTINCT FROM 4
    OR p_operation IS NULL
    OR p_operation NOT IN ('upload','read') THEN
    RETURN false;
  END IF;

  w:=parts[1]::uuid;
  t:=parts[2]::uuid;
  owner_id:=parts[3]::uuid;
  attachment_id:=parts[4]::uuid;
  IF p_path IS DISTINCT FROM concat_ws('/',w,t,owner_id,attachment_id) THEN
    RETURN false;
  END IF;

  actor:=intracom.require_actor(w);
  IF p_operation='upload' AND actor IS DISTINCT FROM owner_id THEN
    RETURN false;
  END IF;

  SELECT * INTO thread_row FROM intracom.thread
    WHERE workspace_id=w AND id=t;
  IF NOT FOUND OR NOT intracom.can_read(w,actor,thread_row.department_id) THEN
    RETURN false;
  END IF;

  IF p_operation='upload' THEN
    RETURN 'attach'=ANY(intracom.thread_actions(w,actor,thread_row));
  END IF;

  IF EXISTS (
    SELECT 1 FROM intracom.attachment a
    WHERE a.workspace_id=w AND a.thread_id=t
      AND a.id=attachment_id AND a.object_path=p_path
  ) THEN
    RETURN true;
  END IF;

  -- An uploader may verify a pending object before its command is committed.
  RETURN actor=owner_id AND 'attach'=ANY(intracom.thread_actions(w,actor,thread_row));
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END
$function$;

REVOKE ALL ON FUNCTION public.intracom_attachment_storage_allowed(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.intracom_attachment_storage_allowed(text,text) TO authenticated;

DROP POLICY IF EXISTS intracom_attachment_insert ON storage.objects;
DROP POLICY IF EXISTS intracom_attachment_insert_guard ON storage.objects;
DROP POLICY IF EXISTS intracom_attachment_read ON storage.objects;
DROP POLICY IF EXISTS intracom_attachment_read_guard ON storage.objects;
DROP POLICY IF EXISTS intracom_attachment_update_guard ON storage.objects;
DROP POLICY IF EXISTS intracom_attachment_anonymous_guard ON storage.objects;

CREATE POLICY intracom_attachment_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='intracom-attachments'
    AND public.intracom_attachment_storage_allowed(name,'upload'));
CREATE POLICY intracom_attachment_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id IS DISTINCT FROM 'intracom-attachments'
    OR (owner_id=auth.uid()::text AND public.intracom_attachment_storage_allowed(name,'upload')));
CREATE POLICY intracom_attachment_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='intracom-attachments'
    AND public.intracom_attachment_storage_allowed(name,'read'));
CREATE POLICY intracom_attachment_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (bucket_id IS DISTINCT FROM 'intracom-attachments'
    OR (storage.allow_any_operation(ARRAY['object.get_authenticated','object.get_authenticated_info'])
      AND public.intracom_attachment_storage_allowed(name,'read')));
CREATE POLICY intracom_attachment_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (bucket_id IS DISTINCT FROM 'intracom-attachments')
  WITH CHECK (bucket_id IS DISTINCT FROM 'intracom-attachments');
CREATE POLICY intracom_attachment_anonymous_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon
  USING (bucket_id IS DISTINCT FROM 'intracom-attachments')
  WITH CHECK (bucket_id IS DISTINCT FROM 'intracom-attachments');

CREATE OR REPLACE FUNCTION intracom.read_thread(p_workspace_id uuid, p_actor_id uuid, p_department_ids text[], p_thread_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare t intracom.thread%rowtype; replies jsonb; attachments jsonb; events jsonb; resolutions jsonb; revision_count bigint;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  select * into t from intracom.thread x where x.workspace_id=p_workspace_id and x.id=p_thread_id
    and x.department_id=any(coalesce(p_department_ids,'{}'::text[]));
  if not found then raise exception 'Thread unavailable' using errcode='P0002'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,'author',r.author_snapshot,
    'publicationDepartmentId',r.publication_department_id,'createdAt',r.created_at,
    'hidden',r.hidden_at is not null,'body',case when r.hidden_at is null then r.body end,
    'quotedReplyId',case when r.hidden_at is null then r.quoted_reply_id end,
    'mentions',case when r.hidden_at is null then to_jsonb(r.mentions) else '[]'::jsonb end)
    order by r.created_at,r.id),'[]'::jsonb) into replies
  from intracom.reply r where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'uploaderId',a.uploader_id,
    'uploader',a.uploader_snapshot,'fileName',a.file_name,'contentType',a.content_type,
    'sizeBytes',a.size_bytes,'sha256',a.sha256,'objectPath',a.object_path,'createdAt',a.created_at)
    order by a.created_at,a.id),'[]'::jsonb) into attachments
  from intracom.attachment a where a.workspace_id=p_workspace_id and a.thread_id=p_thread_id;
  -- Ordinary activity history is not a raw audit or historical body export.
  select coalesce(jsonb_agg(jsonb_build_object('version',e.version,'kind',e.event_kind,
    'actorId',e.actor_id,'actor',e.actor_snapshot,'recordedAt',e.recorded_at,
    'replyId',case when e.event_kind='reply' then e.detail->>'replyId' end,
    'attachmentId',case when e.event_kind='attach' then e.detail->>'attachmentId' end)
    order by e.version),'[]'::jsonb) into events
  from intracom.thread_event e where e.workspace_id=p_workspace_id and e.thread_id=p_thread_id;
  select coalesce(jsonb_agg(jsonb_build_object('version',r.version,'outcome',r.outcome,'summary',r.summary,
    'closerId',r.closer_id,'creditedId',r.credited_id,'credited',r.credited_snapshot,'duplicateThreadId',case when exists(select 1 from intracom.thread linked
      where linked.workspace_id=r.workspace_id and linked.id=r.duplicate_thread_id
      and linked.department_id=any(coalesce(p_department_ids,'{}'::text[]))) then r.duplicate_thread_id end,'closedAt',r.closed_at)
    order by r.version),'[]'::jsonb) into resolutions
  from intracom.resolution r where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  select count(*) into revision_count from intracom.thread_revision r
    where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  return jsonb_build_object('contract','intracom-detail-v1','workspaceId',p_workspace_id,
    'thread',(to_jsonb(t)-'related_thread_id')||jsonb_build_object('reference',intracom.display_reference(t.reference_no),
      'related_thread_id',case when exists(select 1 from intracom.thread linked where linked.workspace_id=t.workspace_id
        and linked.id=t.related_thread_id and linked.department_id=any(coalesce(p_department_ids,'{}'::text[]))) then t.related_thread_id end),
    'replies',replies,'attachments',attachments,'events',events,'resolutions',resolutions,'revisionCount',revision_count);
end $function$
;

CREATE OR REPLACE FUNCTION intracom.thread_actions(w uuid, u uuid, t intracom.thread)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare moderator boolean:=intracom.can_moderate(w,u,t.department_id);
  author_or_owner boolean:=u=t.author_id or coalesce(u=t.owner_id,false);
  result text[]:='{}';
begin
 if t.status='Closed' then
   if t.department_id<>'HR' or intracom.can_post(w,u,t.department_id) then result:=array['request-reopen']; end if;
   if moderator then result:=result||array['reopen','pin']; end if;
 else
   if t.department_id<>'HR' or intracom.can_post(w,u,t.department_id) then result:=array['reply','attach']; end if;
   if u=t.author_id and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id)) then result:=result||array['edit']; end if;
   if author_or_owner and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id)) then result:=result||array['request-close']; end if;
   if moderator or (u=t.owner_id and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id))) then result:=result||array['update']; end if;
   if moderator then result:=result||array['transfer','close','pin','hide-reply']; end if;
 end if;
 return result;
end $function$
;

CREATE OR REPLACE FUNCTION intracom.submit(w uuid, actor uuid, request_key uuid, thread_key uuid, expected_version bigint, action text, record jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  t intracom.thread%rowtype;
  receipt intracom.command_receipt%rowtype;
  identity jsonb;
  credit_identity jsonb;
  command jsonb;
  before_state jsonb;
  result jsonb;
  event_detail jsonb := '{}'::jsonb;
  at_time timestamptz;
  d text; s text; p text; owner uuid; target date;
  wait_on text; wait_for text; wait_since timestamptz;
  related_id uuid; quote_id uuid; reply_id uuid; credited uuid; outcome text;
  attachment_id uuid; file_name text; content_type text; size_bytes bigint; sha256 text; object_path text;
begin
  if request_key is null or action is null or jsonb_typeof(record) is distinct from 'object' then
    raise exception 'Request key, action and record are required' using errcode='22023';
  end if;
  identity:=intracom.actor_snapshot(w,actor);
  command:=jsonb_build_object('threadId',thread_key,'expectedVersion',expected_version,'action',action,'record',record);
  insert into intracom.command_receipt(workspace_id,actor_id,request_id,request)
    values(w,actor,request_key,command) on conflict do nothing;
  if not found then
    select * into strict receipt from intracom.command_receipt c
      where c.workspace_id=w and c.actor_id=actor and c.request_id=request_key;
    if receipt.request is distinct from command then
      raise exception 'Request key already used for a different command' using errcode='PT409';
    end if;
    return receipt.response || jsonb_build_object('replayed',true);
  end if;
  at_time:=clock_timestamp();
  if action='create' then
    if thread_key is not null or expected_version is not null then
      raise exception 'Create does not accept an existing thread or version' using errcode='22023';
    end if;
    d:=record->>'departmentId';
    owner:=nullif(record->>'ownerId','')::uuid;
    related_id:=nullif(record->>'relatedThreadId','')::uuid;
    perform intracom.require_department(w,d);
    perform intracom.require_owner(w,d,owner);
    perform intracom.require_related(w,d,null,related_id);
    insert into intracom.thread(workspace_id,department_id,publication_department_id,author_id,
      author_snapshot,thread_type,title,body,priority,owner_id,target_date,next_action,tags,mentions,
      related_thread_id,created_at,last_activity)
    values(w,d,d,actor,identity,record->>'type',btrim(record->>'title'),btrim(record->>'body'),
      coalesce(record->>'priority','Normal'),owner,nullif(record->>'targetDate','')::date,
      coalesce(record->>'nextAction',''),
      array(select distinct btrim(x) from jsonb_array_elements_text(coalesce(record->'tags','[]'::jsonb)) x where btrim(x)<>''),
      intracom.mention_ids(w,record->'mentions'),related_id,at_time,at_time) returning * into t;
  else
    select * into t from intracom.thread x where x.workspace_id=w and x.id=thread_key for update;
    if not found then raise exception 'Thread unavailable' using errcode='P0002'; end if;
    if expected_version is distinct from t.version then
      raise exception 'Thread version changed; refresh before retrying' using errcode='PT409';
    end if;
    at_time:=clock_timestamp();
    before_state:=to_jsonb(t);
    if action in ('reopen','request-reopen') then
      if t.status<>'Closed' or nullif(btrim(record->>'reason'),'') is null then
        raise exception 'A closed thread and reopening reason are required' using errcode='22023';
      end if;
      event_detail:=jsonb_build_object('reason',record->>'reason');
      if action='reopen' then
        owner:=case when record?'ownerId' then nullif(record->>'ownerId','')::uuid else t.owner_id end;
        perform intracom.require_owner(w,t.department_id,owner);
        target:=case when record?'targetDate' then nullif(record->>'targetDate','')::date else t.target_date end;
        update intracom.thread set status='Open',owner_id=owner,target_date=target
          where workspace_id=w and id=t.id;
      end if;
    elsif action='pin' then
      update intracom.thread set pinned=not pinned where workspace_id=w and id=t.id;
    else
      if t.status='Closed' then raise exception 'Closed threads are read-only' using errcode='22023'; end if;
      case action
      when 'edit' then
        insert into intracom.thread_revision values(w,t.id,t.version+1,t.body);
        update intracom.thread set body=btrim(record->>'body') where workspace_id=w and id=t.id;
      when 'reply' then
        quote_id:=nullif(record->>'quotedReplyId','')::uuid;
        if quote_id is not null and not exists(select 1 from intracom.reply r where r.workspace_id=w
            and r.thread_id=t.id and r.id=quote_id and r.hidden_at is null) then
          raise exception 'Select an existing visible reply' using errcode='22023';
        end if;
        insert into intracom.reply(workspace_id,thread_id,author_id,author_snapshot,publication_department_id,
          body,quoted_reply_id,mentions,created_at)
        values(w,t.id,actor,identity,t.department_id,btrim(record->>'body'),quote_id,
          intracom.mention_ids(w,record->'mentions'),at_time) returning id into reply_id;
        event_detail:=jsonb_build_object('replyId',reply_id);

      when 'attach' then
        if not ('attach'=any(intracom.thread_actions(w,actor,t))) then
          raise exception 'Attachment posting is not available for this discussion' using errcode='42501';
        end if;
        attachment_id:=nullif(record->>'attachmentId','')::uuid;
        file_name:=record->>'fileName';
        content_type:=lower(split_part(btrim(coalesce(record->>'contentType','')),';',1));
        size_bytes:=nullif(record->>'sizeBytes','')::bigint;
        sha256:=lower(coalesce(record->>'sha256',''));
        object_path:=record->>'objectPath';
        if attachment_id is null or file_name is null or char_length(file_name) not between 1 and 250
            or file_name in ('.','..') or position('/' in file_name)>0
            or position(chr(92) in file_name)>0 or file_name ~ '[[:cntrl:]]'
            or char_length(content_type) not between 1 and 200
            or content_type !~ '^[a-z0-9.+_-]+/[a-z0-9.+_-]+
        reply_id:=nullif(record->>'replyId','')::uuid;
        if nullif(btrim(record->>'reason'),'') is null then
          raise exception 'A moderation reason is required' using errcode='22023';
        end if;
        update intracom.reply set hidden_at=at_time,hidden_by=actor,hidden_reason=btrim(record->>'reason')
          where workspace_id=w and thread_id=t.id and id=reply_id and hidden_at is null;
        if not found then raise exception 'Select a visible reply' using errcode='22023'; end if;
        event_detail:=jsonb_build_object('replyId',reply_id,'reason',record->>'reason');
      when 'update' then
        s:=coalesce(record->>'status',t.status);
        p:=coalesce(record->>'priority',t.priority);
        if s not in ('Open','In Progress','Waiting for Input') then
          raise exception 'Use the explicit close action' using errcode='22023';
        end if;
        owner:=case when record?'ownerId' then nullif(record->>'ownerId','')::uuid else t.owner_id end;
        perform intracom.require_owner(w,t.department_id,owner);
        target:=case when record?'targetDate' then nullif(record->>'targetDate','')::date else t.target_date end;
        wait_on:=case when s='Waiting for Input' then coalesce(record->>'waitingOn',t.waiting_on) end;
        wait_for:=case when s='Waiting for Input' then coalesce(record->>'waitingFor',t.waiting_for) end;
        wait_since:=case when s='Waiting for Input' then coalesce(t.waiting_since,at_time) end;
        update intracom.thread set status=s,priority=p,owner_id=owner,target_date=target,
          next_action=coalesce(record->>'nextAction',t.next_action),waiting_on=wait_on,
          waiting_for=wait_for,waiting_since=wait_since where workspace_id=w and id=t.id;
      when 'transfer' then
        d:=record->>'departmentId';
        perform intracom.require_department(w,d);
        if d=t.department_id or (d='HR')<>(t.department_id='HR') then
          raise exception 'Select another department in the same audience' using errcode='22023';
        end if;
        owner:=nullif(record->>'ownerId','')::uuid;
        perform intracom.require_owner(w,d,owner);
        update intracom.thread set department_id=d,owner_id=owner,status='Open',
          waiting_on=null,waiting_for=null,waiting_since=null,pinned=false where workspace_id=w and id=t.id;
      when 'request-close' then
        outcome:=record->>'outcome';
        if outcome is null or outcome not in ('Resolved','Decision Recorded','Discussion Completed','Duplicate','Withdrawn')
            or nullif(btrim(record->>'summary'),'') is null then
          raise exception 'Proposed outcome and summary are required' using errcode='22023';
        end if;
        event_detail:=jsonb_build_object('outcome',outcome,'summary',record->>'summary');
      when 'close' then
        outcome:=record->>'outcome';
        related_id:=nullif(record->>'duplicateThreadId','')::uuid;
        if outcome='Duplicate' then
          if related_id is null then raise exception 'Canonical duplicate reference is required' using errcode='22023'; end if;
          perform intracom.require_related(w,t.department_id,t.id,related_id);
        else related_id:=null; end if;
        if outcome in ('Resolved','Decision Recorded','Discussion Completed') then
          credited:=coalesce(nullif(record->>'creditedId','')::uuid,t.owner_id);
          credit_identity:=intracom.actor_snapshot(w,credited);
          if credited is distinct from t.owner_id and nullif(btrim(record->>'overrideReason'),'') is null then
            raise exception 'Attribution override reason is required' using errcode='22023';
          end if;
        else credited:=null; end if;
        insert into intracom.resolution(workspace_id,thread_id,version,outcome,summary,
          closer_id,credited_id,credited_snapshot,attribution_override_reason,duplicate_thread_id,closed_at)
        values(w,t.id,t.version+1,outcome,btrim(record->>'summary'),actor,credited,credit_identity,
          nullif(btrim(record->>'overrideReason'),''),related_id,at_time);
        update intracom.thread set status='Closed',waiting_on=null,waiting_for=null,waiting_since=null
          where workspace_id=w and id=t.id;
      else raise exception 'Unsupported lifecycle action' using errcode='22023';
      end case;
    end if;
    update intracom.thread set version=version+1,last_activity=at_time where workspace_id=w and id=t.id
      returning * into t;
  end if;
  insert into intracom.thread_event(workspace_id,thread_id,version,actor_id,actor_snapshot,event_kind,
    before_state,after_state,detail,recorded_at)
  values(w,t.id,t.version,actor,identity,action,before_state,to_jsonb(t),event_detail,at_time);
  result:=jsonb_build_object('contract','intracom-command-v1','workspaceId',w,'requestId',request_key,
    'threadId',t.id,'referenceNo',t.reference_no,'version',t.version,
    'status',t.status,'replyId',reply_id,'replayed',false);
  update intracom.command_receipt set response=result where workspace_id=w and actor_id=actor and request_id=request_key;
  return result;
end $function$

            or size_bytes is null or size_bytes not between 0 and 20971520
            or sha256 !~ '^[0-9a-f]{64}
        reply_id:=nullif(record->>'replyId','')::uuid;
        if nullif(btrim(record->>'reason'),'') is null then
          raise exception 'A moderation reason is required' using errcode='22023';
        end if;
        update intracom.reply set hidden_at=at_time,hidden_by=actor,hidden_reason=btrim(record->>'reason')
          where workspace_id=w and thread_id=t.id and id=reply_id and hidden_at is null;
        if not found then raise exception 'Select a visible reply' using errcode='22023'; end if;
        event_detail:=jsonb_build_object('replyId',reply_id,'reason',record->>'reason');
      when 'update' then
        s:=coalesce(record->>'status',t.status);
        p:=coalesce(record->>'priority',t.priority);
        if s not in ('Open','In Progress','Waiting for Input') then
          raise exception 'Use the explicit close action' using errcode='22023';
        end if;
        owner:=case when record?'ownerId' then nullif(record->>'ownerId','')::uuid else t.owner_id end;
        perform intracom.require_owner(w,t.department_id,owner);
        target:=case when record?'targetDate' then nullif(record->>'targetDate','')::date else t.target_date end;
        wait_on:=case when s='Waiting for Input' then coalesce(record->>'waitingOn',t.waiting_on) end;
        wait_for:=case when s='Waiting for Input' then coalesce(record->>'waitingFor',t.waiting_for) end;
        wait_since:=case when s='Waiting for Input' then coalesce(t.waiting_since,at_time) end;
        update intracom.thread set status=s,priority=p,owner_id=owner,target_date=target,
          next_action=coalesce(record->>'nextAction',t.next_action),waiting_on=wait_on,
          waiting_for=wait_for,waiting_since=wait_since where workspace_id=w and id=t.id;
      when 'transfer' then
        d:=record->>'departmentId';
        perform intracom.require_department(w,d);
        if d=t.department_id or (d='HR')<>(t.department_id='HR') then
          raise exception 'Select another department in the same audience' using errcode='22023';
        end if;
        owner:=nullif(record->>'ownerId','')::uuid;
        perform intracom.require_owner(w,d,owner);
        update intracom.thread set department_id=d,owner_id=owner,status='Open',
          waiting_on=null,waiting_for=null,waiting_since=null,pinned=false where workspace_id=w and id=t.id;
      when 'request-close' then
        outcome:=record->>'outcome';
        if outcome is null or outcome not in ('Resolved','Decision Recorded','Discussion Completed','Duplicate','Withdrawn')
            or nullif(btrim(record->>'summary'),'') is null then
          raise exception 'Proposed outcome and summary are required' using errcode='22023';
        end if;
        event_detail:=jsonb_build_object('outcome',outcome,'summary',record->>'summary');
      when 'close' then
        outcome:=record->>'outcome';
        related_id:=nullif(record->>'duplicateThreadId','')::uuid;
        if outcome='Duplicate' then
          if related_id is null then raise exception 'Canonical duplicate reference is required' using errcode='22023'; end if;
          perform intracom.require_related(w,t.department_id,t.id,related_id);
        else related_id:=null; end if;
        if outcome in ('Resolved','Decision Recorded','Discussion Completed') then
          credited:=coalesce(nullif(record->>'creditedId','')::uuid,t.owner_id);
          credit_identity:=intracom.actor_snapshot(w,credited);
          if credited is distinct from t.owner_id and nullif(btrim(record->>'overrideReason'),'') is null then
            raise exception 'Attribution override reason is required' using errcode='22023';
          end if;
        else credited:=null; end if;
        insert into intracom.resolution(workspace_id,thread_id,version,outcome,summary,
          closer_id,credited_id,credited_snapshot,attribution_override_reason,duplicate_thread_id,closed_at)
        values(w,t.id,t.version+1,outcome,btrim(record->>'summary'),actor,credited,credit_identity,
          nullif(btrim(record->>'overrideReason'),''),related_id,at_time);
        update intracom.thread set status='Closed',waiting_on=null,waiting_for=null,waiting_since=null
          where workspace_id=w and id=t.id;
      else raise exception 'Unsupported lifecycle action' using errcode='22023';
      end case;
    end if;
    update intracom.thread set version=version+1,last_activity=at_time where workspace_id=w and id=t.id
      returning * into t;
  end if;
  insert into intracom.thread_event(workspace_id,thread_id,version,actor_id,actor_snapshot,event_kind,
    before_state,after_state,detail,recorded_at)
  values(w,t.id,t.version,actor,identity,action,before_state,to_jsonb(t),event_detail,at_time);
  result:=jsonb_build_object('contract','intracom-command-v1','workspaceId',w,'requestId',request_key,
    'threadId',t.id,'referenceNo',t.reference_no,'version',t.version,
    'status',t.status,'replyId',reply_id,'replayed',false);
  update intracom.command_receipt set response=result where workspace_id=w and actor_id=actor and request_id=request_key;
  return result;
end $function$

            or object_path is distinct from concat_ws('/',w,t.id,actor,attachment_id) then
          raise exception 'Invalid attachment metadata' using errcode='22023';
        end if;
        perform 1 from storage.objects o
          where o.bucket_id='intracom-attachments' and o.name=object_path
            and o.owner_id=actor::text
            and o.metadata->>'size'=size_bytes::text
            and lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=content_type
          for update;
        if not found then
          raise exception 'Verified attachment upload required' using errcode='22023';
        end if;
        insert into intracom.attachment(workspace_id,thread_id,id,uploader_id,uploader_snapshot,
          file_name,content_type,size_bytes,sha256,object_path,created_at)
        values(w,t.id,attachment_id,actor,identity,file_name,content_type,size_bytes,sha256,object_path,at_time);
        event_detail:=jsonb_build_object('attachmentId',attachment_id,'fileName',file_name,
          'contentType',content_type,'sizeBytes',size_bytes);
      when 'hide-reply' then
        reply_id:=nullif(record->>'replyId','')::uuid;
        if nullif(btrim(record->>'reason'),'') is null then
          raise exception 'A moderation reason is required' using errcode='22023';
        end if;
        update intracom.reply set hidden_at=at_time,hidden_by=actor,hidden_reason=btrim(record->>'reason')
          where workspace_id=w and thread_id=t.id and id=reply_id and hidden_at is null;
        if not found then raise exception 'Select a visible reply' using errcode='22023'; end if;
        event_detail:=jsonb_build_object('replyId',reply_id,'reason',record->>'reason');
      when 'update' then
        s:=coalesce(record->>'status',t.status);
        p:=coalesce(record->>'priority',t.priority);
        if s not in ('Open','In Progress','Waiting for Input') then
          raise exception 'Use the explicit close action' using errcode='22023';
        end if;
        owner:=case when record?'ownerId' then nullif(record->>'ownerId','')::uuid else t.owner_id end;
        perform intracom.require_owner(w,t.department_id,owner);
        target:=case when record?'targetDate' then nullif(record->>'targetDate','')::date else t.target_date end;
        wait_on:=case when s='Waiting for Input' then coalesce(record->>'waitingOn',t.waiting_on) end;
        wait_for:=case when s='Waiting for Input' then coalesce(record->>'waitingFor',t.waiting_for) end;
        wait_since:=case when s='Waiting for Input' then coalesce(t.waiting_since,at_time) end;
        update intracom.thread set status=s,priority=p,owner_id=owner,target_date=target,
          next_action=coalesce(record->>'nextAction',t.next_action),waiting_on=wait_on,
          waiting_for=wait_for,waiting_since=wait_since where workspace_id=w and id=t.id;
      when 'transfer' then
        d:=record->>'departmentId';
        perform intracom.require_department(w,d);
        if d=t.department_id or (d='HR')<>(t.department_id='HR') then
          raise exception 'Select another department in the same audience' using errcode='22023';
        end if;
        owner:=nullif(record->>'ownerId','')::uuid;
        perform intracom.require_owner(w,d,owner);
        update intracom.thread set department_id=d,owner_id=owner,status='Open',
          waiting_on=null,waiting_for=null,waiting_since=null,pinned=false where workspace_id=w and id=t.id;
      when 'request-close' then
        outcome:=record->>'outcome';
        if outcome is null or outcome not in ('Resolved','Decision Recorded','Discussion Completed','Duplicate','Withdrawn')
            or nullif(btrim(record->>'summary'),'') is null then
          raise exception 'Proposed outcome and summary are required' using errcode='22023';
        end if;
        event_detail:=jsonb_build_object('outcome',outcome,'summary',record->>'summary');
      when 'close' then
        outcome:=record->>'outcome';
        related_id:=nullif(record->>'duplicateThreadId','')::uuid;
        if outcome='Duplicate' then
          if related_id is null then raise exception 'Canonical duplicate reference is required' using errcode='22023'; end if;
          perform intracom.require_related(w,t.department_id,t.id,related_id);
        else related_id:=null; end if;
        if outcome in ('Resolved','Decision Recorded','Discussion Completed') then
          credited:=coalesce(nullif(record->>'creditedId','')::uuid,t.owner_id);
          credit_identity:=intracom.actor_snapshot(w,credited);
          if credited is distinct from t.owner_id and nullif(btrim(record->>'overrideReason'),'') is null then
            raise exception 'Attribution override reason is required' using errcode='22023';
          end if;
        else credited:=null; end if;
        insert into intracom.resolution(workspace_id,thread_id,version,outcome,summary,
          closer_id,credited_id,credited_snapshot,attribution_override_reason,duplicate_thread_id,closed_at)
        values(w,t.id,t.version+1,outcome,btrim(record->>'summary'),actor,credited,credit_identity,
          nullif(btrim(record->>'overrideReason'),''),related_id,at_time);
        update intracom.thread set status='Closed',waiting_on=null,waiting_for=null,waiting_since=null
          where workspace_id=w and id=t.id;
      else raise exception 'Unsupported lifecycle action' using errcode='22023';
      end case;
    end if;
    update intracom.thread set version=version+1,last_activity=at_time where workspace_id=w and id=t.id
      returning * into t;
  end if;
  insert into intracom.thread_event(workspace_id,thread_id,version,actor_id,actor_snapshot,event_kind,
    before_state,after_state,detail,recorded_at)
  values(w,t.id,t.version,actor,identity,action,before_state,to_jsonb(t),event_detail,at_time);
  result:=jsonb_build_object('contract','intracom-command-v1','workspaceId',w,'requestId',request_key,
    'threadId',t.id,'referenceNo',t.reference_no,'version',t.version,
    'status',t.status,'replyId',reply_id,'replayed',false);
  update intracom.command_receipt set response=result where workspace_id=w and actor_id=actor and request_id=request_key;
  return result;
end $function$

;

COMMIT;
