begin;

create or replace function public.bind_publication_author() returns trigger
language plpgsql security definer set search_path='' as $$
declare submission jsonb; linked uuid; profile public.community_content%rowtype;
begin
  if tg_op='UPDATE' then
    if new.author_id is distinct from old.author_id and
      not (new.author_id is null and not exists(select from public.community_content where id=old.author_id)) then
      raise check_violation using message='Publication ownership is immutable';
    end if;
    if old.author_id is not null then new.author := old.author; end if;
    if new.kind <> 'blog' or not new.published or old.published then return new; end if;
  elsif new.kind <> 'blog' then
    if new.author_id is not null then raise check_violation using message='Invalid publication author'; end if;
    return new;
  end if;
  select payload into submission from public.applications where id=new.id and payload->>'type'='article';
  if found then
    select public.publication_builder(u.id) into linked from auth.users u
      where u.id::text=submission->>'owner';
    if new.published then
      if not coalesce(submission->>'review' in ('publishing','approved'),false) then
        raise check_violation using message='Publication review required';
      end if;
      select * into profile from public.community_content where id=linked and kind='builders'
        and published and profile_consent;
      if not found then raise check_violation using message='Verified public author required'; end if;
      if new.author_id is not null and new.author_id<>profile.id then
        raise check_violation using message='Publication ownership is immutable';
      end if;
      new.author_id := profile.id;
      if tg_op='INSERT' or old.author_id is null then new.author := left(btrim(profile.name),80); end if;
    elsif tg_op='INSERT' then
      new.author_id := linked;
    end if;
  elsif tg_op='INSERT' and new.author_id is not null then
    raise check_violation using message='Publication author requires a linked submission';
  end if;
  return new;
end $$;

commit;
