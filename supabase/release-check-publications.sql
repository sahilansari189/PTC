-- Read-only: run in the target project's SQL editor before deploying the
-- publication release. False values show which prerequisites need review.
-- Do not replay migrations until you have compared the deployed schema and
-- migration history, and have a verified recovery point.
select 'publication author column' as requirement, exists (
  select from information_schema.columns
  where table_schema = 'public' and table_name = 'community_content'
    and column_name = 'author_id' and udt_name = 'uuid'
) as ready
union all
select 'public author profile', to_regprocedure('public.public_author_profile(uuid)') is not null
union all
select 'owned publication edits', to_regprocedure('public.change_owned_article(uuid,uuid,text,text,text,text)') is not null;
