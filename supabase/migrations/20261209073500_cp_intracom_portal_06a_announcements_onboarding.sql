-- CP-INTRACOM-PORTAL-06A: native company announcements and guided onboarding.
-- Additive workspace-scoped persistence. Existing INTRACOM contracts and grants are unchanged.
BEGIN;

CREATE TABLE intracom.announcement (
  workspace_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id),
  author_snapshot jsonb NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 180),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 12000),
  category text NOT NULL DEFAULT 'General' CHECK (length(btrim(category)) BETWEEN 1 AND 48),
  priority text NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Normal','Important','Urgent')),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  pinned boolean NOT NULL DEFAULT false,
  requires_acknowledgement boolean NOT NULL DEFAULT false,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,id),
  CHECK (status <> 'published' OR published_at IS NOT NULL),
  CHECK (status <> 'archived' OR archived_at IS NOT NULL)
);

CREATE INDEX announcement_feed_idx
  ON intracom.announcement(workspace_id,status,pinned DESC,published_at DESC,created_at DESC);

CREATE TABLE intracom.announcement_read (
  workspace_id uuid NOT NULL,
  announcement_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  acknowledged_at timestamptz,
  PRIMARY KEY (workspace_id,announcement_id,user_id),
  FOREIGN KEY (workspace_id,announcement_id)
    REFERENCES intracom.announcement(workspace_id,id) ON DELETE CASCADE,
  CHECK (acknowledged_at IS NULL OR acknowledged_at >= read_at)
);

CREATE INDEX announcement_read_user_idx
  ON intracom.announcement_read(workspace_id,user_id,read_at DESC);

CREATE TABLE intracom.announcement_event (
  workspace_id uuid NOT NULL,
  announcement_id uuid NOT NULL,
  version bigint NOT NULL,
  actor_id uuid NOT NULL REFERENCES public.profiles(id),
  actor_snapshot jsonb NOT NULL,
  action text NOT NULL CHECK (action IN ('create','edit','publish','archive','restore','pin')),
  before_state jsonb,
  after_state jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,announcement_id,version),
  FOREIGN KEY (workspace_id,announcement_id)
    REFERENCES intracom.announcement(workspace_id,id) ON DELETE CASCADE
);

CREATE TABLE intracom.onboarding_template (
  workspace_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 4000),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  updated_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,id)
);

CREATE INDEX onboarding_template_active_idx
  ON intracom.onboarding_template(workspace_id,active,created_at DESC);

CREATE TABLE intracom.onboarding_step (
  workspace_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 4000),
  category text NOT NULL DEFAULT 'Getting Started' CHECK (length(btrim(category)) BETWEEN 1 AND 48),
  resource_url text CHECK (resource_url IS NULL OR resource_url ~ '^https?://'),
  sort_order integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,id),
  FOREIGN KEY (workspace_id,template_id)
    REFERENCES intracom.onboarding_template(workspace_id,id) ON DELETE CASCADE
);

CREATE INDEX onboarding_step_template_idx
  ON intracom.onboarding_step(workspace_id,template_id,archived_at,sort_order,id);

CREATE TABLE intracom.onboarding_assignment (
  workspace_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL,
  employee_id uuid NOT NULL REFERENCES public.profiles(id),
  assigned_by uuid NOT NULL REFERENCES public.profiles(id),
  due_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','cancelled')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,id),
  FOREIGN KEY (workspace_id,template_id)
    REFERENCES intracom.onboarding_template(workspace_id,id),
  CHECK ((status='completed')=(completed_at IS NOT NULL))
);

CREATE UNIQUE INDEX onboarding_active_assignment_idx
  ON intracom.onboarding_assignment(workspace_id,template_id,employee_id)
  WHERE status='active';

CREATE INDEX onboarding_assignment_employee_idx
  ON intracom.onboarding_assignment(workspace_id,employee_id,created_at DESC);

CREATE TABLE intracom.onboarding_step_progress (
  workspace_id uuid NOT NULL,
  assignment_id uuid NOT NULL,
  step_id uuid NOT NULL,
  completed_by uuid NOT NULL REFERENCES public.profiles(id),
  completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  PRIMARY KEY (workspace_id,assignment_id,step_id),
  FOREIGN KEY (workspace_id,assignment_id)
    REFERENCES intracom.onboarding_assignment(workspace_id,id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id,step_id)
    REFERENCES intracom.onboarding_step(workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE intracom.announcement ENABLE ROW LEVEL SECURITY;
ALTER TABLE intracom.announcement_read ENABLE ROW LEVEL SECURITY;
ALTER TABLE intracom.announcement_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE intracom.onboarding_template ENABLE ROW LEVEL SECURITY;
ALTER TABLE intracom.onboarding_step ENABLE ROW LEVEL SECURITY;
ALTER TABLE intracom.onboarding_assignment ENABLE ROW LEVEL SECURITY;
ALTER TABLE intracom.onboarding_step_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON intracom.announcement,intracom.announcement_read,intracom.announcement_event,
  intracom.onboarding_template,intracom.onboarding_step,intracom.onboarding_assignment,
  intracom.onboarding_step_progress FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION intracom.signed_announcements(
  p_workspace_id uuid,
  p_status text DEFAULT 'all',
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := intracom.require_actor(p_workspace_id);
  result jsonb;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('all','draft','published','archived')
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000 THEN
    RAISE EXCEPTION 'Invalid announcement filter or page size' USING ERRCODE='22023';
  END IF;

  SELECT jsonb_build_object(
    'contract','intracom-announcements-v1',
    'workspaceId',p_workspace_id,
    'total',(SELECT count(*) FROM intracom.announcement a
      WHERE a.workspace_id=p_workspace_id AND (p_status='all' OR a.status=p_status)),
    'items',coalesce((
      SELECT jsonb_agg(q.item ORDER BY q.pinned DESC,q.published_at DESC NULLS LAST,q.created_at DESC,q.id)
      FROM (
        SELECT a.id,a.pinned,a.published_at,a.created_at,
          jsonb_build_object(
            'id',a.id,'authorId',a.author_id,'author',a.author_snapshot,
            'title',a.title,'body',a.body,'category',a.category,'priority',a.priority,
            'status',a.status,'pinned',a.pinned,
            'requiresAcknowledgement',a.requires_acknowledgement,
            'version',a.version,'publishedAt',a.published_at,'archivedAt',a.archived_at,
            'createdAt',a.created_at,'updatedAt',a.updated_at,
            'readAt',r.read_at,'acknowledgedAt',r.acknowledged_at,
            'readCount',(SELECT count(*) FROM intracom.announcement_read ar
              WHERE ar.workspace_id=a.workspace_id AND ar.announcement_id=a.id),
            'acknowledgementCount',(SELECT count(*) FROM intracom.announcement_read ar
              WHERE ar.workspace_id=a.workspace_id AND ar.announcement_id=a.id
                AND ar.acknowledged_at IS NOT NULL),
            'historyCount',(SELECT count(*) FROM intracom.announcement_event ev
              WHERE ev.workspace_id=a.workspace_id AND ev.announcement_id=a.id)
          ) AS item
        FROM intracom.announcement a
        LEFT JOIN intracom.announcement_read r
          ON r.workspace_id=a.workspace_id AND r.announcement_id=a.id AND r.user_id=actor
        WHERE a.workspace_id=p_workspace_id AND (p_status='all' OR a.status=p_status)
        ORDER BY a.pinned DESC,a.published_at DESC NULLS LAST,a.created_at DESC,a.id
        LIMIT p_limit OFFSET p_offset
      ) q
    ),'[]'::jsonb)
  ) INTO result;

  RETURN result;
END $$;

CREATE FUNCTION intracom.signed_announcement_submit(
  p_workspace_id uuid,
  p_announcement_id uuid,
  p_expected_version bigint,
  p_action text,
  p_record jsonb
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := intracom.require_actor(p_workspace_id);
  identity jsonb := intracom.actor_snapshot(p_workspace_id,actor);
  item intracom.announcement%rowtype;
  before_state jsonb;
  at_time timestamptz := clock_timestamp();
  next_status text;
BEGIN
  IF p_action IS NULL OR p_record IS NULL OR jsonb_typeof(p_record) IS DISTINCT FROM 'object'
     OR p_action NOT IN ('create','edit','publish','archive','restore','pin') THEN
    RAISE EXCEPTION 'Invalid announcement command' USING ERRCODE='22023';
  END IF;

  IF p_action='create' THEN
    IF p_announcement_id IS NOT NULL OR p_expected_version IS NOT NULL THEN
      RAISE EXCEPTION 'Announcement creation does not accept an existing record' USING ERRCODE='22023';
    END IF;
    next_status:=coalesce(nullif(p_record->>'status',''),'published');
    IF next_status NOT IN ('draft','published') THEN
      RAISE EXCEPTION 'New announcements must be draft or published' USING ERRCODE='22023';
    END IF;
    INSERT INTO intracom.announcement(
      workspace_id,author_id,author_snapshot,title,body,category,priority,status,
      requires_acknowledgement,published_at,created_at,updated_at
    ) VALUES (
      p_workspace_id,actor,identity,btrim(p_record->>'title'),btrim(p_record->>'body'),
      coalesce(nullif(btrim(p_record->>'category'),''),'General'),
      coalesce(nullif(p_record->>'priority',''),'Normal'),next_status,
      coalesce((p_record->>'requiresAcknowledgement')::boolean,false),
      CASE WHEN next_status='published' THEN at_time END,at_time,at_time
    ) RETURNING * INTO item;
  ELSE
    SELECT * INTO item FROM intracom.announcement a
      WHERE a.workspace_id=p_workspace_id AND a.id=p_announcement_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Announcement unavailable' USING ERRCODE='P0002'; END IF;
    IF p_expected_version IS DISTINCT FROM item.version THEN
      RAISE EXCEPTION 'Announcement version changed; refresh before retrying' USING ERRCODE='PT409';
    END IF;
    before_state:=to_jsonb(item);

    CASE p_action
      WHEN 'edit' THEN
        UPDATE intracom.announcement SET
          title=CASE WHEN p_record ? 'title' THEN btrim(p_record->>'title') ELSE title END,
          body=CASE WHEN p_record ? 'body' THEN btrim(p_record->>'body') ELSE body END,
          category=CASE WHEN p_record ? 'category' THEN coalesce(nullif(btrim(p_record->>'category'),''),'General') ELSE category END,
          priority=CASE WHEN p_record ? 'priority' THEN p_record->>'priority' ELSE priority END,
          requires_acknowledgement=CASE WHEN p_record ? 'requiresAcknowledgement'
            THEN (p_record->>'requiresAcknowledgement')::boolean ELSE requires_acknowledgement END,
          version=version+1,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=p_announcement_id RETURNING * INTO item;
      WHEN 'publish' THEN
        UPDATE intracom.announcement SET status='published',published_at=coalesce(published_at,at_time),
          archived_at=NULL,version=version+1,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=p_announcement_id RETURNING * INTO item;
      WHEN 'archive' THEN
        UPDATE intracom.announcement SET status='archived',archived_at=at_time,
          version=version+1,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=p_announcement_id RETURNING * INTO item;
      WHEN 'restore' THEN
        UPDATE intracom.announcement SET status='published',published_at=coalesce(published_at,at_time),
          archived_at=NULL,version=version+1,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=p_announcement_id RETURNING * INTO item;
      WHEN 'pin' THEN
        UPDATE intracom.announcement SET pinned=NOT pinned,version=version+1,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=p_announcement_id RETURNING * INTO item;
      ELSE
        RAISE EXCEPTION 'Unsupported announcement command' USING ERRCODE='22023';
    END CASE;
  END IF;

  INSERT INTO intracom.announcement_event(
    workspace_id,announcement_id,version,actor_id,actor_snapshot,action,before_state,after_state,recorded_at
  ) VALUES (
    p_workspace_id,item.id,item.version,actor,identity,p_action,before_state,to_jsonb(item),at_time
  );

  RETURN jsonb_build_object(
    'contract','intracom-announcement-command-v1',
    'workspaceId',p_workspace_id,'announcementId',item.id,
    'version',item.version,'status',item.status,'replayed',false
  );
END $$;

CREATE FUNCTION intracom.signed_announcement_read(
  p_workspace_id uuid,
  p_announcement_id uuid,
  p_acknowledge boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := intracom.require_actor(p_workspace_id);
  at_time timestamptz := clock_timestamp();
  read_record intracom.announcement_read%rowtype;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM intracom.announcement a
    WHERE a.workspace_id=p_workspace_id AND a.id=p_announcement_id AND a.status='published') THEN
    RAISE EXCEPTION 'Published announcement unavailable' USING ERRCODE='P0002';
  END IF;

  INSERT INTO intracom.announcement_read(workspace_id,announcement_id,user_id,read_at,acknowledged_at)
  VALUES(p_workspace_id,p_announcement_id,actor,at_time,CASE WHEN p_acknowledge THEN at_time END)
  ON CONFLICT (workspace_id,announcement_id,user_id) DO UPDATE SET
    read_at=coalesce(intracom.announcement_read.read_at,EXCLUDED.read_at),
    acknowledged_at=coalesce(intracom.announcement_read.acknowledged_at,EXCLUDED.acknowledged_at)
  RETURNING * INTO read_record;

  RETURN jsonb_build_object(
    'contract','intracom-announcement-read-v1',
    'workspaceId',p_workspace_id,'announcementId',p_announcement_id,
    'readAt',read_record.read_at,'acknowledgedAt',read_record.acknowledged_at
  );
END $$;

CREATE FUNCTION intracom.signed_announcement_history(
  p_workspace_id uuid,
  p_announcement_id uuid,
  p_limit integer DEFAULT 50
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $
DECLARE
  actor uuid := intracom.require_actor(p_workspace_id);
  result jsonb;
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid announcement history page size' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM intracom.announcement a
    WHERE a.workspace_id=p_workspace_id AND a.id=p_announcement_id) THEN
    RAISE EXCEPTION 'Announcement unavailable' USING ERRCODE='P0002';
  END IF;

  SELECT jsonb_build_object(
    'contract','intracom-announcement-history-v1',
    'workspaceId',p_workspace_id,
    'announcementId',p_announcement_id,
    'items',coalesce((
      SELECT jsonb_agg(q.item ORDER BY q.version DESC)
      FROM (
        SELECT ev.version,jsonb_build_object(
          'version',ev.version,'action',ev.action,
          'actorId',ev.actor_id,'actor',ev.actor_snapshot,
          'beforeState',ev.before_state,'afterState',ev.after_state,
          'recordedAt',ev.recorded_at
        ) AS item
        FROM intracom.announcement_event ev
        WHERE ev.workspace_id=p_workspace_id AND ev.announcement_id=p_announcement_id
        ORDER BY ev.version DESC
        LIMIT p_limit
      ) q
    ),'[]'::jsonb)
  ) INTO result;

  RETURN result;
END $;

CREATE FUNCTION intracom.signed_onboarding(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := intracom.require_actor(p_workspace_id);
  result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'contract','intracom-onboarding-v1',
    'workspaceId',p_workspace_id,
    'templates',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',t.id,'title',t.title,'description',t.description,'active',t.active,
        'version',t.version,'createdBy',t.created_by,'updatedBy',t.updated_by,
        'createdAt',t.created_at,'updatedAt',t.updated_at,
        'stepCount',(SELECT count(*) FROM intracom.onboarding_step s
          WHERE s.workspace_id=t.workspace_id AND s.template_id=t.id AND s.archived_at IS NULL)
      ) ORDER BY t.active DESC,t.created_at DESC,t.id)
      FROM intracom.onboarding_template t WHERE t.workspace_id=p_workspace_id
    ),'[]'::jsonb),
    'steps',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',s.id,'templateId',s.template_id,'title',s.title,'description',s.description,
        'category',s.category,'resourceUrl',s.resource_url,'sortOrder',s.sort_order,
        'required',s.is_required,'archivedAt',s.archived_at,
        'createdAt',s.created_at,'updatedAt',s.updated_at
      ) ORDER BY s.template_id,s.sort_order,s.id)
      FROM intracom.onboarding_step s
      WHERE s.workspace_id=p_workspace_id AND s.archived_at IS NULL
    ),'[]'::jsonb),
    'assignments',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',a.id,'templateId',a.template_id,'employeeId',a.employee_id,
        'employeeName',coalesce(nullif(btrim(p.display_name),''),p.id::text),
        'assignedBy',a.assigned_by,
        'assignedByName',coalesce(nullif(btrim(ap.display_name),''),ap.id::text),
        'dueDate',a.due_date,'status',a.status,'completedAt',a.completed_at,
        'createdAt',a.created_at,'updatedAt',a.updated_at,
        'progress',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'stepId',s.id,'completedAt',sp.completed_at,'completedBy',sp.completed_by,'notes',sp.notes
          ) ORDER BY s.sort_order,s.id)
          FROM intracom.onboarding_step s
          LEFT JOIN intracom.onboarding_step_progress sp
            ON sp.workspace_id=s.workspace_id AND sp.step_id=s.id AND sp.assignment_id=a.id
          WHERE s.workspace_id=a.workspace_id AND s.template_id=a.template_id AND s.archived_at IS NULL
        ),'[]'::jsonb)
      ) ORDER BY a.created_at DESC,a.id)
      FROM intracom.onboarding_assignment a
      JOIN public.profiles p ON p.id=a.employee_id
      JOIN public.profiles ap ON ap.id=a.assigned_by
      WHERE a.workspace_id=p_workspace_id
    ),'[]'::jsonb)
  ) INTO result;

  RETURN result;
END $$;

CREATE FUNCTION intracom.signed_onboarding_submit(
  p_workspace_id uuid,
  p_action text,
  p_record jsonb
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := intracom.require_actor(p_workspace_id);
  at_time timestamptz := clock_timestamp();
  v_template_id uuid;
  v_step_id uuid;
  v_assignment_id uuid;
  v_employee_id uuid;
  template_row intracom.onboarding_template%rowtype;
  step_row intracom.onboarding_step%rowtype;
  assignment_row intracom.onboarding_assignment%rowtype;
  v_required_count integer;
  v_completed_count integer;
  result jsonb;
BEGIN
  IF p_action IS NULL OR p_record IS NULL OR jsonb_typeof(p_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Onboarding action and record are required' USING ERRCODE='22023';
  END IF;

  CASE p_action
    WHEN 'template-create' THEN
      INSERT INTO intracom.onboarding_template(
        workspace_id,title,description,created_by,updated_by,created_at,updated_at
      ) VALUES (
        p_workspace_id,btrim(p_record->>'title'),coalesce(p_record->>'description',''),
        actor,actor,at_time,at_time
      ) RETURNING * INTO template_row;
      result:=jsonb_build_object('templateId',template_row.id,'version',template_row.version);
    WHEN 'template-update' THEN
      v_template_id:=nullif(p_record->>'templateId','')::uuid;
      SELECT * INTO template_row FROM intracom.onboarding_template
        WHERE workspace_id=p_workspace_id AND id=v_template_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Onboarding template unavailable' USING ERRCODE='P0002'; END IF;
      UPDATE intracom.onboarding_template SET
        title=CASE WHEN p_record ? 'title' THEN btrim(p_record->>'title') ELSE title END,
        description=CASE WHEN p_record ? 'description' THEN coalesce(p_record->>'description','') ELSE description END,
        active=CASE WHEN p_record ? 'active' THEN (p_record->>'active')::boolean ELSE active END,
        updated_by=actor,updated_at=at_time,version=version+1
      WHERE workspace_id=p_workspace_id AND id=v_template_id RETURNING * INTO template_row;
      result:=jsonb_build_object('templateId',template_row.id,'version',template_row.version);
    WHEN 'template-archive' THEN
      v_template_id:=nullif(p_record->>'templateId','')::uuid;
      UPDATE intracom.onboarding_template SET active=false,updated_by=actor,
        updated_at=at_time,version=version+1
      WHERE workspace_id=p_workspace_id AND id=v_template_id RETURNING * INTO template_row;
      IF NOT FOUND THEN RAISE EXCEPTION 'Onboarding template unavailable' USING ERRCODE='P0002'; END IF;
      result:=jsonb_build_object('templateId',template_row.id,'active',false,'version',template_row.version);
    WHEN 'step-create' THEN
      v_template_id:=nullif(p_record->>'templateId','')::uuid;
      PERFORM 1 FROM intracom.onboarding_template
        WHERE workspace_id=p_workspace_id AND id=v_template_id AND active FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Active onboarding template required' USING ERRCODE='P0002'; END IF;
      INSERT INTO intracom.onboarding_step(
        workspace_id,template_id,title,description,category,resource_url,sort_order,is_required,created_at,updated_at
      ) VALUES (
        p_workspace_id,v_template_id,btrim(p_record->>'title'),coalesce(p_record->>'description',''),
        coalesce(nullif(btrim(p_record->>'category'),''),'Getting Started'),
        nullif(btrim(p_record->>'resourceUrl'),''),coalesce((p_record->>'sortOrder')::integer,0),
        coalesce((p_record->>'required')::boolean,true),at_time,at_time
      ) RETURNING * INTO step_row;
      result:=jsonb_build_object('stepId',step_row.id,'templateId',step_row.template_id);
    WHEN 'step-update' THEN
      v_step_id:=nullif(p_record->>'stepId','')::uuid;
      SELECT * INTO step_row FROM intracom.onboarding_step
        WHERE workspace_id=p_workspace_id AND id=v_step_id AND archived_at IS NULL FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Onboarding step unavailable' USING ERRCODE='P0002'; END IF;
      UPDATE intracom.onboarding_step SET
        title=CASE WHEN p_record ? 'title' THEN btrim(p_record->>'title') ELSE title END,
        description=CASE WHEN p_record ? 'description' THEN coalesce(p_record->>'description','') ELSE description END,
        category=CASE WHEN p_record ? 'category' THEN coalesce(nullif(btrim(p_record->>'category'),''),'Getting Started') ELSE category END,
        resource_url=CASE WHEN p_record ? 'resourceUrl' THEN nullif(btrim(p_record->>'resourceUrl'),'') ELSE resource_url END,
        sort_order=CASE WHEN p_record ? 'sortOrder' THEN (p_record->>'sortOrder')::integer ELSE sort_order END,
        is_required=CASE WHEN p_record ? 'required' THEN (p_record->>'required')::boolean ELSE is_required END,
        updated_at=at_time
      WHERE workspace_id=p_workspace_id AND id=v_step_id RETURNING * INTO step_row;
      result:=jsonb_build_object('stepId',step_row.id,'templateId',step_row.template_id);
    WHEN 'step-archive' THEN
      v_step_id:=nullif(p_record->>'stepId','')::uuid;
      UPDATE intracom.onboarding_step SET archived_at=at_time,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=v_step_id AND archived_at IS NULL
        RETURNING * INTO step_row;
      IF NOT FOUND THEN RAISE EXCEPTION 'Onboarding step unavailable' USING ERRCODE='P0002'; END IF;
      result:=jsonb_build_object('stepId',step_row.id,'templateId',step_row.template_id,'archived',true);
    WHEN 'assign' THEN
      v_template_id:=nullif(p_record->>'templateId','')::uuid;
      v_employee_id:=nullif(p_record->>'employeeId','')::uuid;
      IF v_employee_id IS NULL OR NOT EXISTS(
        SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
        WHERE m.workspace_id=p_workspace_id AND m.user_id=v_employee_id AND m.active AND p.status='active'
      ) THEN RAISE EXCEPTION 'Select an active employee in this workspace' USING ERRCODE='22023'; END IF;
      IF NOT EXISTS(SELECT 1 FROM intracom.onboarding_template
        WHERE workspace_id=p_workspace_id AND id=v_template_id AND active) THEN
        RAISE EXCEPTION 'Active onboarding template required' USING ERRCODE='P0002';
      END IF;
      IF NOT EXISTS(SELECT 1 FROM intracom.onboarding_step
        WHERE workspace_id=p_workspace_id AND template_id=v_template_id AND archived_at IS NULL) THEN
        RAISE EXCEPTION 'Add at least one onboarding step before assigning this template' USING ERRCODE='22023';
      END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended(
        p_workspace_id::text||v_template_id::text||v_employee_id::text,0
      ));
      INSERT INTO intracom.onboarding_assignment(
        workspace_id,template_id,employee_id,assigned_by,due_date,created_at,updated_at
      ) VALUES (
        p_workspace_id,v_template_id,v_employee_id,actor,nullif(p_record->>'dueDate','')::date,at_time,at_time
      ) ON CONFLICT (workspace_id,template_id,employee_id) WHERE status='active' DO NOTHING
      RETURNING * INTO assignment_row;
      IF assignment_row.id IS NULL THEN
        SELECT * INTO assignment_row FROM intracom.onboarding_assignment
          WHERE workspace_id=p_workspace_id AND template_id=v_template_id
            AND employee_id=v_employee_id AND status='active';
      END IF;
      result:=jsonb_build_object('assignmentId',assignment_row.id,'status',assignment_row.status);
    WHEN 'complete' THEN
      v_assignment_id:=nullif(p_record->>'assignmentId','')::uuid;
      v_step_id:=nullif(p_record->>'stepId','')::uuid;
      SELECT * INTO assignment_row FROM intracom.onboarding_assignment
        WHERE workspace_id=p_workspace_id AND id=v_assignment_id FOR UPDATE;
      IF NOT FOUND OR assignment_row.status='cancelled' THEN
        RAISE EXCEPTION 'Active onboarding assignment unavailable' USING ERRCODE='P0002';
      END IF;
      IF NOT EXISTS(SELECT 1 FROM intracom.onboarding_step
        WHERE workspace_id=p_workspace_id AND id=v_step_id
          AND template_id=assignment_row.template_id AND archived_at IS NULL) THEN
        RAISE EXCEPTION 'Onboarding step unavailable' USING ERRCODE='22023';
      END IF;
      INSERT INTO intracom.onboarding_step_progress(
        workspace_id,assignment_id,step_id,completed_by,completed_at,notes
      ) VALUES (
        p_workspace_id,v_assignment_id,v_step_id,actor,at_time,coalesce(p_record->>'notes','')
      ) ON CONFLICT (workspace_id,assignment_id,step_id) DO UPDATE SET
        completed_by=EXCLUDED.completed_by,completed_at=EXCLUDED.completed_at,notes=EXCLUDED.notes;
      SELECT count(*) FILTER (WHERE s.is_required),
        count(*) FILTER (WHERE s.is_required AND sp.completed_at IS NOT NULL)
      INTO v_required_count,v_completed_count
      FROM intracom.onboarding_step s
      LEFT JOIN intracom.onboarding_step_progress sp
        ON sp.workspace_id=s.workspace_id AND sp.step_id=s.id AND sp.assignment_id=v_assignment_id
      WHERE s.workspace_id=p_workspace_id AND s.template_id=assignment_row.template_id
        AND s.archived_at IS NULL;
      UPDATE intracom.onboarding_assignment SET
        status=CASE WHEN v_required_count>0 AND v_completed_count=v_required_count THEN 'completed' ELSE 'active' END,
        completed_at=CASE WHEN v_required_count>0 AND v_completed_count=v_required_count THEN at_time END,
        updated_at=at_time
      WHERE workspace_id=p_workspace_id AND id=v_assignment_id RETURNING * INTO assignment_row;
      result:=jsonb_build_object('assignmentId',v_assignment_id,'status',assignment_row.status,
        'completedAt',assignment_row.completed_at,'requiredSteps',v_required_count,'completedRequiredSteps',v_completed_count);
    WHEN 'reopen-step' THEN
      v_assignment_id:=nullif(p_record->>'assignmentId','')::uuid;
      v_step_id:=nullif(p_record->>'stepId','')::uuid;
      SELECT * INTO assignment_row FROM intracom.onboarding_assignment
        WHERE workspace_id=p_workspace_id AND id=v_assignment_id FOR UPDATE;
      IF NOT FOUND OR assignment_row.status='cancelled' THEN
        RAISE EXCEPTION 'Active onboarding assignment unavailable' USING ERRCODE='P0002';
      END IF;
      IF NOT EXISTS(SELECT 1 FROM intracom.onboarding_step s
        WHERE s.workspace_id=p_workspace_id AND s.id=v_step_id
          AND s.template_id=assignment_row.template_id AND s.archived_at IS NULL) THEN
        RAISE EXCEPTION 'Onboarding step unavailable' USING ERRCODE='22023';
      END IF;
      DELETE FROM intracom.onboarding_step_progress sp
        WHERE sp.workspace_id=p_workspace_id AND sp.assignment_id=v_assignment_id AND sp.step_id=v_step_id;
      SELECT count(*) FILTER (WHERE s.is_required),
        count(*) FILTER (WHERE s.is_required AND sp.completed_at IS NOT NULL)
      INTO v_required_count,v_completed_count
      FROM intracom.onboarding_step s
      LEFT JOIN intracom.onboarding_step_progress sp
        ON sp.workspace_id=s.workspace_id AND sp.step_id=s.id AND sp.assignment_id=v_assignment_id
      WHERE s.workspace_id=p_workspace_id AND s.template_id=assignment_row.template_id
        AND s.archived_at IS NULL;
      UPDATE intracom.onboarding_assignment SET
        status=CASE WHEN v_required_count>0 AND v_completed_count=v_required_count THEN 'completed' ELSE 'active' END,
        completed_at=CASE WHEN v_required_count>0 AND v_completed_count=v_required_count
          THEN coalesce(completed_at,at_time) END,
        updated_at=at_time
      WHERE workspace_id=p_workspace_id AND id=v_assignment_id RETURNING * INTO assignment_row;
      result:=jsonb_build_object('assignmentId',v_assignment_id,'status',assignment_row.status);
    WHEN 'cancel-assignment' THEN
      v_assignment_id:=nullif(p_record->>'assignmentId','')::uuid;
      UPDATE intracom.onboarding_assignment SET status='cancelled',completed_at=NULL,updated_at=at_time
        WHERE workspace_id=p_workspace_id AND id=v_assignment_id RETURNING * INTO assignment_row;
      IF NOT FOUND THEN RAISE EXCEPTION 'Onboarding assignment unavailable' USING ERRCODE='P0002'; END IF;
      result:=jsonb_build_object('assignmentId',v_assignment_id,'status',assignment_row.status);
    ELSE
      RAISE EXCEPTION 'Unsupported onboarding action' USING ERRCODE='22023';
  END CASE;

  RETURN jsonb_build_object('contract','intracom-onboarding-command-v1',
    'workspaceId',p_workspace_id,'action',p_action,'result',result);
END $$;

CREATE FUNCTION public.intracom_announcements_v1(
  p_workspace_id uuid,p_status text DEFAULT 'all',p_limit integer DEFAULT 50,p_offset integer DEFAULT 0
) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT intracom.signed_announcements(p_workspace_id,p_status,p_limit,p_offset)
$$;

CREATE FUNCTION public.intracom_announcement_submit_v1(
  p_workspace_id uuid,p_announcement_id uuid,p_expected_version bigint,p_action text,p_record jsonb
) RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' AS $$
  SELECT intracom.signed_announcement_submit(p_workspace_id,p_announcement_id,p_expected_version,p_action,p_record)
$$;

CREATE FUNCTION public.intracom_announcement_read_v1(
  p_workspace_id uuid,p_announcement_id uuid,p_acknowledge boolean DEFAULT false
) RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' AS $$
  SELECT intracom.signed_announcement_read(p_workspace_id,p_announcement_id,p_acknowledge)
$$;

CREATE FUNCTION public.intracom_announcement_history_v1(
  p_workspace_id uuid,p_announcement_id uuid,p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $
  SELECT intracom.signed_announcement_history(p_workspace_id,p_announcement_id,p_limit)
$;

CREATE FUNCTION public.intracom_onboarding_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT intracom.signed_onboarding(p_workspace_id)
$$;

CREATE FUNCTION public.intracom_onboarding_submit_v1(
  p_workspace_id uuid,p_action text,p_record jsonb
) RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' AS $$
  SELECT intracom.signed_onboarding_submit(p_workspace_id,p_action,p_record)
$$;

REVOKE ALL ON FUNCTION intracom.signed_announcements(uuid,text,integer,integer),
  intracom.signed_announcement_submit(uuid,uuid,bigint,text,jsonb),
  intracom.signed_announcement_read(uuid,uuid,boolean),
  intracom.signed_announcement_history(uuid,uuid,integer),
  intracom.signed_onboarding(uuid),
  intracom.signed_onboarding_submit(uuid,text,jsonb),
  public.intracom_announcements_v1(uuid,text,integer,integer),
  public.intracom_announcement_submit_v1(uuid,uuid,bigint,text,jsonb),
  public.intracom_announcement_read_v1(uuid,uuid,boolean),
  public.intracom_announcement_history_v1(uuid,uuid,integer),
  public.intracom_onboarding_v1(uuid),
  public.intracom_onboarding_submit_v1(uuid,text,jsonb)
FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION
  intracom.signed_announcements(uuid,text,integer,integer),
  intracom.signed_announcement_submit(uuid,uuid,bigint,text,jsonb),
  intracom.signed_announcement_read(uuid,uuid,boolean),
  intracom.signed_announcement_history(uuid,uuid,integer),
  intracom.signed_onboarding(uuid),
  intracom.signed_onboarding_submit(uuid,text,jsonb),
  public.intracom_announcements_v1(uuid,text,integer,integer),
  public.intracom_announcement_submit_v1(uuid,uuid,bigint,text,jsonb),
  public.intracom_announcement_read_v1(uuid,uuid,boolean),
  public.intracom_announcement_history_v1(uuid,uuid,integer),
  public.intracom_onboarding_v1(uuid),
  public.intracom_onboarding_submit_v1(uuid,text,jsonb)
TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
