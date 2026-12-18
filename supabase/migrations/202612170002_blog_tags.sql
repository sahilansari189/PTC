begin;
create view public.blog_tags with (security_invoker = true) as
  select tag, max(created_at) as latest
  from public.community_content
  where kind = 'blog' and published
  group by tag;
grant select on public.blog_tags to anon, authenticated;
commit;
