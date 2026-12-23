-- One transactional delivery per eligible FuelTrans account, including the creator.
begin;
set local lock_timeout = '5s';

create or replace function private.fueltrans_notify_new_ticket_v1()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := coalesce(auth.uid(), new.created_by);
  creator text;
begin
  select coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(m.display_name), ''),
                  nullif(split_part(p.email, '@', 1), ''), actor::text)
    into creator
    from public.profiles p
    left join public.fueltrans_memberships m on m.workspace_id = new.workspace_id and m.user_id = p.id
   where p.id = actor;
  -- Account-less system imports have no profile to own a notification.
  if creator is null then return new; end if;

  insert into public.fueltrans_notifications
    (workspace_id, recipient_user_id, recipient_scope, ticket_id, created_by, message)
  select new.workspace_id, m.user_id, 'user', new.id, actor,
         concat('Created by ', left(creator, 100), ' · ',
                left(concat_ws(' · ', coalesce(nullif(new.ticket_number,''), new.id),
                     nullif(new.client_code,''), nullif(new.payload->>'stationId',''),
                     nullif(new.payload->>'priorityLevel',''), nullif(new.payload->>'name','')), 180))
    from public.fueltrans_memberships m
    join public.workspace_members w on w.workspace_id = m.workspace_id and w.user_id = m.user_id and w.active
    join public.profiles p on p.id = m.user_id and p.status = 'active'
   where m.workspace_id = new.workspace_id and m.enabled and m.status = 'active'
     and m.role in ('global_l1_support','local_l2_support','admin','call_center_specialist');
  return new;
end;
$$;
revoke all on function private.fueltrans_notify_new_ticket_v1() from public, anon, authenticated;
drop trigger if exists fueltrans_new_ticket_bell on public.fueltrans_tickets;
create trigger fueltrans_new_ticket_bell after insert on public.fueltrans_tickets
for each row execute function private.fueltrans_notify_new_ticket_v1();

-- Retire browser fan-out (including stale clients). Keep read receipts recipient-owned.
revoke insert, update on public.fueltrans_notifications from authenticated;
grant update(read_at) on public.fueltrans_notifications to authenticated;

create or replace function public.fueltrans_notification_inbox_v1(p_workspace_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select case when private.fueltrans_current_role(p_workspace_id) in
      ('global_l1_support','local_l2_support','admin','call_center_specialist')
      and private.fueltrans_crm_access(p_workspace_id,'view') then
    (select jsonb_build_object('workspaceId', p_workspace_id, 'userId', auth.uid(),
        'unread', coalesce(max(total_unread),0),
        'items', coalesce(jsonb_agg(to_jsonb(page) - 'total_unread'
          order by (read_at is null) desc, created_at desc, id), '[]'::jsonb))
     from (
       select id, ticket_id, message, created_at, read_at, created_by,
              count(*) filter (where read_at is null) over () as total_unread
         from public.fueltrans_notifications
        where workspace_id = p_workspace_id and recipient_user_id = (select auth.uid())
          and recipient_scope = 'user'
        order by (read_at is null) desc, created_at desc, id limit 50
     ) page)
  end;
$$;

create or replace function public.fueltrans_notification_read_v1(p_workspace_id uuid, p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare receipt uuid;
begin
  -- Reading the bell requires view access, even for a board viewer.
  if private.fueltrans_crm_access(p_workspace_id,'view') is true and
     private.fueltrans_current_role(p_workspace_id) in
      ('global_l1_support','local_l2_support','admin','call_center_specialist') then
    update public.fueltrans_notifications set read_at = coalesce(read_at, now())
     where workspace_id = p_workspace_id and id = p_id and recipient_user_id = auth.uid()
       and recipient_scope = 'user' returning id into receipt;
  end if;
  if receipt is null then raise exception 'Notification unavailable' using errcode = '42501'; end if;
  return receipt;
end;
$$;
revoke all on function public.fueltrans_notification_inbox_v1(uuid),
  public.fueltrans_notification_read_v1(uuid,uuid) from public, anon;
grant execute on function public.fueltrans_notification_inbox_v1(uuid),
  public.fueltrans_notification_read_v1(uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
