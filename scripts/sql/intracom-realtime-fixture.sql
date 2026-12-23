create schema if not exists realtime;

create table if not exists realtime.messages (
  id bigint generated always as identity primary key,
  topic text not null,
  event text not null,
  payload jsonb not null,
  private boolean not null
);

create or replace function realtime.send(
  payload jsonb,
  event text,
  topic text,
  private boolean default true
) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into realtime.messages(topic,event,payload,private)
  values ($3,$2,$1,$4);
end $$;

revoke all on table realtime.messages from public, anon, authenticated, service_role;
revoke all on function realtime.send(jsonb,text,text,boolean)
  from public, anon, authenticated, service_role;
