\set ON_ERROR_STOP on
-- Disposable contract fixture. Guard bodies and projection anchors match the
-- inspected production definitions; identity and operational data are synthetic.
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE SCHEMA agt;
CREATE SCHEMA dda;
CREATE SCHEMA inventory;
CREATE SCHEMA intracom;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.workspace_members(
 workspace_id uuid NOT NULL,user_id uuid NOT NULL,active boolean NOT NULL,
 PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.apsyntra_role_bootstrap_identities(user_id uuid PRIMARY KEY);
CREATE TABLE public.module_role_assignments(user_id uuid,module_id text,role text,enabled boolean,PRIMARY KEY(user_id,module_id));
CREATE TABLE public.apsyntra_workspace_module_roles(
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 module_id text NOT NULL CHECK(module_id IN
 ('time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims')),
 role text NOT NULL,enabled boolean NOT NULL DEFAULT true,assigned_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,user_id,module_id)
);
ALTER TABLE public.apsyntra_workspace_module_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apsyntra_workspace_module_roles FROM PUBLIC,anon,authenticated;
CREATE TABLE public.apsyntra_role_change_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid,proposed_by uuid,
 operation text,payload jsonb,status text);
CREATE TABLE public.apsyntra_role_change_audit(change_id uuid,workspace_id uuid,actor_id uuid,event text,detail jsonb);
CREATE TABLE agt.workspace(id uuid PRIMARY KEY);
CREATE TABLE private.domain_memberships(user_id uuid,domain text,role text,PRIMARY KEY(user_id,domain));

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.actor',true),'')::uuid
$$;
CREATE FUNCTION public.current_workspace_id(p_user_id uuid DEFAULT auth.uid())
RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.workspace',true),'')::uuid
$$;
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT auth.uid() IS NOT NULL AND current_setting('test.revoked',true) IS DISTINCT FROM 'true'
$$;
CREATE FUNCTION public.apsyntra_role_require_scope(p_workspace_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS DISTINCT FROM 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid OR
    public.current_workspace_id(auth.uid()) IS DISTINCT FROM p_workspace_id
 THEN RAISE EXCEPTION 'Workspace admin denied' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION public.apsyntra_scoped_module_role(p_module_id text,p_user_id uuid,p_workspace_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN EXISTS (
   SELECT 1 FROM public.apsyntra_workspace_module_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id
     AND s.module_id=p_module_id
  ) THEN (
   SELECT CASE WHEN s.enabled THEN s.role ELSE NULL END
   FROM public.apsyntra_workspace_module_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id
     AND s.module_id=p_module_id
  ) ELSE (SELECT role FROM public.module_role_assignments
    WHERE module_id=p_module_id AND user_id=p_user_id AND enabled)
 END;
$$;
CREATE FUNCTION public.apsyntra_role_scoped_six_snapshot(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 RETURN jsonb_build_object('contract','cp-urm-scoped-six-v1','workspaceId',p_workspace_id,'assignments',coalesce((
  SELECT jsonb_agg(jsonb_build_object('userId',s.user_id,'moduleId',s.module_id,'role',s.role,'enabled',s.enabled,'updatedAt',s.updated_at))
  FROM public.apsyntra_workspace_module_roles s
  JOIN public.workspace_members wm ON wm.workspace_id=s.workspace_id AND wm.user_id=s.user_id AND wm.active
  JOIN public.profiles p ON p.id=s.user_id AND p.status='active'
  WHERE s.workspace_id=p_workspace_id
 ),'[]'::jsonb));
END $$;
CREATE FUNCTION public.wm_auth_access_context() RETURNS jsonb LANGUAGE plpgsql
STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=auth.uid();v_workspace uuid:=public.current_workspace_id(auth.uid());
BEGIN
 RETURN jsonb_build_object('assignments',coalesce((
  SELECT jsonb_agg(jsonb_build_object('module_id',scoped.module_id,'role',scoped.role))
  FROM public.apsyntra_workspace_module_roles scoped
  WHERE scoped.user_id=v_actor
      and scoped.workspace_id=v_workspace
 ),'[]'::jsonb));
END $$;

CREATE FUNCTION private.fm1_assert_workspace(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=auth.uid();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'A signed APSYNTRA CRM session is required' USING ERRCODE='28000';
  END IF;
  IF public.current_workspace_id(v_actor) IS DISTINCT FROM p_workspace_id THEN
    RAISE EXCEPTION 'The FM1 request does not match the active CRM workspace' USING ERRCODE='42501';
  END IF;
  RETURN v_actor;
END $$;
CREATE FUNCTION dda.require_actor(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not coalesce(private.wm_board_config_session_active(),false) then
    raise exception 'A signed CRM session is required' using errcode='28000';
  end if;
  if p_workspace_id is null or public.current_workspace_id(v_actor) is distinct from p_workspace_id then
    raise exception 'DDA requires the active CRM workspace' using errcode='42501';
  end if;
  if not exists(select 1 from agt.workspace w where w.id=p_workspace_id) then
    raise exception 'DDA workspace unavailable' using errcode='42501';
  end if;
  return v_actor;
end $$;
CREATE FUNCTION dda.snapshot(uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{"fixture":true}'::jsonb $$;
CREATE FUNCTION dda.submit(uuid,uuid,uuid,bigint,text,jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"fixture":true}'::jsonb $$;
CREATE FUNCTION dda.signed_snapshot(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
begin
  perform dda.require_actor(p_workspace_id);
  return dda.snapshot(p_workspace_id);
end $$;
CREATE FUNCTION dda.signed_submit(p_workspace_id uuid,p_request_id uuid,p_expected_revision bigint,p_action text,p_record jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare
  v_actor uuid := dda.require_actor(p_workspace_id);
begin
  return dda.submit(p_workspace_id,v_actor,p_request_id,p_expected_revision,p_action,p_record);
end $$;
CREATE FUNCTION private.chatroom_active_account(w uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
 WHERE m.workspace_id=w AND m.user_id=u AND m.active AND p.status='active')
$$;
CREATE FUNCTION private.chatroom_actor(p_workspace uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid;
BEGIN
  IF p_workspace IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Chatroom requires Work Management' USING ERRCODE='42501';
  END IF;
  actor := dda.require_actor(p_workspace);
  IF NOT private.chatroom_active_account(p_workspace,actor) THEN
    RAISE EXCEPTION 'Active CRM account required' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;
CREATE FUNCTION inventory.require_workspace(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
     OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
     OR NOT coalesce(private.wm_board_config_session_active(),false) THEN
    RAISE EXCEPTION 'Signed Work Management session required' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;
CREATE FUNCTION intracom.actor_snapshot(w uuid,u uuid) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF NOT private.chatroom_active_account(w,u) THEN RAISE EXCEPTION 'Active workspace identity required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',u);
END $$;
CREATE FUNCTION intracom.require_actor(w uuid) RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
declare u uuid:=auth.uid();
begin
 if u is null or not coalesce(private.wm_board_config_session_active(),false) then
   raise exception 'Signed CRM session required' using errcode='28000';
 end if;
 if w is distinct from '00000000-0000-4000-8000-000000000001'::uuid
   or public.current_workspace_id(u) is distinct from w then
   raise exception 'INTRACOM requires Work Management' using errcode='42501';
 end if;
 perform intracom.actor_snapshot(w,u);
 return u;
end $$;

-- Paseo source-shaped disposable domain. The two gateway bodies below are
-- copied exactly from registered migrations 20261121134322 and 20261121153857.
CREATE SCHEMA pdl_booking;
CREATE TABLE pdl_booking.admin_users(user_id uuid PRIMARY KEY,active boolean NOT NULL);
CREATE TABLE pdl_booking.courts(code text PRIMARY KEY,title text,enabled boolean,open_minute int,close_minute int);
CREATE TABLE pdl_booking.rates(court_code text,duration_minutes int,amount_minor int,enabled boolean);
CREATE TABLE pdl_booking.reservations(
 id uuid PRIMARY KEY,court_code text,reservation_date date,start_minute int,duration_minutes int,
 amount_minor int,full_name text,email text,phone text,payment_method text,
 booking_status text,payment_status text,version int,created_at timestamptz,updated_at timestamptz
);
create or replace function public.pdl_backend_v1(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $
begin
  -- PostgREST enforces the gateway EXECUTE grant to service_role only.
  case p_action
    when 'quote' then return pdl_booking.quote(p_payload);
    when 'submit' then return pdl_booking.submit(p_payload);
    when 'receipt' then return pdl_booking.receipt(p_payload);
    when 'availability' then return pdl_booking.availability(p_payload);
    when 'verify' then return pdl_booking.verify(p_payload);
    when 'list' then
      if not exists (select 1 from pdl_booking.admin_users a
        where a.user_id=(p_payload->>'actorId')::uuid and a.active) then
        return jsonb_build_object('error','administrator_not_configured');
      end if;
      return jsonb_build_object('reservations',coalesce((
        select jsonb_agg(to_jsonb(t)) from (
          select id,court_code, reservation_date,start_minute,duration_minutes,amount_minor,
            full_name,email,phone,payment_method,booking_status,payment_status,
            version,created_at
          from pdl_booking.reservations
          where (p_payload->>'q' is null or lower(full_name) like '%'||lower(left(p_payload->>'q',80))||'%'
                 or id::text like left(p_payload->>'q',80)||'%')
          order by created_at desc limit 100
        ) t),'[]'::jsonb));
    when 'admin_check' then return jsonb_build_object('allowed',exists(
      select 1 from pdl_booking.admin_users where user_id=(p_payload->>'actorId')::uuid and active
    ));
    when 'payment_methods' then return jsonb_build_object('methods',coalesce(
      (select jsonb_agg(jsonb_build_object('method',method,'recipient',recipient,
        'imageUrl',case when qr_object_path is null then null else '/v1/payment-methods/'||method||'/image' end))
       from pdl_booking.payment_methods),'[]'::jsonb));
    when 'proof_meta' then
      if not exists (select 1 from pdl_booking.admin_users a
        where a.user_id=(p_payload->>'actorId')::uuid and a.active) then
        return jsonb_build_object('error','administrator_not_configured');
      end if;
      return coalesce((select jsonb_build_object('proofPath',r.proof_path,
        'proofMime',r.proof_mime) from pdl_booking.reservations r
        where r.id=(p_payload->>'reservationId')::uuid),
        jsonb_build_object('error','proof_not_found'));
    when 'update_qr' then
      if not exists (select 1 from pdl_booking.admin_users a
        where a.user_id=(p_payload->>'actorId')::uuid and a.active) then
        return jsonb_build_object('error','administrator_not_configured');
      end if;
      if p_payload->>'method' not in ('gcash','maya','bpi')
        or length(trim(p_payload->>'recipient')) not between 2 and 100
        or p_payload->>'imagePath' !~ '^(gcash|maya|bpi)/[0-9a-f-]{36}\.(png|jpg)
CREATE FUNCTION public.test_auxiliary_entry(w uuid,k text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 CASE k
 WHEN 'fm1-ticketing' THEN PERFORM private.fm1_assert_workspace(w);
 WHEN 'chatroom' THEN PERFORM private.chatroom_actor(w);
 WHEN 'daily-department-activity' THEN PERFORM dda.signed_snapshot(w);
 WHEN 'intracom' THEN PERFORM intracom.require_actor(w);
 WHEN 'inventory' THEN PERFORM inventory.require_workspace(w);
 WHEN 'paseo-de-lomboy' THEN PERFORM public.paseo_crm_entry_v1(w);
 ELSE RAISE EXCEPTION 'Unknown test application';
 END CASE;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.test_auxiliary_entry(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.test_auxiliary_entry(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context() TO authenticated;

INSERT INTO public.workspaces VALUES ('00000000-0000-4000-8000-000000000001'),('22222222-2222-4222-8222-222222222222');
INSERT INTO agt.workspace SELECT id FROM public.workspaces;
INSERT INTO auth.users VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
INSERT INTO public.profiles SELECT id,'active' FROM auth.users;
INSERT INTO public.workspace_members VALUES
 ('00000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('00000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true),
 ('00000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true),
 ('00000000-0000-4000-8000-000000000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true),
 ('00000000-0000-4000-8000-000000000001','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
INSERT INTO public.apsyntra_role_bootstrap_identities VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled)
 VALUES('00000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','time-tracker','Supervisor',true);
INSERT INTO private.domain_memberships VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','chatroom','participant'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','intracom','department-member'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','daily-department-activity','owner');

      then return jsonb_build_object('error','invalid_payment_method'); end if;
      update pdl_booking.payment_methods
        set recipient=trim(p_payload->>'recipient'),
            qr_object_path=p_payload->>'imagePath',updated_at=now()
        where method=p_payload->>'method';
      return jsonb_build_object('updated',true,'method',p_payload->>'method',
        'recipient',trim(p_payload->>'recipient'));
    when 'qr_meta' then
      return coalesce((select jsonb_build_object(
        'path',m.qr_object_path,
        'mime',case when right(m.qr_object_path,4)='.png' then 'image/png' else 'image/jpeg' end)
        from pdl_booking.payment_methods m
        where m.method=p_payload->>'method' and m.qr_object_path is not null),
        jsonb_build_object('error','qr_not_configured'));
    when 'configure_court' then
      if not exists (select 1 from pdl_booking.admin_users a
        where a.user_id=(p_payload->>'actorId')::uuid and a.active) then
        return jsonb_build_object('error','administrator_not_configured');
      end if;
      if (p_payload->>'courtId') not in ('court-1','court-2','court-3') or
        (p_payload->>'openMinute')::integer not between 0 and 1380 or
        (p_payload->>'closeMinute')::integer not between 60 and 1440 or
        (p_payload->>'openMinute')::integer >= (p_payload->>'closeMinute')::integer or
        p_payload->>'enabled' not in ('true','false')
      then return jsonb_build_object('error','invalid_court_config'); end if;
      update pdl_booking.courts set
        enabled=(p_payload->>'enabled')::boolean,
        open_minute=(p_payload->>'openMinute')::integer,
        close_minute=(p_payload->>'closeMinute')::integer,
        updated_at=now()
      where code=p_payload->>'courtId';
      return jsonb_build_object('updated',true);
    when 'configure_rate' then
      if not exists (select 1 from pdl_booking.admin_users a
        where a.user_id=(p_payload->>'actorId')::uuid and a.active) then
        return jsonb_build_object('error','administrator_not_configured');
      end if;
      if p_payload->>'courtId' not in ('court-1','court-2','court-3') or
        (p_payload->>'durationMinutes')::integer not in (60,90,120) or
        (p_payload->>'amountMinor')::integer not between 1 and 10000000 or
        p_payload->>'enabled' not in ('true','false')
      then return jsonb_build_object('error','invalid_rate_config'); end if;
      insert into pdl_booking.rates(court_code,duration_minutes,amount_minor,enabled)
      values (p_payload->>'courtId',(p_payload->>'durationMinutes')::integer,
        (p_payload->>'amountMinor')::integer,(p_payload->>'enabled')::boolean)
      on conflict(court_code,duration_minutes)
      do update set amount_minor=excluded.amount_minor,enabled=excluded.enabled,updated_at=now();
      return jsonb_build_object('updated',true);
    when 'admin_courts' then
      if not exists (select 1 from pdl_booking.admin_users a
        where a.user_id=(p_payload->>'actorId')::uuid and a.active) then
        return jsonb_build_object('error','administrator_not_configured');
      end if;
      return jsonb_build_object('courts',coalesce(
        (select jsonb_agg(jsonb_build_object('courtId',c.code,'name',c.title,
          'enabled',c.enabled,'openMinute',c.open_minute,'closeMinute',c.close_minute,
          'rates',coalesce((select jsonb_agg(jsonb_build_object(
            'durationMinutes',r.duration_minutes,'amountMinor',r.amount_minor,
            'enabled',r.enabled) order by r.duration_minutes)
            from pdl_booking.rates r where r.court_code=c.code),'[]'::jsonb))
          order by c.code) from pdl_booking.courts c),'[]'::jsonb));
    when 'ops_calendar' then return pdl_booking.operations('ops_calendar',p_payload);
    when 'ops_schedule_put' then return pdl_booking.operations('ops_schedule_put',p_payload);
    when 'ops_block_add' then return pdl_booking.operations('ops_block_add',p_payload);
    when 'ops_block_remove' then return pdl_booking.operations('ops_block_remove',p_payload);
    when 'ops_policy_get' then return pdl_booking.operations('ops_policy_get',p_payload);
    when 'ops_policy_put' then return pdl_booking.operations('ops_policy_put',p_payload);
    else return jsonb_build_object('error','unsupported_operation');
  end case;
end $;

create or replace function public.pdl_admin_lifecycle_v1(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $
declare
  v_actor uuid; v_id uuid; v_expected integer; v_record pdl_booking.reservations%rowtype;
  v_limit integer; v_before timestamptz; v_before_id uuid; v_q text;
  v_rows jsonb; v_next jsonb;
begin
  begin
    v_actor := (p_payload->>'actorId')::uuid;
  exception when others then return jsonb_build_object('error','invalid_administrator'); end;
  if v_actor is null or not exists(select 1 from pdl_booking.admin_users
    where user_id=v_actor and active) then
    return jsonb_build_object('error','administrator_not_configured');
  end if;

  if p_action='page' then
    begin
      v_limit := coalesce((p_payload->>'limit')::integer,25);
      if v_limit not between 1 and 50 then return jsonb_build_object('error','invalid_page'); end if;
      v_before := nullif(p_payload->>'beforeCreatedAt','')::timestamptz;
      v_before_id := nullif(p_payload->>'beforeId','')::uuid;
    exception when others then return jsonb_build_object('error','invalid_page'); end;
    if (v_before is null) <> (v_before_id is null) then
      return jsonb_build_object('error','invalid_page');
    end if;
    v_q := lower(left(trim(coalesce(p_payload->>'q','')),80));
    with selected as (
      select r.id,r.court_code,r.reservation_date,r.start_minute,r.duration_minutes,
        r.amount_minor,r.full_name,r.email,r.phone,r.payment_method,
        r.booking_status,r.payment_status,r.version,r.created_at
      from pdl_booking.reservations r
      where (v_q='' or lower(r.full_name) like '%'||v_q||'%'
        or r.id::text like v_q||'%')
        and (v_before is null or (r.created_at,r.id)<(v_before,v_before_id))
      order by r.created_at desc,r.id desc
      limit v_limit+1
    ), page as (
      select * from selected order by created_at desc,id desc limit v_limit
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc,page.id desc),'[]'::jsonb)
      into v_rows from page;
    if jsonb_array_length(v_rows)=v_limit and exists (
      select 1 from pdl_booking.reservations r
      where (v_q='' or lower(r.full_name) like '%'||v_q||'%'
          or r.id::text like v_q||'%')
        and (r.created_at,r.id)<((v_rows->(v_limit-1)->>'created_at')::timestamptz,
                                  (v_rows->(v_limit-1)->>'id')::uuid)
    ) then
      v_next:=jsonb_build_object('beforeCreatedAt',v_rows->(v_limit-1)->>'created_at',
        'beforeId',v_rows->(v_limit-1)->>'id');
    end if;
    return jsonb_build_object('reservations',v_rows,'nextCursor',v_next);
  end if;

  if p_action='cancel' then
    begin
      v_id := (p_payload->>'reservationId')::uuid;
      v_expected := (p_payload->>'expectedVersion')::integer;
    exception when others then return jsonb_build_object('error','invalid_cancellation'); end;
    if v_id is null or v_expected is null or v_expected<1 then
      return jsonb_build_object('error','invalid_cancellation');
    end if;
    select * into v_record from pdl_booking.reservations where id=v_id for update;
    if not found then return jsonb_build_object('error','reservation_not_found'); end if;
    if v_record.version<>v_expected or v_record.booking_status<>'pending_verification'
       or v_record.payment_status<>'submitted' then
      return jsonb_build_object('error','cancellation_conflict');
    end if;
    -- A cancellation releases court inventory but does NOT mark the payment refunded.
    -- Submitted payment evidence and beneficiary reconciliation remain unchanged.
    update pdl_booking.reservations set booking_status='cancelled',version=version+1,
      updated_at=now() where id=v_id;
    insert into pdl_booking.audit_events(reservation_id,actor_id,action,
      old_booking_status,old_payment_status,new_booking_status,new_payment_status)
    values(v_id,v_actor,'cancelled',v_record.booking_status,v_record.payment_status,
      'cancelled',v_record.payment_status);
    return jsonb_build_object('updated',true,'bookingStatus','cancelled',
      'paymentStatus',v_record.payment_status,'version',v_record.version+1,
      'refundStatus','not_processed');
  end if;
  return jsonb_build_object('error','unsupported_operation');
end $;
REVOKE ALL ON FUNCTION public.pdl_backend_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pdl_admin_lifecycle_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pdl_backend_v1(text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.pdl_admin_lifecycle_v1(text,jsonb) TO service_role;
INSERT INTO pdl_booking.admin_users VALUES('dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);
INSERT INTO pdl_booking.courts VALUES('court-1','Fixture court',true,480,1440);
INSERT INTO pdl_booking.reservations VALUES(
 '99999999-9999-4999-8999-999999999998','court-1','2026-12-11',480,60,15000,
 'Fixture guest','guest@example.invalid','0000000000','gcash','pending_verification','submitted',1,now(),now());

-- Exercise entry through SECURITY DEFINER wrappers just as public domain RPCs do.
CREATE FUNCTION public.test_auxiliary_entry(w uuid,k text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 CASE k
 WHEN 'fm1-ticketing' THEN PERFORM private.fm1_assert_workspace(w);
 WHEN 'chatroom' THEN PERFORM private.chatroom_actor(w);
 WHEN 'daily-department-activity' THEN PERFORM dda.signed_snapshot(w);
 WHEN 'intracom' THEN PERFORM intracom.require_actor(w);
 WHEN 'inventory' THEN PERFORM inventory.require_workspace(w);
 ELSE RAISE EXCEPTION 'Unknown test application';
 END CASE;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.test_auxiliary_entry(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.test_auxiliary_entry(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context() TO authenticated;

INSERT INTO public.workspaces VALUES ('00000000-0000-4000-8000-000000000001'),('22222222-2222-4222-8222-222222222222');
INSERT INTO agt.workspace SELECT id FROM public.workspaces;
INSERT INTO auth.users VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
INSERT INTO public.profiles SELECT id,'active' FROM auth.users;
INSERT INTO public.workspace_members VALUES
 ('00000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('00000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true),
 ('00000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true),
 ('00000000-0000-4000-8000-000000000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true),
 ('00000000-0000-4000-8000-000000000001','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
INSERT INTO public.apsyntra_role_bootstrap_identities VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled)
 VALUES('00000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','time-tracker','Supervisor',true);
INSERT INTO private.domain_memberships VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','chatroom','participant'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','intracom','department-member'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','daily-department-activity','owner');
