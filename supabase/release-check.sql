-- Read-only. Every row must be true before deploying the matching app.
select 'tables with RLS' as requirement, count(*) = 6 as ready
from pg_class where relnamespace = 'public'::regnamespace
and relname in ('applications','community_content','content_admins',
                'member_registrations','builder_aliases','media_reconciliation')
and relkind = 'r' and relrowsecurity
union all
select 'event timestamps', count(*) = 2 from information_schema.columns
where table_schema = 'public' and table_name = 'community_content'
and column_name in ('starts_at','ends_at') and data_type = 'timestamp with time zone'
union all
select 'blog tags', exists(select from pg_class where relnamespace = 'public'::regnamespace
and relname = 'blog_tags' and relkind = 'v' and 'security_invoker=true' = any(reloptions))
union all
select 'functions', count(distinct proname) = 5 from pg_proc
where pronamespace = 'public'::regnamespace and proname in
('resolve_registration','register_builder_slug','submission_quota','board_page','home_boards')
union all
select 'active triggers', count(*) = 2 from pg_trigger
where tgenabled in ('O','A') and (
  (tgname = 'limit_submissions' and tgrelid = to_regclass('public.applications')) or
  (tgname = 'preserve_builder_slug' and tgrelid = to_regclass('public.community_content'))
);
