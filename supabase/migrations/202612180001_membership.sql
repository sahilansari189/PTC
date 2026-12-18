begin;
set local lock_timeout='4s';

-- Keep a UUID reservation even if Auth deletes the live link. Only erasing
-- the application releases it. Never infer a new owner from a reused email.
create table if not exists public.registration_owners(
  application_id uuid primary key references public.applications(id) on delete cascade,
  owner_id uuid not null
);
alter table public.registration_owners enable row level security;
revoke all on public.registration_owners from public,anon,authenticated,service_role;
lock table public.member_registrations in share row exclusive mode;
insert into public.registration_owners select registration_id,member_id from public.member_registrations
  on conflict do nothing;
do $$
begin
  if exists(select from public.registration_owners o join public.member_registrations m
    on m.registration_id=o.application_id where m.member_id<>o.owner_id)
    then raise exception 'Review existing ownership'; end if;
end $$;
create function public.reserve_registration() returns trigger language plpgsql security definer
set search_path='' as $$
begin
  insert into public.registration_owners values(new.registration_id,new.member_id) on conflict do nothing;
  if not exists(select from public.registration_owners where application_id=new.registration_id
    and owner_id=new.member_id) then raise sqlstate 'PT409' using message='Review registration'; end if;
  return new;
end $$;
revoke all on function public.reserve_registration from public,anon,authenticated;
create trigger reserve_registration after insert or update on public.member_registrations
for each row execute function public.reserve_registration();

-- Existing duplicate groups are preserved for manual resolution.
create function public.guard_join() returns trigger language plpgsql security definer
set search_path='' as $$
declare addr text := lower(btrim(new.payload->>'email'));
begin
  if new.payload->>'type'='join' then
    if nullif(addr,'') is null then raise exception 'Email required'; end if;
    perform pg_advisory_xact_lock(hashtextextended('registration:'||addr,0));
    if exists(select from public.applications where payload->>'type'='join'
      and lower(btrim(payload->>'email'))=addr) then
      raise sqlstate 'PT409' using message='Registration conflict';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_join() from public,anon,authenticated;
create trigger guard_join before insert on public.applications for each row execute function public.guard_join();

create table if not exists public.membership_decisions(
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid not null, application_id uuid not null,
  action text not null check(action in ('approve','reject','revoke','restore'))
);
alter table public.membership_decisions enable row level security;
revoke all on public.membership_decisions from public,anon,authenticated,service_role;

create function public.review_membership(actor uuid, registration uuid, decision text,
  expected jsonb, candidate jsonb) returns jsonb language plpgsql security definer
set search_path='' as $$
declare p jsonb; h text; target uuid; saved public.community_content%rowtype;
begin
  perform 1 from public.content_admins where user_id=actor for share;
  if not found then raise insufficient_privilege; end if;
  select payload into p from public.applications where id=registration and payload->>'type'='join' for update;
  if not found or p is distinct from expected then raise exception 'Refresh registration'; end if;
  h := encode(sha256(convert_to('ptc:builder:'||registration::text,'UTF8')),'hex');
  target := (substr(h,1,12)||'5'||substr(h,14,3)||'a'||substr(h,18,15))::uuid;
  if decision in ('approve','restore') then
    if p->'public' is distinct from 'true'::jsonb or p->'consent' is distinct from 'true'::jsonb then
      raise exception 'Consent required';
    end if;
    perform 1 from public.member_registrations m join auth.users u on u.id=m.member_id
      where m.registration_id=registration and u.email_confirmed_at is not null
      and (decision='restore' or lower(u.email)=lower(p->>'email')) for share of m,u;
    if not found then raise sqlstate 'PT409' using message='Member verification required'; end if;
  end if;
  if decision='approve' then
    insert into public.community_content(id,kind,slug,name,tag,body,links,published,profile_consent)
      values(target,'builders',candidate->>'slug',btrim(p->>'name'),btrim(p->>'role'),
        btrim(p->>'interests'),candidate->'links',true,true) returning * into saved;
  elsif decision='reject' then
    if exists(select from public.community_content where id=target) then raise exception 'Profile exists'; end if;
    update public.applications set payload=p||'{"review":"rejected"}'::jsonb where id=registration;
  elsif decision in ('restore','revoke') then
    update public.community_content set published=(decision='restore')
      where id=target and kind='builders' and published=(decision='revoke')
      and (decision='revoke' or profile_consent) returning * into saved;
    if not found then raise exception 'Refresh profile'; end if;
  else raise exception 'Unknown decision';
  end if;
  insert into public.membership_decisions(actor_id,application_id,action) values(actor,registration,decision);
  return case when decision='reject' then null else to_jsonb(saved) end;
end $$;
revoke all on function public.review_membership from public,anon,authenticated;
grant execute on function public.review_membership to service_role;

create table if not exists public.member_write_windows(
  member uuid primary key references auth.users(id) on delete cascade,
  started timestamptz not null, attempts integer not null
);
alter table public.member_write_windows enable row level security;
revoke all on public.member_write_windows from public,anon,authenticated,service_role;
create function public.member_write_allowed(owner_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare allowed boolean;
begin
  insert into public.member_write_windows as w values(owner_id,now(),1)
  on conflict(member) do update set
    started=case when w.started<=now()-interval '1 minute' then now() else w.started end,
    attempts=case when w.started<=now()-interval '1 minute' then 1 else w.attempts+1 end
  where w.attempts<12 or w.started<=now()-interval '1 minute'
  returning true into allowed;
  return coalesce(allowed,false);
end $$;
revoke all on function public.member_write_allowed from public,anon,authenticated;
grant execute on function public.member_write_allowed to service_role;
commit;
