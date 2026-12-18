begin;
grant select, update on public.applications to service_role;
grant select, insert, update on public.community_content to service_role;
grant select on public.content_admins to service_role;

create index applications_inbox on public.applications ((payload->>'type'), created_at desc);
create index applications_email on public.applications (lower(payload->>'email'),created_at desc);
create index applications_author on public.applications ((payload->>'owner'),created_at desc);
create index content_listing on public.community_content (kind,created_at desc,id) where published;

-- Keep one stable association. Never automatically choose between duplicates.
create table public.member_registrations (
  member_id uuid primary key references auth.users(id) on delete cascade,
  registration_id uuid unique not null references public.applications(id) on delete cascade
);
alter table public.member_registrations enable row level security;
revoke all on public.member_registrations from public,anon,authenticated;
create function public.resolve_registration(member uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare address text; found_id uuid; candidates uuid[];
begin
  select lower(email) into address from auth.users where id=member and email_confirmed_at is not null;
  if address is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('registration:'||address,0));
  select registration_id into found_id from public.member_registrations where member_id=member;
  if found_id is not null then return found_id; end if;
  select array_agg(id) into candidates from
    (select id from public.applications where payload->>'type'='join'
       and lower(payload->>'email')=address limit 2) as matches;
  if candidates is null then return null; end if;
  if cardinality(candidates) <> 1 then raise sqlstate 'PT409' using message='Review registration'; end if;
  insert into public.member_registrations values(member,candidates[1]) on conflict do nothing;
  select registration_id into found_id from public.member_registrations where member_id=member;
  if found_id is null then raise sqlstate 'PT409' using message='Review registration'; end if;
  return found_id;
end $$;
revoke all on function public.resolve_registration(uuid) from public,anon,authenticated;
grant execute on function public.resolve_registration(uuid) to service_role;

-- Serialize quota checks for each writer or form address across workers.
create function public.submission_quota() returns trigger
language plpgsql set search_path='' as $$
declare category text := new.payload->>'type'; identity_key text; used integer;
begin
  identity_key := case when category='article' then new.payload->>'owner' else lower(new.payload->>'email') end;
  if identity_key is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(category||':'||identity_key,1));
  if category='article' then
    select count(*) into used from public.applications where payload->>'owner'=identity_key
      and payload->>'type'='article' and created_at >= now()-interval '24 hours';
    if used >= 10 then raise sqlstate 'PT429' using message='Daily writing limit'; end if;
  else
    select count(*) into used from public.applications where lower(payload->>'email')=identity_key
      and payload->>'type'=category and created_at >= now()-interval '1 hour';
    if used >= 5 then raise sqlstate 'PT429' using message='Hourly submission limit'; end if;
  end if;
  return new;
end $$;
create trigger limit_submissions before insert on public.applications
for each row execute function public.submission_quota();

alter table public.community_content
  add column starts_at timestamptz,
  add column ends_at timestamptz,
  add constraint valid_schedule check (
    (starts_at is null and ends_at is null) or
    (kind='events' and starts_at is not null and ends_at is not null and ends_at>starts_at
     and (starts_at at time zone 'Asia/Kolkata')::date=date)
  );

-- History remains private. Resolve only to a currently public builder.
create table public.builder_aliases (
  slug text primary key,
  builder_id uuid not null references public.community_content(id) on delete cascade
);
alter table public.builder_aliases enable row level security;
revoke all on public.builder_aliases from public,anon,authenticated;
grant select on public.builder_aliases to service_role;
create function public.register_builder_slug() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.kind='builders' then
    insert into public.builder_aliases values(new.slug,new.id) on conflict do nothing;
    if not exists(select from public.builder_aliases where slug=new.slug and builder_id=new.id)
    then raise unique_violation using message='Username unavailable'; end if;
  end if;
  return new;
end $$;
insert into public.builder_aliases select slug,id from public.community_content where kind='builders';
create trigger preserve_builder_slug after insert or update of slug,kind on public.community_content
for each row execute function public.register_builder_slug();
create table public.media_reconciliation (
  id uuid primary key,
  created_at timestamptz not null default now(),
  object_keys text[] not null,
  application_id uuid
);
alter table public.media_reconciliation enable row level security;
revoke all on public.media_reconciliation from public, anon, authenticated;
grant insert on public.media_reconciliation to service_role;
commit;
