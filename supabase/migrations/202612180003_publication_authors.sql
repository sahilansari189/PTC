begin;

alter table public.community_content
  add column author_id uuid references public.community_content(id) on delete set null;
create index community_content_author on public.community_content(author_id) where author_id is not null;

-- An established registration is the only source of an author/profile relationship.
create function public.publication_builder(member uuid) returns uuid
language sql stable security definer set search_path='' as $$
  select c.id from public.member_registrations m
  join public.community_content c on c.kind='builders' and c.id=(
    substr(encode(sha256(convert_to('ptc:builder:'||m.registration_id::text,'UTF8')),'hex'),1,12)||
    '5'||substr(encode(sha256(convert_to('ptc:builder:'||m.registration_id::text,'UTF8')),'hex'),14,3)||
    'a'||substr(encode(sha256(convert_to('ptc:builder:'||m.registration_id::text,'UTF8')),'hex'),18,15)
  )::uuid
  join auth.users u on u.id=m.member_id and u.email_confirmed_at is not null
  where m.member_id=member
$$;
revoke all on function public.publication_builder(uuid) from public,anon,authenticated;
grant execute on function public.publication_builder(uuid) to service_role;

-- Historical bylines remain unchanged where an established link cannot be verified.
update public.community_content c set author_id=public.publication_builder(u.id)
from public.applications a join auth.users u on u.id::text=a.payload->>'owner'
where c.kind='blog' and c.id=a.id and a.payload->>'type'='article'
  and public.publication_builder(u.id) is not null;

create function public.bind_article_author() returns trigger
language plpgsql security definer set search_path='' as $$
declare profile public.community_content%rowtype;
begin
  if new.payload->>'type' is distinct from 'article' then return new; end if;
  select * into profile from public.community_content
  where id=public.publication_builder((new.payload->>'owner')::uuid)
    and kind='builders' and published and profile_consent;
  if not found then raise check_violation using message='Public builder profile required'; end if;
  new.payload := new.payload || jsonb_build_object('author_id',profile.id,'author',left(btrim(profile.name),80));
  return new;
end $$;
revoke all on function public.bind_article_author() from public,anon,authenticated;
create trigger bind_article_author before insert on public.applications
for each row execute function public.bind_article_author();

create function public.bind_publication_author() returns trigger
language plpgsql security definer set search_path='' as $$
declare submission jsonb; linked uuid; profile public.community_content%rowtype;
begin
  if tg_op='UPDATE' then
    if new.author_id is distinct from old.author_id and
      not (new.author_id is null and not exists(select from public.community_content where id=old.author_id)) then
      raise check_violation using message='Publication ownership is immutable';
    end if;
    if old.author_id is not null then new.author := old.author; end if;
    return new;
  end if;
  if new.kind <> 'blog' then
    if new.author_id is not null then raise check_violation using message='Invalid publication author'; end if;
    return new;
  end if;
  select payload into submission from public.applications where id=new.id and payload->>'type'='article';
  if found then
    if new.published and submission->>'review' not in ('publishing','approved') then
      raise check_violation using message='Publication review required';
    end if;
    select public.publication_builder(u.id) into linked from auth.users u
      where u.id::text=submission->>'owner';
    if linked is not null then
      select * into profile from public.community_content where id=linked and kind='builders';
      new.author_id := profile.id;
      new.author := left(btrim(profile.name),80);
    else
      new.author_id := null;
    end if;
  elsif new.author_id is not null then
    raise check_violation using message='Publication author requires a linked submission';
  end if;
  return new;
end $$;
revoke all on function public.bind_publication_author() from public,anon,authenticated;
create trigger bind_publication_author before insert or update on public.community_content
for each row execute function public.bind_publication_author();

-- Only the public name, username and image are projected from a visible profile.
create function public.public_author_profile(profile_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('name',name,'username',slug,'image',links->>'Image')
  from public.community_content
  where id=profile_id and kind='builders' and published and profile_consent
$$;
revoke all on function public.public_author_profile(uuid) from public;
grant execute on function public.public_author_profile(uuid) to anon,authenticated,service_role;

commit;
