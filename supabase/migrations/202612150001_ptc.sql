begin;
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
commit;
