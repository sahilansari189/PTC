begin;
-- 202612150001_ptc.sql
create table if not exists public.applications (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 payload jsonb not null
);
alter table public.applications enable row level security;
revoke all on public.applications from public, anon, authenticated;
grant insert on public.applications to service_role;

create table public.community_content (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 kind text not null check (kind in ('builders','events','projects','blog','gallery','opportunities')),
 slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text not null,
 tag text not null,
 body text not null,
 date date,
 author text not null default '',
 venue text not null default '',
 online boolean not null default false,
 featured boolean not null default false,
 open boolean not null default false,
 links jsonb not null default '{}' check (jsonb_typeof(links)='object'),
 published boolean not null default false,
 profile_consent boolean not null default false,
 check (kind <> 'events' or date is not null),
 unique(kind,slug)
);
alter table public.community_content enable row level security;
revoke all on public.community_content from public, anon, authenticated;
grant select on public.community_content to anon, authenticated;
create policy published_only on public.community_content for select to anon, authenticated
using (published and (kind <> 'builders' or profile_consent));

-- 202612150002_admin.sql
create table public.content_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.content_admins enable row level security;
revoke all on public.content_admins from public, anon, authenticated;
grant select on public.content_admins to authenticated;
create policy read_own_membership on public.content_admins
  for select to authenticated using (user_id = (select auth.uid()));

grant insert, update, delete on public.community_content to authenticated;
create policy manage_content on public.community_content
  for all to authenticated
  using (exists (select 1 from public.content_admins where user_id = (select auth.uid())))
  with check (
    exists (select 1 from public.content_admins where user_id = (select auth.uid()))
    and (kind <> 'builders' or not published or profile_consent)
  );

-- 202612160001_directory.sql
alter table public.community_content drop constraint community_content_kind_check,
add constraint community_content_kind_check check (kind in ('builders','events','projects','blog','gallery','opportunities','organisers','socials'));

-- 202612170001_readiness.sql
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

-- 202612170002_blog_tags.sql
create view public.blog_tags with (security_invoker = true) as
  select tag, max(created_at) as latest
  from public.community_content
  where kind = 'blog' and published
  group by tag;
grant select on public.blog_tags to anon, authenticated;

-- 202612170003_boards.sql
create function public.board_page(section text, search_text text default '', category text default '',
  skip_rows integer default 0, preview boolean default false, device_paths text[] default '{}')
returns jsonb language sql stable security invoker set search_path = public, pg_temp as $$
with source as not materialized (
  select c.*, '/'||kind||'/'||slug as path,
    coalesce(ends_at,(date+1)::timestamp at time zone 'Asia/Kolkata') as finish,
    coalesce(starts_at,date::timestamp at time zone 'Asia/Kolkata') as beginning
  from public.community_content c
  where published and (kind <> 'builders' or profile_consent) and
    case section
      when 'explore' then kind in ('blog','projects','opportunities')
      when 'recaps' then kind='blog' and trim(tag) ~* '^(event[ -])?recaps?$'
      when 'ship-log' then kind='blog' and trim(tag) ~* '^ship[ -]?logs?$'
      when 'challenges' then kind='opportunities' and trim(tag) ~* '^challenges?$'
      when 'gallery' then kind in ('events','gallery')
      else kind=section and section in ('events','projects','builders','opportunities')
    end
), photos as (
  select distinct on (v.url) s.id, v.url, v.position
  from source s cross join lateral jsonb_each_text(s.links) with ordinality v(label,url,position)
  where section='gallery' and (
    (s.kind='gallery' and v.label='Image' and v.url <> '') or
    (s.kind='events' and v.url ~ '^/api/media[?]key=events/[0-9a-f-]{36}[.]webp$'
      and v.label='photo_'||replace(split_part(split_part(v.url,'events/',2),'.',1),'-','')))
  order by v.url,s.created_at desc,s.id
), cards as not materialized (
  select s.id,s.created_at,s.name,s.author,s.date,s.starts_at,s.ends_at,s.online,s.featured,s.open,s.venue,
    s.beginning,s.finish,p.position,
    case when section='gallery' then 'gallery' else s.kind end as kind,
    case when section='gallery' and s.kind='events' then 'Events' else s.tag end as tag,
    case when section='gallery' and s.kind='events' then '' else s.body end as body,
    case when section='gallery' then jsonb_build_object('Image',p.url) else s.links end as links,
    case when section='gallery' and s.kind='events' then s.path||'#'||split_part(p.url,'events/',2) else s.path end as path,
    case when s.kind='builders' then ' @'||s.slug else '' end as handle
  from source s left join photos p on p.id=s.id
  where section <> 'gallery' or p.url is not null
), batch as (
  select kind,path,name,tag,body,date,starts_at,ends_at,author,venue,online,featured,open,links
  from cards where
    (search_text='' or strpos(lower(name||body||tag||author||handle),lower(search_text))>0)
    and case
      when category='' then true
      when section='explore' and category in ('Latest','Trending (this device)') then true
      when section='explore' and category='Bookmarks' then path=any(device_paths)
      when section='explore' and category in ('Blog','Projects','Opportunities') then kind=lower(category)
      when section='events' and category='Online' then online
      when section='events' and category='Upcoming' then finish>now()
      when section='events' and category='Past Events' then finish<=now()
      else tag=category end
  order by
    case when section='events' and finish>now() then beginning end asc nulls last,
    case when section='events' then finish end desc,
    case when section='explore' and category in ('','Latest') then date end desc nulls last,
    case when section='explore' and category='Trending (this device)' then path=any(device_paths) end desc,
    created_at desc,id,position
  limit case when preview then case section when 'events' then 4 when 'gallery' then 5 else 7 end else 25 end
  offset greatest(skip_rows,0)
)
select jsonb_build_object('items',coalesce((select jsonb_agg(batch) from batch),'[]'::jsonb),
  'tags',case when skip_rows=0 and category='' and search_text='' then
  coalesce((select jsonb_agg(t.tag order by t.latest desc,t.tag) from
    (select tag,max(created_at) latest from cards group by tag) t),'[]'::jsonb) else '[]'::jsonb end)
$$;

create function public.home_boards() returns jsonb language sql stable security invoker
set search_path = public, pg_temp as $$
  select jsonb_object_agg(k,public.board_page(k,preview=>true))
  from unnest(array['events','explore','builders','projects','gallery','opportunities']) k
$$;
revoke execute on function public.board_page,public.home_boards from public;
grant execute on function public.board_page,public.home_boards to anon,authenticated;

commit;
select 'ptc_schema_applied' as result;