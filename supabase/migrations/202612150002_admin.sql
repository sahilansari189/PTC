begin;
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
commit;
